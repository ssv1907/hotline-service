/**
 * @file server.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Application entry point for the Hotline service.
 * Initializes pending transcription recovery, starts the SIP/FreeSWITCH call engine,
 * schedules daily email digests, and launches the HTTPS/HTTP web interface
 * with an optional port-80 redirect server.
 */

import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import express from 'express'
import { Eta } from 'eta'
import { config } from './core/config.js'
import { createLogger } from './core/logger.js'
import { sseRouter } from './core/events.js'
import { healthRouter } from './core/health.js'
import { createCallsRouter } from './calls/routes.js'
import { startSipEngine } from './sip/engine.js'
import { recoverPendingTranscriptions } from './transcription/queue.js'
import { startMailScheduler } from './notifications/mailer.js'

const log = createLogger('Web')

/**
 * Starts an HTTP server on port 80 that permanently redirects all requests to HTTPS.
 */
function startHttpRedirectServer() {
  const redirectServer = http.createServer((req, res) => {
    const hostHeader = String(req.headers.host || '')
      .split(':')
      .at(0)
    const targetHost = hostHeader || new URL(config.appBaseUrl).hostname
    res.writeHead(301, { Location: `https://${targetHost}${req.url || '/'}` })
    res.end()
  })

  redirectServer.on('error', (err) => {
    log.warn(`Failed to start HTTP redirect on port 80: ${err.message}`)
  })

  redirectServer.listen(80, '0.0.0.0', () => {
    log.info('HTTP (80) -> HTTPS (443) redirect active')
  })
}

/**
 * Initializes the Express application, registers routes, and starts the HTTPS/HTTP server.
 */
function startWebServer() {
  const app = express()
  const eta = new Eta({
    views: config.viewsDir,
    defaultExtension: '.html',
  })

  app.use(express.urlencoded({ extended: true }))
  app.use(express.json())
  app.use(express.static(config.publicDir))

  app.use('/api', sseRouter)
  app.use('/api', healthRouter)
  app.use('/', createCallsRouter(eta))

  const hasCert = fs.existsSync(config.ssl.certPath) && fs.existsSync(config.ssl.keyPath)

  if (hasCert) {
    const sslOptions = {
      cert: fs.readFileSync(config.ssl.certPath),
      key: fs.readFileSync(config.ssl.keyPath),
    }

    https.createServer(sslOptions, app).listen(config.webPort, '0.0.0.0', () => {
      log.info(`HTTPS interface available at ${config.appBaseUrl} (port ${config.webPort})`)
    })

    if (config.webPort === 443) {
      startHttpRedirectServer()
    }
  } else {
    log.warn(`SSL files not found (${config.ssl.certPath}), starting over HTTP`)
    app.listen(config.webPort, '0.0.0.0', () => {
      log.info(`HTTP interface available at ${config.appBaseUrl}`)
    })
  }
}

log.info('Starting hotline service...')
recoverPendingTranscriptions()
startSipEngine()
startMailScheduler()
startWebServer()
