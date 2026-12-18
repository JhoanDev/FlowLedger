"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/field";
import { StarRatingInput } from "@/components/activity/session-review-form";
import { saveSessionReview } from "@/services/sessions";
import { useToast } from "@/providers/toast-provider";

interface EditSessionReviewDialogProps {
  sessionId: number;
  initialRating: number | null;
  initialNotes: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

/** Edits the rating and notes of an already saved session. Mount it only while open. */
export function EditSessionReviewDialog({
  sessionId,
  initialRating,
  initialNotes,
  open,
  onOpenChange,
  onSaved,
}: EditSessionReviewDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [rating, setRating] = React.useState(initialRating ?? 0);
  const [notes, setNotes] = React.useState(initialNotes);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const titleId = React.useId();
  const notesId = React.useId();

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveSessionReview(sessionId, { rating, notes });
      toast.success(t("toast.reviewUpdated"));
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
    <Dialog open={open} onOpenChange={onOpenChange} dismissible={!saving} labelledBy={titleId} className="max-w-md">
      <DialogHeader>
        <DialogTitle id={titleId}>{t("session.editReview")}</DialogTitle>
        <DialogDescription>{t("session.editReviewDesc")}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-2">
        <Field label={t("session.rating")}>
          <StarRatingInput value={rating} onChange={setRating} />
        </Field>
        <Field label={t("session.notes")} htmlFor={notesId}>
          <textarea
            id={notesId}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={5}
            className="w-full resize-none rounded-md border border-input bg-background/40 px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
          />
        </Field>
        {error && <FormError>{error}</FormError>}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
          {t("common.cancel")}
        </Button>
        <Button onClick={handleSave} disabled={rating === 0} loading={saving}>
          {!saving && <Check className="h-4 w-4" />}
          {t("session.save")}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
