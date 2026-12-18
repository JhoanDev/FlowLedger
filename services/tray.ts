import { invokeTauri, isTauri } from "@/services/tauri";

/** Events the system tray / global shortcut send to the UI (see src-tauri/src/tray.rs). */
export type TrayEvent = "session-toggle-requested" | "session-new-requested";

/** Subscribes to a tray event (desktop only). Returns the unsubscribe function. */
export async function onTrayEvent(event: TrayEvent, handler: () => void): Promise<() => void> {
  if (!isTauri()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen(event, handler);
}

/** Shows `text` (e.g. the running timer) as the tray icon tooltip. Best effort. */
export async function setTrayTooltip(text: string): Promise<void> {
  if (!isTauri()) return;
  try {
    await invokeTauri<void>("set_tray_tooltip", { text });
  } catch (err) {
    console.warn("Tray tooltip update failed:", err);
  }
}
