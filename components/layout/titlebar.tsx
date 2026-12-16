"use client";

import * as React from "react";
import { Minus, Square, Copy, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { isTauri } from "@/services/tauri";

type AppWindow = import("@tauri-apps/api/window").Window;

/**
 * Custom window titlebar (native decorations are disabled in tauri.conf).
 * Renders nothing in the browser dev mode. The whole bar is a drag region;
 * double-click toggles maximize (handled by Tauri).
 */
export function Titlebar({ className, children }: { className?: string; children?: React.ReactNode }) {
  const { t } = useTranslation();
  const [win, setWin] = React.useState<AppWindow | null>(null);
  const [isMaximized, setIsMaximized] = React.useState(false);
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  React.useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    import("@tauri-apps/api/window")
      .then(async ({ getCurrentWindow }) => {
        const w = getCurrentWindow();
        if (cancelled) return;
        setWin(w);
        setIsMaximized(await w.isMaximized());

        // Resize fires many events per second while dragging: keep at most one
        // isMaximized() IPC in flight, plus one trailing check for the final size.
        let inFlight = false;
        let pending = false;
        const sync = async () => {
          if (inFlight) {
            pending = true;
            return;
          }
          inFlight = true;
          try {
            do {
              pending = false;
              const maximized = await w.isMaximized();
              if (!cancelled) setIsMaximized(maximized);
            } while (pending && !cancelled);
          } catch (err) {
            console.error("[Titlebar] isMaximized failed:", err);
          } finally {
            inFlight = false;
          }
        };
        const off = await w.onResized(() => {
          void sync();
        });
        // Unmounted while subscribing: release the listener right away.
        if (cancelled) off();
        else unlisten = off;
      })
      .catch((err) => console.error("[Titlebar] window API unavailable:", err));

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  React.useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  if (!win || isFullscreen) return null;

  const run = (fn: () => Promise<void>) => () => {
    fn().catch((err) => console.error("[Titlebar] window action failed:", err));
  };

  return (
    <div
      data-tauri-drag-region
      className={cn("flex h-9 shrink-0 items-center select-none", className)}
    >
      <div data-tauri-drag-region className="flex h-full flex-1 items-center min-w-0 px-3">
        {children}
      </div>
      <div className="flex h-full items-stretch">
        <WindowButton label={t("shell.minimize")} onClick={run(() => win.minimize())}>
          <Minus className="h-3.5 w-3.5" />
        </WindowButton>
        <WindowButton
          label={isMaximized ? t("shell.restore") : t("shell.maximize")}
          onClick={run(() => win.toggleMaximize())}
        >
          {isMaximized ? <Copy className="h-3 w-3 -scale-x-100" /> : <Square className="h-3 w-3" />}
        </WindowButton>
        <WindowButton label={t("shell.close")} onClick={run(() => win.close())} danger>
          <X className="h-4 w-4" />
        </WindowButton>
      </div>
    </div>
  );
}

function WindowButton({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "flex w-11 items-center justify-center text-muted-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:bg-accent focus-visible:text-foreground",
        danger
          ? "hover:bg-destructive hover:text-destructive-foreground"
          : "hover:bg-accent hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}
