import { useSyncExternalStore } from "react";

/**
 * Session deletions that wait a few seconds so the user can undo them. A
 * pending session is hidden from the lists; when the delay ends it is really
 * deleted, and if that fails it comes back.
 */
export const UNDO_DELAY_MS = 5000;

let pending: ReadonlySet<number> = new Set();
const listeners = new Set<() => void>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function setPending(next: ReadonlySet<number>) {
  pending = next;
  listeners.forEach((l) => l());
}

function remove(id: number) {
  const next = new Set(pending);
  next.delete(id);
  setPending(next);
}

/** Hides `id` and runs `commit` after the delay. Returns the undo function. */
export function scheduleSessionDelete(
  id: number,
  commit: () => Promise<void>,
  onSettled: (error: unknown | null) => void
): () => void {
  setPending(new Set(pending).add(id));
  timers.set(
    id,
    setTimeout(() => {
      timers.delete(id);
      commit().then(
        () => {
          remove(id);
          onSettled(null);
        },
        (err) => {
          remove(id);
          onSettled(err);
        }
      );
    }, UNDO_DELAY_MS)
  );
  return () => {
    const timer = timers.get(id);
    if (timer === undefined) return;
    clearTimeout(timer);
    timers.delete(id);
    remove(id);
  };
}

/** Ids of sessions waiting to be deleted (re-renders when it changes). */
export function usePendingSessionDeletes(): ReadonlySet<number> {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => pending,
    () => pending
  );
}
