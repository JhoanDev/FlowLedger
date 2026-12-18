"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface AppLayoutProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: React.ReactNode;
  /** Right-aligned header slot (buttons, filters...). */
  actions?: React.ReactNode;
  className?: string;
  contentClassName?: string;
  /**
   * Desktop only (`desktop:` variant): the page never scrolls as a whole. The
   * content is exactly the visible height and the page root must distribute it
   * (`desktop:h-full`, flex/grid rows with `min-h-0`); a panel that can't fit
   * scrolls on its own. Below desktop the page flows and scrolls as usual.
   */
  fit?: boolean;
}

/**
 * Page frame rendered inside the persistent <AppShell>: header + scrollable
 * content area.
 *
 * - Header and content share one centered column (`max-w-page`), so ultrawide
 *   monitors don't stretch cards across 2000px+.
 * - The scroll area is a CSS container: pages lay themselves out with
 *   container variants (`@3xl:`, `@4xl:`...) against the width that is really
 *   available (viewport minus sidebar), not the window width.
 * - The inner column is a one-cell grid at least as tall as the scroll area:
 *   a page root with `h-full` fills the screen, one without grows naturally.
 * - With `fit` (desktop) that cell is exactly the visible height instead.
 */
export function AppLayout({ children, title, subtitle, actions, className, contentClassName, fit }: AppLayoutProps) {
  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      {(title || actions) && (
        <header className="shrink-0 px-4 pb-4 pt-4 md:px-6 md:pt-5 xl:px-8">
          <div className="mx-auto flex w-full max-w-page flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              {title && <h1 className="truncate text-title text-foreground">{title}</h1>}
              {subtitle && <p className="mt-1 truncate text-sm text-muted-foreground">{subtitle}</p>}
            </div>
            {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
          </div>
        </header>
      )}
      <div className={cn("@container min-h-0 flex-1 overflow-y-auto px-4 md:px-6 xl:px-8", fit && "desktop:overflow-hidden")}>
        <div
          className={cn(
            "mx-auto grid min-h-full w-full max-w-page grid-cols-[minmax(0,1fr)] pb-4 md:pb-6 xl:pb-8",
            fit && "desktop:h-full desktop:min-h-0 desktop:grid-rows-[minmax(0,1fr)]",
            contentClassName
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
