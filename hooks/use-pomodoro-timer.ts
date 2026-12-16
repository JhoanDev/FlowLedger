import { useState, useEffect, useCallback, useRef } from "react";
import type { PomodoroPhase } from "@/types";

export type { PomodoroPhase };

interface UsePomodoroTimerProps {
  workSeconds: number;
  shortBreakSeconds: number;
  longBreakSeconds: number;
  cyclesBeforeLongBreak: number;
  onFinish: (totalWorkSeconds: number) => void;
}

/** How often the display re-checks the clock (re-renders only when the second changes). */
const SYNC_MS = 250;

export interface PomodoroConfig {
  workSeconds: number;
  shortBreakSeconds: number;
  longBreakSeconds: number;
  cyclesBeforeLongBreak: number;
}

/** Phase length in seconds (at least 1, so catching up always terminates). */
const phaseLength = (p: PomodoroPhase, c: PomodoroConfig) =>
  Math.max(1, p === "WORK" ? c.workSeconds : p === "SHORT_BREAK" ? c.shortBreakSeconds : c.longBreakSeconds);

/**
 * Phases end at wall-clock deadlines instead of counting interval ticks, so
 * a throttled (hidden/minimized) window never loses time. If several phases
 * elapsed while the window was in the background, they are all advanced on
 * the next sync, carrying the overshoot into the current phase.
 */
export function usePomodoroTimer({
  workSeconds,
  shortBreakSeconds,
  longBreakSeconds,
  cyclesBeforeLongBreak,
  onFinish,
}: UsePomodoroTimerProps) {
  const [phase, setPhase] = useState<PomodoroPhase>("WORK");
  const [seconds, setSeconds] = useState(workSeconds);
  const [completedPomodoros, setCompletedPomodoros] = useState(0);
  const [accumulatedWorkSeconds, setAccumulatedWorkSeconds] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  // Refs mirror the state the clock math needs (no stale closures).
  const phaseRef = useRef<PomodoroPhase>("WORK");
  const completedRef = useRef(0);
  const accumulatedRef = useRef(0);
  /** Deadline of the current phase while running (ms). */
  const phaseEndsAtRef = useRef<number | null>(null);
  /** Remaining ms of the current phase while paused / before start. */
  const remainingMsRef = useRef(workSeconds * 1000);

  const configRef = useRef<PomodoroConfig>({ workSeconds, shortBreakSeconds, longBreakSeconds, cyclesBeforeLongBreak });
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    configRef.current = { workSeconds, shortBreakSeconds, longBreakSeconds, cyclesBeforeLongBreak };
  }, [workSeconds, shortBreakSeconds, longBreakSeconds, cyclesBeforeLongBreak]);
  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  /** Moves to the next phase; returns its length in seconds. */
  const advancePhase = useCallback(() => {
    if (phaseRef.current === "WORK") {
      completedRef.current += 1;
      accumulatedRef.current += configRef.current.workSeconds;
      phaseRef.current =
        completedRef.current % Math.max(1, configRef.current.cyclesBeforeLongBreak) === 0 ? "LONG_BREAK" : "SHORT_BREAK";
    } else {
      phaseRef.current = "WORK";
    }
    setPhase(phaseRef.current);
    setCompletedPomodoros(completedRef.current);
    setAccumulatedWorkSeconds(accumulatedRef.current);
    return phaseLength(phaseRef.current, configRef.current);
  }, []);

  const sync = useCallback(() => {
    if (phaseEndsAtRef.current === null) return;
    const now = Date.now();
    while (phaseEndsAtRef.current <= now) {
      phaseEndsAtRef.current += advancePhase() * 1000;
    }
    setSeconds(Math.ceil((phaseEndsAtRef.current - now) / 1000));
  }, [advancePhase]);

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

  /** `config` applies immediately (the props only reach the refs after the next render). */
  const start = useCallback((config?: PomodoroConfig) => {
    if (config) configRef.current = config;
    phaseRef.current = "WORK";
    completedRef.current = 0;
    accumulatedRef.current = 0;
    phaseEndsAtRef.current = Date.now() + configRef.current.workSeconds * 1000;
    setPhase("WORK");
    setCompletedPomodoros(0);
    setAccumulatedWorkSeconds(0);
    setSeconds(configRef.current.workSeconds);
    setIsActive(true);
    setIsPaused(false);
  }, []);

  const pause = useCallback(() => {
    if (phaseEndsAtRef.current === null) return;
    sync();
    remainingMsRef.current = Math.max(0, phaseEndsAtRef.current - Date.now());
    phaseEndsAtRef.current = null;
    setIsPaused(true);
  }, [sync]);

  const resume = useCallback(() => {
    if (phaseEndsAtRef.current !== null) return;
    phaseEndsAtRef.current = Date.now() + remainingMsRef.current;
    setIsPaused(false);
  }, []);

  const skipBreak = useCallback(() => {
    if (phaseRef.current === "WORK") return;
    const work = configRef.current.workSeconds;
    phaseRef.current = "WORK";
    setPhase("WORK");
    setSeconds(work);
    if (phaseEndsAtRef.current !== null) phaseEndsAtRef.current = Date.now() + work * 1000;
    else remainingMsRef.current = work * 1000;
  }, []);

  /** Focus seconds so far: finished pomodoros + elapsed part of the current one. */
  const workSecondsSoFar = useCallback(() => {
    const remainingMs =
      phaseEndsAtRef.current !== null ? Math.max(0, phaseEndsAtRef.current - Date.now()) : remainingMsRef.current;
    let total = accumulatedRef.current;
    if (phaseRef.current === "WORK") {
      total += Math.round(configRef.current.workSeconds - remainingMs / 1000);
    }
    return Math.max(0, total);
  }, []);

  const finish = useCallback(() => {
    sync();
    const total = workSecondsSoFar();
    phaseEndsAtRef.current = null;
    setIsActive(false);
    onFinishRef.current(Math.max(1, total));
  }, [sync, workSecondsSoFar]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    const pad = (n: number) => n.toString().padStart(2, "0");
    return `${pad(m)}:${pad(s)}`;
  };

  const formatAccumulated = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  return {
    seconds,
    formattedTime: formatTime(seconds),
    phase,
    completedPomodoros,
    accumulatedWorkSeconds,
    formattedAccumulated: formatAccumulated(accumulatedWorkSeconds),
    isActive,
    isPaused,
    start,
    pause,
    resume,
    skipBreak,
    finish,
    getWorkSeconds: workSecondsSoFar,
  };
}
