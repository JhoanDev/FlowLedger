"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ClipboardList, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SessionConfigForm } from "@/components/activity/session-config-form";
import { ManualSessionForm } from "@/components/activity/manual-session-form";
import { TimerDisplay } from "@/components/activity/timer-display";
import { PomodoroDisplay } from "@/components/activity/pomodoro-display";
import { SessionReviewForm } from "@/components/activity/session-review-form";
import { AppLayout } from "@/components/layout/app-layout";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EntityChip } from "@/components/sessions/session-item";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { formatDuration } from "@/lib/format";
import { useAsync } from "@/hooks/use-async";
import { useFormatters } from "@/hooks/use-formatters";
import { useSettings } from "@/providers/settings-provider";
import { useToast } from "@/providers/toast-provider";
import { saveManualSession } from "@/services/sessions";
import { getProjects } from "@/services/projects";
import { getTags } from "@/services/tags";
import { consumeSessionIntent, subscribeSessionIntent, type SessionIntent } from "@/lib/session-intent";
import type { SessionStartConfig, SessionReviewData, Session, SessionType } from "@/types";

type SessionState = "IDLE" | "ACTIVE" | "REVIEW";
type ActivePanel = "config" | "manual";

const stateTransition = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: duration.slow, ease: ease.out },
};

const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: duration.base },
};

/** Dashed placeholder that expands into one of the two panels. */
function PanelLauncher({
  icon: Icon,
  title,
  description,
  cta,
  onOpen,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  cta: string;
  onOpen: () => void;
}) {
  return (
    <Card
      interactive
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group flex h-full min-h-[320px] flex-col items-center justify-center gap-5 border-dashed bg-transparent p-8 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary-muted text-primary-muted-foreground transition-transform duration-200 group-hover:scale-105">
        <Icon className="h-6 w-6" />
      </span>
      <div className="space-y-1.5">
        <p className="text-base font-semibold tracking-tight">{title}</p>
        <p className="mx-auto max-w-[260px] text-[13px] leading-5 text-muted-foreground">{description}</p>
      </div>
      <span className="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground transition-colors duration-150 group-hover:border-primary/40 group-hover:text-primary">
        {cta}
      </span>
    </Card>
  );
}

