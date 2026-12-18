"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { SHOW_SHORTCUTS_EVENT } from "@/lib/shortcuts-help";

const SCREENS = ["/", "/session", "/projects", "/goals", "/logbook", "/stats", "/settings"] as const;
const SCREEN_KEYS = ["dashboard", "session", "projects", "goals", "logbook", "stats", "settings"] as const;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Global keyboard shortcuts: Ctrl+1…6 screens, Ctrl+N new session, Ctrl+L log a
 * past session, `?` opens the list. Ctrl+K and Ctrl+B live in their providers.
 */
export function KeyboardShortcuts() {
  const { t } = useTranslation();
  const router = useRouter();
  const navigate = useAppNavigate();
  const [helpOpen, setHelpOpen] = React.useState(false);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Another modal (palette, dialog) owns the keyboard while it is open.
      if (document.querySelector('[aria-modal="true"]')) return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
        const n = Number(e.key);
        if (n >= 1 && n <= SCREENS.length) {
          e.preventDefault();
          router.push(SCREENS[n - 1]);
        } else if (e.key.toLowerCase() === "n") {
          e.preventDefault();
          navigate({ to: "/session", panel: "config" });
        } else if (e.key.toLowerCase() === "l") {
          e.preventDefault();
          navigate({ to: "/session", panel: "manual" });
        }
        return;
      }

      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey && !isTypingTarget(e.target)) {
        e.preventDefault();
        setHelpOpen((open) => !open);
      }
    };
    const onShow = () => setHelpOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(SHOW_SHORTCUTS_EVENT, onShow);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(SHOW_SHORTCUTS_EVENT, onShow);
    };
  }, [router, navigate]);

  const rows: { keys: string[]; label: string }[] = [
    ...SCREEN_KEYS.map((key, i) => ({ keys: ["Ctrl", String(i + 1)], label: t(`nav.${key}`) })),
    { keys: ["Ctrl", "N"], label: t("shortcuts.newSession") },
    { keys: ["Ctrl", "L"], label: t("shortcuts.logPast") },
    { keys: ["Ctrl", "K"], label: t("shortcuts.palette") },
    { keys: ["Ctrl", "B"], label: t("shortcuts.sidebar") },
    { keys: ["Space"], label: t("shortcuts.pauseResume") },
    { keys: ["Ctrl", "Alt", "P"], label: t("shortcuts.globalPause") },
    { keys: ["?"], label: t("shortcuts.thisList") },
  ];

  return (
    <Dialog open={helpOpen} onOpenChange={setHelpOpen} className="max-w-md" labelledBy="shortcuts-title">
      <DialogHeader>
        <DialogTitle id="shortcuts-title">{t("shortcuts.title")}</DialogTitle>
        <DialogDescription>{t("shortcuts.description")}</DialogDescription>
      </DialogHeader>
      <ul className="space-y-1 py-2">
        {rows.map((row) => (
          <li key={row.label + row.keys.join()} className="flex items-center justify-between gap-4 rounded-md px-2 py-1.5 text-sm">
            <span className="text-foreground/90">{row.label}</span>
            <span className="flex shrink-0 items-center gap-1">
              {row.keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
