"use client";

import * as React from "react";
import { BookOpen, Briefcase, Clock, Pencil, Repeat, Star, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { DeleteSessionDialog } from "@/components/ui/delete-session-dialog";
import { EditSessionDialog } from "@/components/ui/edit-session-dialog";
import { useFormatters } from "@/hooks/use-formatters";
import { useNow } from "@/hooks/use-now";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { usePendingSessionDeletes } from "@/lib/pending-session-deletes";
import { repeatIntent } from "@/lib/repeat-session";
import type { ActivityEntry } from "@/types";

/* ─── Small building blocks ─────────────────────────────────────── */

export function TypeIcon({ type, className }: { type: ActivityEntry["type"]; className?: string }) {
  const Icon = type === "WORK" ? Briefcase : BookOpen;
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
        type === "WORK" ? "bg-work-muted text-work-muted-foreground" : "bg-study-muted text-study-muted-foreground",
        className
      )}
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}

const chipClass =
  "inline-flex max-w-[140px] items-center gap-1.5 rounded-sm border border-border/70 px-1.5 py-0.5 text-[11px] font-medium leading-4 text-muted-foreground";

/**
 * Entity chip — colour comes from user data (project/tag hex), not the theme.
 * With `onClick` it becomes a link-like button (opens the project/tag).
 */
export function EntityChip({
  name,
  color,
  className,
  onClick,
  actionLabel,
}: {
  name: string;
  color?: string | null;
  className?: string;
  onClick?: () => void;
  /** Accessible name of the action (e.g. "Open project X"). */
  actionLabel?: string;
}) {
  const content = (
    <>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color ?? undefined }} />
      <span className="truncate">{name}</span>
    </>
  );
  if (!onClick) return <span className={cn(chipClass, className)}>{content}</span>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={actionLabel}
      title={actionLabel}
      className={cn(
        chipClass,
        "transition-colors duration-150 hover:border-muted-foreground/40 hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      {content}
    </button>
  );
}

/** Project/tag name used as the row title; a button when it can be opened. */
function EntityName({
  name,
  onOpen,
  actionLabel,
  className,
}: {
  name: string;
  onOpen?: () => void;
  actionLabel?: string;
  className?: string;
}) {
  if (!onOpen) return <span className={className}>{name}</span>;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={actionLabel}
      title={actionLabel}
      className={cn(
        "rounded-sm text-left decoration-muted-foreground/50 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      {name}
    </button>
  );
}

export function RatingStars({ rating, size = "sm" }: { rating: number | null; size?: "sm" | "md" }) {
  const { t } = useTranslation();
  if (!rating) return null;
  const cls = size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5";
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={t("session.ratingValue", { value: rating })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={cn(cls, n <= rating ? "fill-warning text-warning" : "fill-muted text-muted")}
        />
      ))}
    </span>
  );
}

/* ─── Session item ──────────────────────────────────────────────── */

interface SessionItemProps {
  activity: ActivityEntry;
  /** compact: single dense row (dashboard). detailed: card with notes (logbook, projects). */
  variant?: "compact" | "detailed";
  /** detailed only: prefix the time with the date (lists spanning many days). */
  showDate?: boolean;
  onDeleted?: () => void;
}

interface PrimaryLabel {
  name: string;
  color: string | null;
  onOpen?: () => void;
  actionLabel?: string;
}

/** Row title + chips; project and tags open their history in Projects & Tags. */
function useLabels(activity: ActivityEntry) {
  const { t } = useTranslation();
  const navigate = useAppNavigate();
  const typeLabel = activity.type === "WORK" ? t("session.work") : t("session.study");

  const openTag = (tag: ActivityEntry["tags"][number]) => ({
    onOpen: () => navigate({ to: "/projects", tab: "TAGS", tagId: tag.id }),
    actionLabel: t("session.openTag", { name: tag.name }),
  });

  const projectId = activity.projectId;
  const primary: PrimaryLabel =
    activity.projectName && projectId !== null
      ? {
          name: activity.projectName,
          color: activity.projectColor,
          onOpen: () => navigate({ to: "/projects", tab: "PROJECTS", projectId }),
          actionLabel: t("session.openProject", { name: activity.projectName }),
        }
      : activity.projectName
        ? { name: activity.projectName, color: activity.projectColor }
        : activity.tags[0]
          ? { name: activity.tags[0].name, color: activity.tags[0].color, ...openTag(activity.tags[0]) }
          : { name: typeLabel, color: null };
  const chips = (activity.projectName ? activity.tags : activity.tags.slice(1)).map((tag) => ({ ...tag, ...openTag(tag) }));
  return { typeLabel, primary, chips };
}

