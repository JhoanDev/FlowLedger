"use client";

import * as React from "react";
import { notify } from "@/lib/notify";
import { emitSessionsChanged } from "@/lib/sessions-events";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import { useSessionTimer } from "@/hooks/use-session-timer";
import { usePomodoroTimer, type PomodoroConfig } from "@/hooks/use-pomodoro-timer";
import { useSettings } from "@/providers/settings-provider";
import { useToast } from "@/providers/toast-provider";
import { SessionRecoveryDialog } from "@/components/activity/session-recovery-dialog";
import {
  cancelSession,
  completeSession,
  getOpenSession,
  saveManualSession,
  startSession,
  updateSessionProgress,
} from "@/services/sessions";
import type {
  OpenSessionStatus,
  PomodoroPhase,
  SessionReviewData,
  SessionStartConfig,
  SessionWithRelations,
} from "@/types";

/**
 * The running session lives here (root layout), not in the Session page:
 * navigating to another screen keeps the timer going, and the sidebar shows
 * a mini-timer. Two contexts keep re-renders cheap: `useActiveSession`
 * (state, config, actions — changes rarely) and `useSessionClock` (ticks
 * every second — only the timer displays subscribe to it).
 *
 * Persistence: the session is written as ACTIVE when the timer starts,
 * checkpointed while it runs, and closed by the review (COMPLETED) or a
 * discard (CANCELLED). A session left open by a crash or by closing the app
 * is offered for recovery on the next launch.
 */