export default function SessionPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const toast = useToast();
  const fmt = useFormatters();
  const { settings } = useSettings();

  const [sessionState, setSessionState] = React.useState<SessionState>("IDLE");
  const [sessionConfig, setSessionConfig] = React.useState<SessionStartConfig | null>(null);
  const [startedAt, setStartedAt] = React.useState<Date | null>(null);
  const [finishedAt, setFinishedAt] = React.useState<Date | null>(null);
  const [activePanel, setActivePanel] = React.useState<ActivePanel>("config");
  const [elapsedSeconds, setElapsedSeconds] = React.useState<number | null>(null);

  const projects = useAsync(getProjects);
  const tags = useAsync(getTags);

  // Command-palette intents ("Start study session", "Log past session").
  // Ignored while a session is running so the timer is never hijacked.
  const [presetType, setPresetType] = React.useState<SessionType | undefined>(undefined);
  const [presetKey, setPresetKey] = React.useState(0);
  const stateRef = React.useRef(sessionState);
  React.useLayoutEffect(() => {
    stateRef.current = sessionState;
  });
  React.useEffect(() => {
    const apply = (intent: SessionIntent) => {
      if (stateRef.current !== "IDLE") return;
      setActivePanel(intent.panel);
      if (intent.type) {
        setPresetType(intent.type);
        setPresetKey((k) => k + 1);
      }
    };
    const pending = consumeSessionIntent();
    if (pending) queueMicrotask(() => apply(pending));
    return subscribeSessionIntent(apply);
  }, []);

  React.useEffect(() => {
    // Strict mode: fullscreen while the timer runs.
    if (sessionState === "ACTIVE" && settings?.strictModeDefault) {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch((err) => {
          console.warn("Strict mode fullscreen request failed:", err);
        });
      }
    } else if (sessionState === "REVIEW" || sessionState === "IDLE") {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch((err) => {
          console.warn("Failed to exit fullscreen:", err);
        });
      }
    }
  }, [sessionState, settings?.strictModeDefault]);

  const handleSessionStarted = (config: SessionStartConfig) => {
    setSessionConfig(config);
    setStartedAt(new Date());
    setElapsedSeconds(null);
    setSessionState("ACTIVE");
  };

  const handleTimerFinished = (secs: number) => {
    setElapsedSeconds(secs);
    setFinishedAt(new Date());
    setSessionState("REVIEW");
  };

  const computeDuration = (end: Date) =>
    elapsedSeconds !== null
      ? elapsedSeconds
      : Math.max(1, Math.round((end.getTime() - (startedAt?.getTime() ?? end.getTime())) / 1000));

  const handleReviewSaved = async (data: SessionReviewData) => {
    if (!sessionConfig || !startedAt) {
      router.push("/");
      return;
    }

    const finalFinishedAt = finishedAt || new Date();
    const sessionPayload: Omit<Session, "id" | "createdAt"> = {
      type: sessionConfig.type,
      projectId: sessionConfig.projectId || null,
      timerMode: sessionConfig.timerMode,
      status: "COMPLETED",
      plannedDurationSeconds: sessionConfig.plannedDurationSeconds || null,
      durationSeconds: computeDuration(finalFinishedAt),
      startedAt: startedAt.toISOString(),
      finishedAt: finalFinishedAt.toISOString(),
      rating: data.rating,
      notes: data.notes || "",
    };

    try {
      await saveManualSession(sessionPayload, sessionConfig.tagIds);
      toast.success(t("toast.sessionSaved"));
      router.push("/");
    } catch (error) {
      // Stay on the review screen so the session isn't lost; the user can retry.
      console.error("Failed to save session:", error);
      toast.error(t("toast.sessionSaveFailed"), t("toast.tryAgain"));
    }
  };

  const themeClass =
    sessionState !== "IDLE" && sessionConfig ? (sessionConfig.type === "STUDY" ? "theme-study" : "theme-work") : undefined;

  /* Chips shown above the timer: type, project and tags. */
  const project = sessionConfig ? projects.data?.find((x) => x.id === sessionConfig.projectId) : undefined;
  const context = sessionConfig && (
    <div className="flex max-w-[90vw] flex-wrap items-center justify-center gap-1.5">
      <Badge variant={sessionConfig.type === "WORK" ? "work" : "study"} className="px-2 text-xs">
        {sessionConfig.type === "WORK" ? t("session.work") : t("session.study")}
      </Badge>
      {project && <EntityChip name={project.name} color={project.color} className="bg-card/60 text-xs text-foreground" />}
      {tags.data
        ?.filter((tag) => sessionConfig.tagIds.includes(tag.id))
        .map((tag) => (
          <EntityChip key={tag.id} name={tag.name} color={tag.color} className="bg-card/60 text-xs" />
        ))}
    </div>
  );

  const summary = startedAt && finishedAt && (
    <dl className="grid grid-cols-3 divide-x divide-border rounded-lg border border-border bg-muted/30">
      {[
        { label: t("session.startedAt"), value: fmt.time(startedAt.toISOString()) },
        { label: t("session.finishedAt"), value: fmt.time(finishedAt.toISOString()) },
        { label: t("session.totalTime"), value: formatDuration(computeDuration(finishedAt)), strong: true },
      ].map((row) => (
        <div key={row.label} className="px-3 py-2.5 text-center">
          <dt className="text-[11px] text-muted-foreground">{row.label}</dt>
          <dd className={cn("mt-0.5 text-sm font-medium tabular-nums", row.strong && "text-primary")}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <AppLayout title={sessionState === "ACTIVE" ? undefined : t("session.title")}>
      <div className={cn("flex h-auto w-full flex-col transition-colors duration-500 lg:h-full", themeClass)}>
        <AnimatePresence mode="wait">
          {sessionState === "IDLE" && (
            <motion.div key="idle" {...stateTransition} className="grid h-auto grid-cols-1 gap-4 lg:h-full lg:min-h-0 lg:grid-cols-2 xl:gap-6">
              <div className="flex min-h-[400px] flex-col lg:min-h-0">
                <AnimatePresence mode="wait" initial={false}>
                  {activePanel === "config" ? (
                    <motion.div key="config-form" {...fade} className="h-full">
                      <SessionConfigForm key={presetKey} initialType={presetType} onStart={handleSessionStarted} />
                    </motion.div>
                  ) : (
                    <motion.div key="config-preview" {...fade} className="h-full">
                      <PanelLauncher
                        icon={Play}
                        title={t("session.startSession")}
                        description={t("session.configureTimer")}
                        cta={t("session.clickToConfigure")}
                        onOpen={() => setActivePanel("config")}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className="flex min-h-[400px] flex-col lg:min-h-0">
                <AnimatePresence mode="wait" initial={false}>
                  {activePanel === "manual" ? (
                    <motion.div key="manual-form" {...fade} className="h-full">
                      <ManualSessionForm onSaved={() => router.push("/")} />
                    </motion.div>
                  ) : (
                    <motion.div key="manual-preview" {...fade} className="h-full">
                      <PanelLauncher
                        icon={ClipboardList}
                        title={t("session.logPastSession")}
                        description={t("session.recordPast")}
                        cta={t("session.clickToLog")}
                        onOpen={() => setActivePanel("manual")}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}

          {sessionState === "ACTIVE" && sessionConfig && (
            <motion.div key="timer" {...stateTransition} className="h-full">
              {sessionConfig.timerMode === "POMODORO" ? (
                <PomodoroDisplay
                  workSeconds={sessionConfig.plannedDurationSeconds ?? 25 * 60}
                  shortBreakSeconds={sessionConfig.shortBreakSeconds ?? 5 * 60}
                  longBreakSeconds={sessionConfig.longBreakSeconds ?? 15 * 60}
                  cyclesBeforeLongBreak={sessionConfig.cyclesBeforeLongBreak ?? 4}
                  context={context}
                  onFinish={handleTimerFinished}
                />
              ) : (
                <TimerDisplay mode="PROGRESSIVE" initialSeconds={0} context={context} onFinish={handleTimerFinished} />
              )}
            </motion.div>
          )}

          {sessionState === "REVIEW" && (
            <motion.div key="review" {...stateTransition} className="flex h-full items-start justify-center py-2 lg:items-center">
              <SessionReviewForm onSave={handleReviewSaved} summary={summary} className="max-w-lg" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AppLayout>
  );
}
