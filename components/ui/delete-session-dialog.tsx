"use client";

import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteSession } from "@/services/sessions";
import { useToast } from "@/providers/toast-provider";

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
    try {
      await deleteSession(sessionId);
      toast.success(t("toast.sessionDeleted"));
      onDeleted();
    } catch (err) {
      console.error(err);
      toast.error(t("toast.sessionDeleteFailed"), t("toast.tryAgain"));
    }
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
