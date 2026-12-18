"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, CheckCircle2, Copy, Pencil, Play, Plus, Target, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { SessionTypeToggle } from "@/components/activity/session-type-toggle";
import { PillsEmpty, PillsError, SelectablePill } from "@/components/activity/selectable-pill";
import { useFormatters } from "@/hooks/use-formatters";
import type { WeeklyGoal, WeeklyGoalInput, SessionType, Project, Tag } from "@/types";
import type { GoalPreset } from "@/lib/navigation-intent";
import { useAppNavigate } from "@/hooks/use-app-navigate";

interface CurrentWeekGoalsProps {
  goals: WeeklyGoal[] | null;
  projects: Project[];
  tags: Tag[];
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** Loading projects/tags for the add form failed. */
  optionsError?: string | null;
  /** Opens the add form pre-filled (bump `addPresetKey` to apply again). */
  addPreset?: GoalPreset | null;
  addPresetKey?: number;
  onRetryOptions?: () => void;
  onAdd: (input: WeeklyGoalInput) => Promise<void> | void;
  onEdit: (id: number, data: { targetHours?: number }) => Promise<void> | void;
  onRemove: (id: number) => Promise<void> | void;
  /** Copies last week's goals into this (empty) week. */
  onCopyPrevious?: () => Promise<void> | void;
}

/* ─── Add goal form ─────────────────────────────────────────────── */

function AddGoalForm({
  projects,
  tags,
  optionsError,
  onRetryOptions,
  preset,
  onAdd,
  onClose,
}: {
  projects: Project[];
  tags: Tag[];
  optionsError?: string | null;
  onRetryOptions?: () => void;
  preset?: GoalPreset | null;
  onAdd: (input: WeeklyGoalInput) => Promise<void> | void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [type, setType] = React.useState<SessionType>(preset?.type ?? "WORK");
  const [selectedId, setSelectedId] = React.useState<number | null>(
    (preset?.type === "STUDY" ? preset.tagId : preset?.projectId) ?? null
  );
  const [targetHours, setTargetHours] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const hoursId = React.useId();

  const options = type === "WORK" ? projects : tags;
  const hours = parseInt(targetHours, 10);
  const valid = selectedId !== null && !isNaN(hours) && hours > 0 && hours <= 168;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    try {
      await onAdd({
        type,
        targetHours: hours,
        projectId: type === "WORK" ? selectedId : null,
        tagId: type === "STUDY" ? selectedId : null,
      });
      onClose();
    } catch {
      // Keep the form open so the user can retry; the page shows a toast.
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className={cn("space-y-4 rounded-lg border border-border bg-muted/30 p-4", type === "WORK" ? "theme-work" : "theme-study")}
    >
      <SessionTypeToggle
        value={type}
        onChange={(v) => {
          setType(v);
          setSelectedId(null);
        }}
      />

      <Field label={t(type === "WORK" ? "session.project" : "session.tags")}>
        {optionsError ? (
          <PillsError onRetry={onRetryOptions} />
        ) : options.length === 0 ? (
          <PillsEmpty message={t(type === "WORK" ? "session.noProjectsYet" : "session.noTagsYet")} />
        ) : (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("goals.selectTarget")}>
            {options.map((opt) => (
              <SelectablePill
                key={opt.id}
                label={opt.name}
                color={opt.color}
                selected={selectedId === opt.id}
                onClick={() => setSelectedId(selectedId === opt.id ? null : opt.id)}
              />
            ))}
          </div>
        )}
      </Field>

      <div className="flex flex-wrap items-end gap-2">
        <Field label={t("goals.targetHours")} htmlFor={hoursId}>
          <div className="flex items-center gap-2">
            <Input
              id={hoursId}
              type="number"
              min={1}
              max={168}
              value={targetHours}
              onChange={(e) => setTargetHours(e.target.value)}
              placeholder={t("goals.targetPlaceholder")}
              className="w-24 text-center tabular-nums"
            />
            <span className="text-[13px] text-muted-foreground">{t("goals.hoursPerWeek")}</span>
          </div>
        </Field>
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={!valid} loading={saving}>
            {!saving && <Check className="h-4 w-4" />}
            {t("goals.createGoal")}
          </Button>
        </div>
      </div>
    </form>
  );
}

