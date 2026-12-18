"use client";

import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteSession } from "@/services/sessions";
import { useToast } from "@/providers/toast-provider";
import { emitSessionsChanged } from "@/lib/sessions-events";
import { scheduleSessionDelete, UNDO_DELAY_MS } from "@/lib/pending-session-deletes";

interface DeleteSessionDialogProps {
  sessionId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}

export function DeleteSessionDialog({ sessionId, open, onOpenChange, onDeleted }: DeleteSessionDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();

  const handleConfirm = async () => {
    // The session disappears now but is only deleted after the undo window.
    const undo = scheduleSessionDelete(
      sessionId,
      () => deleteSession(sessionId),
      (err) => {
        if (err) {
          console.error(err);
          toast.error(t("toast.sessionDeleteFailed"), t("toast.tryAgain"));
        }
        emitSessionsChanged();
        onDeleted();
      }
    );
    toast({
      title: t("toast.sessionDeleted"),
      variant: "success",
      duration: UNDO_DELAY_MS,
      action: { label: t("toast.undo"), onClick: undo },
    });
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      tone="destructive"
      icon={Trash2}
      title={t("session.deleteSession")}
      description={t("session.deleteSessionConfirm")}
      confirmLabel={t("common.delete")}
      onConfirm={handleConfirm}
    />
  );
}
