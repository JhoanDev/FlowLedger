import type { Transition, Variants } from "motion/react";

/**
 * Motion presets — single source of truth for timing.
 * Style: subtle & fast (150–250ms, short springs). Reduced motion is
 * handled globally by <MotionConfig reducedMotion="user"> in providers.
 */

export const ease = {
  out: [0.16, 1, 0.3, 1] as const,
  inOut: [0.65, 0, 0.35, 1] as const,
};

export const spring = {
  /** Taps, toggles, indicators. */
  snappy: { type: "spring", stiffness: 500, damping: 35, mass: 0.8 } satisfies Transition,
  /** Panels, layout shifts, sidebar width. */
  gentle: { type: "spring", stiffness: 300, damping: 32 } satisfies Transition,
};

export const duration = {
  fast: 0.15,
  base: 0.2,
  slow: 0.25,
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: duration.base, ease: ease.out } },
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: duration.slow, ease: ease.out } },
};

export const stagger = (step = 0.04): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: step } },
});

export const pageTransition: Variants = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0, transition: { duration: duration.base, ease: ease.out } },
  exit: { opacity: 0, transition: { duration: duration.fast, ease: ease.out } },
};

export const popover: Variants = {
  hidden: { opacity: 0, scale: 0.97, y: -4 },
  show: { opacity: 1, scale: 1, y: 0, transition: { duration: duration.fast, ease: ease.out } },
  exit: { opacity: 0, scale: 0.98, transition: { duration: 0.1 } },
};
