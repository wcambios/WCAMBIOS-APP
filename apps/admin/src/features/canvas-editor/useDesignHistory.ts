import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_HISTORY_STEPS = 50;
const GESTURE_DEBOUNCE_MS = 350;

export interface HistoryControls<T> {
  value: T;
  canUndo: boolean;
  canRedo: boolean;
  /** Actualiza el estado actual agrupando cambios continuos (arrastre, slider o escritura) en un solo registro. */
  commit: (updater: (prev: T) => T, opts?: { immediate?: boolean }) => void;
  /** Restablece el historial completo al cargar otra campaña o crear una nueva. */
  reset: (nextInitial: T) => void;
  undo: () => void;
  redo: () => void;
}

function serializeSnapshot<T>(val: T): string {
  try {
    return JSON.stringify(val);
  } catch {
    return '';
  }
}

/**
 * Historial de 50 pasos con Deshacer/Rehacer para todo el diseño editable.
 * Agrupa gestos continuos con debounce corto (350ms) para que un arrastre o escritura no consuma la pila.
 */
export function useDesignHistory<T>(initialValue: T): HistoryControls<T> {
  const [present, setPresent] = useState<T>(initialValue);
  const [past, setPast] = useState<T[]>([]);
  const [future, setFuture] = useState<T[]>([]);

  const presentRef = useRef<T>(initialValue);
  const pastRef = useRef<T[]>([]);
  const futureRef = useRef<T[]>([]);
  const pendingBaseRef = useRef<T | null>(null);
  const gestureTimerRef = useRef<number | null>(null);

  presentRef.current = present;
  pastRef.current = past;
  futureRef.current = future;

  const pushPast = useCallback((snapshot: T) => {
    const prevPast = pastRef.current;
    if (prevPast.length > 0 && serializeSnapshot(prevPast[prevPast.length - 1]) === serializeSnapshot(snapshot)) {
      return;
    }
    const nextPast =
      prevPast.length >= MAX_HISTORY_STEPS ? [...prevPast.slice(prevPast.length - MAX_HISTORY_STEPS + 1), snapshot] : [...prevPast, snapshot];
    pastRef.current = nextPast;
    setPast(nextPast);
  }, []);

  const flushPendingGesture = useCallback(() => {
    if (gestureTimerRef.current !== null) {
      window.clearTimeout(gestureTimerRef.current);
      gestureTimerRef.current = null;
    }
    const base = pendingBaseRef.current;
    if (base !== null) {
      pendingBaseRef.current = null;
      if (serializeSnapshot(base) !== serializeSnapshot(presentRef.current)) {
        pushPast(base);
      }
    }
  }, [pushPast]);

  useEffect(() => {
    return () => {
      if (gestureTimerRef.current !== null) {
        window.clearTimeout(gestureTimerRef.current);
      }
    };
  }, []);

  const commit = useCallback(
    (updater: (prev: T) => T, opts?: { immediate?: boolean }) => {
      const prev = presentRef.current;
      const next = updater(prev);
      if (serializeSnapshot(prev) === serializeSnapshot(next)) return;

      if (opts?.immediate) {
        flushPendingGesture();
        pushPast(prev);
      } else {
        if (pendingBaseRef.current === null) {
          pendingBaseRef.current = prev;
        }
        if (gestureTimerRef.current !== null) {
          window.clearTimeout(gestureTimerRef.current);
        }
        gestureTimerRef.current = window.setTimeout(() => {
          gestureTimerRef.current = null;
          const base = pendingBaseRef.current;
          pendingBaseRef.current = null;
          if (base !== null && serializeSnapshot(base) !== serializeSnapshot(presentRef.current)) {
            pushPast(base);
          }
        }, GESTURE_DEBOUNCE_MS);
      }

      presentRef.current = next;
      setPresent(next);
      if (futureRef.current.length > 0) {
        futureRef.current = [];
        setFuture([]);
      }
    },
    [flushPendingGesture, pushPast],
  );

  const undo = useCallback(() => {
    flushPendingGesture();
    const prevPast = pastRef.current;
    if (prevPast.length === 0) return;
    const previous = prevPast[prevPast.length - 1];
    const nextPast = prevPast.slice(0, -1);
    const nextFuture = [presentRef.current, ...futureRef.current].slice(0, MAX_HISTORY_STEPS);

    pastRef.current = nextPast;
    futureRef.current = nextFuture;
    presentRef.current = previous;

    setPast(nextPast);
    setFuture(nextFuture);
    setPresent(previous);
  }, [flushPendingGesture]);

  const redo = useCallback(() => {
    flushPendingGesture();
    const prevFuture = futureRef.current;
    if (prevFuture.length === 0) return;
    const next = prevFuture[0];
    const nextFuture = prevFuture.slice(1);
    const nextPast = [...pastRef.current, presentRef.current].slice(-MAX_HISTORY_STEPS);

    pastRef.current = nextPast;
    futureRef.current = nextFuture;
    presentRef.current = next;

    setPast(nextPast);
    setFuture(nextFuture);
    setPresent(next);
  }, [flushPendingGesture]);

  const reset = useCallback((nextInitial: T) => {
    if (gestureTimerRef.current !== null) {
      window.clearTimeout(gestureTimerRef.current);
      gestureTimerRef.current = null;
    }
    pendingBaseRef.current = null;
    pastRef.current = [];
    futureRef.current = [];
    presentRef.current = nextInitial;
    setPast([]);
    setFuture([]);
    setPresent(nextInitial);
  }, []);

  return {
    value: present,
    canUndo: past.length > 0 || pendingBaseRef.current !== null,
    canRedo: future.length > 0,
    commit,
    reset,
    undo,
    redo,
  };
}
