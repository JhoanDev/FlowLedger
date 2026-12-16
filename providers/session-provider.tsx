"use client";

import * as React from "react";
import { useTranslation } from "react-i18next";
import { useSessionTimer } from "@/hooks/use-session-timer";
import { usePomodoroTimer, type PomodoroConfig } from "@/hooks/use-pomodoro-timer";
import { useSettings } from "@/providers/settings-provider";
import type { PomodoroPhase, SessionStartConfig } from "@/types";

/**
 * The running session lives here (root layout), not in the Session page:
 * navigating to another screen keeps the timer going, and the sidebar shows
 * a mini-timer. Two contexts keep re-renders cheap: `useActiveSession`
 * (state, config, actions — changes rarely) and `useSessionClock` (ticks
 * every second — only the timer displays subscribe to it).
 */

export type SessionState = "IDLE" | "ACTIVE" | "REVIEW";

/** Display info captured at start (project/tag names live in the page's data). */
export interface SessionLabel {
  name: string;
  color: string | null;
}

interface ActiveSessionValue {
  state: SessionState;
  config: SessionStartConfig | null;
  label: SessionLabel | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  /** Timer-measured duration once the session ended (pauses excluded). */
  elapsedSeconds: number | null;
  start: (config: SessionStartConfig, label?: SessionLabel | null) => void;
  pause: () => void;
  resume: () => void;
  toggle: () => void;
  /** Stops the timer and moves to the review step. */
  end: () => void;
  skipBreak: () => void;
  /** Back to IDLE, after the review was saved or discarded. */
  reset: () => void;
}

interface SessionClockValue {
  seconds: number;
  formattedTime: string;
  isActive: boolean;
  isPaused: boolean;
  running: boolean;
  phase: PomodoroPhase;
  completedPomodoros: number;
  accumulatedWorkSeconds: number;
  formattedAccumulated: string;
  /** "Focus" / "Paused" / phase name — already translated. */
  statusLabel: string;
}

const ActiveSessionContext = React.createContext<ActiveSessionValue | null>(null);
const SessionClockContext = React.createContext<SessionClockValue | null>(null);

const DEFAULT_POMODORO: PomodoroConfig = {
  workSeconds: 25 * 60,
  shortBreakSeconds: 5 * 60,
  longBreakSeconds: 15 * 60,
  cyclesBeforeLongBreak: 4,
};

