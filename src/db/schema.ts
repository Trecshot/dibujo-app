import type { SQLiteDatabase } from 'expo-sqlite';

const SCHEMA_VERSION = 5;

export type BlockType = 'ladder' | 'micro';
export type SessionSource = 'timer' | 'manual';
export type WorkStatus = 'in_progress' | 'completed';

export interface Block {
  id: number;
  name: string;
  type: BlockType;
  focus: string;
  minutes: number;
  pencil: string;
  direct_entry: number;
  total_days: number;
  current_day: number;
  completed: number;
  created_at: number;
}

export interface PracticeSession {
  id: number;
  block_id: number | null;
  day_number: number | null;
  duration_seconds: number;
  source: SessionSource;
  photo_uri: string | null;
  note: string;
  completed_at: string;
}

export interface Work {
  id: number;
  title: string;
  start_date: string;
  materials: string;
  notes: string;
  status: WorkStatus;
  final_photo_uri: string | null;
  manual_total_seconds: number | null;
  completed_at: string | null;
  created_at: number;
}

export interface Phase {
  id: number;
  work_id: number;
  name: string;
  duration_seconds: number;
  started_at: number | null;
  photo_uri: string | null;
  updated_at: string | null;
  position: number;
}

export async function migrate(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current >= SCHEMA_VERSION) return;

  await db.withTransactionAsync(async () => {
    if (current < 1) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS blocks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          focus TEXT NOT NULL DEFAULT '',
          minutes INTEGER NOT NULL,
          pencil TEXT NOT NULL DEFAULT '',
          direct_entry INTEGER NOT NULL DEFAULT 0,
          total_days INTEGER NOT NULL,
          current_day INTEGER NOT NULL DEFAULT 1,
          completed INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS works (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          start_date TEXT NOT NULL,
          materials TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
          final_photo_uri TEXT NULL,
          manual_total_seconds INTEGER NULL,
          completed_at TEXT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS phases (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          duration_seconds INTEGER NOT NULL DEFAULT 0,
          started_at INTEGER,
          photo_uri TEXT,
          updated_at TEXT NULL,
          position INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS kv (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);
    }

    if (current < 2) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS practice_sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          block_id INTEGER NULL REFERENCES blocks(id) ON DELETE SET NULL,
          day_number INTEGER NULL,
          duration_seconds INTEGER NOT NULL DEFAULT 0,
          source TEXT NOT NULL CHECK (source IN ('timer', 'manual')),
          photo_uri TEXT NULL,
          note TEXT NOT NULL DEFAULT '',
          completed_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_practice_sessions_block_date
          ON practice_sessions (block_id, completed_at);
      `);

      const legacy = await db.getFirstAsync<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sessions'",
      );
      if (legacy) {
        await db.execAsync(`
          INSERT INTO practice_sessions (block_id, duration_seconds, source, photo_uri, completed_at)
          SELECT
            block_id,
            MAX(0, minutes) * 60,
            'timer',
            photo_uri,
            strftime('%Y-%m-%dT%H:%M:%fZ', created_at / 1000.0, 'unixepoch')
          FROM sessions;
          DROP TABLE sessions;
        `);
      }
    }

    if (current === 2) {
      await db.execAsync(`
        ALTER TABLE practice_sessions ADD COLUMN day_number INTEGER NULL;
        ALTER TABLE practice_sessions ADD COLUMN note TEXT NOT NULL DEFAULT '';
      `);
    }

    if (current < 3) {
      const rows = await db.getAllAsync<{ id: number; block_id: number }>(
        `SELECT id, block_id FROM practice_sessions
         WHERE block_id IS NOT NULL AND day_number IS NULL
         ORDER BY completed_at ASC, id ASC`,
      );
      const counters = new Map<number, number>();
      for (const item of rows) {
        const nextDay = (counters.get(item.block_id) ?? 0) + 1;
        counters.set(item.block_id, nextDay);
        await db.runAsync(
          'UPDATE practice_sessions SET day_number = ? WHERE id = ?',
          nextDay,
          item.id,
        );
      }
    }

    if (current >= 1 && current < 4) {
      await db.execAsync(`
        ALTER TABLE works ADD COLUMN status TEXT NOT NULL DEFAULT 'in_progress';
        ALTER TABLE works ADD COLUMN final_photo_uri TEXT NULL;
        ALTER TABLE works ADD COLUMN completed_at TEXT NULL;
        ALTER TABLE phases ADD COLUMN updated_at TEXT NULL;
      `);
    }

    if (current >= 1 && current < 5) {
      await db.execAsync('ALTER TABLE works ADD COLUMN manual_total_seconds INTEGER NULL;');
    }

    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  });
}
