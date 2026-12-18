// calls/repository.js
import { DatabaseSync } from 'node:sqlite'
import { config } from '../core/config.js'

export const db = new DatabaseSync(config.dbPath)

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;

  CREATE TABLE IF NOT EXISTS calls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    callDate TEXT NOT NULL,
    callTime TEXT NOT NULL,
    createdTs INTEGER NOT NULL,
    caller TEXT NOT NULL,
    audioFile TEXT NOT NULL,
    transcript TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'transcribing',
    durationSec INTEGER NOT NULL DEFAULT 0,
    emailedAt INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_calls_createdTs ON calls(createdTs);
  CREATE INDEX IF NOT EXISTS idx_calls_status ON calls(status);
  CREATE INDEX IF NOT EXISTS idx_calls_caller ON calls(caller);
`)

const existingColumns = db.prepare(`PRAGMA table_info(calls)`).all()
if (!existingColumns.some((col) => col.name === 'emailedAt')) {
  db.exec(`
    ALTER TABLE calls ADD COLUMN emailedAt INTEGER NOT NULL DEFAULT 0;
    UPDATE calls SET emailedAt = 1 WHERE status != 'transcribing';
  `)
}

db.exec(`CREATE INDEX IF NOT EXISTS idx_calls_emailedAt ON calls(emailedAt);`)

const ALLOWED_SORT_COLUMNS = {
  id: 'id',
  callDate: 'createdTs',
  callTime: 'callTime',
  caller: 'caller',
  durationSec: 'durationSec',
  status: 'status',
}

export function createCall({ callDate, callTime, createdTs, caller, audioFile, status = 'transcribing', durationSec = 0 }) {
  const stmt = db.prepare(`
    INSERT INTO calls (callDate, callTime, createdTs, caller, audioFile, transcript, status, durationSec, emailedAt)
    VALUES (?, ?, ?, ?, ?, '', ?, ?, 0)
  `)
  const info = stmt.run(callDate, callTime, createdTs, caller, audioFile, status, durationSec)
  return Number(info.lastInsertRowid)
}

export function getCallById(id) {
  return db.prepare(`SELECT * FROM calls WHERE id = ?`).get(id)
}

export function appendTranscriptChunk(id, chunkText) {
  if (!chunkText) return
  const row = db.prepare(`SELECT transcript FROM calls WHERE id = ?`).get(id)
  const prev = (row?.transcript || '').trim()
  const next = prev ? `${prev} ${chunkText.trim()}` : chunkText.trim()
  db.prepare(`UPDATE calls SET transcript = ? WHERE id = ?`).run(next, id)
}

export function updateCallDuration(id, durationSec) {
  db.prepare(`UPDATE calls SET durationSec = ? WHERE id = ?`).run(Math.max(0, Math.round(durationSec)), id)
}

export function updateTranscript(id, transcript, status = 'new', durationSec = null) {
  if (durationSec !== null && durationSec !== undefined) {
    db.prepare(
      `
      UPDATE calls SET transcript = ?, status = ?, durationSec = ? WHERE id = ?
    `,
    ).run(transcript, status, Math.max(0, Math.round(durationSec)), id)
  } else {
    db.prepare(
      `
      UPDATE calls SET transcript = ?, status = ? WHERE id = ?
    `,
    ).run(transcript, status, id)
  }
}

export function getStuckTranscribingCalls() {
  return db
    .prepare(
      `
    SELECT id, audioFile, durationSec FROM calls WHERE status = 'transcribing' ORDER BY id ASC
  `,
    )
    .all()
}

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

export function markCallsAsEmailed(ids) {
  const validIds = Array.isArray(ids) ? ids.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0) : []
  if (validIds.length === 0) return

  const nowTs = Math.floor(Date.now() / 1000)
  const placeholders = validIds.map(() => '?').join(', ')
  db.prepare(`UPDATE calls SET emailedAt = ? WHERE id IN (${placeholders})`).run(nowTs, ...validIds)
}

export function toggleCallStatus(id) {
  const row = db.prepare(`SELECT status FROM calls WHERE id = ?`).get(id)
  if (!row) return null
  const nextStatus = row.status === 'done' ? 'new' : 'done'
  db.prepare(`UPDATE calls SET status = ? WHERE id = ?`).run(nextStatus, id)
  return nextStatus
}

export function deleteCallById(id) {
  const row = db.prepare(`SELECT audioFile FROM calls WHERE id = ?`).get(id)
  if (!row) return null
  db.prepare(`DELETE FROM calls WHERE id = ?`).run(id)
  return row.audioFile
}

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
