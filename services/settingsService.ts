import { AppSettings } from "@/types";
import { invokeTauri, isTauri } from "@/services/tauri";
import { mockSettings } from "@/mocks/settings";
import { save, open } from '@tauri-apps/plugin-dialog';

const SIMULATED_DELAY = 400;

// ─── Core Settings API ──────────────────────────────────────────

export async function getSettings(): Promise<AppSettings> {
  if (isTauri()) return invokeTauri<AppSettings>("get_settings");

  await new Promise((resolve) => setTimeout(resolve, SIMULATED_DELAY));
  return { ...mockSettings };
}

export async function updateSettings(partialData: Partial<AppSettings>): Promise<AppSettings> {
  if (isTauri()) return invokeTauri<AppSettings>("update_settings", { settings: partialData });

  await new Promise((resolve) => setTimeout(resolve, 600));
  Object.assign(mockSettings, partialData);
  return { ...mockSettings };
}

// ─── Data Vault API (Import/Export/Wipe) ─────────────────────────

export type VaultResult = "success" | "cancelled" | "failed";

export async function exportDataVault(): Promise<VaultResult> {
  if (!isTauri()) return "failed"; // no file system in the browser preview
  try {
    const path = await save({
      filters: [{ name: 'Database', extensions: ['db', 'sqlite'] }],
      defaultPath: `flowledger-backup-${new Date().toISOString().split('T')[0]}.db`
    });
    if (!path) return "cancelled";

    const ok = await invokeTauri<boolean>("export_data_vault", { path });
    return ok ? "success" : "failed";
  } catch (err) {
    console.error("[DataVault] export failed:", err);
    return "failed";
  }
}

export async function importDataVault(): Promise<VaultResult> {
  if (!isTauri()) return "failed"; // no file system in the browser preview
  try {
    const path = await open({
      multiple: false,
      directory: false,
      filters: [{ name: 'Database', extensions: ['db', 'sqlite'] }]
    });
    if (!path) return "cancelled";

    const ok = await invokeTauri<boolean>("import_data_vault", { path });
    return ok ? "success" : "failed";
  } catch (err) {
    console.error("[DataVault] import failed:", err);
    return "failed";
  }
}

/** Exports every completed session as a .csv file (desktop only). */
export async function exportSessionsCsv(): Promise<{ status: VaultResult; count: number }> {
  if (!isTauri()) return { status: "failed", count: 0 }; // no file system in the browser preview
  try {
    const path = await save({
      filters: [{ name: "CSV", extensions: ["csv"] }],
      defaultPath: `flowledger-sessions-${new Date().toISOString().split("T")[0]}.csv`,
    });
    if (!path) return { status: "cancelled", count: 0 };

    const count = await invokeTauri<number>("export_sessions_csv", { path });
    return { status: "success", count };
  } catch (err) {
    console.error("[CSV] export failed:", err);
    return { status: "failed", count: 0 };
  }
}

export async function wipeAllData(): Promise<boolean> {
  if (isTauri()) return invokeTauri<boolean>("wipe_all_data");

  await new Promise((resolve) => setTimeout(resolve, 2000));
  return true;
}
