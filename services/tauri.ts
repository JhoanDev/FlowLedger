/**
 * Centralized Tauri IPC helper.
 * - In Tauri desktop: calls the Rust backend via invoke(). A command that
 *   returns `Err` rejects with a `BackendError`, so failures reach the UI.
 * - In the browser (npm run dev, GitHub Pages) there is no backend: services
 *   check `isTauri()` first and use `mocks/` instead of calling this.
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

/** A Tauri command failed. `message` is the Rust error string (English). */
export class BackendError extends Error {
  readonly command: string;

  constructor(command: string, cause: unknown) {
    super(
      typeof cause === "string"
        ? cause
        : cause instanceof Error
          ? cause.message
          : String(cause)
    );
    this.name = "BackendError";
    this.command = command;
  }
}

export async function invokeTauri<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (!isTauri()) {
    throw new BackendError(cmd, "Not running inside Tauri");
  }

  try {
    const { invoke } = await loadCore();
    return await invoke<T>(cmd, args);
  } catch (error) {
    console.error(`[Tauri IPC] Command "${cmd}" failed:`, error);
    throw new BackendError(cmd, error);
  }
}

export { isTauri };
