/**
 * @file calls/handlers.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Request handlers for the Calls web interface and REST actions.
 * Encapsulates dashboard rendering, audio playback/copy views, print reports,
 * secure file downloads, status toggling, record deletion, test mail, and Excel exports.
 */

import fs from 'node:fs'
import path from 'node:path'
import { config } from '../core/config.js'
import { createLogger } from '../core/logger.js'
import { getTranslator } from '../core/i18n.js'
import { getHealthSnapshot } from '../core/health.js'
import { getActiveCalls, getCurrentWhisperJob } from '../core/events.js'
import { exportCallsToExcel, formatDurationMMSS, getStatusLabel } from '../core/export.js'
import { getCallsPaginated, getCallById, getCallsByDateRange } from './queries.js'
import { toggleCallStatus, deleteCallById } from './mutations.js'
import { sendTestCallsEmailToday } from '../notifications/mailer.js'

const log = createLogger('Calls')

/**
 * Computes default inclusive date-range filters (`yesterday` to `today`) in `YYYY-MM-DD`.
 */
function getDefaultDates() {
  const formatYmd = (date) => {
    const yyyy = date.getFullYear()
    const mm = String(date.getMonth() + 1).padStart(2, '0')
    const dd = String(date.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
  }

  const toDate = new Date()
  const fromDate = new Date(toDate)
  fromDate.setDate(toDate.getDate() - 1)

  return {
    from: formatYmd(fromDate),
    to: formatYmd(toDate),
  }
}

/**
 * Extracts and validates the page-size limit from query parameters or the `tableLimit` cookie.
 */
function parseLimitFromRequest(req) {
  const queryLimit = parseInt(req.query.limit, 10)
  if (Number.isFinite(queryLimit) && queryLimit >= 3 && queryLimit <= 100) {
    return queryLimit
  }

  const cookieHeader = req.headers.cookie || ''
  const match = cookieHeader.match(/(?:^|;\s*)tableLimit=(\d+)/)
  if (match) {
    const cookieLimit = parseInt(match.at(1), 10)
    if (Number.isFinite(cookieLimit) && cookieLimit >= 3 && cookieLimit <= 100) {
      return cookieLimit
    }
  }

  return 10
}

/**
 * Creates bound route handler functions using the provided Eta template engine.
 */
export function createCallsHandlers(eta) {
  return {
    renderIndex(req, res) {
      const { lang, t, clientDict, supportedLangs } = getTranslator(req)
      const search = typeof req.query.search === 'string' ? req.query.search : ''
      const status = typeof req.query.status === 'string' ? req.query.status : ''
      const sort = typeof req.query.sort === 'string' ? req.query.sort : 'id'
      const order = typeof req.query.order === 'string' ? req.query.order : 'desc'
      const page = parseInt(req.query.page || '1', 10) || 1
      const pageSize = parseLimitFromRequest(req)

      const result = getCallsPaginated({ search, status, sort, order, page, pageSize })

      const html = eta.render('index', {
        lang,
        t,
        clientDict,
        supportedLangs,
        companyName: config.companyName,
        appVersion: config.version,
        title: t('app.title'),
        health: getHealthSnapshot(),
        activeCalls: getActiveCalls(),
        whisperJob: getCurrentWhisperJob(),
        rows: result.rows,
        query: { search, status, sort, order, limit: pageSize },
        defaultDates: getDefaultDates(),
        pagination: {
          page: result.page,
          totalPages: result.totalPages,
          totalItems: result.totalItems,
          pageSize,
        },
      })

      res.send(html)
    },

    renderPlay(req, res) {
      const { lang, t, clientDict } = getTranslator(req)
      const id = parseInt(req.params.id, 10)
      const call = id > 0 ? getCallById(id) : null
      if (!call || !call.audioFile) {
        return res.status(404).send(t('error.notFound'))
      }

      res.send(eta.render('pages/play', { lang, t, clientDict, call }))
    },

    renderCopy(req, res) {
      const { lang, t, clientDict } = getTranslator(req)
      const id = parseInt(req.params.id, 10)
      const call = id > 0 ? getCallById(id) : null
      if (!call) {
        return res.status(404).send(t('error.notFound'))
      }

      res.send(eta.render('pages/copy', { lang, t, clientDict, call }))
    },

    renderPrint(req, res) {
      const { lang, t } = getTranslator(req)
      const dateFrom = typeof req.query.date_from === 'string' ? req.query.date_from : ''
      const dateTo = typeof req.query.date_to === 'string' ? req.query.date_to : ''
      const rows = getCallsByDateRange(dateFrom, dateTo)

      res.send(
        eta.render('pages/print', {
          lang,
          t,
          companyName: config.companyName,
          dateFrom,
          dateTo,
          rows,
          formatDurationMMSS,
          getStatusLabel,
        }),
      )
    },

    downloadAudio(req, res) {
      const { t } = getTranslator(req)
      const id = parseInt(req.params.id, 10)
      const call = id > 0 ? getCallById(id) : null
      if (!call || !call.audioFile) {
        return res.status(404).send(t('error.notFound'))
      }

      const filePath = path.join(config.recordsDir, path.basename(call.audioFile))
      if (!fs.existsSync(filePath)) {
        return res.status(404).send(t('error.fileMissing'))
      }

      res.download(filePath, path.basename(call.audioFile))
    },

    toggleStatus(req, res) {
      const id = parseInt(req.params.id, 10)
      const status = id > 0 ? toggleCallStatus(id) : null

      if (req.query.ajax === '1' || req.get('Accept')?.includes('application/json')) {
        return res.json({ ok: Boolean(status), status })
      }

      res.redirect(req.get('Referer') || '/')
    },

    deleteCall(req, res) {
      const id = parseInt(req.params.id, 10)
      if (id > 0) {
        const audioFile = deleteCallById(id)
        if (audioFile) {
          const fullPath = path.join(config.recordsDir, path.basename(audioFile))
          if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath)
          }
        }
      }
      res.redirect(req.get('Referer') || '/')
    },

    async sendTestMail(_req, res) {
      try {
        const result = await sendTestCallsEmailToday()
        res.json(result)
      } catch (err) {
        log.error(`Test mail failed: ${err.message}`)
        res.status(500).json({ ok: false, error: err.message })
      }
    },

    exportCalls(req, res) {
      const { t } = getTranslator(req)
      const dateFrom = typeof req.query.date_from === 'string' ? req.query.date_from : ''
      const dateTo = typeof req.query.date_to === 'string' ? req.query.date_to : ''
      return exportCallsToExcel(res, dateFrom, dateTo, t)
    },
  }
}