/* ─── Goal row ──────────────────────────────────────────────────── */

function GoalRow({
  goal,
  color,
  onEdit,
  onRequestRemove,
}: {
  goal: WeeklyGoal;
  color?: string;
  onEdit: (id: number, data: { targetHours?: number }) => Promise<void> | void;
  onRequestRemove: (goal: WeeklyGoal) => void;
}) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const navigate = useAppNavigate();
  const [isEditing, setIsEditing] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState(String(goal.targetHours));

  const pct = goal.targetHours > 0 ? Math.min(100, Math.round((goal.currentHours / goal.targetHours) * 100)) : 0;
  const isComplete = goal.currentHours >= goal.targetHours;
  const isWork = goal.type === "WORK";
  const remaining = Math.max(0, goal.targetHours - goal.currentHours);

  const save = async () => {
    const hours = parseInt(editTarget, 10);
    if (!isNaN(hours) && hours > 0 && hours <= 168 && hours !== goal.targetHours) await onEdit(goal.id, { targetHours: hours });
    setIsEditing(false);
  };

  const iconBtn =
    "flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="group rounded-lg border border-border p-4 transition-colors duration-150 hover:border-muted-foreground/25">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
          <span className="truncate text-sm font-medium">{goal.label}</span>
          <Badge variant={isWork ? "work" : "study"}>{isWork ? t("session.work") : t("session.study")}</Badge>
          {isComplete && (
            <Badge variant="success">
              <CheckCircle2 aria-hidden />
              {t("goals.goalMet")}
            </Badge>
          )}
        </div>

        {isEditing ? (
          <div className="flex shrink-0 items-center gap-1">
            <Input
              type="number"
              min={1}
              max={168}
              autoFocus
              value={editTarget}
              aria-label={t("goals.targetHours")}
              onChange={(e) => setEditTarget(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
                if (e.key === "Escape") setIsEditing(false);
              }}
              className="h-8 w-16 text-center tabular-nums"
            />
            <Button size="icon-sm" variant="subtle" onClick={save} aria-label={t("common.save")}>
              <Check className="h-4 w-4" />
            </Button>
            <Button size="icon-sm" variant="ghost" onClick={() => setIsEditing(false)} aria-label={t("common.cancel")}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 no-hover:opacity-100">
            <button
              type="button"
              onClick={() =>
                navigate({
                  to: "/session",
                  panel: "config",
                  type: goal.type,
                  projectId: goal.type === "WORK" ? goal.projectId : null,
                  tagIds: goal.type === "STUDY" && goal.tagId !== null ? [goal.tagId] : [],
                })
              }
              aria-label={`${t("goals.startSession")}: ${goal.label}`}
              title={t("goals.startSession")}
              className={cn(iconBtn, "hover:bg-accent hover:text-foreground")}
            >
              <Play className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setEditTarget(String(goal.targetHours));
                setIsEditing(true);
              }}
              aria-label={`${t("common.edit")}: ${goal.label}`}
              className={cn(iconBtn, "hover:bg-accent hover:text-foreground")}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRequestRemove(goal)}
              aria-label={`${t("goals.deleteGoal")}: ${goal.label}`}
              className={cn(iconBtn, "hover:bg-destructive-muted hover:text-destructive-muted-foreground")}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <Progress
        value={pct}
        className="h-2"
        indicatorClassName={isComplete ? "bg-success" : isWork ? "bg-work" : "bg-study"}
        aria-label={goal.label}
      />

      <div className="mt-2 flex items-center justify-between text-xs tabular-nums text-muted-foreground">
        <span>
          <span className="font-medium text-foreground">{fmt.hours(goal.currentHours)}</span> / {goal.targetHours}h
          {!isComplete && <span> · {t("goals.remaining", { hours: fmt.hours(remaining) })}</span>}
        </span>
        <span className={cn("font-medium", isComplete ? "text-success" : "text-foreground")}>{pct}%</span>
      </div>
    </div>
  );
}

/* ─── Main ──────────────────────────────────────────────────────── */

