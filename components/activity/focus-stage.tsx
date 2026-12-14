"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";

/* ─── Stage: immersive backdrop + document title ─────────────────── */

interface FocusStageProps {
  running: boolean;
  /** Shown in the window/tab title while the stage is mounted. */
  documentTitle: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Full-bleed focus surface. The ambient glow uses --primary, so it follows
 * the theme-work / theme-study class set by the page.
 */
export function FocusStage({ running, documentTitle, children, className }: FocusStageProps) {
  const reduceMotion = useReducedMotion();

  // Declared first: captures the original title before the next effect changes it.
  React.useEffect(() => {
    const original = document.title;
    return () => {
      document.title = original;
    };
  }, []);

  React.useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);

  return (
    <div className={cn("relative isolate flex h-full min-h-[520px] w-full flex-col items-center justify-center overflow-hidden rounded-xl", className)}>
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            // Fade to the same hue at 0% alpha (not `transparent`) to avoid a dark fringe.
            "radial-gradient(60% 55% at 50% 45%, color-mix(in oklab, var(--primary) 20%, transparent) 0%, color-mix(in oklab, var(--primary) 7%, transparent) 45%, color-mix(in oklab, var(--primary) 0%, transparent) 75%)",
        }}
        animate={
          running && !reduceMotion
            ? { opacity: [0.55, 1, 0.55], scale: [1, 1.04, 1] }
            : { opacity: running ? 0.8 : 0.35, scale: 1 }
        }
        transition={running && !reduceMotion ? { duration: 6, repeat: Infinity, ease: "easeInOut" } : { duration: 0.6 }}
      />
      {children}
    </div>
  );
}

/* ─── Progress ring ──────────────────────────────────────────────── */

interface TimerRingProps {
  /** 0..1 */
  progress: number;
  /** Changing the key restarts the arc from zero without a backwards sweep. */
  cycleKey: string | number;
  tone?: "primary" | "success";
  children: React.ReactNode;
}

const RING = 320;
const RING_STROKE = 4;
const RING_R = (RING - RING_STROKE * 2) / 2;

export function TimerRing({ progress, cycleKey, tone = "primary", children }: TimerRingProps) {
  return (
    <div className="relative grid aspect-square w-[min(340px,70vw,52vh)] place-items-center">
      <svg viewBox={`0 0 ${RING} ${RING}`} className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx={RING / 2} cy={RING / 2} r={RING_R} fill="none" strokeWidth={RING_STROKE} className="stroke-border/60" />
        <motion.circle
          key={cycleKey}
          cx={RING / 2}
          cy={RING / 2}
          r={RING_R}
          fill="none"
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          className={tone === "success" ? "stroke-success" : "stroke-primary"}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: Math.min(1, Math.max(0, progress)) }}
          transition={{ duration: 1, ease: "linear" }}
        />
      </svg>
      <div className="relative flex flex-col items-center">{children}</div>
    </div>
  );
}

/* ─── Digits ─────────────────────────────────────────────────────── */

function Digit({ char }: { char: string }) {
  return (
    <span className="relative inline-block w-[0.62em] overflow-hidden text-center">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={char}
          initial={{ y: "-60%", opacity: 0, filter: "blur(2px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ y: "60%", opacity: 0, filter: "blur(2px)" }}
          transition={{ duration: duration.slow, ease: ease.out }}
          className="block"
        >
          {char}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function TimerDigits({ value, dimmed }: { value: string; dimmed: boolean }) {
  const long = value.length > 5;
  return (
    <div
      role="timer"
      aria-live="off"
      aria-label={value}
      className={cn(
        "flex items-center font-semibold leading-none tracking-tight tabular-nums transition-opacity duration-300",
        long ? "text-[clamp(2.25rem,6.5vw,4rem)]" : "text-[clamp(3rem,9vw,5.5rem)]",
        dimmed ? "opacity-45" : "opacity-100"
      )}
    >
      {value.split("").map((char, i) =>
        char === ":" ? (
          <span key={`sep-${i}`} className="-mt-[0.08em] w-[0.3em] text-center opacity-35">
            :
          </span>
        ) : (
          <Digit key={`d-${i}`} char={char} />
        )
      )}
    </div>
  );
}

/* ─── Status pill ────────────────────────────────────────────────── */

export function TimerStatus({ label, running, tone = "primary" }: { label: string; running: boolean; tone?: "primary" | "success" }) {
  return (
    <span className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
      <span className="relative flex h-2 w-2">
        {running && (
          <span
            className={cn(
              "absolute inline-flex h-full w-full animate-ping rounded-full opacity-60",
              tone === "success" ? "bg-success" : "bg-primary"
            )}
          />
        )}
        <span
          className={cn(
            "relative inline-flex h-2 w-2 rounded-full",
            running ? (tone === "success" ? "bg-success" : "bg-primary") : "bg-muted-foreground/50"
          )}
        />
      </span>
      {label}
    </span>
  );
}

/* ─── Controls ───────────────────────────────────────────────────── */

export function RoundButton({
  label,
  onClick,
  variant = "secondary",
  size = "md",
  children,
}: {
  label: string;
  onClick: () => void;
  variant?: "primary" | "secondary";
  size?: "md" | "lg";
  children: React.ReactNode;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      whileTap={{ scale: 0.94 }}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full transition-colors duration-150",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        size === "lg" ? "h-16 w-16" : "h-12 w-12",
        variant === "primary"
          ? "bg-primary text-primary-foreground shadow-elevated hover:bg-primary/90"
          : "border border-border bg-card/80 text-foreground backdrop-blur hover:bg-accent"
      )}
    >
      {children}
    </motion.button>
  );
}

/** Space toggles pause/resume unless focus is on an interactive element. */
export function useSpaceToggle(onToggle: () => void) {
  const ref = React.useRef(onToggle);
  React.useLayoutEffect(() => {
    ref.current = onToggle;
  });
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const el = e.target;
      if (el instanceof Element && el.closest("button, a, input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      e.preventDefault();
      ref.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
