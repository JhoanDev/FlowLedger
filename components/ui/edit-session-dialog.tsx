"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SessionTypeToggle } from "@/components/activity/session-type-toggle";
import { ProjectSelector } from "@/components/activity/project-selector";
import { TagSelector } from "@/components/activity/tag-selector";
import { StarRatingInput } from "@/components/activity/session-review-form";
import { useAsync } from "@/hooks/use-async";
import { cn } from "@/lib/utils";
import { toLocalISODate } from "@/lib/format";
import { getProjects } from "@/services/projects";
import { getTags } from "@/services/tags";
import { updateSession } from "@/services/sessions";
import { emitSessionsChanged } from "@/lib/sessions-events";
import { useToast } from "@/providers/toast-provider";
import type { ActivityEntry, SessionType } from "@/types";

interface EditSessionDialogProps {
  activity: ActivityEntry;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Edits a saved session: type, project/tags, date, start time, duration, rating and notes. Mount only while open. */
export function EditSessionDialog({ activity, open, onOpenChange, onSaved }: EditSessionDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const startedAt = React.useMemo(() => new Date(activity.startedAt), [activity.startedAt]);

  const [type, setType] = React.useState<SessionType>(activity.type);
  const [projectId, setProjectId] = React.useState<number | null>(activity.projectId);
  const [tagIds, setTagIds] = React.useState<number[]>(activity.tags.map((tag) => tag.id));
  const [date, setDate] = React.useState(() => toLocalISODate(startedAt));
  const [time, setTime] = React.useState(() => `${pad(startedAt.getHours())}:${pad(startedAt.getMinutes())}`);
  const [minutes, setMinutes] = React.useState(() => String(Math.max(1, Math.round(activity.durationSeconds / 60))));
  const [rating, setRating] = React.useState(activity.rating ?? 0);
  const [notes, setNotes] = React.useState(activity.notes);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const titleId = React.useId();
  const notesId = React.useId();
  const minutesId = React.useId();

  const projects = useAsync(getProjects);
  const tags = useAsync(getTags);

  const durationMin = parseInt(minutes, 10);
  const valid = rating > 0 && durationMin > 0 && (type === "WORK" ? projectId !== null : tagIds.length > 0);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      // Wall-clock inputs in the user's timezone, stored as UTC (same as new sessions).
      const started = new Date(`${date}T${time}:00`);
      // Keep the original seconds when the minute-level duration was not touched.
      const unchanged = durationMin === Math.max(1, Math.round(activity.durationSeconds / 60));
      await updateSession(activity.id, {
        type,
        projectId: type === "WORK" ? projectId : null,
        tagIds,
        durationSeconds: unchanged ? activity.durationSeconds : durationMin * 60,
        startedAt: started.toISOString(),
        rating,
        notes,
      });
      toast.success(t("toast.reviewUpdated"));
      emitSessionsChanged();
      onOpenChange(false);
      onSaved();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : t("toast.tryAgain"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      dismissible={!saving}
      labelledBy={titleId}
      className={cn("max-h-[90vh] max-w-lg overflow-y-auto", type === "WORK" ? "theme-work" : "theme-study")}
    >
      <DialogHeader>
        <DialogTitle id={titleId}>{t("session.editSession")}</DialogTitle>
        <DialogDescription>{t("session.editSessionDesc")}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-2">
        <SessionTypeToggle value={type} onChange={(v) => { setType(v); setError(null); }} />

        {type === "WORK" ? (
          <Field label={t("session.project")}>
            <ProjectSelector
              value={projectId}
              onChange={setProjectId}
              projects={projects.data ?? []}
              isLoading={projects.isLoading}
              error={projects.error}
              onRetry={projects.refetch}
            />
          </Field>
        ) : (
          <Field label={t("session.tags")}>
            <TagSelector
              selectedIds={tagIds}
              onChange={setTagIds}
              tags={tags.data ?? []}
              isLoading={tags.isLoading}
              error={tags.error}
              onRetry={tags.refetch}
            />
          </Field>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label={t("common.date")} className="col-span-2 sm:col-span-1">
            <DatePicker value={date} onChange={setDate} />
          </Field>
          <Field label={t("session.startedAt")}>
            <TimePicker value={time} onChange={setTime} />
          </Field>
          <Field label={`${t("logbook.duration")} (${t("session.minutesShort")})`} htmlFor={minutesId}>
            <Input
              id={minutesId}
              inputMode="numeric"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))}
              className="text-center tabular-nums"
            />
          </Field>
        </div>

        <Field label={t("session.rating")}>
          <StarRatingInput value={rating} onChange={setRating} />
        </Field>
        <Field label={t("session.notes")} htmlFor={notesId}>
          <textarea
            id={notesId}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            className="w-full resize-none rounded-md border border-input bg-background/40 px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
          />
        </Field>
        {error && <FormError>{error}</FormError>}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
          {t("common.cancel")}
        </Button>
        <Button onClick={handleSave} disabled={!valid} loading={saving}>
          {!saving && <Check className="h-4 w-4" />}
          {t("session.save")}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
