/**
 * @file calls/queries.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Read-only query helpers for call records in SQLite.
 * Provides single-row lookups, recovery/digest queues, paginated search & filtering,
 * date-range report queries, and dashboard summary counts.
 */

import { db } from '../core/db.js'

const ALLOWED_SORT_COLUMNS = {
  id: 'id',
  callDate: 'createdTs',
  callTime: 'callTime',
  caller: 'caller',
  durationSec: 'durationSec',
  status: 'status',
}

/**
 * Fetches a single call record by its numeric ID.
 */
export function getCallById(id) {
  return db.prepare(`SELECT * FROM calls WHERE id = ?`).get(id)
}

/**
 * Returns calls left in the `'transcribing'` state (e.g., after an unexpected restart).
 */
export function getStuckTranscribingCalls() {
  return db.prepare(`SELECT id, audioFile, durationSec FROM calls WHERE status = 'transcribing' ORDER BY id ASC`).all()
}

/**
 * Returns processed calls that have not yet been included in an email digest.
 */
export function getUnmailedProcessedCalls() {
  return db
    .prepare(
      `
    SELECT * FROM calls
    WHERE emailedAt = 0
      AND status IN ('new', 'done', 'error')
    ORDER BY createdTs ASC, id ASC
  `,
    )
    .all()
}

/**
 * Queries call records with full-text/ID search, status filtering, sorting, and pagination.
 */
export function getCallsPaginated({ search = '', status = '', sort = 'id', order = 'desc', page = 1, pageSize = 15 }) {
  const conditions = []
  const params = []

  if (search.trim() !== '') {
    const rawSearch = search.trim()
    const numericId = rawSearch.replace(/^#/, '')
    const pattern = `%${rawSearch}%`

    if (/^\d+$/.test(numericId)) {
      conditions.push(`(CAST(id AS TEXT) LIKE ? OR caller LIKE ? OR transcript LIKE ?)`)
      params.push(`%${numericId}%`, pattern, pattern)
    } else {
      conditions.push(`(caller LIKE ? OR transcript LIKE ?)`)
      params.push(pattern, pattern)
    }
  }

  if (status && ['new', 'done', 'transcribing', 'error'].includes(status)) {
    conditions.push(`status = ?`)
    params.push(status)
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
  const sortCol = ALLOWED_SORT_COLUMNS[sort] || 'id'
  const sortDir = order.toLowerCase() === 'asc' ? 'ASC' : 'DESC'

  const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM calls ${whereClause}`).get(...params)
  const totalItems = countRow.cnt
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const offset = (safePage - 1) * pageSize

  const rows = db
    .prepare(
      `
    SELECT * FROM calls
    ${whereClause}
    ORDER BY ${sortCol} ${sortDir}, id DESC
    LIMIT ? OFFSET ?
  `,
    )
    .all(...params, pageSize, offset)

  return { rows, totalItems, totalPages, page: safePage }
}

/**
 * Retrieves all calls within an inclusive `YYYY-MM-DD` date range for report exports.
 */
export function getCallsByDateRange(dateFrom, dateTo) {
  const conditions = []
  const params = []

  if (dateFrom) {
    conditions.push(`callDate >= ?`)
    params.push(dateFrom)
  }
  if (dateTo) {
    conditions.push(`callDate <= ?`)
    params.push(dateTo)
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
  return db
    .prepare(
      `
    SELECT * FROM calls
    ${whereClause}
    ORDER BY createdTs ASC, id ASC
  `,
    )
    .all(...params)
}

/**
 * Returns total and current-day call counts for the dashboard summary.
 */
export function getStats() {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const todayStr = `${yyyy}-${mm}-${dd}`

  const total = db.prepare(`SELECT COUNT(*) AS cnt FROM calls`).get().cnt
  const today = db.prepare(`SELECT COUNT(*) AS cnt FROM calls WHERE callDate = ?`).get(todayStr).cnt
  return { total, today }
}
