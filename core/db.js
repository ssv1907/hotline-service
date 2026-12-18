/**
 * @file core/db.js
 * @copyright 2026 Sergey Sergeev
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Initializes the SQLite database connection (`node:sqlite`), applies WAL performance
 * pragmas, creates the `calls` schema with indexes, and runs safe column migrations.
 */

import { DatabaseSync } from 'node:sqlite'
import { config } from './config.js'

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
