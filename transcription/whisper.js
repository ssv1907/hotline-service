/**
 * @file transcription/whisper.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Whisper ASR HTTP client for speech-to-text transcription and server health checks.
 * Sends 16 kHz WAV audio with VAD enabled to the configured `whisper.cpp` server
 * and strips common multilingual subtitle/outro hallucinations from the output.
 */

import fs from 'node:fs'
import path from 'node:path'
import { config } from '../core/config.js'

const HALLUCINATION_PATTERNS = [
  /Редактор субтитров\s+[А-ЯЁA-Z]\.\s*[А-ЯЁа-яёA-Za-z]+/gi,
  /Корректор\s+[А-ЯЁA-Z]\.\s*[А-ЯЁа-яёA-Za-z]+/gi,
  /Субтитры\s+(создавал|делал|подготовил|сделал)\s+[А-ЯЁа-яёA-Za-z\s.]+/gi,
  /Продолжение следует\.*/gi,
  /Спасибо за просмотр\.*/gi,
  /Подписывайтесь на канал\.*/gi,
  /Thanks for watching\.*/gi,
  /Subtitles by\s+[A-Za-z\s.]+/gi,
  /Sous-titres réalisés par\s+[A-Za-zÀ-ÿ\s.]+/gi,
  /Untertitel von\s+[A-Za-zÄÖÜäöüß\s.]+/gi,
  /Subtítulos por\s+[A-Za-zÁÉÍÓÚÑáéíóúñ\s.]+/gi,
]

/**
 * Removes common Whisper outro/subtitle hallucination phrases and normalizes whitespace.
 */
function stripHallucinations(rawText) {
  let text = String(rawText || '')
  for (const pattern of HALLUCINATION_PATTERNS) {
    text = text.replace(pattern, '')
  }
  text = text.replace(/\s{2,}/g, ' ').trim()
  if (!/[\p{L}\p{N}]/u.test(text)) {
    return ''
  }
  return text
}

/**
 * Checks whether the Whisper ASR server `/health` endpoint responds with HTTP 2xx.
 */
export async function checkWhisperServerHealth() {
  try {
    const res = await fetch(`${config.whisper.url}/health`, {
      signal: AbortSignal.timeout(2000),
    })
    return res.ok
  } catch {
    return false
  }
}

/**
 * Transcribes a WAV file using the configured Whisper inference endpoint and target language.
 */
export async function transcribeAudio(fullAudioPath, language = config.whisper.language) {
  const fileBuffer = await fs.promises.readFile(fullAudioPath)
  const fileBlob = new Blob([fileBuffer], { type: 'audio/wav' })
  const targetLang = String(language || config.whisper.language || config.primaryLanguage).toLowerCase()

  const formData = new FormData()
  formData.append('file', fileBlob, path.basename(fullAudioPath))
  formData.append('temperature', '0.0')
  formData.append('temperature_inc', '0.0')
  formData.append('response_format', 'json')
  formData.append('language', targetLang)
  formData.append('vad', 'true')
  formData.append('vad_threshold', '0.5')

  const res = await fetch(`${config.whisper.url}/inference`, {
    method: 'POST',
    body: formData,
    signal: AbortSignal.timeout(1200000),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`HTTP ${res.status} from whisper-server: ${errText.slice(0, 200)}`)
  }

  const data = await res.json()
  return stripHallucinations(data.text || '')
}
