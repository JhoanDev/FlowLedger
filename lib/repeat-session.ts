import type { ActivityEntry } from "@/types";
import type { NavIntent } from "@/lib/navigation-intent";

/** "Repeat session": opens Session with the same type, project, tags and timer mode. */
export function repeatIntent(entry: ActivityEntry): Extract<NavIntent, { to: "/session" }> {
  return {
    to: "/session",
    panel: "config",
    type: entry.type,
    projectId: entry.projectId,
    tagIds: entry.tags.map((tag) => tag.id),
    timerMode: entry.timerMode,
    plannedDurationSeconds: entry.timerMode === "POMODORO" ? entry.plannedDurationSeconds : null,
  };
}
