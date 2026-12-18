"use client";

import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/ui/brand-mark";
import {
  BarChart3,
  BookOpen,
  Settings,
  LayoutDashboard,
  Target,
  Folder,
  Flame,
  Command,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";
import { useCommandPalette } from "@/hooks/use-command-palette";
import { Tooltip } from "@/components/ui/tooltip";
import { TodaySummary } from "@/components/layout/today-summary";
import { SessionMiniTimer } from "@/components/layout/session-mini-timer";
import { duration, ease, spring } from "@/lib/motion";

export const SIDEBAR_WIDTH = 232;
export const SIDEBAR_COLLAPSED_WIDTH = 64;

/* Shared row geometry: icons stay at the same x in both states, so only the
   label fades while the width animates (no horizontal icon jump). */
const rowClass =
  "relative flex h-9 w-full items-center gap-3 rounded-md px-[11px] text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring";

function Label({ collapsed, children }: { collapsed: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {!collapsed && (
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: duration.base, delay: 0.05 } }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          className="relative z-10 truncate whitespace-nowrap"
        >
          {children}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

function NavLink({
  href,
  icon: Icon,
  label,
  isActive,
  collapsed,
  layoutIdPrefix,
  onClick,
}: {
  href: string;
  icon: React.ElementType;
  label: string;
  isActive: boolean;
  collapsed: boolean;
  layoutIdPrefix: string;
  onClick?: () => void;
}) {
  return (
    <Tooltip content={label} enabled={collapsed}>
      <Link
        href={href}
        onClick={onClick}
        aria-current={isActive ? "page" : undefined}
        aria-label={collapsed ? label : undefined}
        className={cn(
          rowClass,
          "group",
          isActive
            ? "text-foreground font-medium"
            : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
        )}
      >
        {isActive && (
          <motion.span
            layoutId={`sidebar-active-${layoutIdPrefix}`}
            className="absolute inset-0 rounded-md bg-accent"
            transition={spring.snappy}
          >
            <span className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary" />
          </motion.span>
        )}
        <Icon
          className={cn(
            "relative z-10 h-[18px] w-[18px] shrink-0 transition-colors duration-150",
            isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
          )}
        />
        <Label collapsed={collapsed}>{label}</Label>
      </Link>
    </Tooltip>
  );
}

interface SidebarProps {
  className?: string;
  /** Collapsed (icon-only) mode. Ignored when `onToggleCollapse` is absent. */
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavClick?: () => void;
  layoutIdPrefix?: string;
}

export function Sidebar({
  className,
  collapsed = false,
  onToggleCollapse,
  onNavClick,
  layoutIdPrefix = "desktop",
}: SidebarProps) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const { open: openPalette } = useCommandPalette();

  const isCollapsed = Boolean(onToggleCollapse) && collapsed;

  const navItems = [
    { icon: LayoutDashboard, label: t("nav.dashboard"), href: "/" },
    { icon: Target, label: t("nav.session"), href: "/session" },
    { icon: Folder, label: t("nav.projects"), href: "/projects" },
    { icon: Flame, label: t("nav.goals"), href: "/goals" },
    { icon: BookOpen, label: t("nav.logbook"), href: "/logbook" },
    { icon: BarChart3, label: t("nav.stats"), href: "/stats" },
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  const toggleLabel = isCollapsed ? t("shell.expandSidebar") : t("shell.collapseSidebar");

  return (
    <motion.aside
      initial={false}
      animate={{ width: isCollapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH }}
      transition={spring.gentle}
      className={cn(
        "flex h-full flex-col overflow-hidden border-r border-border bg-card shrink-0",
        className
      )}
    >
      {/* Brand — doubles as a window drag region in Tauri */}
      <div data-tauri-drag-region className="flex h-14 shrink-0 items-center gap-3 px-[18px]">
        <BrandMark size={28} />
        <AnimatePresence initial={false}>
          {!isCollapsed && (
            <motion.span
              data-tauri-drag-region
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: duration.base, delay: 0.05 } }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              className="truncate whitespace-nowrap text-[15px] font-semibold tracking-tight"
            >
              FlowLedger
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* Command palette trigger */}
      <div className="px-3 pb-3">
        <Tooltip content={`${t("commandPalette.hint")} · Ctrl K`} enabled={isCollapsed}>
          <button
            type="button"
            onClick={() => { onNavClick?.(); openPalette(); }}
            aria-label={t("commandPalette.hint")}
            className={cn(
              "flex h-9 w-full items-center gap-3 rounded-md border border-border bg-background/60 px-[11px] text-xs text-muted-foreground",
              "transition-colors duration-150 hover:border-muted-foreground/30 hover:text-foreground",
              "outline-none focus-visible:ring-2 focus-visible:ring-ring"
            )}
          >
            <Search className="h-4 w-4 shrink-0" />
            <Label collapsed={isCollapsed}>{t("common.search")}</Label>
            {!isCollapsed && (
              <kbd className="ml-auto flex shrink-0 items-center gap-0.5 rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            )}
          </button>
        </Tooltip>
      </div>

      {/* Running session (hidden on the Session page) */}
      <SessionMiniTimer collapsed={isCollapsed} onNavigate={onNavClick} />

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden px-3">
        {navItems.map((item) => (
          <NavLink
            key={item.href}
            href={item.href}
            icon={item.icon}
            label={item.label}
            isActive={isActive(item.href)}
            collapsed={isCollapsed}
            layoutIdPrefix={layoutIdPrefix}
            onClick={onNavClick}
          />
        ))}
      </nav>

      {/* Footer */}
      <div className="space-y-0.5 border-t border-border/60 p-3">
        <TodaySummary collapsed={isCollapsed} />
        <NavLink
          href="/settings"
          icon={Settings}
          label={t("nav.settings")}
          isActive={isActive("/settings")}
          collapsed={isCollapsed}
          layoutIdPrefix={layoutIdPrefix}
          onClick={onNavClick}
        />
        {onToggleCollapse && (
          <Tooltip content={`${toggleLabel} · Ctrl B`} enabled={isCollapsed}>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={toggleLabel}
              aria-expanded={!isCollapsed}
              className={cn(rowClass, "text-muted-foreground hover:bg-accent/60 hover:text-foreground")}
            >
              <motion.span
                key={isCollapsed ? "open" : "close"}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: duration.fast, ease: ease.out }}
                className="relative z-10 shrink-0"
              >
                {isCollapsed ? (
                  <PanelLeftOpen className="h-[18px] w-[18px]" />
                ) : (
                  <PanelLeftClose className="h-[18px] w-[18px]" />
                )}
              </motion.span>
              <Label collapsed={isCollapsed}>{t("shell.collapseSidebar")}</Label>
            </button>
          </Tooltip>
        )}
      </div>
    </motion.aside>
  );
}
