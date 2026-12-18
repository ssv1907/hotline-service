/**
 * @file core/events.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Server-Sent Events (SSE) broadcaster and in-memory registry for active SIP calls
 * and current Whisper transcription jobs. Pushes real-time state updates (`sync`,
 * `whisper_job`, `transcript_ready`) to connected web UI clients.
 */

import { Router } from 'express'

const activeCalls = new Map()
const sseClients = new Set()
let currentWhisperJob = null

/**
 * Returns a snapshot array of all currently active calls.
 */
export function getActiveCalls() {
  return Array.from(activeCalls.values())
}

/**
 * Returns metadata for the currently running Whisper transcription job, or `null`.
 */
export function getCurrentWhisperJob() {
  return currentWhisperJob
}

/**
 * Serializes and sends a JSON payload to all connected SSE clients.
 */
function broadcast(payload) {
  const data = `data: ${JSON.stringify(payload)}\n\n`
  for (const res of sseClients) {
    try {
      res.write(data)
    } catch {
      sseClients.delete(res)
    }
  }
}

/**
 * Updates the active Whisper job status and broadcasts it to all clients.
 */
export function setWhisperJob(job) {
  currentWhisperJob = job
  broadcast({
    type: 'whisper_job',
    job: currentWhisperJob,
  })
}

/**
 * Registers a newly connected SIP call and notifies all SSE subscribers.
 */
export function registerActiveCall(sessionKey, caller, stage = 'stage.connecting') {
  activeCalls.set(sessionKey, {
    id: sessionKey,
    caller,
    stage,
    startedAt: Date.now(),
  })
  broadcast({
    type: 'sync',
    calls: getActiveCalls(),
    whisperJob: currentWhisperJob,
  })
}

/**
 * Updates the current processing stage of an active call and broadcasts the new state.
 */
export function updateActiveCallStage(sessionKey, stage) {
  const item = activeCalls.get(sessionKey)
  if (!item) return
  item.stage = stage
  broadcast({
    type: 'sync',
    calls: getActiveCalls(),
    whisperJob: currentWhisperJob,
  })
}

/**
 * Removes a finished or dropped call from the active registry and notifies subscribers.
 */
export function unregisterActiveCall(sessionKey, callCompleted = false) {
  activeCalls.delete(sessionKey)
  broadcast({
    type: 'sync',
    calls: getActiveCalls(),
    whisperJob: currentWhisperJob,
    callCompleted,
  })
}

export const removeActiveCall = unregisterActiveCall

/**
 * Broadcasts a notification when a call's transcription and processing are complete.
 */
export function notifyTranscriptReady(callId) {
  broadcast({
    type: 'transcript_ready',
    callId,
  })
}

export const eventsRouter = Router()

eventsRouter.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()

  sseClients.add(res)
  res.write(
    `data: ${JSON.stringify({
      type: 'sync',
      calls: getActiveCalls(),
      whisperJob: currentWhisperJob,
    })}\n\n`,
  )

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n')
    } catch {
      clearInterval(keepAlive)
      sseClients.delete(res)
    }
  }, 25000)

  req.on('close', () => {
    clearInterval(keepAlive)
    sseClients.delete(res)
  })
})

export const sseRouter = eventsRouter
