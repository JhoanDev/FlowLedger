"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Hourglass, Minus, Play, Plus, Timer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SessionTypeToggle } from "./session-type-toggle";
import { TagSelector } from "./tag-selector";
import { ProjectSelector } from "./project-selector";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useAsync } from "@/hooks/use-async";
import { getProjects } from "@/services/projects";
import { getTags } from "@/services/tags";
import type { SessionType, TimerMode, SessionStartConfig } from "@/types";
import type { SessionPreset } from "@/lib/navigation-intent";

interface SessionConfigFormProps {
  onStart?: (config: SessionStartConfig) => void;
  /** Initial values (command palette, "start session" links...). */
  preset?: SessionPreset;
}

/** Seconds from a preset → whole minutes for the steppers (fallback when absent). */
const toMin = (secs: number | null | undefined, fallback: number) =>
  secs ? Math.max(1, Math.round(secs / 60)) : fallback;

const collapse = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: { duration: duration.base, ease: ease.out },
};

interface StepperProps {
  label: string;
  value: number;
  unit: string;
  step: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}

/** Numeric stepper: type, use −/+, arrow keys or the mouse wheel. */
function Stepper({ label, value, unit, step, min, max, onChange }: StepperProps) {
  const { t } = useTranslation();
  const id = React.useId();
  const wheelRef = React.useRef<HTMLDivElement>(null);
  const latest = React.useRef({ value, step, min, max, onChange });
  React.useLayoutEffect(() => {
    latest.current = { value, step, min, max, onChange };
  });

  React.useEffect(() => {
    const el = wheelRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      const s = latest.current;
      s.onChange(Math.min(s.max, Math.max(s.min, s.value + (e.deltaY < 0 ? s.step : -s.step))));
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, []);

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const iconBtn =
    "flex h-full w-7 shrink-0 items-center justify-center text-muted-foreground transition-colors duration-150 hover:text-foreground disabled:opacity-30 outline-none focus-visible:text-foreground";

  return (
    <Field label={label} htmlFor={id} className="min-w-0">
      <div
        ref={wheelRef}
        className="flex h-9 items-center rounded-md border border-input bg-background/40 transition-[border-color,box-shadow] duration-150 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 hover:border-muted-foreground/40"
      >
        <button type="button" tabIndex={-1} aria-label={t("session.decrease")} className={iconBtn} disabled={value <= min} onClick={() => onChange(clamp(value - step))}>
          <Minus className="h-3 w-3" />
        </button>
        <input
          id={id}
          role="spinbutton"
          inputMode="numeric"
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
          value={value}
          onChange={(e) => {
            const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
            if (!isNaN(n)) onChange(clamp(n));
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") { e.preventDefault(); onChange(clamp(value + step)); }
            if (e.key === "ArrowDown") { e.preventDefault(); onChange(clamp(value - step)); }
          }}
          className="h-full w-full min-w-0 bg-transparent text-center text-sm font-medium tabular-nums text-foreground outline-none"
        />
        <span className="shrink-0 text-[11px] text-muted-foreground">{unit}</span>
        <button type="button" tabIndex={-1} aria-label={t("session.increase")} className={iconBtn} disabled={value >= max} onClick={() => onChange(clamp(value + step))}>
          <Plus className="h-3 w-3" />
        </button>
      </div>
    </Field>
  );
}

export function SessionConfigForm({ onStart, preset }: SessionConfigFormProps) {
  const { t } = useTranslation();
  const [sessionType, setSessionType] = React.useState<SessionType>(preset?.type ?? "WORK");
  const [timerMode, setTimerMode] = React.useState<TimerMode>(preset?.timerMode ?? "PROGRESSIVE");

  // Pomodoro config in minutes (converted to seconds on submit)
  const [focusMin, setFocusMin] = React.useState(() => toMin(preset?.plannedDurationSeconds, 25));
  const [shortMin, setShortMin] = React.useState(() => toMin(preset?.shortBreakSeconds, 5));
  const [longMin, setLongMin] = React.useState(() => toMin(preset?.longBreakSeconds, 15));
  const [cycles, setCycles] = React.useState(preset?.cyclesBeforeLongBreak ?? 4);

  const [projectId, setProjectId] = React.useState<number | null>(preset?.projectId ?? null);
  const [tagIds, setTagIds] = React.useState<number[]>(preset?.tagIds ?? []);
  const [validationError, setValidationError] = React.useState<string | null>(null);

  const projects = useAsync(getProjects);
  const tags = useAsync(getTags);

  const handleTypeChange = (type: SessionType) => {
    setSessionType(type);
    setValidationError(null);
  };

  const handleShortMinChange = (v: number) => {
    setShortMin(v);
    if (v >= focusMin) setFocusMin(v + 5);
    if (v >= longMin) setLongMin(v + 5);
  };

  const handleFocusMinChange = (v: number) => {
    setFocusMin(v);
    if (v <= shortMin) setShortMin(v - 1);
  };

  const handleStart = () => {
    if (sessionType === "WORK" && projectId === null) return setValidationError(t("session.errorProjectRequired"));
    if (sessionType === "STUDY" && tagIds.length === 0) return setValidationError(t("session.errorTagRequired"));
    if (timerMode === "POMODORO" && focusMin <= shortMin) return setValidationError(t("session.errorFocusTooShort"));
    if (timerMode === "POMODORO" && longMin <= shortMin) return setValidationError(t("session.errorLongBreakTooShort"));
    setValidationError(null);
    onStart?.({
      type: sessionType,
      timerMode,
      plannedDurationSeconds: timerMode === "POMODORO" ? focusMin * 60 : null,
      projectId: sessionType === "WORK" ? projectId : null,
      tagIds,
      ...(timerMode === "POMODORO" && {
        shortBreakSeconds: shortMin * 60,
        longBreakSeconds: longMin * 60,
        cyclesBeforeLongBreak: cycles,
      }),
    });
  };

  const min = t("session.minutesShort");

  return (
    <Card
      className={cn(
        "flex h-full flex-col transition-colors duration-500",
        sessionType === "STUDY" ? "theme-study" : "theme-work"
      )}
    >
      <CardHeader>
        <CardTitle>
          <Timer className="text-primary" />
          {t("session.configureTitle")}
        </CardTitle>
        <CardDescription>{t("session.configureTimer")}</CardDescription>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col gap-5 desktop:overflow-y-auto">
        <SessionTypeToggle value={sessionType} onChange={handleTypeChange} />

        <Field label={t("session.timerMode")}>
          <SegmentedControl<TimerMode>
            fullWidth
            value={timerMode}
            onChange={setTimerMode}
            aria-label={t("session.timerMode")}
            options={[
              { value: "PROGRESSIVE", label: t("session.progressive"), icon: Timer },
              { value: "POMODORO", label: t("session.pomodoro"), icon: Hourglass },
            ]}
          />
        </Field>

        <AnimatePresence initial={false}>
          {timerMode === "POMODORO" && (
            <motion.div key="pomodoro" {...collapse} className="-mt-2 shrink-0 overflow-hidden">
              <div className="@container space-y-2.5 rounded-lg border border-border bg-muted/30 p-3">
                <div className="grid grid-cols-2 gap-2.5 @sm:grid-cols-4">
                  <Stepper label={t("session.pomodoroFocus")} value={focusMin} unit={min} step={5} min={shortMin + 1} max={120} onChange={handleFocusMinChange} />
                  <Stepper label={t("session.pomodoroShortBreak")} value={shortMin} unit={min} step={1} min={1} max={30} onChange={handleShortMinChange} />
                  <Stepper label={t("session.pomodoroLongBreak")} value={longMin} unit={min} step={5} min={shortMin + 1} max={60} onChange={setLongMin} />
                  <Stepper label={t("session.pomodoroCycles")} value={cycles} unit="×" step={1} min={1} max={8} onChange={setCycles} />
                </div>
                <p className="text-[11px] leading-4 text-muted-foreground">
                  {t("session.pomodoroCycleSummary", { focus: focusMin, short: shortMin, long: longMin, cycles })}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {sessionType === "WORK" && (
            <motion.div key="project" {...collapse} className="shrink-0 overflow-hidden">
              <Field label={t("session.project")}>
                <ProjectSelector
                  value={projectId}
                  onChange={(v) => { setProjectId(v); setValidationError(null); }}
                  projects={projects.data ?? []}
                  isLoading={projects.isLoading}
                  error={projects.error}
                  onRetry={projects.refetch}
                />
              </Field>
            </motion.div>
          )}
        </AnimatePresence>

        <Field label={t("session.tags")}>
          <TagSelector
            selectedIds={tagIds}
            onChange={(v) => { setTagIds(v); setValidationError(null); }}
            tags={tags.data ?? []}
            isLoading={tags.isLoading}
            error={tags.error}
            onRetry={tags.refetch}
          />
        </Field>

      </CardContent>

      {/* Pinned footer: the start button (and its error) stay reachable while the fields scroll. */}
      <div className="shrink-0 space-y-3 px-4 pb-4 xl:px-5 xl:pb-5">
        <AnimatePresence initial={false}>
          {validationError && (
            <motion.div key="error" {...collapse} className="shrink-0 overflow-hidden">
              <FormError>
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                {validationError}
              </FormError>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="border-t border-border pt-4">
          <Button className="w-full" size="lg" onClick={handleStart}>
            <Play className="h-4 w-4 fill-current" />
            {t("session.start")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
