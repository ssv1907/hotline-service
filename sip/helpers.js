/**
 * @file sip/helpers.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Utility helpers for SIP header parsing, local timestamp formatting,
 * and safe WAV prompt playback on FreeSWITCH media endpoints.
 */

import fs from 'node:fs'
import { config } from '../core/config.js'
import { createLogger } from '../core/logger.js'

const log = createLogger('Media')

/**
 * Formats the current local date and time into DB fields, Unix timestamp, and filename stamp.
 */
export function getLocalDateParts() {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const hh = String(now.getHours()).padStart(2, '0')
  const min = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  return {
    callDate: `${yyyy}-${mm}-${dd}`,
    callTime: `${hh}:${min}:${ss}`,
    createdTs: Math.floor(now.getTime() / 1000),
    stamp: `${yyyy}${mm}${dd}_${hh}${min}${ss}`,
  }
}

/**
 * Extracts the caller user/number from the SIP `From` header.
 */
export function extractCallerNumber(req) {
  const fromHeader = req.get('From') || ''
  const match = fromHeader.match(/sip:([^@>;]+)@/i)
  return match ? match.at(1) : 'Unknown'
}

/**
 * Extracts the dialed extension/number from the Request-URI or SIP `To` header.
 */
export function extractCalledNumber(req) {
  const uriMatch = String(req.uri || '').match(/sip:([^@>;:]+)@/i)
  if (uriMatch) return uriMatch.at(1).trim()
  const toHeader = req.get('To') || ''
  const toMatch = toHeader.match(/sip:([^@>;:]+)@/i)
  return toMatch ? toMatch.at(1).trim() : config.primaryNumber
}

/**
 * Plays a WAV file on the FreeSWITCH endpoint if the file exists on disk.
 */
export async function playAudioIfExists(endpoint, filePath, label) {
  if (filePath && fs.existsSync(filePath)) {
    await endpoint.play(filePath)
    return true
  }
  log.warn(`${label} audio file not found: ${filePath}`)
  return false
}
