"use client";

import { cn } from "@/lib/utils";
import { Menu, Search } from "lucide-react";
import { useCommandPalette } from "@/hooks/use-command-palette";
import { useTranslation } from "react-i18next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const iconButton =
  "flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Compact top bar for narrow widths (< md), where the sidebar becomes a drawer. */
export function TopNav({ className, onMenuClick }: { className?: string; onMenuClick?: () => void }) {
  const { open: openPalette } = useCommandPalette();
  const { t } = useTranslation();

  return (
    <header
      className={cn(
        "flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-2 md:hidden",
        className
      )}
    >
      <button type="button" className={iconButton} onClick={onMenuClick} aria-label={t("shell.openMenu")}>
        <Menu className="h-5 w-5" />
      </button>
      <div className="flex flex-1 items-center justify-center gap-2 min-w-0">
        <img src={`${basePath}/flowledger-mark-light.svg`} alt="" width={20} height={20} className="block dark:hidden" />
        <img src={`${basePath}/flowledger-mark-dark.svg`} alt="" width={20} height={20} className="hidden dark:block" />
        <span className="truncate text-sm font-semibold tracking-tight">FlowLedger</span>
      </div>
      <button type="button" className={iconButton} onClick={openPalette} aria-label={t("commandPalette.hint")}>
        <Search className="h-5 w-5" />
      </button>
    </header>
  );
}
