"use client";

import { MotionConfig } from "motion/react";

/** Global motion defaults: respect the OS reduced-motion preference. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
