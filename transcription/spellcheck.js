/**
 * @file transcription/spellcheck.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * LLM-powered transcript spellchecker and translator via an OpenAI-compatible `/v1/chat/completions` API.
 * Corrects ASR typos for calls in the primary system language (`PRIMARY_LANGUAGE`), translates
 * foreign-language calls into the primary language with artifact retries, and tracks LLM health.
 */

import http from 'node:http'
import https from 'node:https'
import { config, LANGUAGES, getLanguageConfig } from '../core/config.js'
import { createLogger } from '../core/logger.js'

const log = createLogger('LLM')

let activeSpellcheckCallId = null
let lastServerOk = false

/**
 * Calculates a dynamic HTTP timeout (180s–900s) scaled to the transcript length.
 */
function calculateLlmTimeoutMs(rawText) {
  const textLen = String(rawText || '').length
  const dynamicMs = 120000 + textLen * 300
  return Math.min(900000, Math.max(180000, dynamicMs))
}

/**
 * Detects leftover foreign script artifacts or mixed-alphabet words in translated output.
 */
function hasForeignArtifacts(text, targetLangCode) {
  const str = String(text || '')
  if (/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u0900-\u097f]/.test(str)) {
    return true
  }
  if (targetLangCode === 'en' && /[а-яё]/i.test(str)) {
    return true
  }
  if (/[а-яё][a-z]+|[a-z]+[а-яё]/i.test(str)) {
    return true
  }
  return false
}

/**
 * Strips model special tokens, replacement characters, and accidental echoed source text.
 */
function sanitizeLlmOutput(rawOutput, originalInput) {
  let text = String(rawOutput || '')
    .replace(/<\|im_end\|>/g, '')
    .replace(/<\|endoftext\|>/g, '')
    .replace(/<end_of_turn>/g, '')
    .replace(/\[end of text\]/gi, '')
    .replace(/\uFFFD/g, '')
    .trim()

  const orig = String(originalInput || '').trim()
  if (orig && text.endsWith(orig)) {
    text = text.slice(0, -orig.length).trim()
  }

  return text
}

/**
 * Sends a JSON POST request via native `node:http`/`node:https` without Undici's 5-minute header timeout.
 */
function postJsonRequest(urlStr, payloadObj, timeoutMs) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr)
    const client = url.protocol === 'https:' ? https : http
    const bodyBuffer = Buffer.from(JSON.stringify(payloadObj), 'utf8')

    const req = client.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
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
 * Probes the LLM `/health` endpoint and updates cached availability state.
 */
export async function refreshSpellcheckHealth() {
  if (!config.llm.enabled) {
    lastServerOk = true
    return
  }
  try {
    const res = await fetch(`${config.llm.url}/health`, {
      signal: AbortSignal.timeout(2000),
    })
    lastServerOk = res.ok
  } catch (err) {
    log.warn(`Health check failed for ${config.llm.url}/health: ${err.message}`)
    lastServerOk = false
  }
}

/**
 * Returns the current LLM spellcheck/translation worker status with reusable i18n keys.
 */
export function getSpellcheckStatus() {
  if (!config.llm.enabled) {
    return { ok: true, disabled: true, key: 'status.disabled', text: 'Disabled' }
  }

  if (!lastServerOk) {
    return { ok: false, disabled: false, key: 'status.disconnected', text: 'Disconnected' }
  }

  if (activeSpellcheckCallId) {
    return {
      ok: true,
      disabled: false,
      key: 'status.working',
      params: { id: activeSpellcheckCallId },
      text: `Working #${activeSpellcheckCallId}`,
    }
  }

  return { ok: true, disabled: false, key: 'status.ready', text: 'Ready' }
}

/**
 * Sends a chat completion request to the configured OpenAI-compatible LLM server.
 */
