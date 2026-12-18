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
import { formatDuration, toLocalISODate } from "@/lib/format";
import { useAsync } from "@/hooks/use-async";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { useFormatters } from "@/hooks/use-formatters";
import { useActiveSession } from "@/providers/session-provider";
import { useToast } from "@/providers/toast-provider";
import { getProjects } from "@/services/projects";
import { getTags } from "@/services/tags";
import { useIntent, type SessionPreset } from "@/lib/navigation-intent";
import type { SessionStartConfig, SessionReviewData } from "@/types";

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
      className="group flex h-full min-h-[320px] flex-col items-center justify-center gap-5 desktop:min-h-0 border-dashed bg-transparent p-8 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
  const navigateTo = useAppNavigate();
  const fmt = useFormatters();
  const session = useActiveSession();
  const { state: sessionState, config: sessionConfig, startedAt, finishedAt, elapsedSeconds, pauseSeconds } = session;

  const [activePanel, setActivePanel] = React.useState<ActivePanel>("config");

  const projects = useAsync(getProjects);
  const tags = useAsync(getTags);

  // Navigation intents (command palette, "start session" links): open a panel
  // pre-filled. Ignored while a session is running so the timer is never hijacked.
  const [preset, setPreset] = React.useState<SessionPreset | undefined>(undefined);
  const [presetKey, setPresetKey] = React.useState(0);
  const stateRef = React.useRef(sessionState);
  React.useLayoutEffect(() => {
    stateRef.current = sessionState;
  });
  useIntent("/session", (intent) => {
    if (stateRef.current !== "IDLE") return;
    setActivePanel(intent.panel);
    setPreset(intent);
    setPresetKey((k) => k + 1); // remount the forms with the new initial values
  });

  const handleSessionStarted = (config: SessionStartConfig) => {
    // Name + colour for the sidebar mini-timer: the project (WORK) or the first tag.
    const project = config.projectId !== null ? projects.data?.find((p) => p.id === config.projectId) : undefined;
    const firstTag = tags.data?.find((tag) => config.tagIds.includes(tag.id));
    const label = project ?? firstTag;
    session.start(config, label ? { name: label.name, color: label.color } : null);
  };

  const computeDuration = (end: Date) =>
    elapsedSeconds !== null
      ? elapsedSeconds
      : Math.max(1, Math.round((end.getTime() - (startedAt?.getTime() ?? end.getTime())) / 1000));

  const handleReviewSaved = async (data: SessionReviewData) => {
    const day = toLocalISODate(startedAt ?? new Date());
    try {
      await session.save(data);
      toast({
        title: t("toast.sessionSaved"),
        variant: "success",
        action: { label: t("toast.viewInLogbook"), onClick: () => navigateTo({ to: "/logbook", date: day }) },
      });
      router.push("/");
    } catch (error) {
      // Stay on the review screen so the session isn't lost; the user can retry.
      console.error("Failed to save session:", error);
      toast.error(t("toast.sessionSaveFailed"), error instanceof Error ? error.message : t("toast.tryAgain"));
    }
  };

  const handleReviewDiscarded = async () => {
    try {
      await session.discard();
      toast.info(t("session.discarded"));
    } catch (error) {
      toast.error(t("session.discardFailed"), error instanceof Error ? error.message : undefined);
      throw error; // keeps the confirm dialog open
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
    <dl className={cn("grid divide-x divide-border rounded-lg border border-border bg-muted/30", pauseSeconds > 0 ? "grid-cols-4" : "grid-cols-3")}>
      {[
        { label: t("session.startedAt"), value: fmt.time(startedAt.toISOString()) },
        { label: t("session.finishedAt"), value: fmt.time(finishedAt.toISOString()) },
        ...(pauseSeconds > 0 ? [{ label: t("session.pausedTime"), value: formatDuration(pauseSeconds), strong: false }] : []),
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
    <AppLayout title={sessionState === "ACTIVE" ? undefined : t("session.title")} fit>
      <div className={cn("flex h-full w-full flex-col transition-colors duration-500", themeClass)}>
        <AnimatePresence mode="wait">
          {sessionState === "IDLE" && (
            // Desktop: no page scroll. The two panels share the height; each form scrolls inside its card.
            <motion.div
              key="idle"
              {...stateTransition}
              className="grid grid-cols-1 gap-4 @4xl:grid-cols-2 desktop:h-full desktop:min-h-0 desktop:grid-cols-2 desktop:grid-rows-[minmax(0,1fr)] xl:gap-6"
            >
              <div className="flex min-h-[400px] flex-col desktop:min-h-0">
                <AnimatePresence mode="wait" initial={false}>
                  {activePanel === "config" ? (
                    <motion.div key="config-form" {...fade} className="h-full">
                      <SessionConfigForm key={presetKey} preset={preset} onStart={handleSessionStarted} />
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
              <div className="flex min-h-[400px] flex-col desktop:min-h-0">
                <AnimatePresence mode="wait" initial={false}>
                  {activePanel === "manual" ? (
                    <motion.div key="manual-form" {...fade} className="h-full">
                      <ManualSessionForm key={presetKey} preset={preset} onSaved={() => router.push("/")} />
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
                />
              ) : (
                <TimerDisplay context={context} />
              )}
            </motion.div>
          )}

          {sessionState === "REVIEW" && (
            <motion.div key="review" {...stateTransition} className="flex h-full items-start justify-center py-2 @xl:items-center">
              <SessionReviewForm onSave={handleReviewSaved} onDiscard={handleReviewDiscarded} summary={summary} className="max-w-lg" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AppLayout>
  );
}