function pomodoroConfigOf(config: SessionStartConfig): PomodoroConfig {
  return {
    workSeconds: config.plannedDurationSeconds ?? DEFAULT_POMODORO.workSeconds,
    shortBreakSeconds: config.shortBreakSeconds ?? DEFAULT_POMODORO.shortBreakSeconds,
    longBreakSeconds: config.longBreakSeconds ?? DEFAULT_POMODORO.longBreakSeconds,
    cyclesBeforeLongBreak: config.cyclesBeforeLongBreak ?? DEFAULT_POMODORO.cyclesBeforeLongBreak,
  };
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { settings } = useSettings();

  const [state, setState] = React.useState<SessionState>("IDLE");
  const [config, setConfig] = React.useState<SessionStartConfig | null>(null);
  const [label, setLabel] = React.useState<SessionLabel | null>(null);
  const [startedAt, setStartedAt] = React.useState<Date | null>(null);
  const [finishedAt, setFinishedAt] = React.useState<Date | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = React.useState<number | null>(null);

  const handleFinished = React.useCallback((secs: number) => {
    setElapsedSeconds(secs);
    setFinishedAt(new Date());
    setState("REVIEW");
  }, []);

  const isPomodoro = config?.timerMode === "POMODORO";
  const pomodoroConfig = React.useMemo(() => (config ? pomodoroConfigOf(config) : DEFAULT_POMODORO), [config]);

  const progressive = useSessionTimer({ mode: "PROGRESSIVE" });
  const pomodoro = usePomodoroTimer({ ...pomodoroConfig, onFinish: handleFinished });

  const { start: startProgressive, pause: pauseProgressive, resume: resumeProgressive, stop: stopProgressive, getElapsedSeconds } = progressive;
  const { start: startPomodoro, pause: pausePomodoro, resume: resumePomodoro, finish: finishPomodoro, skipBreak: skipPomodoroBreak } = pomodoro;

  const start = React.useCallback(
    (next: SessionStartConfig, nextLabel?: SessionLabel | null) => {
      setConfig(next);
      setLabel(nextLabel ?? null);
      setStartedAt(new Date());
      setFinishedAt(null);
      setElapsedSeconds(null);
      setState("ACTIVE");
      if (next.timerMode === "POMODORO") startPomodoro(pomodoroConfigOf(next));
      else startProgressive();
    },
    [startPomodoro, startProgressive]
  );

  const pause = React.useCallback(
    () => (isPomodoro ? pausePomodoro() : pauseProgressive()),
    [isPomodoro, pausePomodoro, pauseProgressive]
  );
  const resume = React.useCallback(
    () => (isPomodoro ? resumePomodoro() : resumeProgressive()),
    [isPomodoro, resumePomodoro, resumeProgressive]
  );

  const end = React.useCallback(() => {
    if (isPomodoro) {
      finishPomodoro(); // reports through onFinish → handleFinished
      return;
    }
    const secs = getElapsedSeconds();
    stopProgressive();
    handleFinished(Math.max(1, secs));
  }, [isPomodoro, finishPomodoro, getElapsedSeconds, stopProgressive, handleFinished]);

  const reset = React.useCallback(() => {
    stopProgressive();
    setState("IDLE");
    setConfig(null);
    setLabel(null);
    setStartedAt(null);
    setFinishedAt(null);
    setElapsedSeconds(null);
  }, [stopProgressive]);

  // ── Clock (changes every second) ──
  const engine = isPomodoro ? pomodoro : progressive;
  const running = engine.isActive && !engine.isPaused;
  const phaseLabel =
    pomodoro.phase === "WORK"
      ? t("session.pomodoroFocus")
      : pomodoro.phase === "SHORT_BREAK"
        ? t("session.pomodoroShortBreak")
        : t("session.pomodoroLongBreak");
  const statusLabel = !engine.isActive
    ? t("session.pomodoroReady")
    : engine.isPaused
      ? t("session.statusPaused")
      : isPomodoro
        ? phaseLabel
        : t("session.statusActive");

  const clock = React.useMemo<SessionClockValue>(
    () => ({
      seconds: engine.seconds,
      formattedTime: engine.formattedTime,
      isActive: engine.isActive,
      isPaused: engine.isPaused,
      running,
      phase: isPomodoro ? pomodoro.phase : "WORK",
      completedPomodoros: pomodoro.completedPomodoros,
      accumulatedWorkSeconds: pomodoro.accumulatedWorkSeconds,
      formattedAccumulated: pomodoro.formattedAccumulated,
      statusLabel,
    }),
    [
      engine.seconds,
      engine.formattedTime,
      engine.isActive,
      engine.isPaused,
      running,
      isPomodoro,
      pomodoro.phase,
      pomodoro.completedPomodoros,
      pomodoro.accumulatedWorkSeconds,
      pomodoro.formattedAccumulated,
      statusLabel,
    ]
  );

  const toggle = React.useCallback(() => (running ? pause() : resume()), [running, pause, resume]);
  const skipBreak = skipPomodoroBreak;

  const session = React.useMemo<ActiveSessionValue>(
    () => ({ state, config, label, startedAt, finishedAt, elapsedSeconds, start, pause, resume, toggle, end, skipBreak, reset }),
    [state, config, label, startedAt, finishedAt, elapsedSeconds, start, pause, resume, toggle, end, skipBreak, reset]
  );

  // Window/tab title shows the timer on every screen while a session runs.
  const originalTitle = React.useRef<string | null>(null);
  const title = state === "ACTIVE" ? `${clock.formattedTime} · ${clock.statusLabel} — FlowLedger` : null;
  React.useEffect(() => {
    if (title) {
      if (originalTitle.current === null) originalTitle.current = document.title;
      document.title = title;
    } else if (originalTitle.current !== null) {
      document.title = originalTitle.current;
      originalTitle.current = null;
    }
  }, [title]);

  // Strict mode: fullscreen while the timer runs.
  const strict = settings?.strictModeDefault;
  React.useEffect(() => {
    if (state === "ACTIVE" && strict) {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch((err) => {
          console.warn("Strict mode fullscreen request failed:", err);
        });
      }
    } else if (state !== "ACTIVE" && document.fullscreenElement) {
      document.exitFullscreen().catch((err) => {
        console.warn("Failed to exit fullscreen:", err);
      });
    }
  }, [state, strict]);

  return (
    <ActiveSessionContext.Provider value={session}>
      <SessionClockContext.Provider value={clock}>{children}</SessionClockContext.Provider>
    </ActiveSessionContext.Provider>
  );
}

export function useActiveSession(): ActiveSessionValue {
  const ctx = React.useContext(ActiveSessionContext);
  if (!ctx) throw new Error("useActiveSession must be used within a SessionProvider");
  return ctx;
}

export function useSessionClock(): SessionClockValue {
  const ctx = React.useContext(SessionClockContext);
  if (!ctx) throw new Error("useSessionClock must be used within a SessionProvider");
  return ctx;
}
