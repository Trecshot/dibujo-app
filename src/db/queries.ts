import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  Block,
  BlockType,
  Phase,
  PracticeSession,
  SessionSource,
  Work,
  WorkStatus,
} from './schema';

export async function kvGet(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return row?.value ?? null;
}

export async function kvSet(db: SQLiteDatabase, key: string, value: string | null): Promise<void> {
  if (value === null) {
    await db.runAsync('DELETE FROM kv WHERE key = ?', key);
    return;
  }
  await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, value);
}

// ---------- Bloques ----------
export interface NewBlock {
  name: string;
  type?: BlockType;
  focus: string;
  minutes: number;
  pencil?: string;
  directEntry: boolean;
  totalDays: number;
}

export async function createBlock(db: SQLiteDatabase, b: NewBlock): Promise<void> {
  const days = Math.max(1, Math.round(b.totalDays));
  const type: BlockType = b.type ?? (days >= 10 ? 'ladder' : 'micro');
  await db.runAsync(
    `INSERT INTO blocks (name, type, focus, minutes, pencil, direct_entry, total_days, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    b.name,
    type,
    b.focus,
    b.minutes,
    b.pencil ?? '',
    b.directEntry ? 1 : 0,
    days,
    Date.now(),
  );
}

export const listBlocks = (db: SQLiteDatabase): Promise<Block[]> =>
  db.getAllAsync<Block>('SELECT * FROM blocks ORDER BY completed ASC, created_at DESC');

export const getBlock = (db: SQLiteDatabase, id: number): Promise<Block | null> =>
  db.getFirstAsync<Block>('SELECT * FROM blocks WHERE id = ?', id);

export async function deleteBlock(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM blocks WHERE id = ?', id);
}

/** Avanza un día (llamar dentro de una transacción). */
async function advanceBlockDayInTx(db: SQLiteDatabase, id: number): Promise<void> {
  const block = await getBlock(db, id);
  if (!block || block.completed) return;
  if (block.current_day >= block.total_days) {
    await db.runAsync('UPDATE blocks SET completed = 1 WHERE id = ?', id);
  } else {
    await db.runAsync('UPDATE blocks SET current_day = current_day + 1 WHERE id = ?', id);
  }
}

/** Revierte un día del bloque (llamar dentro de una transacción). */
async function revertBlockDayInTx(db: SQLiteDatabase, id: number): Promise<void> {
  const block = await getBlock(db, id);
  if (!block) return;
  if (block.completed) {
    await db.runAsync('UPDATE blocks SET completed = 0 WHERE id = ?', id);
  } else if (block.current_day > 1) {
    await db.runAsync('UPDATE blocks SET current_day = current_day - 1 WHERE id = ?', id);
  }
}

// ---------- Sesiones de práctica ----------
export interface NewPracticeSession {
  blockId: number | null;
  durationSeconds: number;
  source: SessionSource;
  photoUri: string | null;
  note?: string;
  completedAt?: string;
}

/** Consulta si ya existe al menos una sesión para un bloque en una fecha local (AAAA-MM-DD). */
export async function hasBlockSessionOnDate(
  db: SQLiteDatabase,
  blockId: number,
  dateISO: string,
): Promise<boolean> {
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count
     FROM practice_sessions
     WHERE block_id = ? AND DATE(completed_at, 'localtime') = ?`,
    blockId,
    dateISO,
  );
  return (row?.count ?? 0) > 0;
}

