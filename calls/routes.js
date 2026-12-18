/**
 * @file calls/routes.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Express router mapping HTTP endpoints for call browsing, playback, transcript copying,
 * print report views, audio downloads, status updates, deletion, Excel exports, and test emails.
 */

import { Router } from 'express'
import { createCallsHandlers } from './handlers.js'

/**
 * Builds and returns the Express router for all call management endpoints.
 */
export function createCallsRouter(eta) {
  const router = Router()
  const handlers = createCallsHandlers(eta)

  router.get('/', handlers.renderIndex)
  router.get('/calls/:id/play', handlers.renderPlay)
  router.get('/calls/:id/copy', handlers.renderCopy)
  router.get('/calls/:id/download', handlers.downloadAudio)
  router.post('/calls/:id/toggle', handlers.toggleStatus)
  router.post('/calls/:id/delete', handlers.deleteCall)
  router.post('/api/mail/test', handlers.sendTestMail)
  router.get('/export', handlers.exportCalls)
  router.get('/print', handlers.renderPrint)

  return router
}
