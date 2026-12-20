/**
 * @file transcription/whisper.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Whisper ASR HTTP client for speech-to-text transcription and server health checks.
 * Sends 16 kHz WAV audio with VAD enabled to the configured `whisper.cpp` server
 * via native `node:http`/`node:https` (avoiding Node fetch's 5-minute header timeout)
 * and strips common multilingual subtitle/outro hallucinations from the output.
 */

import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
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
 * Sends a POST request via native `node:http`/`node:https` without Undici's 5-minute header timeout.
 */
function postRawRequest(urlStr, contentType, bodyBuffer, timeoutMs) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr)
    const client = url.protocol === 'https:' ? https : http

    const req = client.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: 'POST',
        headers: {
          'Content-Type': contentType,
          'Content-Length': bodyBuffer.length,
        },
      },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () => {
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            text: Buffer.concat(chunks).toString('utf8'),
          })
        })
      },
    )

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`))
    })

    req.on('error', reject)
    req.write(bodyBuffer)
    req.end()
  })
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

  const serialized = new Response(formData)
  const contentType = serialized.headers.get('content-type')
  const bodyBuffer = Buffer.from(await serialized.arrayBuffer())

  const res = await postRawRequest(`${config.whisper.url}/inference`, contentType, bodyBuffer, 1200000)

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from whisper-server: ${res.text.slice(0, 200)}`)
  }

  const data = JSON.parse(res.text)
  return stripHallucinations(data.text || '')
}
