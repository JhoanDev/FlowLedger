"use client";

import * as React from "react";
import { Check, Clock, History, Play, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EntityChip } from "@/components/sessions/session-item";
import { useFormatters } from "@/hooks/use-formatters";
import { useNow } from "@/hooks/use-now";
import { formatDuration } from "@/lib/format";
import type { SessionWithRelations } from "@/types";

interface SessionRecoveryDialogProps {
  /** The session left open by the previous run; null hides the dialog. */
  session: SessionWithRelations | null;
  onResume: () => void;
  onReview: () => void;
  onDiscard: () => Promise<void>;
}

/**
 * Shown at launch when the app was closed (or crashed) with a session
 * running. Not dismissible: leaving it undecided would keep the row open.
 */
export function SessionRecoveryDialog({ session, onResume, onReview, onDiscard }: SessionRecoveryDialogProps) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const now = useNow();
  const titleId = React.useId();
  const descId = React.useId();
  const [discarding, setDiscarding] = React.useState(false);

  // Keep the last session on screen while the dialog animates out.
  const [shown, setShown] = React.useState(session);
  if (session && session !== shown) setShown(session);

  const handleDiscard = async () => {
    setDiscarding(true);
    try {
      await onDiscard();
    } finally {
      setDiscarding(false);
    }
  };

  const canResume = shown?.timerMode === "PROGRESSIVE";
  const chips = shown ? [...(shown.project ? [shown.project] : []), ...shown.tags] : [];

  return (
    <Dialog
      open={session !== null}
      onOpenChange={() => {}}
      dismissible={false}
      hideClose
      labelledBy={titleId}
      describedBy={descId}
      className={shown?.type === "STUDY" ? "theme-study" : "theme-work"}
    >
      {shown && (
        <>
          <DialogHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary-muted text-primary-muted-foreground">
              <History className="h-5 w-5" />
            </div>
            <DialogTitle id={titleId}>{t("session.recoveryTitle")}</DialogTitle>
            <DialogDescription id={descId}>{t("session.recoveryDesc")}</DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-2.5 rounded-lg border border-border bg-muted/30 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={shown.type === "WORK" ? "work" : "study"} className="px-2 text-xs">
                {shown.type === "WORK" ? t("session.work") : t("session.study")}
              </Badge>
              {chips.map((chip) => (
                <EntityChip key={`${chip.id}-${chip.name}`} name={chip.name} color={chip.color} className="text-xs" />
              ))}
            </div>
            <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {t("session.recoveryStarted", {
                date: now ? fmt.relativeDate(shown.startedAt, now) : fmt.shortDate(shown.startedAt),
                time: fmt.time(shown.startedAt),
              })}
              {" · "}
              <span className="font-medium tabular-nums text-foreground">
                {t("session.recoveryTracked", { duration: formatDuration(shown.durationSeconds) })}
              </span>
            </p>
            {!canResume && <p className="text-xs text-muted-foreground">{t("session.recoveryPomodoroNote")}</p>}
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={handleDiscard} loading={discarding} className="sm:mr-auto">
              {!discarding && <Trash2 className="h-4 w-4" />}
              {t("session.discard")}
            </Button>
            {canResume && (
              <Button variant="outline" onClick={onResume} disabled={discarding}>
                <Play className="h-4 w-4" />
                {t("session.recoveryResume")}
              </Button>
            )}
            <Button onClick={onReview} disabled={discarding} data-autofocus>
              <Check className="h-4 w-4" />
              {t("session.recoveryReview")}
            </Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  );
}
