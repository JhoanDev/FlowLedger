export const SHOW_SHORTCUTS_EVENT = "flowledger:show-shortcuts";

/** Opens the keyboard shortcuts list (e.g. from the command palette). */
export function showShortcutsHelp() {
  window.dispatchEvent(new Event(SHOW_SHORTCUTS_EVENT));
}
