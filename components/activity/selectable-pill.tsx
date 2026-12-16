"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

interface PillProps {
  label: string;
  color: string;
  selected: boolean;
  onClick: () => void;
}

/** Toggle pill tinted with the entity's own colour (user data, not theme). */
export function SelectablePill({ label, color, selected, onClick }: PillProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 max-w-full items-center gap-2 rounded-md border px-3 text-[13px] font-medium",
        "transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97]",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring",
        !selected && "border-border text-muted-foreground hover:border-muted-foreground/30 hover:bg-accent/50 hover:text-foreground"
      )}
      style={
        selected
          ? {
              borderColor: color,
              color,
              backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)`,
            }
          : undefined
      }
    >
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="truncate">{label}</span>
    </button>
  );
}

export function PillSkeletons({ count }: { count: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="shimmer h-8 rounded-md" style={{ width: 72 + ((i * 37) % 60) }} />
      ))}
    </div>
  );
}

/** Loading the options failed: say so (never "nothing here yet") and offer a retry. */
export function PillsError({ onRetry }: { onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <p role="alert" className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-destructive-muted-foreground">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {t("common.loadFailed")}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("common.retry")}
        </button>
      )}
    </p>
  );
}

export function PillsEmpty({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <p className="text-[13px] text-muted-foreground">
      {message}{" "}
      <Link href="/projects" className="font-medium text-primary underline-offset-4 hover:underline">
        {t("session.manageInProjects")}
      </Link>
    </p>
  );
}
