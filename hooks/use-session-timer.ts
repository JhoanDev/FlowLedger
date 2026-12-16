import { useState, useEffect, useCallback, useRef } from "react";
import type { TimerMode } from "@/types";

export type { TimerMode };

interface UseSessionTimerProps {
  initialSeconds?: number;
  mode?: TimerMode;
  onTimerComplete?: (elapsedSeconds: number) => void;
}

/** How often the display re-checks the clock (re-renders only when the second changes). */
const SYNC_MS = 250;

/**
 * Elapsed time is derived from wall-clock timestamps, not from counting
 * interval ticks: WebViews throttle timers while the window is hidden or
 * minimized, and a tick counter would then record less time than passed.
 */
export function useSessionTimer({
  initialSeconds = 0,
  mode = "PROGRESSIVE",
  onTimerComplete,
}: UseSessionTimerProps = {}) {
  const [seconds, setSeconds] = useState(initialSeconds);
  const [isActive, setIsActive] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  /** Start of the current running stretch (null while paused/stopped). */
  const runStartRef = useRef<number | null>(null);
  /** Milliseconds from the stretches that already ended (pauses excluded). */
  const accumulatedRef = useRef(0);
  const onCompleteRef = useRef(onTimerComplete);
  useEffect(() => {
    onCompleteRef.current = onTimerComplete;
  }, [onTimerComplete]);

  const elapsedSeconds = useCallback(() => {
    const running = runStartRef.current !== null ? Date.now() - runStartRef.current : 0;
    return Math.floor((accumulatedRef.current + running) / 1000);
  }, []);

  const sync = useCallback(() => {
    const elapsed = elapsedSeconds();
    if (mode === "PROGRESSIVE") {
      setSeconds(elapsed);
      return;
    }
    const remaining = Math.max(0, initialSeconds - elapsed);
    setSeconds(remaining);
    if (remaining === 0 && runStartRef.current !== null) {
      runStartRef.current = null;
      accumulatedRef.current = initialSeconds * 1000;
      setIsActive(false);
      setIsPaused(false);
      if (initialSeconds > 0) setTimeout(() => onCompleteRef.current?.(initialSeconds), 0);
    }
  }, [mode, initialSeconds, elapsedSeconds]);

  useEffect(() => {
    if (!isActive || isPaused) return;
    const interval = setInterval(sync, SYNC_MS);
    // Catch up immediately when the window comes back from the background.
    const onVisible = () => document.visibilityState === "visible" && sync();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isActive, isPaused, sync]);

  const start = useCallback(() => {
    accumulatedRef.current = 0;
    runStartRef.current = Date.now();
    setIsActive(true);
    setIsPaused(false);
  }, []);

  const pause = useCallback(() => {
    if (runStartRef.current === null) return;
    accumulatedRef.current += Date.now() - runStartRef.current;
    runStartRef.current = null;
    setIsPaused(true);
    sync();
  }, [sync]);

  const resume = useCallback(() => {
    if (runStartRef.current !== null) return;
    runStartRef.current = Date.now();
    setIsPaused(false);
  }, []);

  /** Continues a recovered session: `elapsed` already counted, starts paused. */
  const restore = useCallback((elapsed: number) => {
    runStartRef.current = null;
    accumulatedRef.current = Math.max(0, elapsed) * 1000;
    setSeconds(Math.max(0, elapsed));
    setIsActive(true);
    setIsPaused(true);
  }, []);

  const stop = useCallback(() => {
    runStartRef.current = null;
    accumulatedRef.current = 0;
    setIsActive(false);
    setIsPaused(false);
    setSeconds(initialSeconds);
  }, [initialSeconds]);

  const formatTime = (totalSeconds: number) => {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    const pad = (n: number) => n.toString().padStart(2, "0");
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  return {
    seconds,
    formattedTime: formatTime(seconds),
    isActive,
    isPaused,
    start,
    pause,
    resume,
    stop,
    restore,
    /** Exact elapsed seconds right now (the `seconds` state can lag by one sync). */
    getElapsedSeconds: elapsedSeconds,
  };
}
