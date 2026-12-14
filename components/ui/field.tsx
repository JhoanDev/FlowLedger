import * as React from "react";
import { cn } from "@/lib/utils";

interface FieldProps {
  label: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/** Label + control (+ optional hint) with consistent spacing. */
export function Field({ label, htmlFor, hint, action, className, children }: FieldProps) {
  const LabelTag = htmlFor ? "label" : "span";
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <LabelTag htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
          {label}
        </LabelTag>
        {action}
      </div>
      {children}
      {hint && <p className="text-[11px] leading-4 text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive-muted px-3 py-2 text-[13px] font-medium text-destructive-muted-foreground"
    >
      {children}
    </p>
  );
}
