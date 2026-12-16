"use client";

import * as React from "react";
import { Check, CheckCircle2, Star, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import type { SessionReviewData } from "@/types";

export type { SessionReviewData };

interface SessionReviewFormProps {
  onSave: (data: SessionReviewData) => void | Promise<void>;
  /** Drops the session without saving (asks for confirmation first). */
  onDiscard?: () => void;
  /** Start / end / total summary rendered above the rating. */
  summary?: React.ReactNode;
  className?: string;
}

export function StarRatingInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { t } = useTranslation();
  const [hover, setHover] = React.useState(0);
  const shown = hover || value;
  return (
    <div className="flex items-center gap-1" role="group" aria-label={t("session.rating")} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={t("session.ratingValue", { value: n })}
          aria-pressed={value === n}
          onClick={() => onChange(n)}
          onMouseEnter={() => setHover(n)}
          className="rounded-md p-1 transition-transform duration-150 hover:scale-110 active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Star
            className={cn(
              "h-8 w-8 transition-colors duration-150",
              shown >= n ? "fill-warning text-warning" : "fill-transparent text-muted-foreground/40"
            )}
          />
        </button>
      ))}
    </div>
  );
}

export function SessionReviewForm({ onSave, onDiscard, summary, className }: SessionReviewFormProps) {
  const { t } = useTranslation();
  const [rating, setRating] = React.useState(0);
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [confirmDiscard, setConfirmDiscard] = React.useState(false);
  const notesId = React.useId();

  const handleSave = async () => {
    if (rating === 0 || saving) return;
    setSaving(true);
    try {
      await onSave({ rating, notes });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className={cn("w-full p-6", className)}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-success-muted text-success-muted-foreground">
          <CheckCircle2 className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight">{t("session.sessionComplete")}</h2>
          <p className="text-[13px] text-muted-foreground">{t("session.reviewSubtitle")}</p>
        </div>
      </div>

      {summary && <div className="mt-5">{summary}</div>}

      <div className="mt-6 space-y-5">
        <Field label={t("session.rating")}>
          <StarRatingInput value={rating} onChange={setRating} />
        </Field>

        <Field label={t("session.notes")} htmlFor={notesId}>
          <textarea
            id={notesId}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={`${t("session.notes")}… (${t("common.optional")})`}
            rows={4}
            className="w-full resize-none rounded-md border border-input bg-background/40 px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
          />
        </Field>
      </div>

      <Button onClick={handleSave} disabled={rating === 0} loading={saving} className="mt-6 w-full" size="lg">
        {!saving && <Check className="h-4 w-4" />}
        {t("session.save")}
      </Button>

      {onDiscard && (
        <>
          <Button variant="ghost" onClick={() => setConfirmDiscard(true)} disabled={saving} className="mt-2 w-full">
            <Trash2 className="h-4 w-4" />
            {t("session.discard")}
          </Button>
          <ConfirmDialog
            open={confirmDiscard}
            onOpenChange={setConfirmDiscard}
            tone="destructive"
            icon={Trash2}
            title={t("session.discardConfirmTitle")}
            description={t("session.discardConfirmDesc")}
            confirmLabel={t("session.discard")}
            onConfirm={onDiscard}
          />
        </>
      )}
    </Card>
  );
}
