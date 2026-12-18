/**
 * @file core/export.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Shared formatting helpers and facade re-exports for call report exports.
 */

export { exportCallsToExcel } from './exportExcel.js'

/**
 * Formats a duration in seconds as `MM:SS`.
 */
export function formatDurationMMSS(totalSec) {
  const sec = Math.max(0, Number(totalSec) || 0)
  const m = String(Math.floor(sec / 60)).padStart(2, '0')
  const s = String(sec % 60).padStart(2, '0')
  return `${m}:${s}`
}

/**
 * Resolves a localized human-readable label for a call processing status.
 */
export function getStatusLabel(status, t) {
  const allowed = ['new', 'done', 'transcribing', 'error']
  return allowed.includes(status) ? t(`status.${status}`) : status
}
