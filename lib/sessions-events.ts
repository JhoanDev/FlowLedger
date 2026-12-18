import { useEffect } from "react";

const EVENT = "flowledger:sessions-changed";

/** Call after a session was saved, deleted or edited so live summaries refetch. */
export function emitSessionsChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** Runs `handler` whenever sessions change (see `emitSessionsChanged`). */
export function useSessionsChanged(handler: () => void) {
  useEffect(() => {
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
  }, [handler]);
}
