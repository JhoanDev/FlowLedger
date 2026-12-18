"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Sidebar } from "@/components/sidebar";
import { TopNav } from "@/components/top-nav";
import { KeyboardShortcuts } from "@/components/layout/keyboard-shortcuts";
import { Titlebar } from "@/components/layout/titlebar";
import { useMediaQuery } from "@/hooks/use-media-query";
import { duration, ease, pageTransition } from "@/lib/motion";

const COLLAPSE_KEY = "flowledger:sidebar-collapsed";
/** Below this width the sidebar defaults to the icon rail (tablets, compact laptops). */
const COMPACT_VIEWPORT = "(max-width: 1279.98px)";

/**
 * Persistent application chrome, mounted once in the root layout:
 * custom titlebar, collapsible sidebar, mobile drawer and the animated
 * page outlet. Pages render <AppLayout> for their own header/content.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // `null` = no explicit choice yet: follow the viewport (rail when compact).
  const [preference, setPreference] = React.useState<boolean | null>(null);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const isCompact = useMediaQuery(COMPACT_VIEWPORT);
  const collapsed = preference ?? isCompact;

  // Restore the saved preference after mount (avoids hydration mismatch).
  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(COLLAPSE_KEY);
      if (saved !== null) setPreference(saved === "1");
    } catch {
      /* storage unavailable — keep following the viewport */
    }
  }, []);

  const toggleCollapsed = React.useCallback(() => {
    setPreference(!collapsed);
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "0" : "1");
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  // Ctrl/Cmd + B toggles the sidebar; Esc closes the mobile drawer.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleCollapsed();
      } else if (e.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

  // Close the drawer whenever the route changes.
  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <KeyboardShortcuts />

      {/* Desktop sidebar */}
      <div className="hidden h-full shrink-0 md:flex">
        <Sidebar collapsed={collapsed} onToggleCollapse={toggleCollapsed} />
      </div>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              key="drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.base }}
              className="fixed inset-0 z-40 bg-background/70 backdrop-blur-sm md:hidden"
              onClick={() => setMobileOpen(false)}
              aria-hidden
            />
            <motion.div
              key="drawer-panel"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: duration.slow, ease: ease.out }}
              className="fixed inset-y-0 left-0 z-50 shadow-overlay md:hidden"
              role="dialog"
              aria-modal="true"
            >
              <Sidebar onNavClick={() => setMobileOpen(false)} layoutIdPrefix="mobile" />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <Titlebar />
        <TopNav onMenuClick={() => setMobileOpen(true)} />

        <main className="relative min-h-0 flex-1 overflow-hidden">
          <motion.div
            key={pathname}
            variants={pageTransition}
            initial="initial"
            animate="animate"
            className="h-full"
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
