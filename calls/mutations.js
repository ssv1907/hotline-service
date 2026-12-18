/**
 * @file calls/mutations.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Write operations for call records in SQLite.
 * Handles creating calls, appending streaming transcript chunks, updating final
 * transcripts and durations, toggling review statuses, marking digests sent, and deletion.
 */

import { db } from '../core/db.js'

/**
 * Inserts a new call record and returns its generated row ID.
 */
export function createCall({ callDate, callTime, createdTs, caller, audioFile, status = 'transcribing', durationSec = 0 }) {
  const stmt = db.prepare(`
    INSERT INTO calls (callDate, callTime, createdTs, caller, audioFile, transcript, status, durationSec, emailedAt)
    VALUES (?, ?, ?, ?, ?, '', ?, ?, 0)
  `)
  const info = stmt.run(callDate, callTime, createdTs, caller, audioFile, status, durationSec)
  return Number(info.lastInsertRowid)
}

/**
 * Appends a transcribed text segment to an existing call's transcript.
 */
export function appendTranscriptChunk(id, chunkText) {
  if (!chunkText) return
  const row = db.prepare(`SELECT transcript FROM calls WHERE id = ?`).get(id)
  const prev = (row?.transcript || '').trim()
  const next = prev ? `${prev} ${chunkText.trim()}` : chunkText.trim()
  db.prepare(`UPDATE calls SET transcript = ? WHERE id = ?`).run(next, id)
}

/**
 * Updates the recorded audio duration in seconds for a specific call.
 */
export function updateCallDuration(id, durationSec) {
  db.prepare(`UPDATE calls SET durationSec = ? WHERE id = ?`).run(Math.max(0, Math.round(durationSec)), id)
}

/**
 * Sets the final transcript, processing status, and optional duration for a call.
 */
export function updateTranscript(id, transcript, status = 'new', durationSec = null) {
  if (durationSec !== null && durationSec !== undefined) {
    db.prepare(`UPDATE calls SET transcript = ?, status = ?, durationSec = ? WHERE id = ?`).run(transcript, status, Math.max(0, Math.round(durationSec)), id)
  } else {
    db.prepare(`UPDATE calls SET transcript = ?, status = ? WHERE id = ?`).run(transcript, status, id)
  }
}

/**
 * Marks the specified call IDs as emailed with the current Unix timestamp.
 */
export function markCallsAsEmailed(ids) {
  const validIds = Array.isArray(ids) ? ids.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0) : []
  if (validIds.length === 0) return

  const nowTs = Math.floor(Date.now() / 1000)
  const placeholders = validIds.map(() => '?').join(', ')
  db.prepare(`UPDATE calls SET emailedAt = ? WHERE id IN (${placeholders})`).run(nowTs, ...validIds)
}

/**
 * Toggles a call's status between `'new'` and `'done'`, returning the updated status.
 */
export function toggleCallStatus(id) {
  const row = db.prepare(`SELECT status FROM calls WHERE id = ?`).get(id)
  if (!row) return null
  const nextStatus = row.status === 'done' ? 'new' : 'done'
  db.prepare(`UPDATE calls SET status = ? WHERE id = ?`).run(nextStatus, id)
  return nextStatus
}

/**
 * Deletes a call record by ID and returns its associated audio filename for cleanup.
 */
export function deleteCallById(id) {
  const row = db.prepare(`SELECT audioFile FROM calls WHERE id = ?`).get(id)
  if (!row) return null
  db.prepare(`DELETE FROM calls WHERE id = ?`).run(id)
  return row.audioFile
}
