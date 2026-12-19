/**
 * @file core/config.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Central application configuration loaded from `.env` and environment variables.
 * Defines branding (`COMPANY_NAME`), supported languages, DTMF-to-language mapping,
 * primary system language and numbers (direct primary line vs. DTMF multilingual line),
 * filesystem paths, and connection settings for Drachtio, FreeSWITCH, Whisper, LLM, and SMTP.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ROOT_DIR = path.resolve(__dirname, '..')

const envPath = path.join(ROOT_DIR, '.env')
if (fs.existsSync(envPath)) {
  process.loadEnvFile(envPath)
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'))

const webPort = parseInt(process.env.WEB_PORT || '443', 10)
const appHost = process.env.APP_HOST || '127.0.0.1'
const defaultBaseUrl = webPort === 443 ? `https://${appHost}` : `http://${appHost}:${webPort}`
const primaryLanguage = String(process.env.PRIMARY_LANGUAGE || 'en')
  .trim()
  .toLowerCase()

/**
 * Resolves a project-relative or absolute path into an absolute filesystem path.
 */
function resolveProjectPath(targetPath, fallbackRelative) {
  const raw = String(targetPath || fallbackRelative).trim()
  return path.isAbsolute(raw) ? raw : path.join(ROOT_DIR, raw)
}

export const LANGUAGES = {
  en: { code: 'en', name: 'English', nativeName: 'English', signalFile: path.join(ROOT_DIR, 'audio', 'en_signal.wav') },
  ru: { code: 'ru', name: 'Russian', nativeName: 'Русский', signalFile: path.join(ROOT_DIR, 'audio', 'ru_signal.wav') },
  zh: { code: 'zh', name: 'Chinese', nativeName: '中文', signalFile: path.join(ROOT_DIR, 'audio', 'zh_signal.wav') },
  de: { code: 'de', name: 'German', nativeName: 'Deutsch', signalFile: path.join(ROOT_DIR, 'audio', 'de_signal.wav') },
  es: { code: 'es', name: 'Spanish', nativeName: 'Español', signalFile: path.join(ROOT_DIR, 'audio', 'es_signal.wav') },
  fr: { code: 'fr', name: 'French', nativeName: 'Français', signalFile: path.join(ROOT_DIR, 'audio', 'fr_signal.wav') },
  hi: { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', signalFile: path.join(ROOT_DIR, 'audio', 'hi_signal.wav') },
  ko: { code: 'ko', name: 'Korean', nativeName: '한국어', signalFile: path.join(ROOT_DIR, 'audio', 'ko_signal.wav') },
  sq: { code: 'sq', name: 'Albanian', nativeName: 'Shqip', signalFile: path.join(ROOT_DIR, 'audio', 'sq_signal.wav') },
}

export const DTMF_LANGUAGE_MAP = {
  1: 'en',
  2: 'zh',
  3: 'de',
  4: 'es',
  5: 'fr',
  6: 'hi',
  7: 'ko',
  8: 'sq',
}

/**
 * Returns language metadata by ISO code, falling back to the primary system language.
 */
export function getLanguageConfig(langCode) {
  const normalized = String(langCode || '')
    .trim()
    .toLowerCase()
  return LANGUAGES[normalized] || LANGUAGES[primaryLanguage] || LANGUAGES.en
}

const primaryLangConfig = getLanguageConfig(primaryLanguage)

export const config = {
  version: pkg.version,
  webPort,
  appBaseUrl: (process.env.APP_BASE_URL || defaultBaseUrl).replace(/\/+$/, ''),
  companyName: String(process.env.COMPANY_NAME || 'Corporate Hotline').trim(),
  primaryLanguage: primaryLangConfig.code,
  primarySignalAudio: primaryLangConfig.signalFile,
  primaryNumber: String(process.env.PRIMARY_NUMBER || '911').trim(),
  multilingualNumber: String(process.env.MULTILINGUAL_NUMBER || '912').trim(),
  ssl: {
    certPath: resolveProjectPath(process.env.SSL_CERT_PATH, '_ssl/hotline.crt'),
    keyPath: resolveProjectPath(process.env.SSL_KEY_PATH, '_ssl/hotline.key'),
  },
  dbPath: path.join(ROOT_DIR, 'hotline.db'),
  recordsDir: path.join(ROOT_DIR, 'public', 'records'),
  beepAudio: path.join(ROOT_DIR, 'audio', 'beep.wav'),
  langMenuAudio: path.join(ROOT_DIR, 'audio', 'lang_menu.wav'),
  viewsDir: path.join(ROOT_DIR, 'views'),
  publicDir: path.join(ROOT_DIR, 'public'),

  drachtio: {
    host: process.env.DRACHTIO_HOST || '127.0.0.1',
    port: parseInt(process.env.DRACHTIO_PORT || '9021', 10),
    secret: process.env.DRACHTIO_SECRET || 'cymru',
  },

  freeswitch: {
    address: process.env.FS_ADDRESS || '127.0.0.1',
    port: parseInt(process.env.FS_PORT || '8021', 10),
    secret: process.env.FS_SECRET || 'ClueCon',
    profile: process.env.FS_PROFILE || 'external',
  },

  whisper: {
    url: (process.env.WHISPER_URL || 'http://127.0.0.1:8081').replace(/\/+$/, ''),
    language: process.env.WHISPER_LANGUAGE || primaryLangConfig.code,
  },

  llm: {
    enabled: String(process.env.LLM_ENABLED || 'false').toLowerCase() === 'true',
    url: (process.env.LLM_URL || 'http://127.0.0.1:8080').replace(/\/+$/, ''),
  },

  smtp: {
    enabled: String(process.env.SMTP_ENABLED || 'false').toLowerCase() === 'true',
    host: process.env.SMTP_HOST || '127.0.0.1',
    port: parseInt(process.env.SMTP_PORT || '25', 10),
    from: process.env.SMTP_FROM || 'hotline@localhost',
    to: process.env.SMTP_TO || '',
  },

  batchNotify: {
    enabled: String(process.env.BATCH_NOTIFY_ENABLED || 'true').toLowerCase() === 'true',
    intervalMinutes: Math.max(1, parseInt(process.env.BATCH_NOTIFY_INTERVAL_MINUTES || '15', 10) || 15),
  },

  digest: {
    enabled: String(process.env.DIGEST_ENABLED || 'false').toLowerCase() === 'true',
    time: String(process.env.DIGEST_TIME || '08:00').trim(),
    sendEmpty: String(process.env.DIGEST_SEND_EMPTY || 'false').toLowerCase() === 'true',
  },

  maxRecordSeconds: parseInt(process.env.MAX_RECORD_SECONDS || '600', 10),
}
