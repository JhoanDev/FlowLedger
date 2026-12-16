"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Pause, Play, Timer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useActiveSession, useSessionClock } from "@/providers/session-provider";

function StatusDot({ state }: { state: "running" | "paused" | "review" }) {
  return (
    <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
      {state === "running" && (
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
      )}
      <span
        className={cn(
          "relative inline-flex h-2 w-2 rounded-full",
          state === "running" ? "bg-primary" : state === "review" ? "bg-success" : "bg-muted-foreground/50"
        )}
      />
    </span>
  );
}

interface SessionMiniTimerProps {
  collapsed: boolean;
  /** Called after navigating (closes the mobile drawer). */
  onNavigate?: () => void;
}

/**
 * Compact view of the running session, shown in the sidebar on every screen
 * except the Session page (which shows the full timer). Click → Session page.
 */
export function SessionMiniTimer({ collapsed, onNavigate }: SessionMiniTimerProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const { state, config, label, toggle } = useActiveSession();
  const { formattedTime, running, statusLabel } = useSessionClock();

  const onSessionPage = pathname === "/session" || pathname.startsWith("/session/");
  const visible = state !== "IDLE" && !onSessionPage;

  const typeLabel = config?.type === "STUDY" ? t("session.study") : t("session.work");
  const name = label?.name ?? typeLabel;
  const inReview = state === "REVIEW";
  const dot = inReview ? "review" : running ? "running" : "paused";
  const status = inReview ? t("shell.sessionReview") : statusLabel;
  const time = inReview ? null : formattedTime;
  const openLabel = `${t("shell.openSession")}: ${name}${time ? ` · ${time}` : ""} · ${status}`;

  const open = () => {
    router.push("/session");
    onNavigate?.();
  };

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          key="mini-timer"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: duration.base, ease: ease.out }}
          className={cn("shrink-0 overflow-hidden", config?.type === "STUDY" ? "theme-study" : "theme-work")}
        >
          <div className="px-3 pb-3">
            {collapsed ? (
              <Tooltip content={`${name}${time ? ` · ${time}` : ""} · ${status}`}>
                <button
                  type="button"
                  onClick={open}
                  aria-label={openLabel}
                  className={cn(
                    "relative flex h-9 w-full items-center justify-center rounded-md border border-border bg-background/60 text-primary",
                    "transition-colors duration-150 hover:border-muted-foreground/30",
                    "outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  )}
                >
                  <Timer className="h-[18px] w-[18px]" />
                  <span className="absolute right-1.5 top-1.5">
                    <StatusDot state={dot} />
                  </span>
                </button>
              </Tooltip>
            ) : (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: duration.base, delay: 0.05 } }}
                className="flex items-center gap-1 rounded-md border border-border bg-background/60 p-1 transition-colors duration-150 hover:border-muted-foreground/30"
              >
                <button
                  type="button"
                  onClick={open}
                  aria-label={openLabel}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[6px] px-1.5 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <StatusDot state={dot} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-foreground">{name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{status}</span>
                  </span>
                  {time && <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{time}</span>}
                </button>
                {!inReview && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={toggle}
                    aria-label={running ? t("session.pause") : t("session.resume")}
                    title={running ? t("session.pause") : t("session.resume")}
                  >
                    {running ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  </Button>
                )}
              </motion.div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
