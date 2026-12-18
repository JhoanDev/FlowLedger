"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Archive, ArchiveRestore, Check, FolderGit2, Pencil, Plus, Tag as TagIcon, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { COLOR_PRESETS, ColorPopover } from "./color-popover";

export interface ListItem {
  id: number;
  name: string;
  color: string;
  archived?: boolean;
}

type Kind = "project" | "tag";

interface ListManagerProps {
  kind: Kind;
  items: ListItem[];
  isLoading: boolean;
  /** Loading the list failed. */
  error?: string | null;
  onRetry?: () => void;
  onAdd: (name: string, color: string) => Promise<void>;
  onEdit: (id: number, data: { name?: string; color?: string }) => Promise<void>;
  onRemove: (id: number) => Promise<void>;
  selectedId?: number | null;
  onSelect?: (id: number | null) => void;
  /** Projects only: archive / restore and the "show archived" filter. */
  onArchive?: (id: number) => Promise<void>;
  onUnarchive?: (id: number) => Promise<void>;
  showArchived?: boolean;
  onShowArchivedChange?: (show: boolean) => void;
}

function errorMessage(err: unknown, nameTaken: string) {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("UNIQUE constraint") || msg.includes("already") ? nameTaken : msg;
}

/* ─── Inline editor (replaces a row while editing) ──────────────── */