function RowAction({
  icon: Icon,
  label,
  onClick,
  destructive = false,
}: {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
  destructive?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-[calc(var(--radius)-2px)] text-muted-foreground",
        "transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        destructive
          ? "hover:bg-destructive-muted hover:text-destructive-muted-foreground"
          : "hover:bg-accent hover:text-foreground"
      )}
    >
      <Icon className="h-3.5 w-3.5" />
    </button>
  );
}

/**
 * Row actions. With a pointer they float over the row on hover/focus, so they
 * never take space from the title; without hover (touch) they sit inline and
 * stay visible. The caller positions it (absolute top/right, or in flow).
 */
function SessionActions({
  onEdit,
  onRepeat,
  onDelete,
  className,
}: {
  onEdit?: () => void;
  onRepeat: () => void;
  onDelete?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        "pointer-events-none flex items-center gap-0.5 rounded-md border border-border bg-popover p-0.5 opacity-0 shadow-soft",
        "transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100",
        "group-focus-within:pointer-events-auto group-focus-within:opacity-100",
        "no-hover:pointer-events-auto no-hover:border-transparent no-hover:bg-transparent no-hover:p-0 no-hover:opacity-100 no-hover:shadow-none",
        className
      )}
    >
      {onEdit && <RowAction icon={Pencil} label={t("session.editSession")} onClick={onEdit} />}
      <RowAction icon={Repeat} label={t("session.repeat")} onClick={onRepeat} />
      {onDelete && <RowAction icon={Trash2} label={t("session.deleteSession")} onClick={onDelete} destructive />}
    </div>
  );
}

