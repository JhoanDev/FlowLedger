"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";

type Side = "right" | "top" | "bottom";

interface TooltipProps {
  content: React.ReactNode;
  side?: Side;
  /** When false the tooltip is never shown (e.g. sidebar expanded). */
  enabled?: boolean;
  delay?: number;
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
}

const GAP = 8;

const offsets: Record<Side, { x: number; y: number }> = {
  right: { x: -4, y: 0 },
  top: { x: 0, y: 4 },
  bottom: { x: 0, y: -4 },
};

/**
 * Lightweight tooltip rendered in a portal (escapes overflow clipping).
 * Opens on hover and keyboard focus; closes on leave, blur and Escape.
 */
export function Tooltip({ content, side = "right", enabled = true, delay = 250, children }: TooltipProps) {
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = React.useRef<HTMLSpanElement>(null);
  const id = React.useId();

  const hide = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setPos(null);
  }, []);

  const show = React.useCallback(() => {
    if (!enabled) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // The wrapper is `display: contents`, so measure the real child.
      const el = wrapperRef.current?.firstElementChild;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (side === "right") setPos({ top: r.top + r.height / 2, left: r.right + GAP });
      else if (side === "top") setPos({ top: r.top - GAP, left: r.left + r.width / 2 });
      else setPos({ top: r.bottom + GAP, left: r.left + r.width / 2 });
    }, delay);
  }, [enabled, side, delay]);

  React.useEffect(() => {
    if (!enabled) hide();
  }, [enabled, hide]);

  React.useEffect(() => {
    if (!pos) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hide, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hide, true);
    };
  }, [pos, hide]);

  React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const child = React.isValidElement(children)
    ? React.cloneElement(children, { "aria-describedby": pos ? id : undefined })
    : children;

  const transform =
    side === "right" ? "translateY(-50%)" : side === "top" ? "translate(-50%, -100%)" : "translateX(-50%)";

  return (
    <>
      <span
        ref={wrapperRef}
        className="contents"
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClickCapture={hide}
      >
        {child}
      </span>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {pos && (
              <div
                className="fixed z-[200] pointer-events-none"
                style={{ top: pos.top, left: pos.left, transform }}
              >
                <motion.div
                  id={id}
                  role="tooltip"
                  initial={{ opacity: 0, ...offsets[side] }}
                  animate={{ opacity: 1, x: 0, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: duration.fast, ease: ease.out }}
                  className={cn(
                    "whitespace-nowrap rounded-md bg-popover px-2.5 py-1.5 text-xs font-medium text-popover-foreground shadow-overlay"
                  )}
                >
                  {content}
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
