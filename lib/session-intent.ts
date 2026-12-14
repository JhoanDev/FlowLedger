import type { SessionType } from "@/types";

/**
 * One-shot "intent" passed from the command palette to the Session page
 * (static export: no search-param prerendering). The page consumes a
 * pending intent on mount and listens for new ones while mounted.
 */
export interface SessionIntent {
  panel: "config" | "manual";
  type?: SessionType;
}

let pending: SessionIntent | null = null;
const listeners = new Set<(intent: SessionIntent) => void>();

export function requestSessionIntent(intent: SessionIntent) {
  if (listeners.size > 0) listeners.forEach((l) => l(intent));
  else pending = intent;
}

export function consumeSessionIntent(): SessionIntent | null {
  const intent = pending;
  pending = null;
  return intent;
}

export function subscribeSessionIntent(listener: (intent: SessionIntent) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
