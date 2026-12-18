/**
 * @file transcription/queue.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Sequential background processing queue for recorded hotline calls.
 * Orchestrates audio normalization, silence/spam filtering, Whisper speech-to-text,
 * optional LLM spellcheck/translation into the primary system language, crash recovery,
 * and real-time SSE job progress updates.
 */

import fs from 'node:fs'
import path from 'node:path'
import { config, LANGUAGES } from '../core/config.js'
import { createLogger } from '../core/logger.js'
import { updateTranscript, deleteCallById } from '../calls/mutations.js'
import { getStuckTranscribingCalls } from '../calls/queries.js'
import { notifyTranscriptReady, setWhisperJob, getCurrentWhisperJob } from '../core/events.js'
import { prepareAudioFile, getWavDurationSec } from './audio.js'
import { transcribeAudio, checkWhisperServerHealth } from './whisper.js'
import { correctTranscript } from './spellcheck.js'

const log = createLogger('Queue')
const queue = []
let isProcessing = false
let whisperServerOk = false

/**
 * Infers the ISO language code embedded in the recorded WAV filename, falling back to config.
 */
function detectLanguageFromFilename(audioFileName) {
  const match = String(audioFileName || '').match(/_([a-z]{2})_[a-f0-9]{6}\.wav$/i)
  if (match) {
    const code = match.at(1).toLowerCase()
    if (LANGUAGES[code]) return code
  }
  return config.whisper.language || config.primaryLanguage
}

/**
 * Safely unlinks a file from disk if it exists, logging any warning on failure.
 */
function removeFileIfExists(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
  } catch (err) {
    log.warn(`Failed to remove file ${filePath}: ${err.message}`)
  }
}

/**
 * Deletes silent, corrupted, or speech-free calls from the database and disk.
 */
function discardEmptyCall(callId, fullAudioPath, cleanedAudioPath, reason) {
  const deletedAudio = deleteCallById(callId)
  removeFileIfExists(fullAudioPath)
  removeFileIfExists(cleanedAudioPath)
  if (deletedAudio) {
    removeFileIfExists(path.join(config.recordsDir, path.basename(deletedAudio)))
  }
  log.info(`Discarded call #${callId} (${reason})`)
  notifyTranscriptReady(callId)
}

/**
 * Probes the Whisper ASR endpoint and updates cached availability state.
 */
export async function refreshWhisperHealth() {
  whisperServerOk = await checkWhisperServerHealth()
}

/**
 * Returns the current Whisper worker status with reusable i18n keys for the dashboard.
 */
export function getWhisperStatus() {
  if (!whisperServerOk) {
    return { ok: false, key: 'status.disconnected', text: 'Disconnected' }
  }
  const job = getCurrentWhisperJob()
  if (isProcessing && job) {
    const qSuffix = queue.length > 0 ? ` (+${queue.length})` : ''
    return {
      ok: true,
      key: 'status.working',
      params: { id: job.callId, queue: queue.length },
      text: `Working #${job.callId}${qSuffix}`,
    }
  }
  return { ok: true, key: 'status.ready', text: 'Ready' }
}

/**
 * Adds a recorded call to the transcription queue if not already queued or running.
 */
export function enqueueTranscription(callId, audioFileName, language = null) {
  const current = getCurrentWhisperJob()
  if (current?.callId === callId || queue.some((item) => item.callId === callId)) {
    return
  }
  const targetLang = language || detectLanguageFromFilename(audioFileName)
  queue.push({ callId, audioFileName, language: targetLang })
  log.info(`Enqueued call #${callId} (${audioFileName}, lang: ${targetLang}). Queue size: ${queue.length}`)
  processNext()
}

/**
 * Re-queues calls left in `'transcribing'` status after an unexpected service restart.
 */
export function recoverPendingTranscriptions() {
  const stuck = getStuckTranscribingCalls()
  if (stuck.length > 0) {
    log.info(`Found ${stuck.length} unfinished call(s), re-queuing...`)
    for (const row of stuck) {
      enqueueTranscription(row.id, row.audioFile)
    }
  }
}

/**
 * Runs the end-to-end audio preparation, ASR transcription, and LLM post-processing pipeline.
 */
async function processFullTask(task, startedAt) {
  const { callId, audioFileName, language } = task
  const fullAudioPath = path.join(config.recordsDir, audioFileName)
  const cleanedAudioPath = path.join(config.recordsDir, `clean_${audioFileName}`)
  const langUpper = (language || config.primaryLanguage).toUpperCase()
  const primaryUpper = config.primaryLanguage.toUpperCase()

  const updateStage = (stage) => {
    setWhisperJob({ callId, audioFileName, startedAt, queueLength: queue.length, stage })
  }

  updateStage({ key: 'stage.preparing' })
  const audioRes = await prepareAudioFile(fullAudioPath, cleanedAudioPath)
  const finalDuration = audioRes.durationSec || getWavDurationSec(fullAudioPath)

  if (audioRes.status === 'invalid') {
    discardEmptyCall(callId, fullAudioPath, cleanedAudioPath, 'empty or corrupted audio file')
    return
  }

  updateStage({ key: 'stage.transcribing', params: { lang: langUpper } })
  const rawText = await transcribeAudio(fullAudioPath, language)
  whisperServerOk = true

  const cleanedRaw = String(rawText || '').trim()
  const hasSpeechContent = /[\p{L}\p{N}]/u.test(cleanedRaw)

  if (!cleanedRaw || !hasSpeechContent) {
    discardEmptyCall(callId, fullAudioPath, cleanedAudioPath, 'no speech detected (silence or noise)')
    return
  }

  const stage = language === config.primaryLanguage ? { key: 'stage.spellcheck' } : { key: 'stage.translating', params: { from: langUpper, to: primaryUpper } }
  updateStage(stage)

  const finalText = await correctTranscript(cleanedRaw, callId, language)

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1)
  updateTranscript(callId, finalText, 'new', finalDuration)
  log.info(`Call #${callId} [${langUpper}] completed in ${elapsedSec}s (${finalText.length} chars)`)
  notifyTranscriptReady(callId)
}

/**
 * Pulls the next pending transcription task and executes it sequentially.
 */
async function processNext() {
  if (isProcessing || queue.length === 0) return
  isProcessing = true

  const task = queue.shift()
  const startedAt = Date.now()
  setWhisperJob({
    callId: task.callId,
    audioFileName: task.audioFileName,
    startedAt,
    queueLength: queue.length,
    stage: { key: 'stage.preparing' },
  })

  try {
    await processFullTask(task, startedAt)
  } catch (err) {
    log.error(`Failed to process call #${task.callId}: ${err.message}`)
    if (err.cause || err.name === 'TimeoutError' || err.message.includes('fetch failed')) {
      whisperServerOk = false
    }
    const fullAudioPath = path.join(config.recordsDir, task.audioFileName)
    const fallbackDuration = getWavDurationSec(fullAudioPath)
    updateTranscript(task.callId, `[Transcription error: ${err.message}]`, 'error', fallbackDuration)
    notifyTranscriptReady(task.callId)
  } finally {
    setWhisperJob(null)
    isProcessing = false
    processNext()
  }
}
