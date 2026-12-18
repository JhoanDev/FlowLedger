"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ClipboardList,
  Command,
  Flame,
  CalendarDays,
  Keyboard,
  Repeat,
  Folder,
  GraduationCap,
  LayoutDashboard,
  Moon,
  Play,
  Search,
  Settings,
  Sun,
  Tag as TagIcon,
  Target,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCommandPalette } from "@/hooks/use-command-palette";
import { useSettings } from "@/providers/settings-provider";
import { useToast } from "@/providers/toast-provider";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { useAsync } from "@/hooks/use-async";
import { useFormatters } from "@/hooks/use-formatters";
import { getProjects } from "@/services/projects";
import { getTags } from "@/services/tags";
import { getRecentActivities } from "@/services/dashboard";
import { showShortcutsHelp } from "@/lib/shortcuts-help";
import { repeatIntent } from "@/lib/repeat-session";
import { formatLongDate, parseLocalDate } from "@/lib/format";
import { parsePaletteDate } from "@/lib/palette-date";
import type { SessionPreset } from "@/lib/navigation-intent";

type CommandGroup = "navigation" | "actions" | "projects" | "tags" | "dates";

/** Max projects / tags listed for one query. */
const MAX_ENTITY_MATCHES = 4;

interface CommandItem {
  id: string;
  group: CommandGroup;
  label: string;
  /** Muted text on the right (what Enter does). */
  hint?: string;
  icon: React.ElementType;
  action: () => void;
}

