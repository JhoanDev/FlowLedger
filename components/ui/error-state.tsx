"use client";

import { AlertTriangle, RotateCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

interface ErrorStateProps {
  /** Defaults to the generic "couldn't load" message. */
  title?: string;
  /** Technical detail (e.g. the backend message). */
  message?: string | null;
  onRetry?: () => void;
  className?: string;
  size?: "sm" | "md";
}

/** Shown instead of a list/card body when loading its data failed. */
export function ErrorState({ title, message, onRetry, className, size = "sm" }: ErrorStateProps) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={AlertTriangle}
      tone="danger"
      title={title ?? t("common.loadFailed")}
      description={message ?? undefined}
      size={size}
      className={className}
      action={
        onRetry && (
          <Button size="sm" variant="outline" onClick={onRetry}>
            <RotateCw className="h-3.5 w-3.5" />
            {t("common.retry")}
          </Button>
        )
      }
    />
  );
}