export function SessionItem({ activity, variant = "compact", showDate = false, onDeleted }: SessionItemProps) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const now = useNow();
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);
  const { primary, chips } = useLabels(activity);
  const pendingDeletes = usePendingSessionDeletes();
  const navigate = useAppNavigate();
  const repeat = () => navigate(repeatIntent(activity));

  const dialog = (
    <DeleteSessionDialog
      sessionId={activity.id}
      open={confirmOpen}
      onOpenChange={setConfirmOpen}
      onDeleted={() => onDeleted?.()}
    />
  );

  const editDialog = editOpen && onDeleted && (
    <EditSessionDialog
      activity={activity}
      open
      onOpenChange={setEditOpen}
      onSaved={onDeleted}
    />
  );

  // Deleted but still inside the undo window.
  if (pendingDeletes.has(activity.id)) return null;

  if (variant === "compact") {
    const visibleChips = chips.slice(0, 1);
    const hidden = chips.length - visibleChips.length;
    return (
      <>
        <div className="@container">
        <div className="group relative flex items-center gap-3 rounded-md px-2 py-2 transition-colors duration-150 hover:bg-accent/50 focus-within:bg-accent/50">
          <TypeIcon type={activity.type} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: primary.color ?? undefined }} />
              {/* The primary label wins the space; chips shrink first. */}
              <EntityName
                name={primary.name}
                onOpen={primary.onOpen}
                actionLabel={primary.actionLabel}
                className="min-w-0 shrink-0 basis-auto truncate text-sm font-medium text-foreground [max-width:70%]"
              />
              <span className="hidden min-w-0 items-center gap-1 overflow-hidden @xs:flex">
                {visibleChips.map((tag) => (
                  <EntityChip
                    key={tag.id}
                    name={tag.name}
                    color={tag.color}
                    onClick={tag.onOpen}
                    actionLabel={tag.actionLabel}
                    className="min-w-0 shrink"
                  />
                ))}
                {hidden > 0 && <span className="shrink-0 text-[11px] text-muted-foreground">+{hidden}</span>}
              </span>
            </div>
            {activity.notes && (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{activity.notes}</p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-0.5 text-right transition-opacity duration-150 group-hover:opacity-0 group-focus-within:opacity-0 no-hover:opacity-100">
            <span className="text-sm font-medium tabular-nums text-foreground">{fmt.duration(activity.durationSeconds)}</span>
            <span className="text-[11px] text-muted-foreground">{now ? fmt.relativeDate(activity.startedAt, now) : ""}</span>
          </div>
          <SessionActions
            onEdit={onDeleted && (() => setEditOpen(true))}
            onRepeat={repeat}
            onDelete={onDeleted && (() => setConfirmOpen(true))}
            className="absolute right-2 top-1/2 -translate-y-1/2 no-hover:static no-hover:translate-y-0"
          />
        </div>
        </div>
        {onDeleted && dialog}
        {editDialog}
      </>
    );
  }

  return (
    <>
      <article className="group relative rounded-lg border border-border bg-card p-4 transition-colors duration-150 hover:border-muted-foreground/25">
        <header className="flex items-start gap-3">
          <TypeIcon type={activity.type} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: primary.color ?? undefined }} />
              <EntityName
                name={primary.name}
                onOpen={primary.onOpen}
                actionLabel={primary.actionLabel}
                className="truncate text-sm font-medium text-foreground"
              />
              {chips.map((tag) => (
                <EntityChip key={tag.id} name={tag.name} color={tag.color} onClick={tag.onOpen} actionLabel={tag.actionLabel} />
              ))}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3 w-3" aria-hidden />
                {showDate && `${fmt.shortDate(activity.startedAt)} · `}
                {fmt.time(activity.startedAt)}
              </span>
              <span className="font-medium tabular-nums text-foreground">{fmt.duration(activity.durationSeconds)}</span>
              {activity.pauseSeconds > 0 && (
                <span className="tabular-nums" title={t("session.pausedTime")}>
                  {t("session.pausedFor", { time: fmt.duration(activity.pauseSeconds) })}
                </span>
              )}
              <RatingStars rating={activity.rating} />
            </div>
          </div>
          <SessionActions
            onEdit={onDeleted && (() => setEditOpen(true))}
            onRepeat={repeat}
            onDelete={onDeleted && (() => setConfirmOpen(true))}
            className="absolute right-3 top-3 no-hover:static no-hover:-mr-1 no-hover:-mt-1"
          />
        </header>
        <div className="mt-3 border-l-2 border-border pl-3">
          {activity.notes ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{activity.notes}</p>
          ) : (
            <p className="text-sm italic text-muted-foreground">{t("logbook.noNotes")}</p>
          )}
        </div>
      </article>
      {onDeleted && dialog}
      {editDialog}
    </>
  );
}

export function SessionItemSkeleton({ variant = "compact" }: { variant?: "compact" | "detailed" }) {
  if (variant === "detailed") {
    return (
      <div className="rounded-lg border border-border p-4">
        <div className="flex items-start gap-3">
          <div className="shimmer h-8 w-8 rounded-md" />
          <div className="flex-1 space-y-2">
            <div className="shimmer h-3.5 w-40 rounded" />
            <div className="shimmer h-3 w-28 rounded" />
          </div>
        </div>
        <div className="shimmer mt-4 h-10 w-full rounded" />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 px-2 py-2">
      <div className="shimmer h-8 w-8 rounded-md" />
      <div className="flex-1 space-y-1.5">
        <div className="shimmer h-3.5 w-36 rounded" />
        <div className="shimmer h-3 w-52 rounded" />
      </div>
      <div className="space-y-1.5">
        <div className="shimmer ml-auto h-3.5 w-12 rounded" />
        <div className="shimmer ml-auto h-3 w-16 rounded" />
      </div>
    </div>
  );
}
