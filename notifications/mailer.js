/**
 * @file notifications/mailer.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * SMTP email notification sender and dual-mode scheduler.
 * Supports two independent delivery schedules controlled via `.env`:
 * 1. Periodic batch notifications (`BATCH_NOTIFY_ENABLED` / `BATCH_NOTIFY_INTERVAL_MINUTES`)
 *    sending newly transcribed calls whenever unmailed items exist.
 * 2. Scheduled morning daily digest (`DIGEST_ENABLED` / `DIGEST_TIME` / `DIGEST_SEND_EMPTY`)
 *    summarizing all calls from the previous day.
 */

import nodemailer from 'nodemailer'
import { config } from '../core/config.js'
import { createLogger } from '../core/logger.js'
import { createTranslator } from '../core/i18n.js'
import { getCallsByDateRange, getUnmailedProcessedCalls } from '../calls/queries.js'
import { markCallsAsEmailed } from '../calls/mutations.js'
import { buildDailyCallsHtml } from './mailTemplate.js'

const log = createLogger('Mailer')
const DIGEST_POLL_INTERVAL_MS = 30 * 1000

let batchTimer = null
let digestTimer = null
let isSendingBatch = false
let lastDigestSentDate = null

/**
 * Formats a `Date` instance as a local `YYYY-MM-DD` string.
 */
function formatLocalDate(dateObj) {
  const yyyy = dateObj.getFullYear()
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0')
  const dd = String(dateObj.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/**
 * Formats a `Date` instance as local `HH:MM`.
 */
function formatLocalTimeHHMM(dateObj) {
  const hh = String(dateObj.getHours()).padStart(2, '0')
  const mm = String(dateObj.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

/**
 * Returns yesterday's local date in `YYYY-MM-DD` format.
 */
function getYesterdayDateStr() {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return formatLocalDate(d)
}

/**
 * Returns today's local date in `YYYY-MM-DD` format.
 */
function getTodayDateStr() {
  return formatLocalDate(new Date())
}

/**
 * Creates a configured Nodemailer SMTP transport instance.
 */
function createSmtpTransporter() {
  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: false,
    tls: {
      rejectUnauthorized: false,
    },
  })
}

/**
 * Sends a batch email for all processed calls not yet emailed; skips silently if none exist.
 */
export async function sendPendingCallsEmail() {
  if (!config.smtp.enabled) {
    return { ok: false, reason: 'disabled' }
  }

  if (!config.smtp.to) {
    log.warn('Recipient SMTP_TO is not configured in .env')
    return { ok: false, reason: 'no_recipients' }
  }

  if (isSendingBatch) {
    return { ok: false, reason: 'busy' }
  }

  isSendingBatch = true
  try {
    const pendingCalls = getUnmailedProcessedCalls()
    if (pendingCalls.length === 0) {
      return { ok: true, skipped: true, count: 0 }
    }

    const t = createTranslator(config.primaryLanguage)
    const todayStr = getTodayDateStr()
    const transporter = createSmtpTransporter()
    const subject = t('mail.pendingSubject', { date: todayStr, count: pendingCalls.length })
    const html = buildDailyCallsHtml(todayStr, pendingCalls, t)

    const info = await transporter.sendMail({
      from: config.smtp.from,
      to: config.smtp.to,
      subject,
      html,
    })

    markCallsAsEmailed(pendingCalls.map((c) => c.id))
    log.info(`Sent pending calls batch (${pendingCalls.length} item(s)) -> ${config.smtp.to} [${info.messageId}]`)
    return { ok: true, count: pendingCalls.length, messageId: info.messageId, date: todayStr }
  } finally {
    isSendingBatch = false
  }
}

/**
 * Sends a full call summary email for the specified `YYYY-MM-DD` date.
 */
export async function sendDailyCallsEmail(targetDate = getYesterdayDateStr(), { forceSendEmpty = false } = {}) {
  if (!config.smtp.enabled) {
    log.info('Email delivery is disabled in .env (SMTP_ENABLED != true)')
    return { ok: false, reason: 'disabled' }
  }

  if (!config.smtp.to) {
    log.warn('Recipient SMTP_TO is not configured in .env')
    return { ok: false, reason: 'no_recipients' }
  }

  const calls = getCallsByDateRange(targetDate, targetDate)

  if (calls.length === 0 && !config.digest.sendEmpty && !forceSendEmpty) {
    log.info(`No calls found for ${targetDate}, skipping daily digest`)
    return { ok: true, skipped: true, count: 0 }
  }

  const t = createTranslator(config.primaryLanguage)
  const transporter = createSmtpTransporter()
  const subject = t('mail.dailySubject', { date: targetDate, count: calls.length })
  const html = buildDailyCallsHtml(targetDate, calls, t)

  const info = await transporter.sendMail({
    from: config.smtp.from,
    to: config.smtp.to,
    subject,
    html,
  })

  log.info(`Sent daily report for ${targetDate} (${calls.length} item(s)) -> ${config.smtp.to} [${info.messageId}]`)
  return { ok: true, count: calls.length, messageId: info.messageId, date: targetDate }
}

/**
 * Triggers an immediate test email digest for today even if there are zero calls.
 */
export async function sendTestCallsEmailToday() {
  const today = getTodayDateStr()
  return sendDailyCallsEmail(today, { forceSendEmpty: true })
}

/**
 * Starts the configured periodic batch notifier and/or daily morning digest scheduler.
 */
export function startMailScheduler() {
  if (batchTimer) {
    clearInterval(batchTimer)
    batchTimer = null
  }
  if (digestTimer) {
    clearInterval(digestTimer)
    digestTimer = null
  }

  if (!config.smtp.enabled) {
    log.info('Mail scheduler inactive (SMTP_ENABLED is false)')
    return
  }

  if (config.batchNotify.enabled) {
    const intervalMs = config.batchNotify.intervalMinutes * 60 * 1000
    log.info(`Batch notifier enabled (checking every ${config.batchNotify.intervalMinutes} min for new calls)`)
    batchTimer = setInterval(async () => {
      try {
        await sendPendingCallsEmail()
      } catch (err) {
        log.error(`Failed to send pending calls batch: ${err.message}`)
      }
    }, intervalMs)
  } else {
    log.info('Batch notifier disabled (BATCH_NOTIFY_ENABLED is false)')
  }

  if (config.digest.enabled) {
    log.info(`Daily morning digest enabled (scheduled at ${config.digest.time}, sendEmpty=${config.digest.sendEmpty})`)
    digestTimer = setInterval(async () => {
      const now = new Date()
      const todayStr = formatLocalDate(now)
      const currentHHMM = formatLocalTimeHHMM(now)

      if (currentHHMM !== config.digest.time || lastDigestSentDate === todayStr) {
        return
      }

      lastDigestSentDate = todayStr
      try {
        await sendDailyCallsEmail(getYesterdayDateStr())
      } catch (err) {
        log.error(`Failed to send daily morning digest: ${err.message}`)
      }
    }, DIGEST_POLL_INTERVAL_MS)
  } else {
    log.info('Daily morning digest disabled (DIGEST_ENABLED is false)')
  }
}
