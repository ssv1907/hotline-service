/**
 * @file public/js/i18n.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Client-side translation helper backed by the JSON dictionary embedded in `#i18n-data`.
 * Provides `t(key, params)` interpolation and `formatStage(stage)` for live SSE status badges.
 */

function loadClientDictionary() {
  if (typeof document === 'undefined') return {}
  const el = document.getElementById('i18n-data')
  if (!el) return {}
  try {
    return JSON.parse(el.textContent || '{}')
  } catch {
    return {}
  }
}

const dictionary = loadClientDictionary()

/**
 * Resolves a translation key from the active client dictionary and interpolates `{param}` tokens.
 */
export function t(key, params = {}) {
  const template = Object.prototype.hasOwnProperty.call(dictionary, key) ? dictionary[key] : key
  return String(template).replace(/\{(\w+)\}/g, (_match, name) => (Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : `{${name}}`))
}

/**
 * Formats either a structured `{ key, params }` stage object or a plain i18n key string.
 */
export function formatStage(stage) {
  if (!stage) return ''
  if (typeof stage === 'object' && stage.key) {
    return t(stage.key, stage.params || {})
  }
  return t(String(stage))
}
