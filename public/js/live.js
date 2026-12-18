/**
 * @file public/js/live.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Real-time Server-Sent Events (SSE) listener and live call/transcription timer.
 * Renders active SIP calls on the line, updates live Whisper/LLM stage timers,
 * and safely reloads the table when a call finishes or a transcript becomes ready.
 */

import { escapeHtml, formatDuration } from './utils.js'
import { t, formatStage } from './i18n.js'
import { refreshHealth } from './health.js'
import { isModalOpen } from './modal.js'

let activeCalls = []
let currentWhisperJob = null
let timerInterval = null

/**
 * Returns `true` when at least one SIP call is active or a Whisper job is running.
 */
export function hasActiveJob() {
  return activeCalls.length > 0 || Boolean(currentWhisperJob)
}

/**
 * Reloads the page once any open transcript modal or active text selection is cleared.
 */
function safeReload() {
  const hasSelection = Boolean(window.getSelection()?.toString())

  if (isModalOpen() || hasSelection) {
    setTimeout(safeReload, 2000)
    return
  }

  window.location.reload()
}

/**
 * Renders the live active-calls banner and caller rows in `#active-calls-container`.
 */
function renderActiveCalls() {
  const indicator = document.getElementById('live-indicator')
  const countEl = document.getElementById('live-count')
  const container = document.getElementById('active-calls-container')
  if (!container) return

  if (indicator) {
    indicator.className = activeCalls.length > 0 ? 'w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping' : 'w-2.5 h-2.5 rounded-full bg-slate-400 dark:bg-slate-500'
  }

  if (countEl) {
    countEl.textContent = ` ${t('live.onLine', { count: activeCalls.length })} `
  }

  if (activeCalls.length === 0) {
    container.innerHTML = `
      <div class="px-5 py-4 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
        <span>${escapeHtml(t('live.idle'))}</span>
      </div>
    `
    return
  }

  const now = Date.now()

  container.innerHTML = activeCalls
    .map((call) => {
      const startedAt = Number(call.startedAt) || now
      const caller = escapeHtml(call.caller || 'Unknown')
      const stage = escapeHtml(formatStage(call.stage))

      return `
        <div class="px-5 py-3.5 bg-rose-50/60 dark:bg-rose-950/30 flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <span class="relative flex h-3 w-3">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
              <span class="relative inline-flex rounded-full h-3 w-3 bg-rose-600"></span>
            </span>
            <span class="text-base font-bold text-slate-900 dark:text-white">${escapeHtml(t('live.caller', { caller }))}</span>
            <span class="text-xs font-medium px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800"> ${stage} </span>
          </div>
          <div class="live-call-timer font-mono text-sm font-semibold text-rose-700 dark:text-rose-400" data-started="${startedAt}">${formatDuration(now - startedAt)}</div>
        </div>
      `
    })
    .join('')
}

/**
 * Updates active call duration counters and current Whisper/LLM stage progress labels.
 */
function tickTimers() {
  const now = Date.now()

  document.querySelectorAll('.live-call-timer').forEach((el) => {
    const startedAt = Number(el.getAttribute('data-started')) || now
    el.textContent = formatDuration(now - startedAt)
  })

  if (!currentWhisperJob) return

  const startedAt = Number(currentWhisperJob.startedAt) || now
  const formatted = formatDuration(now - startedAt)
  const rawStage = currentWhisperJob.stage
  const stageKey = typeof rawStage === 'object' ? rawStage?.key : ''
  const stageText = formatStage(rawStage) || t('stage.transcribing', { lang: '' }).trim()
  const isLlm = stageKey === 'stage.spellcheck' || stageKey === 'stage.translating'

  const whisperEl = document.getElementById('txt-whisper')
  const spellcheckEl = document.getElementById('txt-spellcheck')

  if (isLlm) {
    if (whisperEl) {
      whisperEl.textContent = t('status.ready')
    }
    if (spellcheckEl) {
      spellcheckEl.textContent = `${stageText} (${formatted})`
    }
  } else if (whisperEl) {
    whisperEl.textContent = `${stageText} (${formatted})`
  }

  const targetId = String(currentWhisperJob.callId || '')
  if (!targetId) return

  const progressCell = document.getElementById(`progress-cell-${targetId}`)
  const timerEl = progressCell?.querySelector('.progress-label')
  if (timerEl) {
    timerEl.textContent = `${stageText}... ${formatted}`
  }
}

/**
 * Connects to `/api/events` via `EventSource` and starts the 1-second UI timer loop.
 */
export function initLiveUpdates() {
  if (timerInterval) clearInterval(timerInterval)
  timerInterval = setInterval(tickTimers, 1000)

  const evtSource = new EventSource('/api/events')

  evtSource.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data)

      if (data.type === 'sync') {
        activeCalls = Array.isArray(data.calls) ? data.calls : []
        const hadJob = Boolean(currentWhisperJob)
        currentWhisperJob = data.whisperJob || null

        renderActiveCalls()
        tickTimers()

        if (!currentWhisperJob && hadJob) {
          refreshHealth(false)
        }

        if (data.callCompleted) {
          safeReload()
        }
        return
      }

      if (data.type === 'whisper_job') {
        const hadJob = Boolean(currentWhisperJob)
        currentWhisperJob = data.job || null

        if (currentWhisperJob) {
          tickTimers()
        } else if (hadJob) {
          refreshHealth(false)
        }
        return
      }

      if (data.type === 'transcript_ready') {
        safeReload()
      }
    } catch {}
  }
}