function highlight(text: string, query: string): React.ReactNode {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded-sm bg-primary/20 px-0.5 text-foreground">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}

/** Resolved theme right now (prerender-safe). */
const isDarkNow = () => typeof document !== "undefined" && document.documentElement.classList.contains("dark");

/** Accent-insensitive match ("sessao" finds "Sessão"). */
const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function CommandPalette() {
  const { isOpen, close } = useCommandPalette();
  const { settings, updateSetting } = useSettings();
  const toast = useToast();
  const router = useRouter();
  const { t } = useTranslation();
  const [query, setQuery] = React.useState("");
  const [activeIdx, setActiveIdx] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const restoreRef = React.useRef<HTMLElement | null>(null);
  const listId = React.useId();

  // Reset on open; restore focus on close.
  React.useEffect(() => {
    if (!isOpen) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    setQuery("");
    setActiveIdx(0);
    const id = setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      clearTimeout(id);
      restoreRef.current?.focus?.();
    };
  }, [isOpen]);

  const { locale } = useFormatters();

  // Projects, tags and the last session are fetched each time the palette opens.
  const entities = useAsync(async () => {
    if (!isOpen) return null;
    const [projects, tags, recent] = await Promise.all([getProjects(), getTags(), getRecentActivities()]);
    return { projects, tags, lastSession: recent[0] ?? null };
  }, [isOpen]);

  const navigate = useAppNavigate();
  const go = React.useCallback(
    (href: string) => {
      close();
      router.push(href);
    },
    [close, router]
  );

  const lastSession = entities.data?.lastSession ?? null;
  const commands: CommandItem[] = React.useMemo(() => {
    const startSession = (preset: SessionPreset) => () => {
      close();
      navigate({ to: "/session", ...preset });
    };
    return [
      { id: "nav-dashboard", group: "navigation", label: t("nav.dashboard"), icon: LayoutDashboard, action: () => go("/") },
      { id: "nav-session", group: "navigation", label: t("nav.session"), icon: Target, action: () => go("/session") },
      { id: "nav-projects", group: "navigation", label: t("nav.projects"), icon: Folder, action: () => go("/projects") },
      { id: "nav-goals", group: "navigation", label: t("nav.goals"), icon: Flame, action: () => go("/goals") },
      { id: "nav-logbook", group: "navigation", label: t("nav.logbook"), icon: BookOpen, action: () => go("/logbook") },
      { id: "nav-stats", group: "navigation", label: t("nav.stats"), icon: BarChart3, action: () => go("/stats") },
      { id: "nav-settings", group: "navigation", label: t("nav.settings"), icon: Settings, action: () => go("/settings") },
      { id: "start-work", group: "actions", label: t("commandPalette.startWork"), icon: Play, action: startSession({ panel: "config", type: "WORK" }) },
      { id: "start-study", group: "actions", label: t("commandPalette.startStudy"), icon: GraduationCap, action: startSession({ panel: "config", type: "STUDY" }) },
      { id: "log-past", group: "actions", label: t("commandPalette.logPast"), icon: ClipboardList, action: startSession({ panel: "manual" }) },
      ...(lastSession
        ? [
            {
              id: "repeat-last",
              group: "actions" as const,
              label: t("commandPalette.repeatLast"),
              icon: Repeat,
              action: () => {
                close();
                navigate(repeatIntent(lastSession));
              },
            },
          ]
        : []),
      {
        id: "show-shortcuts",
        group: "actions",
        label: t("shortcuts.title"),
        icon: Keyboard,
        action: () => {
          close();
          showShortcutsHelp();
        },
      },
      {
        id: "toggle-theme",
        group: "actions",
        label: t("commandPalette.toggleTheme"),
        icon: isDarkNow() ? Sun : Moon,
        action: () => {
          updateSetting("theme", isDarkNow() ? "light" : "dark").catch((err) =>
            toast.error(t("toast.settingsFailed"), err instanceof Error ? err.message : undefined)
          );
          close();
        },
      },
    ];
    // settings?.theme re-evaluates the theme icon.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, go, navigate, updateSetting, close, toast, settings?.theme, lastSession]);

  const dateFormat = settings?.dateFormat ?? "BR";

  // Typed text that is not a command: dates, projects and tags.
  const searchItems: CommandItem[] = React.useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return [];
    const items: CommandItem[] = [];

    const isoDate = parsePaletteDate(query, new Date(), dateFormat);
    if (isoDate) {
      items.push({
        id: `date-${isoDate}`,
        group: "dates",
        label: formatLongDate(parseLocalDate(isoDate), locale),
        hint: t("commandPalette.openInLogbook"),
        icon: CalendarDays,
        action: () => {
          close();
          navigate({ to: "/logbook", date: isoDate });
        },
      });
    }

    const data = entities.data;
    if (data) {
      data.projects
        .filter((p) => normalize(p.name).includes(q))
        .slice(0, MAX_ENTITY_MATCHES)
        .forEach((p) => {
          items.push({
            id: `project-${p.id}`,
            group: "projects",
            label: p.name,
            hint: t("commandPalette.openProject"),
            icon: Folder,
            action: () => {
              close();
              navigate({ to: "/projects", tab: "PROJECTS", projectId: p.id });
            },
          });
          items.push({
            id: `project-start-${p.id}`,
            group: "projects",
            label: p.name,
            hint: t("commandPalette.startSessionIn"),
            icon: Play,
            action: () => {
              close();
              navigate({ to: "/session", panel: "config", type: "WORK", projectId: p.id });
            },
          });
        });
      data.tags
        .filter((tag) => normalize(tag.name).includes(q))
        .slice(0, MAX_ENTITY_MATCHES)
        .forEach((tag) => {
          items.push({
            id: `tag-${tag.id}`,
            group: "tags",
            label: tag.name,
            hint: t("commandPalette.openTag"),
            icon: TagIcon,
            action: () => {
              close();
              navigate({ to: "/projects", tab: "TAGS", tagId: tag.id });
            },
          });
          items.push({
            id: `tag-start-${tag.id}`,
            group: "tags",
            label: tag.name,
            hint: t("commandPalette.startSessionIn"),
            icon: Play,
            action: () => {
              close();
              navigate({ to: "/session", panel: "config", type: "STUDY", tagIds: [tag.id] });
            },
          });
        });
    }
    return items;
  }, [query, dateFormat, locale, entities.data, t, close, navigate]);

  const filtered = React.useMemo(() => {
    const q = normalize(query.trim());
    const matchingCommands = q ? commands.filter((c) => normalize(c.label).includes(q)) : commands;
    return [...matchingCommands, ...searchItems];
  }, [commands, searchItems, query]);

  const navItems = filtered.filter((c) => c.group === "navigation");
  const actionItems = filtered.filter((c) => c.group === "actions");
  const dateItems = filtered.filter((c) => c.group === "dates");
  const projectItems = filtered.filter((c) => c.group === "projects");
  const tagItems = filtered.filter((c) => c.group === "tags");
  const flat = [...dateItems, ...navItems, ...actionItems, ...projectItems, ...tagItems];
  const safeIdx = flat.length ? Math.min(activeIdx, flat.length - 1) : 0;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((safeIdx + 1) % Math.max(1, flat.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((safeIdx - 1 + Math.max(1, flat.length)) % Math.max(1, flat.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      flat[safeIdx]?.action();
    }
  };

  React.useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${safeIdx}"]`)?.scrollIntoView({ block: "nearest" });
  }, [safeIdx]);

  const optionId = (i: number) => `${listId}-opt-${i}`;

  function renderGroup(items: CommandItem[], label: string, offset: number) {
    if (!items.length) return null;
    return (
      <div role="group" aria-label={label}>
        <p className="px-2.5 pb-1 pt-3 text-[11px] font-medium text-muted-foreground">{label}</p>
        {items.map((item, i) => {
          const idx = offset + i;
          const Icon = item.icon;
          const active = safeIdx === idx;
          return (
            <div
              key={item.id}
              id={optionId(idx)}
              role="option"
              aria-selected={active}
              data-idx={idx}
              onClick={item.action}
              onMouseMove={() => active || setActiveIdx(idx)}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-sm transition-colors duration-100",
                active ? "bg-accent text-foreground" : "text-foreground/90"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors duration-100",
                  active ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-muted/60 text-muted-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 truncate">{highlight(item.label, query)}</span>
              {item.hint && <span className="shrink-0 text-xs text-muted-foreground">{item.hint}</span>}
              {active && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110]">
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.fast }}
            className="absolute inset-0 bg-background/60 backdrop-blur-sm"
            onClick={close}
            aria-hidden="true"
          />
          <div className="pointer-events-none absolute inset-x-4 top-[14%] flex justify-center">
            <motion.div
              key="panel"
              role="dialog"
              aria-modal="true"
              aria-label={t("commandPalette.title")}
              initial={{ opacity: 0, scale: 0.98, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: -6 }}
              transition={{ duration: duration.base, ease: ease.out }}
              className="pointer-events-auto flex max-h-[70vh] w-full max-w-[560px] flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-overlay"
              onKeyDown={onKeyDown}
            >
              <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <input
                  ref={inputRef}
                  type="text"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls={listId}
                  aria-activedescendant={flat.length ? optionId(safeIdx) : undefined}
                  aria-autocomplete="list"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIdx(0);
                  }}
                  placeholder={t("commandPalette.placeholder")}
                  className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                />
                <Kbd className="hidden sm:inline-flex">Esc</Kbd>
              </div>

              <div ref={listRef} id={listId} role="listbox" className="flex-1 overflow-y-auto p-1.5">
                {flat.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
                    <Command className="h-7 w-7 opacity-40" aria-hidden />
                    <p className="text-sm">{t("commandPalette.noResults")}</p>
                  </div>
                ) : (
                  <>
                    {renderGroup(dateItems, t("commandPalette.dates"), 0)}
                    {renderGroup(navItems, t("commandPalette.navigation"), dateItems.length)}
                    {renderGroup(actionItems, t("commandPalette.actions"), dateItems.length + navItems.length)}
                    {renderGroup(projectItems, t("commandPalette.projects"), dateItems.length + navItems.length + actionItems.length)}
                    {renderGroup(tagItems, t("commandPalette.tags"), dateItems.length + navItems.length + actionItems.length + projectItems.length)}
                  </>
                )}
                {entities.error && query.trim() && (
                  <p role="alert" className="px-2.5 py-2 text-xs text-destructive">
                    {t("commandPalette.loadFailed")}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-4 border-t border-border bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5"><Kbd>↑↓</Kbd>{t("commandPalette.navigate")}</span>
                  <span className="flex items-center gap-1.5"><Kbd>↵</Kbd>{t("commandPalette.select")}</span>
                  <span className="hidden items-center gap-1.5 sm:flex"><Kbd>Esc</Kbd>{t("commandPalette.close")}</span>
                </div>
                <span className="flex shrink-0 items-center gap-1.5"><Kbd>Ctrl K</Kbd>{t("commandPalette.toggle")}</span>
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
