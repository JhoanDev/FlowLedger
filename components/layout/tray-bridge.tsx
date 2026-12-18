"use client";

import * as React from "react";
import { useTranslation } from "react-i18next";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { useActiveSession, useSessionClock } from "@/providers/session-provider";
import { useToast } from "@/providers/toast-provider";
import { onTrayEvent, setTrayTooltip } from "@/services/tray";

/** Connects the system tray and the global shortcut to the running session. Renders nothing. */
export function TrayBridge() {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useAppNavigate();
  const session = useActiveSession();
  const clock = useSessionClock();

  // Latest values for the long-lived listeners.
  const latest = React.useRef({ state: session.state, toggle: session.toggle, navigate, toast, t });
  React.useEffect(() => {
    latest.current = { state: session.state, toggle: session.toggle, navigate, toast, t };
  });

  React.useEffect(() => {
    const unsubs: Array<() => void> = [];
    let disposed = false;
    const add = (p: Promise<() => void>) =>
      p.then((off) => (disposed ? off() : unsubs.push(off))).catch((err) => console.warn("Tray listener failed:", err));

    add(
      onTrayEvent("session-toggle-requested", () => {
        const { state, toggle, toast: toaster, t: tr } = latest.current;
        if (state === "ACTIVE") toggle();
        else toaster.info(tr("tray.noSession"));
      })
    );
    add(
      onTrayEvent("session-new-requested", () => {
        latest.current.navigate({ to: "/session", panel: "config" });
      })
    );
    return () => {
      disposed = true;
      unsubs.forEach((off) => off());
    };
  }, []);

  // Tooltip: the running timer, or just the app name.
  const tooltip = session.state === "ACTIVE" ? `${clock.formattedTime} · ${clock.statusLabel} — FlowLedger` : "FlowLedger";
  React.useEffect(() => {
    setTrayTooltip(tooltip);
  }, [tooltip]);

  return null;
}
