"use client";

import * as React from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  icon?: React.ElementType;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "destructive";
  /** May be async; the dialog shows a loading state until it settles. */
  onConfirm: () => void | Promise<void>;
}

/** Confirmation modal built on <Dialog>. Closes itself after onConfirm resolves. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  icon: Icon,
  confirmLabel,
  cancelLabel,
  tone = "default",
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = React.useState(false);
  const titleId = React.useId();
  const descId = React.useId();

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (err) {
      // Stay open so the user can retry; the caller surfaces the error (toast).
      console.error(err);
    } finally {
      setBusy(false);
    }
  };

  const destructive = tone === "destructive";

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      dismissible={!busy}
      labelledBy={titleId}
      describedBy={description ? descId : undefined}
      className="max-w-sm"
    >
      <DialogHeader>
        {Icon && (
          <div
            className={cn(
              "mb-2 flex h-10 w-10 items-center justify-center rounded-lg",
              destructive ? "bg-destructive-muted text-destructive-muted-foreground" : "bg-primary-muted text-primary-muted-foreground"
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
        <DialogTitle id={titleId}>{title}</DialogTitle>
        {description && <DialogDescription id={descId}>{description}</DialogDescription>}
      </DialogHeader>
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
          {cancelLabel ?? t("common.cancel")}
        </Button>
        <Button
          variant={destructive ? "destructive" : "default"}
          onClick={handleConfirm}
          loading={busy}
          data-autofocus={destructive ? undefined : true}
        >
          {confirmLabel ?? t("common.confirm")}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