/** Registra una sesión ('timer' o 'manual') y avanza el bloque en una sola transacción. */
export async function recordPracticeSession(
  db: SQLiteDatabase,
  s: NewPracticeSession,
): Promise<void> {
  const completedAt = s.completedAt ?? new Date().toISOString();
  const durationSeconds = Math.max(0, Math.round(s.durationSeconds));
  const note = (s.note ?? '').trim();

  await db.withTransactionAsync(async () => {
    let dayNumber: number | null = null;
    if (s.blockId !== null) {
      const block = await getBlock(db, s.blockId);
      if (block) dayNumber = block.current_day;
    }

    await db.runAsync(
      `INSERT INTO practice_sessions (block_id, day_number, duration_seconds, source, photo_uri, note, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      s.blockId,
      dayNumber,
      durationSeconds,
      s.source,
      s.photoUri,
      note,
      completedAt,
    );
    if (s.blockId !== null) {
      await advanceBlockDayInTx(db, s.blockId);
    }
  });
}

/** Revierte el último día del bloque y elimina su última sesión del historial en una transacción. */
export async function undoLastBlockDay(db: SQLiteDatabase, blockId: number): Promise<void> {
  await db.withTransactionAsync(async () => {
    const block = await getBlock(db, blockId);
    if (!block || (!block.completed && block.current_day <= 1)) return;

    await revertBlockDayInTx(db, blockId);
    await db.runAsync(
      `DELETE FROM practice_sessions
       WHERE id = (
         SELECT id FROM practice_sessions
         WHERE block_id = ?
         ORDER BY completed_at DESC, id DESC
         LIMIT 1
       )`,
      blockId,
    );
  });
}

/** Elimina una sesión del historial y opcionalmente revierte un día del bloque asociado. */
export async function deletePracticeSession(
  db: SQLiteDatabase,
  sessionId: number,
  revertBlock: boolean,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<{ block_id: number | null }>(
      'SELECT block_id FROM practice_sessions WHERE id = ?',
      sessionId,
    );
    await db.runAsync('DELETE FROM practice_sessions WHERE id = ?', sessionId);
    if (revertBlock && row?.block_id != null) {
      await revertBlockDayInTx(db, row.block_id);
    }
  });
}

export interface BlockHistorySummary {
  block_id: number;
  block_name: string;
  focus: string;
  total_days: number;
  completed: number;
  completed_days: number;
  total_seconds: number;
  photo_count: number;
  first_session_at: string;
  last_session_at: string;
  cover_uri: string | null;
}

/** Tarjetas padre agrupadas por bloque (sin cargar todas las fotos individuales). */
export const listBlockHistorySummaries = (db: SQLiteDatabase): Promise<BlockHistorySummary[]> =>
  db.getAllAsync<BlockHistorySummary>(
    `SELECT
       b.id AS block_id,
       b.name AS block_name,
       b.focus AS focus,
       b.total_days AS total_days,
       b.completed AS completed,
       COUNT(s.id) AS completed_days,
       COALESCE(SUM(s.duration_seconds), 0) AS total_seconds,
       SUM(CASE WHEN s.photo_uri IS NOT NULL THEN 1 ELSE 0 END) AS photo_count,
       MIN(s.completed_at) AS first_session_at,
       MAX(s.completed_at) AS last_session_at,
       (
         SELECT s2.photo_uri
         FROM practice_sessions s2
         WHERE s2.block_id = b.id AND s2.photo_uri IS NOT NULL
         ORDER BY s2.completed_at DESC, s2.id DESC
         LIMIT 1
       ) AS cover_uri
     FROM blocks b
     INNER JOIN practice_sessions s ON s.block_id = b.id
     GROUP BY b.id
     ORDER BY last_session_at DESC`,
  );

/** Detalle lazy de sesiones hijas al expandir un bloque en el acordeón. */
export const listSessionsByBlock = (
  db: SQLiteDatabase,
  blockId: number,
): Promise<PracticeSession[]> =>
  db.getAllAsync<PracticeSession>(
    `SELECT id, block_id, day_number, duration_seconds, source, photo_uri, note, completed_at
     FROM practice_sessions
     WHERE block_id = ?
     ORDER BY COALESCE(day_number, 999999) ASC, completed_at ASC, id ASC`,
    blockId,
  );

/** Sesiones libres (sin bloque asignado o de bloques eliminados). */
export const listFreeSessions = (db: SQLiteDatabase): Promise<PracticeSession[]> =>
  db.getAllAsync<PracticeSession>(
    `SELECT id, block_id, day_number, duration_seconds, source, photo_uri, note, completed_at
     FROM practice_sessions
     WHERE block_id IS NULL
     ORDER BY completed_at DESC, id DESC
     LIMIT 200`,
  );

// ---------- Obras ----------
export interface NewWork {
  title: string;
  startDate: string;
  materials: string;
  notes: string;
}

export async function createWork(db: SQLiteDatabase, w: NewWork): Promise<number> {
  const res = await db.runAsync(
    'INSERT INTO works (title, start_date, materials, notes, created_at) VALUES (?, ?, ?, ?, ?)',
    w.title,
    w.startDate,
    w.materials,
    w.notes,
    Date.now(),
  );
  const id = res.lastInsertRowId;
  const defaults = ['Boceto', 'Line art', 'Color'];
  for (let i = 0; i < defaults.length; i++) {
    await db.runAsync(
      'INSERT INTO phases (work_id, name, position) VALUES (?, ?, ?)',
      id,
      defaults[i],
      i,
    );
  }
  return id;
}

export interface WorkRow extends Work {
  total_seconds: number;
  phase_count: number;
  cover_uri: string | null;
}

/** Tiempo total: prevalece manual_total_seconds si existe; si no, suma de etapas. */
export const listWorks = (db: SQLiteDatabase, status?: WorkStatus): Promise<WorkRow[]> => {
  const now = Date.now();
  if (status) {
    return db.getAllAsync<WorkRow>(
      `SELECT w.*,
         COALESCE(
           w.manual_total_seconds,
           (SELECT SUM(duration_seconds + CASE WHEN started_at IS NOT NULL
             THEN MAX(0, (? - started_at) / 1000) ELSE 0 END) FROM phases WHERE work_id = w.id),
           0
         ) AS total_seconds,
         (SELECT COUNT(*) FROM phases WHERE work_id = w.id) AS phase_count,
         COALESCE(
           w.final_photo_uri,
           (SELECT photo_uri FROM phases WHERE work_id = w.id AND photo_uri IS NOT NULL
             ORDER BY position DESC LIMIT 1)
         ) AS cover_uri
       FROM works w
       WHERE w.status = ?
       ORDER BY CASE WHEN w.status = 'completed' THEN COALESCE(w.completed_at, '') ELSE '' END DESC, w.created_at DESC`,
      now,
      status,
    );
  }
  return db.getAllAsync<WorkRow>(
    `SELECT w.*,
       COALESCE(
         w.manual_total_seconds,
         (SELECT SUM(duration_seconds + CASE WHEN started_at IS NOT NULL
           THEN MAX(0, (? - started_at) / 1000) ELSE 0 END) FROM phases WHERE work_id = w.id),
         0
       ) AS total_seconds,
       (SELECT COUNT(*) FROM phases WHERE work_id = w.id) AS phase_count,
       COALESCE(
         w.final_photo_uri,
         (SELECT photo_uri FROM phases WHERE work_id = w.id AND photo_uri IS NOT NULL
           ORDER BY position DESC LIMIT 1)
       ) AS cover_uri
     FROM works w
     ORDER BY w.created_at DESC`,
    now,
  );
};

export const getWork = (db: SQLiteDatabase, id: number): Promise<Work | null> =>
  db.getFirstAsync<Work>('SELECT * FROM works WHERE id = ?', id);

export async function deleteWork(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM works WHERE id = ?', id);
}

/** Pausa cronómetros activos, guarda foto final y tiempo total manual opcional, y finaliza la obra. */
export async function completeWork(
  db: SQLiteDatabase,
  workId: number,
  finalPhotoUri: string | null,
  manualTotalSeconds: number | null = null,
): Promise<void> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const manual =
    manualTotalSeconds === null ? null : Math.max(0, Math.round(manualTotalSeconds));
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE phases SET
         duration_seconds = duration_seconds + MAX(0, (? - started_at) / 1000),
         started_at = NULL,
         updated_at = ?
       WHERE work_id = ? AND started_at IS NOT NULL`,
      nowMs,
      nowIso,
      workId,
    );
    await db.runAsync(
      `UPDATE works SET
         status = 'completed',
         final_photo_uri = ?,
         manual_total_seconds = ?,
         completed_at = ?
       WHERE id = ?`,
      finalPhotoUri,
      manual,
      nowIso,
      workId,
    );
  });
}

