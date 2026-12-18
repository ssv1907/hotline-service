/**
 * @file sip/ivr.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Interactive Voice Response (IVR) flows for incoming calls.
 * Supports direct primary-language lines (bypassing language selection and translation)
 * as well as multilingual lines with DTMF language selection menus, followed by a beep tone.
 */

import fs from 'node:fs'
import { config, LANGUAGES, DTMF_LANGUAGE_MAP } from '../core/config.js'
import { createLogger } from '../core/logger.js'
import { updateActiveCallStage } from '../core/events.js'
import { playAudioIfExists } from './helpers.js'

const log = createLogger('IVR')

/**
 * Loops the multilingual menu audio until the caller presses a valid DTMF digit or hangs up.
 */
export async function promptForLanguage(endpoint, callUid, caller, isCleanedUpRef) {
  let activeDigit = null

  const onDtmf = (evt) => {
    const digit = String(evt?.dtmf || '').trim()
    if (DTMF_LANGUAGE_MAP[digit] && !activeDigit) {
      activeDigit = digit
      endpoint.execute('break').catch(() => {})
    }
  }

  endpoint.on('dtmf', onDtmf)

  try {
    while (!isCleanedUpRef() && !activeDigit) {
      updateActiveCallStage(callUid, { key: 'stage.langSelect', params: { number: config.multilingualNumber } })

      if (fs.existsSync(config.langMenuAudio)) {
        await endpoint.play(config.langMenuAudio)
      } else {
        log.warn(`Language menu audio not found: ${config.langMenuAudio}`)
        await endpoint.execute('sleep', '3000')
      }

      if (isCleanedUpRef() || activeDigit) break

      await endpoint.execute('sleep', '1500')
    }
  } finally {
    endpoint.off('dtmf', onDtmf)
  }

  if (!activeDigit) return null
  const langCode = DTMF_LANGUAGE_MAP[activeDigit]
  log.info(`Caller ${caller} selected DTMF ${activeDigit} -> ${langCode}`)
  return langCode
}

/**
 * Runs the greeting/IVR sequence and recording beep for a call, returning the resolved
 * ISO language code or `null` if the caller disconnected before recording started.
 */
export async function runCallIvr(endpoint, callUid, caller, calledNumber, isCleanedUpRef) {
  const isMultilingual = Boolean(config.multilingualNumber) && calledNumber === config.multilingualNumber

  if (isMultilingual) {
    const chosen = await promptForLanguage(endpoint, callUid, caller, isCleanedUpRef)
    if (isCleanedUpRef() || !chosen) return null

    const langMeta = LANGUAGES[chosen]
    updateActiveCallStage(callUid, { key: 'stage.greeting', params: { lang: langMeta?.name || chosen.toUpperCase() } })

    await playAudioIfExists(endpoint, langMeta?.signalFile, 'Language prompt')
    if (isCleanedUpRef()) return null

    await playAudioIfExists(endpoint, config.beepAudio, 'Beep')
    return isCleanedUpRef() ? null : chosen
  }

  updateActiveCallStage(callUid, { key: 'stage.greeting', params: { lang: config.primaryLanguage.toUpperCase() } })
  await playAudioIfExists(endpoint, config.primarySignalAudio, 'Primary signal')
  if (isCleanedUpRef()) return null

  await playAudioIfExists(endpoint, config.beepAudio, 'Beep')
  return isCleanedUpRef() ? null : config.primaryLanguage
}
