/**
 * @file core/health.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Health check router and background status monitor for external services.
 * Periodically polls Whisper ASR, LLM/spellcheck endpoints, and SQLite stats,
 * exposing a consolidated health snapshot at `GET /api/health` with reusable i18n keys.
 */

import path from 'node:path'
import { Router } from 'express'
import { config } from './config.js'
import { getStats } from '../calls/queries.js'
import { getWhisperStatus, refreshWhisperHealth } from '../transcription/queue.js'
import { getSpellcheckStatus, refreshSpellcheckHealth } from '../transcription/spellcheck.js'

export const systemState = {
  drachtioConnected: false,
  freeswitchConnected: false,
}

const detectedModels = {
  asr: {
    name: 'Whisper large-v3-turbo',
    roleKey: 'model.asrRole',
    role: 'Speech recognition (9 languages)',
  },
  llm: {
    nameKey: config.llm.enabled ? 'status.loading' : 'status.disabled',
    name: config.llm.enabled ? 'Loading...' : 'Disabled',
    roleKey: 'model.llmRole',
    role: 'Translation and spellcheck',
  },
}

/**
 * Formats a raw model filename or identifier into a clean human-readable label.
 */
function formatModelLabel(rawId) {
  const base = path.basename(String(rawId || ''))
  if (!base) return ''

  return base
    .replace(/\.gguf$/i, '')
    .replace(/\.bin$/i, '')
    .replace(/-0000\d-of-0000\d$/i, '')
    .replace(/[-_](q\d+_[a-z0-9_]+|f16|f32|bf16)$/i, '')
    .split('-')
    .map((part) => {
      if (/^(it|gguf|asr|llm)$/i.test(part)) return part.toUpperCase()
      if (/^\d+[bm]$/i.test(part)) return part.toUpperCase()
      return part.charAt(0).toUpperCase() + part.slice(1)
    })
    .join('-')
}

/**
 * Queries ASR and LLM `/v1/models` endpoints to detect the currently loaded model names.
 */
async function detectLoadedModels() {
  try {
    const res = await fetch(`${config.whisper.url}/v1/models`, {
      signal: AbortSignal.timeout(1500),
    })
    if (res.ok) {
      const data = await res.json()
      const rawId = data?.data?.at(0)?.id || data?.models?.at(0)?.name || ''
      const formatted = formatModelLabel(rawId)
      if (formatted) {
        detectedModels.asr.name = formatted
      }
    }
  } catch {}

  if (!config.llm.enabled) {
    detectedModels.llm.nameKey = 'status.disabled'
    detectedModels.llm.name = 'Disabled'
    return
  }

  try {
    const res = await fetch(`${config.llm.url}/v1/models`, {
      signal: AbortSignal.timeout(1500),
    })
    if (res.ok) {
      const data = await res.json()
      const rawId = data?.data?.at(0)?.id || data?.models?.at(0)?.name || ''
      const formatted = formatModelLabel(rawId)
      if (formatted) {
        detectedModels.llm.name = formatted
        delete detectedModels.llm.nameKey
      }
    }
  } catch {}
}

/**
 * Refreshes health states across Whisper, LLM spellcheck, and loaded model metadata.
 */
export async function updateExternalServicesHealth() {
  await Promise.all([refreshWhisperHealth(), refreshSpellcheckHealth(), detectLoadedModels()])
}

setInterval(updateExternalServicesHealth, 10000)
updateExternalServicesHealth()

/**
 * Builds the current health and statistics snapshot for the web dashboard and API.
 */
export function getHealthSnapshot() {
  let dbOk = true
  let stats = { total: 0, today: 0 }

  try {
    stats = getStats()
  } catch {
    dbOk = false
  }

  return {
    sip: {
      ok: systemState.drachtioConnected,
      key: systemState.drachtioConnected ? 'status.connected' : 'status.disconnected',
      text: systemState.drachtioConnected ? 'Connected' : 'Disconnected',
    },
    media: {
      ok: systemState.freeswitchConnected,
      key: systemState.freeswitchConnected ? 'status.ready' : 'status.disabled',
      text: systemState.freeswitchConnected ? 'Ready' : 'Disconnected',
    },
    whisper: getWhisperStatus(),
    spellcheck: getSpellcheckStatus(),
    models: detectedModels,
    db: {
      ok: dbOk,
      key: dbOk ? 'status.ok' : 'status.error',
      text: dbOk ? 'OK' : 'Error',
    },
    stats,
  }
}

export const healthRouter = Router()

healthRouter.get('/health', async (_req, res) => {
  await updateExternalServicesHealth()
  res.json(getHealthSnapshot())
})
