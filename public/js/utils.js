/**
 * @file public/js/utils.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Shared frontend formatting and HTML-escaping utility functions.
 */

/**
 * Formats a millisecond duration into `MM:SS`.
 */
export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const min = String(Math.floor(totalSec / 60)).padStart(2, '0')
  const sec = String(totalSec % 60).padStart(2, '0')
  return `${min}:${sec}`
}

/**
 * Escapes special HTML characters to prevent XSS when rendering dynamic strings.
 */
export function escapeHtml(str) {
  return String(str).replace(/[<>&"']/g, (ch) => {
    const map = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }
    return map[ch]
  })
}