export function CurrentWeekGoals({
  goals,
  projects,
  tags,
  isLoading,
  error,
  onRetry,
  optionsError,
  onRetryOptions,
  addPreset,
  addPresetKey = 0,
  onAdd,
  onEdit,
  onRemove,
  onCopyPrevious,
}: CurrentWeekGoalsProps) {
  const { t } = useTranslation();
  const [formOpen, setFormOpen] = React.useState(false);
  const [copying, setCopying] = React.useState(false);
  const handleCopyPrevious = async () => {
    setCopying(true);
    try {
      await onCopyPrevious?.();
    } finally {
      setCopying(false);
    }
  };
  // A new "create goal" intent opens the form (pre-filled via addPreset).
  const [seenPresetKey, setSeenPresetKey] = React.useState(addPresetKey);
  if (addPresetKey !== seenPresetKey) {
    setSeenPresetKey(addPresetKey);
    setFormOpen(true);
  }
  const [toRemove, setToRemove] = React.useState<WeeklyGoal | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const colorOf = (g: WeeklyGoal) =>
    g.type === "WORK" ? projects.find((p) => p.id === g.projectId)?.color : tags.find((x) => x.id === g.tagId)?.color;

  return (
    <Card className="flex h-full min-h-0 flex-col">
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>
          <Target className="text-primary" />
          {t("goals.weeklyGoals")}
          <span className="text-xs font-normal text-muted-foreground">· {t("goals.thisWeek")}</span>
        </CardTitle>
        {!formOpen && (
          <Button size="sm" variant="subtle" onClick={() => setFormOpen(true)} className="-my-1.5">
            <Plus className="h-3.5 w-3.5" />
            {t("goals.addGoal")}
          </Button>
        )}
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
        <AnimatePresence initial={false}>
          {formOpen && (
            <motion.div
              key="add-goal"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: duration.base, ease: ease.out }}
              className="shrink-0 overflow-hidden"
            >
              <AddGoalForm
                key={addPresetKey}
                preset={addPreset}
                projects={projects}
                tags={tags}
                optionsError={optionsError}
                onRetryOptions={onRetryOptions}
                onAdd={onAdd}
                onClose={() => setFormOpen(false)}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
          {error ? (
            <ErrorState message={error} onRetry={onRetry} />
          ) : isLoading || !goals ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-3 rounded-lg border border-border p-4">
                <div className="flex items-center justify-between">
                  <div className="shimmer h-4 w-40 rounded" />
                  <div className="shimmer h-4 w-12 rounded" />
                </div>
                <div className="shimmer h-2 w-full rounded-full" />
              </div>
            ))
          ) : goals.length === 0 ? (
            !formOpen && (
              <EmptyState
                icon={Target}
                title={t("goals.noGoals")}
                description={t("goals.noGoalsDesc")}
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => setFormOpen(true)}>
                      <Plus className="h-3.5 w-3.5" />
                      {t("goals.addGoal")}
                    </Button>
                    {onCopyPrevious && (
                      <Button size="sm" variant="ghost" loading={copying} onClick={handleCopyPrevious}>
                        {!copying && <Copy className="h-3.5 w-3.5" />}
                        {t("goals.copyLastWeek")}
                      </Button>
                    )}
                  </div>
                }
              />
            )
          ) : (
            <AnimatePresence initial={false}>
              {goals.map((goal) => (
                <motion.div
                  key={goal.id}
                  layout="position"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: duration.fast } }}
                  transition={{ duration: duration.base, ease: ease.out }}
                >
                  <GoalRow
                    goal={goal}
                    color={colorOf(goal)}
                    onEdit={onEdit}
                    onRequestRemove={(g) => {
                      setToRemove(g);
                      setConfirmOpen(true);
                    }}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>
      </CardContent>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tone="destructive"
        icon={Trash2}
        title={t("goals.deleteGoal")}
        description={toRemove && t("goals.deleteGoalDesc", { name: toRemove.label })}
        confirmLabel={t("common.delete")}
        onConfirm={async () => {
          if (toRemove) await onRemove(toRemove.id);
        }}
      />
    </Card>
  );
}
