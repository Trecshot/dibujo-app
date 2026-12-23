import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { kvGet, kvSet } from '../db/queries';
import { cancelTimerEnd, scheduleTimerEnd } from './notifications';

const KEY = 'countdown';

/** Estado persistido. Basado en timestamps: sobrevive a segundo plano y reinicios. */
interface Persisted {
  durationSeconds: number;
  blockId: number | null;
  endTime: number | null; // corriendo si no es null
  remainingMs: number; // válido cuando está en pausa
  notifId: string | null;
}

export type CountdownStatus = 'idle' | 'running' | 'paused' | 'done';

export interface Countdown {
  status: CountdownStatus;
  durationSeconds: number;
  blockId: number | null;
  remainingMs: number;
  ready: boolean;
  start: (durationSeconds: number, blockId: number | null) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  reset: () => Promise<void>;
}

const sessionLabel = (seconds: number): string =>
  seconds < 60
    ? `Sesión de ${seconds} s terminada`
    : `Sesión de ${Math.round(seconds / 60)} min terminada`;

export function useCountdown(): Countdown {
  const db = useSQLiteContext();
  const [state, setState] = useState<Persisted | null>(null);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(Date.now());
  const buzzed = useRef(false);

  const save = useCallback(
    async (next: Persisted | null) => {
      setState(next);
      await kvSet(db, KEY, next ? JSON.stringify(next) : null);
    },
    [db],
  );

  useEffect(() => {
    kvGet(db, KEY).then((raw) => {
      if (raw) {
        try {
          setState(JSON.parse(raw) as Persisted);
        } catch {
          setState(null);
        }
      }
      setReady(true);
    });
  }, [db]);

  const running = state?.endTime != null;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  let status: CountdownStatus = 'idle';
  let remainingMs = 0;
  if (state) {
    if (state.endTime !== null) {
      remainingMs = Math.max(0, state.endTime - now);
      status = remainingMs === 0 ? 'done' : 'running';
    } else {
      remainingMs = state.remainingMs;
      status = remainingMs <= 0 ? 'done' : 'paused';
    }
  }

  useEffect(() => {
    if (status === 'done' && !buzzed.current) {
      buzzed.current = true;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
    if (status !== 'done') buzzed.current = false;
  }, [status]);

  const start = useCallback(
    async (durationSeconds: number, blockId: number | null) => {
      if (state) await cancelTimerEnd(state.notifId);
      const durationMs = durationSeconds * 1000;
      const endTime = Date.now() + durationMs;
      const notifId = await scheduleTimerEnd(endTime, sessionLabel(durationSeconds));
      setNow(Date.now());
      await save({ durationSeconds, blockId, endTime, remainingMs: durationMs, notifId });
    },
    [save, state],
  );

  const pause = useCallback(async () => {
    if (!state || state.endTime === null) return;
    await cancelTimerEnd(state.notifId);
    await save({
      ...state,
      endTime: null,
      remainingMs: Math.max(0, state.endTime - Date.now()),
      notifId: null,
    });
  }, [save, state]);

  const resume = useCallback(async () => {
    if (!state || state.endTime !== null) return;
    const endTime = Date.now() + state.remainingMs;
    const notifId = await scheduleTimerEnd(endTime, sessionLabel(state.durationSeconds));
    setNow(Date.now());
    await save({ ...state, endTime, notifId });
  }, [save, state]);

  const reset = useCallback(async () => {
    if (state) await cancelTimerEnd(state.notifId);
    await save(null);
  }, [save, state]);

  return {
    status,
    durationSeconds: state?.durationSeconds ?? 0,
    blockId: state?.blockId ?? null,
    remainingMs,
    ready,
    start,
    pause,
    resume,
    reset,
  };
}