function RowEditor({
  item,
  taken,
  onSave,
  onCancel,
}: {
  item: ListItem;
  taken: Set<string>;
  onSave: (data: { name: string; color: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = React.useState(item.name);
  const [color, setColor] = React.useState(item.color);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || (trimmed === item.name && color === item.color)) return onCancel();
    setSaving(true);
    setError(null);
    try {
      await onSave({ name: trimmed, color });
    } catch (err) {
      setError(errorMessage(err, t("projects.errorNameTaken")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-1.5 rounded-md bg-accent/50 p-1.5">
      <div className="flex items-center gap-1.5">
        <ColorPopover size="sm" value={color} onChange={setColor} taken={taken} ownColor={item.color} />
        <Input
          autoFocus
          value={name}
          aria-invalid={!!error}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); save(); }
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); }
          }}
          className="h-8 flex-1"
        />
        <Button size="icon-sm" variant="subtle" onClick={save} loading={saving} aria-label={t("common.save")}>
          {!saving && <Check className="h-4 w-4" />}
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={onCancel} aria-label={t("common.cancel")}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      {error && (
        <p role="alert" className="flex items-center gap-1.5 px-1 text-xs text-destructive">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

/* ─── Main component ────────────────────────────────────────────── */

export function ListManager({
  kind,
  items,
  isLoading,
  error,
  onRetry,
  onAdd,
  onEdit,
  onRemove,
  selectedId,
  onSelect,
  onArchive,
  onUnarchive,
  showArchived = false,
  onShowArchivedChange,
}: ListManagerProps) {
  const { t } = useTranslation();
  const [name, setName] = React.useState("");
  const [editingId, setEditingId] = React.useState<number | null>(null);
  // Target is kept after closing so the dialog text survives its exit animation.
  const [deleteTarget, setDeleteTarget] = React.useState<ListItem | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [addError, setAddError] = React.useState<string | null>(null);
  const [isAdding, setIsAdding] = React.useState(false);

  const taken = React.useMemo(() => new Set(items.map((i) => i.color)), [items]);
  const firstFree = COLOR_PRESETS.find((c) => !taken.has(c)) ?? COLOR_PRESETS[0];
  const [pickedColor, setPickedColor] = React.useState<string | null>(null);
  // If the picked colour got taken (e.g. by the item just added), fall back to the next free one.
  const color = pickedColor && !taken.has(pickedColor) ? pickedColor : firstFree;

  const labels =
    kind === "project"
      ? { add: t("projects.addProject"), edit: t("projects.editProject"), del: t("projects.deleteProject"), placeholder: t("projects.projectPlaceholder"), emptyTitle: t("session.noProjectsYet"), emptyDesc: t("projects.noProjectsDesc"), icon: FolderGit2 }
      : { add: t("projects.addTag"), edit: t("projects.editTag"), del: t("projects.deleteTag"), placeholder: t("projects.tagPlaceholder"), emptyTitle: t("session.noTagsYet"), emptyDesc: t("projects.noTagsDesc"), icon: TagIcon };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || taken.has(color)) return;
    setIsAdding(true);
    setAddError(null);
    try {
      await onAdd(trimmed, color);
      setName("");
      setPickedColor(null);
    } catch (err) {
      setAddError(errorMessage(err, t("projects.errorNameTaken")));
    } finally {
      setIsAdding(false);
    }
  };

  const handleEditSave = async (item: ListItem, data: { name: string; color: string }) => {
    const changes: { name?: string; color?: string } = {};
    if (data.name !== item.name) changes.name = data.name;
    if (data.color !== item.color) changes.color = data.color;
    if (Object.keys(changes).length > 0) await onEdit(item.id, changes);
    setEditingId(null);
  };

  const showArchivedId = React.useId();
  // Failures are reported by the page (toast); the row just stays as it was.
  const runArchive = (fn: () => Promise<void>) => {
    fn().catch((err) => console.error(err));
  };

  const actionBtn =
    "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Add form */}
      <form onSubmit={handleSubmit} className="shrink-0 space-y-2 px-4 pb-3 xl:px-5">
        <label className="text-xs font-medium text-muted-foreground" htmlFor={`add-${kind}`}>
          {labels.add}
        </label>
        <div className="flex gap-2">
          <ColorPopover value={color} onChange={setPickedColor} taken={taken} />
          <Input
            id={`add-${kind}`}
            value={name}
            aria-invalid={!!addError}
            onChange={(e) => {
              setName(e.target.value);
              setAddError(null);
            }}
            placeholder={labels.placeholder}
            className="flex-1"
          />
          <Button type="submit" loading={isAdding} disabled={!name.trim()} aria-label={labels.add}>
            {!isAdding && <Plus className="h-4 w-4" />}
            <span className="hidden sm:inline">{t("common.add")}</span>
          </Button>
        </div>
        <AnimatePresence initial={false}>
          {addError && (
            <motion.p
              role="alert"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: duration.fast }}
              className="flex items-center gap-1.5 overflow-hidden text-xs text-destructive"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {addError}
            </motion.p>
          )}
        </AnimatePresence>
      </form>

      {onShowArchivedChange && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-2 xl:px-5">
          <label htmlFor={showArchivedId} className="text-xs font-medium text-muted-foreground">
            {t("projects.showArchived")}
          </label>
          <Switch
            id={showArchivedId}
            checked={showArchived}
            onCheckedChange={onShowArchivedChange}
            aria-label={t("projects.showArchived")}
          />
        </div>
      )}

      {/* List */}
      <div className="min-h-0 flex-1 border-t border-border px-2 py-2 md:overflow-y-auto xl:px-3">
        {error ? (
          <ErrorState message={error} onRetry={onRetry} className="h-full" />
        ) : isLoading ? (
          <div className="space-y-1 p-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="shimmer h-9 rounded-md" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={labels.icon} title={labels.emptyTitle} description={labels.emptyDesc} size="sm" className="h-full" />
        ) : (
          <ul className="space-y-0.5">
            <AnimatePresence initial={false}>
              {items.map((item) => {
                const selected = selectedId === item.id;
                return (
                  <motion.li
                    key={item.id}
                    layout="position"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: duration.fast } }}
                    transition={{ duration: duration.base, ease: ease.out }}
                  >
                    {editingId === item.id ? (
                      <RowEditor
                        item={item}
                        taken={taken}
                        onSave={(data) => handleEditSave(item, data)}
                        onCancel={() => setEditingId(null)}
                      />
                    ) : (
                      <div
                        className={cn(
                          "group relative flex items-center rounded-md transition-colors duration-150",
                          selected ? "bg-accent" : "hover:bg-accent/50"
                        )}
                        style={selected ? { boxShadow: `inset 3px 0 0 ${item.color}` } : undefined}
                      >
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onSelect?.(selected ? null : item.id)}
                          className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-md px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                          <span
                            className={cn(
                              "truncate",
                              selected ? "font-medium text-foreground" : "text-foreground/90",
                              item.archived && "text-muted-foreground"
                            )}
                          >
                            {item.name}
                          </span>
                          {item.archived && (
                            <span className="shrink-0 rounded-sm border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {t("projects.archived")}
                            </span>
                          )}
                        </button>
                        <div
                          className={cn(
                            "flex shrink-0 items-center gap-0.5 pr-1.5 transition-opacity duration-150",
                            selected ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                          )}
                        >
                          {item.archived
                            ? onUnarchive && (
                                <button
                                  type="button"
                                  onClick={() => runArchive(() => onUnarchive(item.id))}
                                  aria-label={`${t("projects.unarchive")}: ${item.name}`}
                                  title={t("projects.unarchive")}
                                  className={cn(actionBtn, "hover:bg-background/60 hover:text-foreground")}
                                >
                                  <ArchiveRestore className="h-3.5 w-3.5" />
                                </button>
                              )
                            : onArchive && (
                                <button
                                  type="button"
                                  onClick={() => runArchive(() => onArchive(item.id))}
                                  aria-label={`${t("projects.archive")}: ${item.name}`}
                                  title={t("projects.archive")}
                                  className={cn(actionBtn, "hover:bg-background/60 hover:text-foreground")}
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                </button>
                              )}
                          <button
                            type="button"
                            onClick={() => setEditingId(item.id)}
                            aria-label={`${labels.edit}: ${item.name}`}
                            title={labels.edit}
                            className={cn(actionBtn, "hover:bg-background/60 hover:text-foreground")}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget(item);
                              setConfirmOpen(true);
                            }}
                            aria-label={`${labels.del}: ${item.name}`}
                            title={labels.del}
                            className={cn(actionBtn, "hover:bg-destructive-muted hover:text-destructive-muted-foreground")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tone="destructive"
        icon={Trash2}
        title={labels.del}
        description={
          deleteTarget &&
          t(kind === "project" ? "projects.deleteProjectDesc" : "projects.deleteTagDesc", { name: deleteTarget.name })
        }
        confirmLabel={t("common.delete")}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onRemove(deleteTarget.id);
          if (selectedId === deleteTarget.id) onSelect?.(null);
        }}
      />
    </div>
  );
}