async function requestLlmCompletion(messages, maxTokens, timeoutMs, originalInput = '', temperature = 0.15) {
  const res = await postJsonRequest(
    `${config.llm.url}/v1/chat/completions`,
    {
      messages,
      temperature,
      top_p: 0.9,
      repeat_penalty: 1.03,
      max_tokens: maxTokens,
      stop: ['<|im_end|>', '<|endoftext|>', '<end_of_turn>', '\nOriginal', '\nuser'],
    },
    timeoutMs,
  )

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from LLM server: ${res.text}`)
  }

  lastServerOk = true
  const data = JSON.parse(res.text)
  const content = data?.choices?.at(0)?.message?.content || ''
  return sanitizeLlmOutput(content, originalInput)
}

/**
 * Proofreads primary-language transcripts or translates foreign-language transcripts
 * into `config.primaryLanguage` using the configured LLM.
 */
export async function correctTranscript(rawText, callId = null, language = config.primaryLanguage) {
  const primaryLang = getLanguageConfig(config.primaryLanguage)
  const langCode = String(language || primaryLang.code).toLowerCase()
  const isForeign = langCode !== primaryLang.code
  const langLabel = LANGUAGES[langCode]?.name || langCode.toUpperCase()

  if (!rawText) {
    return rawText
  }

  if (!config.llm.enabled) {
    return isForeign ? `[Language: ${langLabel}]\n${rawText}` : rawText
  }

  activeSpellcheckCallId = callId
  const startedAt = Date.now()
  const maxTokens = Math.min(2048, Math.max(512, rawText.length * 4))
  const timeoutMs = calculateLlmTimeoutMs(rawText)

  const systemPrompt = isForeign
    ? [
        `You are a professional translator for incoming hotline calls at ${config.companyName}.`,
        `The input text is a speech-to-text transcript in ${langLabel} (${langCode}).`,
        `Translate the entire text accurately and naturally into ${primaryLang.name} (${primaryLang.code}), preserving all details and meaning.`,
        'If the transcript contains minor phonetic speech-recognition typos, restore them carefully based on context.',
        'Do not repeat the source text, do not leave untranslated words, and do not add any commentary.',
        `Return ONLY the final translation in ${primaryLang.name}.`,
      ].join(' ')
    : [
        `You are a proofreader for hotline call transcripts at ${config.companyName} in ${primaryLang.name}.`,
        'Fix only spelling errors, phonetic speech-recognition mistakes, and punctuation.',
        'Do not change the meaning, tone, or wording of the speaker.',
        'Return ONLY the corrected text without explanations or quotation marks.',
      ].join(' ')

  try {
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: rawText },
    ]

    let cleaned = await requestLlmCompletion(messages, maxTokens, timeoutMs, rawText, 0.15)

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      if (!isForeign || !hasForeignArtifacts(cleaned, primaryLang.code)) break
      log.warn(`Call #${callId ?? '?'}: untranslated artifacts detected, retrying (attempt ${attempt})...`)
      cleaned = await requestLlmCompletion(messages, maxTokens, timeoutMs, rawText, 0.25 + attempt * 0.1)
    }

    const elapsedMs = Date.now() - startedAt

    if (!cleaned) {
      log.warn(`Call #${callId ?? '?'}: empty LLM response in ${elapsedMs}ms`)
      return isForeign ? `[Language: ${langLabel}]\n${rawText}` : rawText
    }

    log.info(`Call #${callId ?? '?'} [${langCode.toUpperCase()} -> ${primaryLang.code.toUpperCase()}] completed in ${elapsedMs}ms`)

    if (isForeign) {
      return `[Translated from ${langLabel} (${langCode.toUpperCase()})]\n${cleaned}\n\nOriginal (${langCode.toUpperCase()}):\n${rawText}`
    }

    return cleaned
  } catch (err) {
    log.error(`Call #${callId ?? '?'} LLM error: ${err.message}`)
    return isForeign ? `[Language: ${langLabel}]\n${rawText}` : rawText
  } finally {
    activeSpellcheckCallId = null
  }
}