/** Checkpoint cadence while the timer runs (bounds the loss on a crash). */
const CHECKPOINT_MS = 30_000;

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
  /** Saves the review and closes the session. Rejects on failure (caller shows it). */
  save: (review: SessionReviewData) => Promise<void>;
  /** Drops the session. Rejects on failure (caller shows it). */
  discard: () => Promise<void>;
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
  const toast = useToast();
  const router = useRouter();

  const [state, setState] = React.useState<SessionState>("IDLE");
  const [config, setConfig] = React.useState<SessionStartConfig | null>(null);
  const [label, setLabel] = React.useState<SessionLabel | null>(null);
  const [startedAt, setStartedAt] = React.useState<Date | null>(null);
  const [finishedAt, setFinishedAt] = React.useState<Date | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = React.useState<number | null>(null);
  /** Row id once the start was persisted (null while pending or if it failed). */
  const [sessionId, setSessionId] = React.useState<number | null>(null);
  const sessionIdRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);
  /** Bumped on every start/reset: a start that resolves late knows it is stale. */
  const startToken = React.useRef(0);
  const [recovered, setRecovered] = React.useState<SessionWithRelations | null>(null);

  const checkpoint = React.useCallback((status: OpenSessionStatus, durationSeconds: number) => {
    const id = sessionIdRef.current;
    if (id === null) return;
    updateSessionProgress(id, status, durationSeconds).catch((err) =>
      console.warn("Session checkpoint failed:", err)
    );
  }, []);

  const handleFinished = React.useCallback(
    (secs: number) => {
      setElapsedSeconds(secs);
      setFinishedAt(new Date());
      setState("REVIEW");
      checkpoint("PAUSED", secs); // the final duration survives a crash during the review
    },
    [checkpoint]
  );

  const isPomodoro = config?.timerMode === "POMODORO";
  const pomodoroConfig = React.useMemo(() => (config ? pomodoroConfigOf(config) : DEFAULT_POMODORO), [config]);

  const progressive = useSessionTimer({ mode: "PROGRESSIVE" });
  const pomodoro = usePomodoroTimer({ ...pomodoroConfig, onFinish: handleFinished });

  const {
    start: startProgressive,
    pause: pauseProgressive,
    resume: resumeProgressive,
    stop: stopProgressive,
    restore: restoreProgressive,
    getElapsedSeconds,
  } = progressive;
  const {
    start: startPomodoro,
    pause: pausePomodoro,
    resume: resumePomodoro,
    finish: finishPomodoro,
    skipBreak: skipPomodoroBreak,
    getWorkSeconds,
  } = pomodoro;

  const start = React.useCallback(
    (next: SessionStartConfig, nextLabel?: SessionLabel | null) => {
      const now = new Date();
      setConfig(next);
      setLabel(nextLabel ?? null);
      setStartedAt(now);
      setFinishedAt(null);
      setElapsedSeconds(null);
      setSessionId(null);
      setState("ACTIVE");
      if (next.timerMode === "POMODORO") startPomodoro(pomodoroConfigOf(next));
      else startProgressive();

      const token = ++startToken.current;
      startSession(
        {
          type: next.type,
          projectId: next.projectId,
          timerMode: next.timerMode,
          status: "ACTIVE",
          plannedDurationSeconds: next.plannedDurationSeconds,
          durationSeconds: 0,
          startedAt: now.toISOString(),
          finishedAt: null,
          rating: null,
          notes: "",
        },
        next.tagIds
      )
        .then((row) => {
          if (token === startToken.current) setSessionId(row.id);
          // Ended/discarded before the row existed: don't leave it open.
          else cancelSession(row.id).catch((err) => console.warn("Failed to cancel a stale session:", err));
        })
        .catch((err) => {
          console.error("Failed to persist the session start:", err);
          if (token === startToken.current) {
            toast.error(t("session.persistFailed"), t("session.persistFailedDesc"));
          }
        });
    },
    [startPomodoro, startProgressive, toast, t]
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
    startToken.current++;
    stopProgressive();
    setSessionId(null);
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

  const save = React.useCallback(
    async (review: SessionReviewData) => {
      if (!config || !startedAt) {
        reset();
        return;
      }
      const end = finishedAt ?? new Date();
      const durationSeconds =
        elapsedSeconds ?? Math.max(1, Math.round((end.getTime() - startedAt.getTime()) / 1000));
      const id = sessionIdRef.current;
      if (id !== null) {
        await completeSession(id, {
          durationSeconds,
          finishedAt: end.toISOString(),
          rating: review.rating,
          notes: review.notes || "",
        });
      } else {
        // The start was never persisted: insert the finished session now.
        await saveManualSession(
          {
            type: config.type,
            projectId: config.projectId || null,
            timerMode: config.timerMode,
            status: "COMPLETED",
            plannedDurationSeconds: config.plannedDurationSeconds || null,
            durationSeconds,
            startedAt: startedAt.toISOString(),
            finishedAt: end.toISOString(),
            rating: review.rating,
            notes: review.notes || "",
          },
          config.tagIds
        );
      }
      reset();
      emitSessionsChanged();
    },
    [config, startedAt, finishedAt, elapsedSeconds, reset]
  );

  const discard = React.useCallback(async () => {
    const id = sessionIdRef.current;
    if (id !== null) await cancelSession(id);
    reset();
  }, [reset]);

  const session = React.useMemo<ActiveSessionValue>(
    () => ({ state, config, label, startedAt, finishedAt, elapsedSeconds, start, pause, resume, toggle, end, skipBreak, save, discard }),
    [state, config, label, startedAt, finishedAt, elapsedSeconds, start, pause, resume, toggle, end, skipBreak, save, discard]
  );

  // ── Persistence while running ──
  const currentDuration = React.useCallback(
    () => (isPomodoro ? getWorkSeconds() : getElapsedSeconds()),
    [isPomodoro, getWorkSeconds, getElapsedSeconds]
  );
  React.useEffect(() => {
    if (state !== "ACTIVE" || sessionId === null) return;
    // Pause/resume (and the row becoming available) are checkpoints too.
    checkpoint(running ? "ACTIVE" : "PAUSED", currentDuration());
    if (!running) return;
    const interval = setInterval(() => checkpoint("ACTIVE", currentDuration()), CHECKPOINT_MS);
    // Minimizing is often the last thing before closing the app.
    const onHidden = () => document.visibilityState === "hidden" && checkpoint("ACTIVE", currentDuration());
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [state, sessionId, running, checkpoint, currentDuration]);

  // ── Recovery of a session left open (app closed or crashed) ──
  React.useEffect(() => {
    let alive = true;
    getOpenSession()
      .then((open) => {
        if (alive && open) setRecovered(open);
      })
      .catch((err) => console.error("Failed to check for an unfinished session:", err));
    return () => {
      alive = false;
    };
  }, []);

  const adoptRecovered = React.useCallback((open: SessionWithRelations) => {
    const tagIds = open.tags.map((tag) => tag.id);
    const named = open.project ?? open.tags[0];
    startToken.current++;
    setConfig({
      type: open.type,
      timerMode: open.timerMode,
      plannedDurationSeconds: open.plannedDurationSeconds,
      projectId: open.projectId,
      tagIds,
    });
    setLabel(named ? { name: named.name, color: named.color } : null);
    setStartedAt(new Date(open.startedAt));
    setSessionId(open.id);
    setRecovered(null);
  }, []);

  const resumeRecovered = React.useCallback(() => {
    if (!recovered) return;
    adoptRecovered(recovered);
    setFinishedAt(null);
    setElapsedSeconds(null);
    setState("ACTIVE");
    restoreProgressive(recovered.durationSeconds); // starts paused
    router.push("/session");
  }, [recovered, adoptRecovered, restoreProgressive, router]);

  const reviewRecovered = React.useCallback(() => {
    if (!recovered) return;
    const secs = Math.max(1, recovered.durationSeconds);
    adoptRecovered(recovered);
    setElapsedSeconds(secs);
    setFinishedAt(new Date(new Date(recovered.startedAt).getTime() + secs * 1000));
    setState("REVIEW");
    router.push("/session");
  }, [recovered, adoptRecovered, router]);

  const discardRecovered = React.useCallback(async () => {
    if (!recovered) return;
    try {
      await cancelSession(recovered.id);
      setRecovered(null);
      toast.info(t("session.discarded"));
    } catch (err) {
      toast.error(t("session.discardFailed"), err instanceof Error ? err.message : undefined);
    }
  }, [recovered, toast, t]);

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

  // Native notification when a Pomodoro focus/break ends (the window may be minimized).
  const prevPhase = React.useRef(pomodoro.phase);
  const notificationsOn = settings?.notificationsEnabled !== false;
  React.useEffect(() => {
    const prev = prevPhase.current;
    prevPhase.current = pomodoro.phase;
    // completed === 0 means a fresh start (phase reset), not a real transition.
    if (prev === pomodoro.phase || !isPomodoro || !pomodoro.isActive || pomodoro.completedPomodoros === 0) return;
    if (!notificationsOn) return;
    if (pomodoro.phase === "WORK") notify(t("notify.breakOver"), t("notify.breakOverBody"));
    else if (pomodoro.phase === "SHORT_BREAK") notify(t("notify.focusDone"), t("notify.shortBreakBody"));
    else notify(t("notify.focusDone"), t("notify.longBreakBody"));
  }, [pomodoro.phase, pomodoro.isActive, pomodoro.completedPomodoros, isPomodoro, notificationsOn, t]);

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
      <SessionClockContext.Provider value={clock}>
        {children}
        <SessionRecoveryDialog
          session={recovered}
          onResume={resumeRecovered}
          onReview={reviewRecovered}
          onDiscard={discardRecovered}
        />
      </SessionClockContext.Provider>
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
