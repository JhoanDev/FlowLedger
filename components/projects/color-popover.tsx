"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { popover } from "@/lib/motion";

/** Entity palette (user-data colours for projects/tags, not theme tokens). */
export const COLOR_PRESETS = [
  "#ef4444", "#f97316", "#f59e0b", "#d97706", "#eab308", "#84cc16", "#22c55e", "#16a34a", "#10b981",
  "#14b8a6", "#06b6d4", "#0891b2", "#0ea5e9", "#3b82f6", "#2563eb", "#6366f1", "#4f46e5", "#8b5cf6",
  "#7c3aed", "#a855f7", "#d946ef", "#c026d3", "#ec4899", "#f43f5e", "#e11d48", "#78716c", "#64748b",
];

const PANEL_W = 9 * 26 + 8 * 6 + 2 * 12; // 9 swatches + gaps + padding
const PANEL_H = 3 * 26 + 2 * 6 + 2 * 12;

interface ColorPopoverProps {
  value: string;
  onChange: (color: string) => void;
  /** Colours used by other items (disabled unless equal to `value`'s owner colour). */
  taken: Set<string>;
  /** The item's own current colour stays selectable while editing. */
  ownColor?: string;
  size?: "sm" | "md";
}

export function ColorPopover({ value, onChange, taken, ownColor, size = "md" }: ColorPopoverProps) {
  const { t } = useTranslation();
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState({ top: 0, left: 0 });
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);

  const place = () => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = r.bottom + 6 + PANEL_H < window.innerHeight;
    setPos({
      top: below ? r.bottom + 6 : r.top - 6 - PANEL_H,
      left: Math.min(r.left, window.innerWidth - PANEL_W - 8),
    });
  };

  React.useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={t("projects.pickColor")}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          place();
          setOpen((o) => !o);
        }}
        className={cn(
          "flex shrink-0 items-center justify-center rounded-md border border-input bg-background/40 transition-[border-color,box-shadow] duration-150",
          "hover:border-muted-foreground/40 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30",
          size === "sm" ? "h-8 w-8" : "h-10 w-10",
          open && "border-ring ring-2 ring-ring/30"
        )}
      >
        <span className={cn("rounded-full", size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4")} style={{ backgroundColor: value }} />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={panelRef}
                role="dialog"
                aria-label={t("projects.pickColor")}
                variants={popover}
                initial="hidden"
                animate="show"
                exit="exit"
                style={{ top: pos.top, left: pos.left, width: PANEL_W }}
                className="fixed z-[120] grid grid-cols-9 gap-1.5 rounded-lg border border-border bg-popover p-3 shadow-overlay"
              >
                {COLOR_PRESETS.map((color) => {
                  const isTaken = taken.has(color) && color !== ownColor;
                  const selected = color === value;
                  return (
                    <button
                      key={color}
                      type="button"
                      disabled={isTaken}
                      aria-label={isTaken ? `${color} · ${t("projects.colorInUse")}` : color}
                      aria-pressed={selected}
                      title={isTaken ? t("projects.colorInUse") : undefined}
                      onClick={() => {
                        onChange(color);
                        setOpen(false);
                        triggerRef.current?.focus();
                      }}
                      className={cn(
                        "relative flex h-[26px] w-[26px] items-center justify-center rounded-full transition-transform duration-150",
                        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover",
                        isTaken ? "cursor-not-allowed opacity-25" : "hover:scale-110",
                        selected && "ring-2 ring-foreground ring-offset-2 ring-offset-popover"
                      )}
                      style={{ backgroundColor: color }}
                    />
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
