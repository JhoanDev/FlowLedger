"use client";

import * as React from "react";
import { Pause, Play, SkipForward, Square } from "lucide-react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useActiveSession, useSessionClock } from "@/providers/session-provider";
import { FocusStage, RoundButton, TimerDigits, TimerRing, TimerStatus, useSpaceToggle } from "./focus-stage";

interface PomodoroDisplayProps {
  workSeconds: number;
  shortBreakSeconds: number;
  longBreakSeconds: number;
  cyclesBeforeLongBreak: number;
  /** Chips describing the session (type, project, tags). */
  context?: React.ReactNode;
}

function CycleDots({ completed, total }: { completed: number; total: number }) {
  // Dots filled for pomodoros completed in the current round.
  const filled = completed > 0 && completed % total === 0 ? total : completed % total;
  return (
    <span className="flex items-center gap-1.5" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <motion.span
          key={i}
          className={cn("h-1.5 w-1.5 rounded-full", i < filled ? "bg-primary" : "bg-muted-foreground/30")}
          animate={{ scale: i === filled - 1 ? [1, 1.5, 1] : 1 }}
          transition={{ duration: 0.4 }}
        />
      ))}
    </span>
  );
}

/** Pomodoro timer. State lives in the SessionProvider; props only size the ring. */
export function PomodoroDisplay({
  workSeconds,
  shortBreakSeconds,
  longBreakSeconds,
  cyclesBeforeLongBreak,
  context,
}: PomodoroDisplayProps) {
  const { t } = useTranslation();
  const { toggle, end, skipBreak } = useActiveSession();
  const {
    seconds,
    formattedTime,
    phase,
    completedPomodoros,
    accumulatedWorkSeconds,
    formattedAccumulated,
    isActive,
    running,
    statusLabel: status,
  } = useSessionClock();

  const isBreak = phase !== "WORK";
  useSpaceToggle(toggle);

  const phaseTotal = phase === "WORK" ? workSeconds : phase === "SHORT_BREAK" ? shortBreakSeconds : longBreakSeconds;
  const round = Math.floor(completedPomodoros / cyclesBeforeLongBreak) + 1;

  return (
    <FocusStage running={running}>
      <div className="flex flex-col items-center gap-8">
        {context}

        <TimerRing
          progress={phaseTotal > 0 ? 1 - seconds / phaseTotal : 0}
          cycleKey={`${phase}-${completedPomodoros}`}
          tone={isBreak ? "success" : "primary"}
        >
          <span className="mb-3 flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
            <CycleDots completed={completedPomodoros} total={cyclesBeforeLongBreak} />
            {t("session.pomodoroRound", { n: round })}
          </span>
          <TimerDigits value={formattedTime} dimmed={!running} />
          <TimerStatus label={status} running={running} tone={isBreak ? "success" : "primary"} />
          <span
            className={cn(
              "mt-1.5 h-4 text-[11px] tabular-nums text-muted-foreground transition-opacity duration-300",
              accumulatedWorkSeconds > 0 ? "opacity-100" : "opacity-0"
            )}
          >
            {t("session.pomodoroAccumulated", { time: formattedAccumulated })}
          </span>
        </TimerRing>

        <div className="flex items-center gap-5">
          <RoundButton label={t("session.pomodoroEndSession")} onClick={end}>
            <Square className="h-4 w-4 fill-current" />
          </RoundButton>
          <RoundButton
            label={running ? t("session.pause") : isActive ? t("session.resume") : t("session.start")}
            onClick={toggle}
            variant="primary"
            size="lg"
          >
            {running ? <Pause className="h-6 w-6 fill-current" /> : <Play className="ml-0.5 h-6 w-6 fill-current" />}
          </RoundButton>
          {isBreak && isActive ? (
            <RoundButton label={t("session.pomodoroSkipBreak")} onClick={skipBreak}>
              <SkipForward className="h-4 w-4" />
            </RoundButton>
          ) : (
            <span className="h-12 w-12" aria-hidden />
          )}
        </div>

        <p className="text-[11px] text-muted-foreground">{t("session.shortcutHint")}</p>
      </div>
    </FocusStage>
  );
}
