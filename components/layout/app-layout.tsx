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
}

/**
 * Page frame rendered inside the persistent <AppShell>: header + scrollable
 * content area. Pages may opt into a fixed-height layout at lg by giving
 * their root `lg:h-full`.
 */
export function AppLayout({ children, title, subtitle, actions, className, contentClassName }: AppLayoutProps) {
  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      {(title || actions) && (
        <header className="flex shrink-0 flex-wrap items-end justify-between gap-x-4 gap-y-2 px-4 pb-4 pt-4 md:px-6 md:pt-5">
          <div className="min-w-0">
            {title && <h1 className="truncate text-title text-foreground">{title}</h1>}
            {subtitle && <p className="mt-1 truncate text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn("min-h-0 flex-1 overflow-y-auto px-4 pb-4 md:px-6 md:pb-6", contentClassName)}>
        {children}
      </div>
    </div>
  );
}
