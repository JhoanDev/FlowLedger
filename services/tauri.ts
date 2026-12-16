/**
 * Centralized Tauri IPC helper.
 * - In Tauri desktop: calls the Rust backend via invoke()
 * - In browser dev (npm run dev without Tauri): returns null → services fall back to mocks
 */

const isTauri = () =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

type CoreModule = typeof import("@tauri-apps/api/core");

/** Loaded once and shared by every call (pages fire several invokes at once). */
let corePromise: Promise<CoreModule> | null = null;
const loadCore = () => {
  if (!corePromise) {
    corePromise = import("@tauri-apps/api/core").catch((error) => {
      corePromise = null; // allow a retry if the chunk failed to load
      throw error;
    });
  }
  return corePromise;
};

export async function invokeTauri<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T | null> {
  if (!isTauri()) return null;

  try {
    const { invoke } = await loadCore();
    return await invoke<T>(cmd, args);
  } catch (error) {
    console.error(`[Tauri IPC] Command "${cmd}" failed:`, error);
    return null;
  }
}

export { isTauri };
