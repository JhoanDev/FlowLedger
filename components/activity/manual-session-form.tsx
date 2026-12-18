"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CalendarClock, Check, ClipboardList, Hourglass, Minus, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SessionTypeToggle } from "./session-type-toggle";
import { TagSelector } from "./tag-selector";
import { ProjectSelector } from "./project-selector";
import { StarRatingInput } from "./session-review-form";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { formatDuration, toLocalISODate } from "@/lib/format";
import { useAsync } from "@/hooks/use-async";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { emitSessionsChanged } from "@/lib/sessions-events";
import { useToast } from "@/providers/toast-provider";
import { getProjects } from "@/services/projects";
import { getTags } from "@/services/tags";
import { saveManualSession } from "@/services/sessions";
import type { SessionType } from "@/types";
import type { SessionPreset } from "@/lib/navigation-intent";

interface ManualSessionFormProps {
  onSaved?: () => void;
  /** Initial type/project/tags (command palette, "log session" links...). */
  preset?: SessionPreset;
}

type InputMode = "duration" | "exact";

const collapse = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: { duration: duration.base, ease: ease.out },
};

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export function ManualSessionForm({ onSaved, preset }: ManualSessionFormProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigateTo = useAppNavigate();

  const [sessionType, setSessionType] = React.useState<SessionType>(preset?.type ?? "WORK");
  const [projectId, setProjectId] = React.useState<number | null>(preset?.projectId ?? null);
  const [tagIds, setTagIds] = React.useState<number[]>(preset?.tagIds ?? []);

  const [inputMode, setInputMode] = React.useState<InputMode>("duration");
  const [durationMin, setDurationMin] = React.useState("60");
  const [date, setDate] = React.useState(() => toLocalISODate(new Date()));
  const [startTime, setStartTime] = React.useState(() => {
    const d = new Date();
    d.setHours(Math.max(0, d.getHours() - 1));
    return d.toTimeString().slice(0, 5);
  });
  const [endTime, setEndTime] = React.useState(() => new Date().toTimeString().slice(0, 5));

  const [rating, setRating] = React.useState(0);
  const [notes, setNotes] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);
  const [validationError, setValidationError] = React.useState<string | null>(null);
  const notesId = React.useId();
  const durationId = React.useId();

  const projects = useAsync(getProjects);
  const tags = useAsync(getTags);

  const isCrossDay = inputMode === "exact" && toMinutes(endTime) < toMinutes(startTime);

  const durationSeconds = React.useMemo(() => {
    if (inputMode === "duration") {
      const min = parseInt(durationMin, 10);
      return !isNaN(min) && min > 0 ? min * 60 : 0;
    }
    const diff = toMinutes(endTime) + (isCrossDay ? 24 * 60 : 0) - toMinutes(startTime);
    return diff > 0 ? diff * 60 : 0;
  }, [inputMode, durationMin, startTime, endTime, isCrossDay]);

  const adjustDuration = (delta: number) =>
    setDurationMin((prev) => {
      const current = parseInt(prev, 10);
      return Math.max(1, (isNaN(current) ? 0 : current) + delta).toString();
    });

  // Mouse wheel over the duration field nudges it by 5 minutes.
  const wheelRef = React.useRef<HTMLDivElement>(null);
  const adjustRef = React.useRef(adjustDuration);
  React.useLayoutEffect(() => {
    adjustRef.current = adjustDuration;
  });
  React.useEffect(() => {
    const el = wheelRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      adjustRef.current(e.deltaY < 0 ? 5 : -5);
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, [inputMode]);

  const canSave = durationSeconds > 0 && rating > 0;

  const handleSave = async () => {
    if (!canSave) return;
    if (sessionType === "WORK" && projectId === null) return setValidationError(t("session.errorProjectRequired"));
    if (sessionType === "STUDY" && tagIds.length === 0) return setValidationError(t("session.errorTagRequired"));
    setValidationError(null);
    setIsSaving(true);
    try {
      // The inputs are wall-clock times in the user's timezone: build a local
      // Date and serialise to UTC (same as timer sessions). The end is derived
      // from the duration, which also covers sessions crossing midnight.
      const started = new Date(`${date}T${startTime}:00`);
      const finished = new Date(started.getTime() + durationSeconds * 1000);

      await saveManualSession(
        {
          type: sessionType,
          projectId: sessionType === "WORK" ? projectId : null,
          timerMode: "PROGRESSIVE",
          status: "COMPLETED",
          plannedDurationSeconds: null,
          durationSeconds,
          startedAt: started.toISOString(),
          finishedAt: finished.toISOString(),
          rating,
          notes,
          pauseSeconds: 0,
        },
        tagIds
      );
      toast({
        title: t("toast.sessionSaved"),
        variant: "success",
        action: { label: t("toast.viewInLogbook"), onClick: () => navigateTo({ to: "/logbook", date }) },
      });
      emitSessionsChanged();
      onSaved?.();
    } catch (err) {
      console.error("Failed to save manual session:", err);
      toast.error(t("toast.sessionSaveFailed"), t("toast.tryAgain"));
    } finally {
      setIsSaving(false);
    }
  };

  const stepBtn =
    "flex h-full w-8 shrink-0 items-center justify-center text-muted-foreground transition-colors duration-150 hover:text-foreground";

  return (
    <Card className={cn("flex h-full flex-col transition-colors duration-500", sessionType === "STUDY" ? "theme-study" : "theme-work")}>
      <CardHeader>
        <CardTitle>
          <ClipboardList className="text-primary" />
          {t("session.logPastSession")}
        </CardTitle>
        <CardDescription>{t("session.recordPast")}</CardDescription>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col gap-5 desktop:overflow-y-auto">
        <SessionTypeToggle value={sessionType} onChange={(v) => { setSessionType(v); setValidationError(null); }} />

        <div className="space-y-3">
          <SegmentedControl<InputMode>
            size="sm"
            value={inputMode}
            onChange={setInputMode}
            aria-label={t("logbook.duration")}
            options={[
              { value: "duration", label: t("logbook.duration"), icon: Hourglass },
              { value: "exact", label: t("common.exact"), icon: CalendarClock },
            ]}
          />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <Field label={t("common.date")} className="col-span-2 sm:col-span-1">
              <DatePicker value={date} onChange={setDate} />
            </Field>
            <Field label={t("session.startedAt")}>
              <TimePicker value={startTime} onChange={setStartTime} />
            </Field>
            {inputMode === "duration" ? (
              <Field label={`${t("logbook.duration")} (${t("session.minutesShort")})`} htmlFor={durationId}>
                <div
                  ref={wheelRef}
                  className="flex h-10 items-center rounded-md border border-input bg-background/40 transition-[border-color,box-shadow] duration-150 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 hover:border-muted-foreground/40"
                >
                  <button type="button" tabIndex={-1} aria-label={t("session.decrease")} className={stepBtn} onClick={() => adjustDuration(-5)}>
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    id={durationId}
                    inputMode="numeric"
                    value={durationMin}
                    onChange={(e) => setDurationMin(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const n = parseInt(durationMin, 10);
                      setDurationMin(String(isNaN(n) || n < 1 ? 1 : n));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp") { e.preventDefault(); adjustDuration(5); }
                      if (e.key === "ArrowDown") { e.preventDefault(); adjustDuration(-5); }
                    }}
                    className="h-full w-full min-w-0 bg-transparent text-center text-sm font-medium tabular-nums text-foreground outline-none"
                  />
                  <button type="button" tabIndex={-1} aria-label={t("session.increase")} className={stepBtn} onClick={() => adjustDuration(5)}>
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </Field>
            ) : (
              <Field
                label={t("session.finishedAt")}
                action={
                  isCrossDay && (
                    <span className="rounded-sm bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">+1 {t("common.day")}</span>
                  )
                }
              >
                <TimePicker value={endTime} onChange={setEndTime} />
              </Field>
            )}
          </div>

          <p className="text-[13px] text-muted-foreground">
            {t("session.totalTime")}:{" "}
            <span className={cn("font-semibold tabular-nums", durationSeconds > 0 ? "text-primary" : "text-destructive")}>
              {durationSeconds > 0 ? formatDuration(durationSeconds) : "—"}
            </span>
          </p>
        </div>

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

        <Field label={t("logbook.rating")}>
          <StarRatingInput value={rating} onChange={setRating} />
        </Field>

        <Field label={t("session.notes")} htmlFor={notesId} className="flex min-h-[96px] flex-1 flex-col">
          <textarea
            id={notesId}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={`${t("session.notes")}… (${t("common.optional")})`}
            className="min-h-[72px] w-full flex-1 resize-none rounded-md border border-input bg-background/40 px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
          />
        </Field>

      </CardContent>

      {/* Pinned footer: the save button (and its error) stay reachable while the fields scroll. */}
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
          <Button className="w-full" size="lg" onClick={handleSave} disabled={!canSave} loading={isSaving}>
            {!isSaving && <Check className="h-4 w-4" />}
            {t("session.logPastSession")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
