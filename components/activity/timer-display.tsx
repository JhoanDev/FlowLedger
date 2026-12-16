"use client";

import { Pause, Play, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useActiveSession, useSessionClock } from "@/providers/session-provider";
import { FocusStage, RoundButton, TimerDigits, TimerRing, TimerStatus, useSpaceToggle } from "./focus-stage";

interface TimerDisplayProps {
  /** Chips describing the session (type, project, tags). */
  context?: React.ReactNode;
}

/** Progressive (count-up) timer. State lives in the SessionProvider. */
export function TimerDisplay({ context }: TimerDisplayProps) {
  const { t } = useTranslation();
  const { toggle, end } = useActiveSession();
  const { seconds, formattedTime, isActive, running, statusLabel } = useSessionClock();

  useSpaceToggle(toggle);

  const progress = (seconds % 60) / 60;
  const cycleKey = Math.floor(seconds / 60);

  return (
    <FocusStage running={running}>
      <div className="flex flex-col items-center gap-8">
        {context}

        <TimerRing progress={progress} cycleKey={cycleKey}>
          <TimerDigits value={formattedTime} dimmed={!running} />
          <TimerStatus label={statusLabel} running={running} />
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
