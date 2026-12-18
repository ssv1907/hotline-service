/**
 * @file sip/engine.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * SIP signaling and FreeSWITCH media engine powered by `drachtio-srf` and `drachtio-fsmrf`.
 * Handles incoming `INVITE` and health-check `OPTIONS` requests, runs the IVR flow,
 * records 16 kHz mono WAV audio with a configurable duration cap, and queues transcription.
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import Srf from 'drachtio-srf'
import Mrf from 'drachtio-fsmrf'
import { config } from '../core/config.js'
import { createLogger } from '../core/logger.js'
import { systemState } from '../core/health.js'
import { createCall, updateCallDuration } from '../calls/mutations.js'
import { registerActiveCall, updateActiveCallStage, unregisterActiveCall } from '../core/events.js'
import { getWavDurationSec } from '../transcription/audio.js'
import { enqueueTranscription } from '../transcription/queue.js'
import { getLocalDateParts, extractCallerNumber, extractCalledNumber } from './helpers.js'
import { runCallIvr } from './ivr.js'

const sipLog = createLogger('SIP')
const mediaLog = createLogger('Media')

if (!fs.existsSync(config.recordsDir)) {
  fs.mkdirSync(config.recordsDir, { recursive: true })
}

/**
 * Connects to Drachtio and FreeSWITCH and registers SIP request handlers.
 */
export function startSipEngine() {
  const srf = new Srf()
  const mrf = new Mrf(srf)
  let mediaServer = null

  srf.connect(config.drachtio)

  srf.on('connect', async (err, hp) => {
    if (err) {
      systemState.drachtioConnected = false
      sipLog.error(`Failed to connect to drachtio: ${err.message}`)
      return
    }
    systemState.drachtioConnected = true
    sipLog.info(`Connected to drachtio-server (${hp})`)

    try {
      mediaServer = await mrf.connect(config.freeswitch)
      systemState.freeswitchConnected = true
      mediaLog.info(`Connected to FreeSWITCH (${config.freeswitch.address}:${config.freeswitch.port})`)
    } catch (fsErr) {
      systemState.freeswitchConnected = false
      mediaLog.error(`Failed to connect to FreeSWITCH: ${fsErr.message}`)
    }
  })

  srf.on('error', (err) => {
    systemState.drachtioConnected = false
    systemState.freeswitchConnected = false
    sipLog.error(`SIP error: ${err.message}`)
  })

  srf.options((_req, res) => {
    if (mediaServer && systemState.freeswitchConnected) {
      return res.send(200, { headers: { Allow: 'INVITE, ACK, BYE, CANCEL, OPTIONS' } })
    }
    return res.send(503)
  })

  srf.invite(async (req, res) => {
    const caller = extractCallerNumber(req)
    const calledNumber = extractCalledNumber(req)
    const callUid = crypto.randomUUID()
    sipLog.info(`Incoming call from ${caller} to ${calledNumber}`)

    if (!mediaServer) {
      sipLog.error('Rejecting call (503): FreeSWITCH is not connected')
      return res.send(503)
    }

    let endpoint = null
    let dialog = null
    let isCleanedUp = false
    let callId = null
    let audioFileName = null
    let fullRecordPath = null
    let recordStartedAt = null
    let maxRecordTimer = null
    let selectedLanguage = config.primaryLanguage

    const finalizeCall = () => {
      if (isCleanedUp) return
      isCleanedUp = true

      if (maxRecordTimer) {
        clearTimeout(maxRecordTimer)
        maxRecordTimer = null
      }

      if (dialog) dialog.destroy().catch(() => {})
      if (endpoint) endpoint.destroy().catch(() => {})

      if (callId && audioFileName) {
        const wallDurationSec = recordStartedAt ? Math.max(1, Math.round((Date.now() - recordStartedAt) / 1000)) : 0
        const wavDurationSec = fullRecordPath ? getWavDurationSec(fullRecordPath) : 0
        const totalDurationSec = wavDurationSec > 0 ? wavDurationSec : wallDurationSec

        updateCallDuration(callId, totalDurationSec)
        enqueueTranscription(callId, audioFileName, selectedLanguage)
      }

      unregisterActiveCall(callUid, Boolean(callId))
    }

    try {
      const { endpoint: ep, dialog: dlg } = await mediaServer.connectCaller(req, res)
      endpoint = ep
      dialog = dlg

      const initialStage = calledNumber === config.multilingualNumber ? { key: 'stage.langSelect', params: { number: config.multilingualNumber } } : { key: 'stage.greeting', params: { lang: config.primaryLanguage.toUpperCase() } }
      registerActiveCall(callUid, caller, initialStage)

      dialog.on('destroy', () => {
        sipLog.info(`Caller ${caller} hung up`)
        finalizeCall()
      })

      const resolvedLang = await runCallIvr(endpoint, callUid, caller, calledNumber, () => isCleanedUp)
      if (isCleanedUp || !resolvedLang) return
      selectedLanguage = resolvedLang

      const dt = getLocalDateParts()
      const safeCaller = caller.replace(/[^a-zA-Z0-9+_-]/g, '')
      const shortId = callUid.slice(0, 6)
      audioFileName = `call_${dt.stamp}_${safeCaller}_${selectedLanguage}_${shortId}.wav`
      fullRecordPath = path.join(config.recordsDir, audioFileName)

      callId = createCall({
        callDate: dt.callDate,
        callTime: dt.callTime,
        createdTs: dt.createdTs,
        caller,
        audioFile: audioFileName,
        status: 'transcribing',
        durationSec: 0,
      })

      const maxSec = Math.max(10, Number(config.maxRecordSeconds) || 600)
      const langBadge = selectedLanguage.toUpperCase()
      updateActiveCallStage(callUid, { key: 'stage.recording', params: { lang: langBadge } })
      recordStartedAt = Date.now()
      mediaLog.info(`Recording call #${callId} [${langBadge}] -> ${audioFileName} (limit: ${maxSec}s)`)

      maxRecordTimer = setTimeout(
        () => {
          mediaLog.info(`Max duration (${maxSec}s) reached for call #${callId}, terminating call`)
          if (endpoint) endpoint.execute('break').catch(() => {})
          finalizeCall()
        },
        (maxSec + 3) * 1000,
      )

      await endpoint.execute('set', 'RECORD_STEREO=false')
      await endpoint.execute('set', 'record_sample_rate=16000')
      await endpoint.execute('record', `${fullRecordPath} ${maxSec}`)

      mediaLog.info(`Recording finished for call #${callId}`)
      finalizeCall()
    } catch (err) {
      if (!isCleanedUp) {
        sipLog.error(`Call error (${caller}): ${err.message}`)
      }
      finalizeCall()
    }
  })
}
