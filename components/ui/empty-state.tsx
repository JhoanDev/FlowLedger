"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: React.ElementType;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  size?: "sm" | "md";
  /** danger: tints the icon for error states. */
  tone?: "default" | "danger";
}

/** Friendly placeholder for empty lists and unselected panels. */
export function EmptyState({ icon: Icon, title, description, action, className, size = "md", tone = "default" }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        size === "sm" ? "gap-2 py-6" : "gap-3 py-10",
        className
      )}
    >
      {Icon && (
        <div
          className={cn(
            "flex items-center justify-center rounded-lg border",
            tone === "danger"
              ? "border-destructive/25 bg-destructive-muted text-destructive-muted-foreground"
              : "border-border bg-muted/60 text-muted-foreground",
            size === "sm" ? "h-9 w-9" : "h-11 w-11"
          )}
        >
          <Icon className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} />
        </div>
      )}
      <div className="max-w-[260px] space-y-1">
        <p className="text-sm font-medium text-foreground">{title}</p>
        {description && <p className="text-[13px] leading-5 text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
