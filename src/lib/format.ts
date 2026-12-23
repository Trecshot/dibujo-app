const pad = (n: number): string => String(n).padStart(2, '0');

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min`;
  return `${s} s`;
}

export function formatDate(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatISODate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return formatDate(ms);
}

/** Normaliza tanto "AAAA-MM-DD" como ISO 8601 al formato unificado "DD/MM/AAAA". */
export function formatDisplayDate(raw: string): string {
  const trimmed = raw.trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return trimmed;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function formatShortDateRange(firstIso: string | null, lastIso: string | null): string {
  if (!firstIso && !lastIso) return '';
  const start = new Date(firstIso ?? lastIso ?? '');
  const end = new Date(lastIso ?? firstIso ?? '');
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';

  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  if (sameDay) {
    return `${start.getDate()} ${MONTHS_ES[start.getMonth()]} ${start.getFullYear()}`;
  }
  if (start.getFullYear() === end.getFullYear()) {
    return `${start.getDate()} ${MONTHS_ES[start.getMonth()]} – ${end.getDate()} ${MONTHS_ES[end.getMonth()]} ${end.getFullYear()}`;
  }
  return `${start.getDate()} ${MONTHS_ES[start.getMonth()]} ${start.getFullYear()} – ${end.getDate()} ${MONTHS_ES[end.getMonth()]} ${end.getFullYear()}`;
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidLocalDate(value: string): boolean {
  const match = DATE_RE.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

/** Convierte una fecha local AAAA-MM-DD a ISO 8601 manteniendo la fecha exacta en zona local. */
export function isoFromLocalDate(dateStr: string): string {
  const trimmed = dateStr.trim();
  const now = new Date();
  if (trimmed === todayISO()) return now.toISOString();
  const match = DATE_RE.exec(trimmed);
  if (!match) return now.toISOString();
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
  return d.toISOString();
}

/**
 * Parsea duración manual en formato "H:MM" (ej. "3:30") o minutos (ej. "90").
 * Devuelve `null` si está vacío, segundos si es válido, o `'invalid'` si el formato no coincide.
 */
export function parseManualDuration(raw: string): number | null | 'invalid' {
  const s = raw.trim();
  if (!s) return null;

  const hm = /^(\d+):(\d{1,2})$/.exec(s);
  if (hm) {
    const hours = Number(hm[1]);
    const mins = Number(hm[2]);
    if (!Number.isFinite(hours) || !Number.isFinite(mins) || mins >= 60) return 'invalid';
    return (hours * 60 + mins) * 60;
  }

  const mins = Number(s.replace(',', '.'));
  if (!Number.isFinite(mins) || mins < 0) return 'invalid';
  return Math.round(mins * 60);
}

/** Formatea segundos a "H:MM" (ej. 12600 -> "3:30") para precargar campos de edición. */
export function formatHoursMinutes(totalSeconds: number): string {
  const totalMins = Math.max(0, Math.round(totalSeconds / 60));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}:${pad(m)}`;
}
