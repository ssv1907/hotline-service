/**
 * @file public/js/health.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Periodic `/api/health` poller updating dashboard service indicators,
 * loaded ASR/LLM model badges, and daily/total call counters.
 */

import { t } from './i18n.js'

/**
 * Fetches the latest health snapshot and updates DOM indicators and model tooltips.
 */
export async function refreshHealth(hasActiveJob = false) {
  try {
    const res = await fetch('/api/health')
    if (!res.ok) return
    const data = await res.json()

    const statToday = document.getElementById('stat-today')
    const statTotal = document.getElementById('stat-total')
    if (statToday) statToday.textContent = data.stats.today
    if (statTotal) statTotal.textContent = data.stats.total

    if (data.models) {
      const asrTxt = document.getElementById('txt-model-asr')
      const asrBadge = document.getElementById('badge-model-asr')
      if (asrTxt && data.models.asr?.name) {
        asrTxt.textContent = data.models.asr.name
      }
      if (asrBadge && (data.models.asr?.roleKey || data.models.asr?.role)) {
        asrBadge.title = data.models.asr.roleKey ? t(data.models.asr.roleKey) : data.models.asr.role
      }

      const llmTxt = document.getElementById('txt-model-llm')
      const llmBadge = document.getElementById('badge-model-llm')
      if (llmTxt && (data.models.llm?.nameKey || data.models.llm?.name)) {
        llmTxt.textContent = data.models.llm.nameKey ? t(data.models.llm.nameKey) : data.models.llm.name
      }
      if (llmBadge && (data.models.llm?.roleKey || data.models.llm?.role)) {
        llmBadge.title = data.models.llm.roleKey ? t(data.models.llm.roleKey) : data.models.llm.role
      }
    }

    const updateNode = (key, info) => {
      const dot = document.getElementById(`dot-${key}`)
      const txt = document.getElementById(`txt-${key}`)
      if (!dot || !txt || !info) return

      const dotColor = info.disabled ? 'bg-slate-400 ring-4 ring-slate-200 dark:ring-slate-700/40' : info.ok ? 'bg-emerald-500 ring-4 ring-emerald-200 dark:ring-emerald-500/20' : 'bg-rose-500 ring-4 ring-rose-200 dark:ring-rose-500/20'
      dot.className = `w-2 h-2 rounded-full ${dotColor}`

      if ((key !== 'whisper' && key !== 'spellcheck') || !hasActiveJob) {
        txt.textContent = info.key ? t(info.key, info.params || {}) : info.text
      }
    }

    updateNode('sip', data.sip)
    updateNode('media', data.media)
    updateNode('whisper', data.whisper)
    updateNode('spellcheck', data.spellcheck)
    updateNode('db', data.db)
  } catch {}
}

/**
 * Starts polling `/api/health` immediately and every 15 seconds thereafter.
 */
export function initHealthPolling(getHasActiveJob) {
  refreshHealth(getHasActiveJob())
  setInterval(() => {
    refreshHealth(getHasActiveJob())
  }, 15000)
}
