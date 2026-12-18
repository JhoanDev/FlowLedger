import { isTauri } from "@/services/tauri";

/**
 * Native desktop notification (Tauri only; no-op in the browser). Asks for
 * permission the first time. Never throws: a missed notification must not
 * break the timer.
 */
export async function notify(title: string, body?: string): Promise<void> {
  if (!isTauri()) return;
  try {
    const { isPermissionGranted, requestPermission, sendNotification } = await import(
      "@tauri-apps/plugin-notification"
    );
    let granted = await isPermissionGranted();
    if (!granted) granted = (await requestPermission()) === "granted";
    if (granted) sendNotification({ title, body });
  } catch (err) {
    console.warn("Notification failed:", err);
  }
}