/** Reabre una obra terminada para seguir registrando tiempo o etapas. */
export async function reopenWork(db: SQLiteDatabase, workId: number): Promise<void> {
  await db.runAsync(
    "UPDATE works SET status = 'in_progress', completed_at = NULL WHERE id = ?",
    workId,
  );
}

// ---------- Fases ----------
export const listPhases = (db: SQLiteDatabase, workId: number): Promise<Phase[]> =>
  db.getAllAsync<Phase>('SELECT * FROM phases WHERE work_id = ? ORDER BY position, id', workId);

export async function addPhase(db: SQLiteDatabase, workId: number, name: string): Promise<void> {
  await db.runAsync(
    `INSERT INTO phases (work_id, name, position, updated_at)
     VALUES (?, ?, COALESCE((SELECT MAX(position) + 1 FROM phases WHERE work_id = ?), 0), ?)`,
    workId,
    name,
    workId,
    new Date().toISOString(),
  );
}

export async function deletePhase(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM phases WHERE id = ?', id);
}

export async function startPhase(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync(
    'UPDATE phases SET started_at = ? WHERE id = ? AND started_at IS NULL',
    Date.now(),
    id,
  );
}

export async function pausePhase(db: SQLiteDatabase, id: number): Promise<void> {
  const nowMs = Date.now();
  await db.runAsync(
    `UPDATE phases SET
       duration_seconds = duration_seconds + MAX(0, (? - started_at) / 1000),
       started_at = NULL,
       updated_at = ?
     WHERE id = ? AND started_at IS NOT NULL`,
    nowMs,
    new Date(nowMs).toISOString(),
    id,
  );
}

export async function setPhasePhoto(
  db: SQLiteDatabase,
  id: number,
  uri: string | null,
): Promise<void> {
  await db.runAsync(
    'UPDATE phases SET photo_uri = ?, updated_at = ? WHERE id = ?',
    uri,
    new Date().toISOString(),
    id,
  );
}

/** Corrección manual de tiempo (BL-15). */
export async function setPhaseDuration(
  db: SQLiteDatabase,
  id: number,
  seconds: number,
): Promise<void> {
  await db.runAsync(
    'UPDATE phases SET duration_seconds = ?, started_at = NULL, updated_at = ? WHERE id = ?',
    Math.max(0, Math.round(seconds)),
    new Date().toISOString(),
    id,
  );
}
