"use client";

import * as React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ElementType;
  /** Accessible name when the label is icon-only. */
  ariaLabel?: string;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  /** primary: filled with --primary (honours theme-work/study). neutral: raised surface. */
  tone?: "primary" | "neutral";
  size?: "sm" | "md";
  fullWidth?: boolean;
  className?: string;
  "aria-label"?: string;
}

/**
 * Single-choice toggle group with a sliding indicator.
 * Implements the WAI-ARIA radio-group pattern (arrow keys move + select).
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  tone = "neutral",
  size = "md",
  fullWidth = false,
  className,
  "aria-label": ariaLabel,
}: SegmentedControlProps<T>) {
  const layoutId = React.useId();
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex items-center gap-0.5 rounded-md border border-border bg-muted/60 p-0.5",
        fullWidth && "flex w-full",
        className
      )}
    >
      {options.map((opt, i) => {
        const active = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={opt.ariaLabel}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "relative flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[calc(var(--radius)-2px)] font-medium",
              "transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
              size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3.5 text-[13px]",
              fullWidth && "flex-1",
              active
                ? tone === "primary"
                  ? "text-primary-foreground"
                  : "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${layoutId}`}
                transition={spring.snappy}
                className={cn(
                  "absolute inset-0 rounded-[calc(var(--radius)-2px)]",
                  tone === "primary" ? "bg-primary shadow-soft" : "bg-card shadow-soft ring-1 ring-border"
                )}
              />
            )}
            {Icon && <Icon className={cn("relative z-10", size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4")} />}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
