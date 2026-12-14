"use client";

import * as React from "react";
import { Pause, Play, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSessionTimer } from "@/hooks/use-session-timer";
import { FocusStage, RoundButton, TimerDigits, TimerRing, TimerStatus, useSpaceToggle } from "./focus-stage";
import type { TimerMode } from "@/types";

interface TimerDisplayProps {
  initialSeconds?: number;
  mode?: TimerMode;
  /** Start counting on mount (the user already pressed "Start session"). */
  autoStart?: boolean;
  /** Chips describing the session (type, project, tags). */
  context?: React.ReactNode;
  onFinish?: (elapsedSeconds: number) => void;
}

export function TimerDisplay({
  initialSeconds = 0,
  mode = "PROGRESSIVE",
  autoStart = true,
  context,
  onFinish,
}: TimerDisplayProps) {
  const { t } = useTranslation();
  const { seconds, formattedTime, isActive, isPaused, start, pause, resume, stop } = useSessionTimer({
    initialSeconds,
    mode,
    onTimerComplete: onFinish,
  });

  React.useEffect(() => {
    if (autoStart) start();
  }, [autoStart, start]);

  const running = isActive && !isPaused;
  const toggle = () => (!isActive ? start() : isPaused ? resume() : pause());
  useSpaceToggle(toggle);

  const end = () => {
    const elapsed = mode === "PROGRESSIVE" ? seconds : initialSeconds - seconds;
    stop();
    onFinish?.(elapsed);
  };

  const status = !isActive ? t("session.pomodoroReady") : isPaused ? t("session.statusPaused") : t("session.statusActive");
  const progress = mode === "PROGRESSIVE" ? (seconds % 60) / 60 : initialSeconds > 0 ? 1 - seconds / initialSeconds : 0;
  const cycleKey = mode === "PROGRESSIVE" ? Math.floor(seconds / 60) : "countdown";

  return (
    <FocusStage running={running} documentTitle={`${formattedTime} · ${status} — FlowLedger`}>
      <div className="flex flex-col items-center gap-8">
        {context}

        <TimerRing progress={progress} cycleKey={cycleKey}>
          <TimerDigits value={formattedTime} dimmed={!running} />
          <TimerStatus label={status} running={running} />
        </TimerRing>

        <div className="flex items-center gap-5">
          <RoundButton label={t("session.end")} onClick={end}>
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
          {/* Keeps the primary button centred. */}
          <span className="h-12 w-12" aria-hidden />
        </div>

        <p className="text-[11px] text-muted-foreground">{t("session.shortcutHint")}</p>
      </div>
    </FocusStage>
  );
}
