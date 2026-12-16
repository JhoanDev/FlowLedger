import { useEffect, useLayoutEffect, useRef } from "react";
import type { SessionType, TimerMode } from "@/types";

/**
 * "Open screen X focused on Y" without search params (the static export
 * prerenders pages, so `useSearchParams` is not an option). A source calls
 * `useAppNavigate()(intent)`: the intent is delivered to the destination page
 * right away if it is mounted, otherwise kept until that page mounts and
 * consumes it.
 */

/** Pre-fills the Session page: which panel to open and the form values. */
export interface SessionPreset {
  panel: "config" | "manual";
  type?: SessionType;
  projectId?: number | null;
  tagIds?: number[];
  timerMode?: TimerMode;
  /** Pomodoro lengths in seconds (only with timerMode POMODORO). */
  plannedDurationSeconds?: number | null;
  shortBreakSeconds?: number;
  longBreakSeconds?: number;
  cyclesBeforeLongBreak?: number;
}

/** Pre-fills the "add goal" form on Goals & Streaks. */
export interface GoalPreset {
  type: SessionType;
  projectId?: number | null;
  tagId?: number | null;
}

export type NavIntent =
  | ({ to: "/session" } & SessionPreset)
  | { to: "/goals"; addGoal: GoalPreset }
  | { to: "/projects"; tab: "PROJECTS"; projectId?: number }
  | { to: "/projects"; tab: "TAGS"; tagId?: number }
  | { to: "/logbook"; date: string };

export type IntentRoute = NavIntent["to"];
export type IntentFor<R extends IntentRoute> = Extract<NavIntent, { to: R }>;

type Listener = (intent: NavIntent) => void;

const pending = new Map<IntentRoute, NavIntent>();
const listeners = new Map<IntentRoute, Set<Listener>>();

export function requestIntent(intent: NavIntent) {
  const mounted = listeners.get(intent.to);
  if (mounted && mounted.size > 0) mounted.forEach((l) => l(intent));
  else pending.set(intent.to, intent);
}

/** Takes the intent waiting for `route` (at most once). */
export function consumeIntent<R extends IntentRoute>(route: R): IntentFor<R> | null {
  const intent = pending.get(route);
  pending.delete(route);
  return (intent as IntentFor<R> | undefined) ?? null;
}

export function subscribeIntent<R extends IntentRoute>(route: R, listener: (intent: IntentFor<R>) => void) {
  const set = listeners.get(route) ?? new Set<Listener>();
  const wrapped: Listener = (intent) => listener(intent as IntentFor<R>);
  set.add(wrapped);
  listeners.set(route, set);
  return () => {
    set.delete(wrapped);
  };
}

/** Page side: applies a waiting intent on mount and later ones while mounted. */
export function useIntent<R extends IntentRoute>(route: R, handler: (intent: IntentFor<R>) => void) {
  const ref = useRef(handler);
  useLayoutEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    const waiting = consumeIntent(route);
    if (waiting) queueMicrotask(() => ref.current(waiting));
    return subscribeIntent(route, (intent) => ref.current(intent));
  }, [route]);
}
