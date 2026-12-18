/**
 * @file core/i18n.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Lightweight localization loader combining the reference English (`en`) dictionary
 * with per-language overrides from `core/locales/`. Resolves active UI language from
 * query string (`?lang=`), cookie (`uiLang`), or `config.primaryLanguage`.
 */

import { config } from './config.js'
import en from './locales/en.js'
import ru from './locales/ru.js'

const DICTIONARIES = { en, ru }

export const SUPPORTED_UI_LANGUAGES = [
  { code: 'en', label: 'EN' },
  { code: 'ru', label: 'RU' },
]

/**
 * Normalizes a requested UI language code against `DICTIONARIES`, falling back to `en`.
 */
export function resolveUiLanguage(rawLang) {
  const normalized = String(rawLang || '')
    .trim()
    .toLowerCase()
    .split('-')
    .at(0)
  return Object.prototype.hasOwnProperty.call(DICTIONARIES, normalized) ? normalized : 'en'
}

/**
 * Creates a bound `t(key, params)` function for the given UI language with English fallback.
 */
export function createTranslator(lang = 'en') {
  const safeLang = resolveUiLanguage(lang)
  const dict = DICTIONARIES[safeLang]

  return function t(key, params = {}) {
    const template = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : Object.prototype.hasOwnProperty.call(en, key) ? en[key] : key

    return String(template).replace(/\{(\w+)\}/g, (_match, name) => (Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : `{${name}}`))
  }
}

/**
 * Returns the merged dictionary object (`en` base overridden by `lang`) for client injection.
 */
export function getClientDictionary(lang = 'en') {
  const safeLang = resolveUiLanguage(lang)
  return { ...en, ...DICTIONARIES[safeLang] }
}

/**
 * Resolves the active UI language from query (`?lang=`), cookie (`uiLang`), or `PRIMARY_LANGUAGE`.
 */
export function getTranslator(req) {
  const queryLang = typeof req?.query?.lang === 'string' ? req.query.lang : ''
  const cookieHeader = req?.headers?.cookie || ''
  const cookieMatch = cookieHeader.match(/(?:^|;\s*)uiLang=([a-zA-Z-]+)/)
  const cookieLang = cookieMatch ? cookieMatch.at(1) : ''

  const lang = resolveUiLanguage(queryLang || cookieLang || config.primaryLanguage || 'en')
  return {
    lang,
    t: createTranslator(lang),
    clientDict: getClientDictionary(lang),
    supportedLangs: SUPPORTED_UI_LANGUAGES,
  }
}

export const t = createTranslator(config.primaryLanguage)
