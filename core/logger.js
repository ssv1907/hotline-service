/**
 * @file core/logger.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Lightweight zero-dependency structured logger built on top of `node:util`.
 * Supports configurable log levels (`LOG_LEVEL`), ISO timestamps, scoped tags,
 * and readable object/error formatting.
 */

import util from 'node:util'

const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
}

const currentLevel = LEVELS[String(process.env.LOG_LEVEL || 'info').toLowerCase()] ?? LEVELS.info

/**
 * Formats log arguments into a single readable string.
 */
function formatArgs(args) {
  return args
    .map((arg) => {
      if (typeof arg === 'string') return arg
      return util.inspect(arg, { colors: process.stdout.isTTY, depth: 4, breakLength: 100 })
    })
    .join(' ')
}

/**
 * Writes a timestamped log line to stdout or stderr if the level is enabled.
 */
function write(level, scope, args) {
  if (LEVELS[level] < currentLevel) return

  const ts = new Date().toISOString()
  const tag = level.toUpperCase().padEnd(5)
  const prefix = scope ? `[${ts}] ${tag} [${scope}]` : `[${ts}] ${tag}`
  const line = `${prefix} ${formatArgs(args)}`

  if (level === 'error') {
    console.error(line)
  } else if (level === 'warn') {
    console.warn(line)
  } else {
    console.log(line)
  }
}

/**
 * Creates a scoped logger instance with debug, info, warn, and error methods.
 */
export function createLogger(scope = '') {
  return {
    debug: (...args) => write('debug', scope, args),
    info: (...args) => write('info', scope, args),
    warn: (...args) => write('warn', scope, args),
    error: (...args) => write('error', scope, args),
  }
}

export const logger = createLogger()
