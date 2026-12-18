"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Activity } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { cn } from "@/lib/utils";
import { duration as motionDuration, ease } from "@/lib/motion";
import { formatDate, formatDuration, formatHours, parseLocalDate, toLocalISODate, type AppLocale } from "@/lib/format";
import { useFormatters } from "@/hooks/use-formatters";
import { useNow } from "@/hooks/use-now";
import type { HeatmapDay } from "@/types";

const WEEKS = 26;

const intensityClasses: Record<number, string> = {
  0: "bg-muted/70",
  1: "bg-primary/25",
  2: "bg-primary/45",
  3: "bg-primary/70",
  4: "bg-primary",
};

interface ContributionHeatmapProps {
  data: HeatmapDay[] | null;
  isLoading: boolean;
  selectedDate?: string | null;
  onSelectDate?: (date: string) => void;
  /** Load failure: replaces the body with an error state. */
  error?: string | null;
  onRetry?: () => void;
}

interface Cell {
  date: string;
  day: HeatmapDay | null;
  isFuture: boolean;
  isToday: boolean;
}

/** 26 week-columns ending on the current week; rows are Sunday → Saturday. */
function buildGrid(now: number, data: HeatmapDay[]) {
  const byDate = new Map(data.map((d) => [d.date, d]));
  const today = new Date(now);
  const todayIso = toLocalISODate(today);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() - (WEEKS - 1) * 7, 12);

  const columns: Cell[][] = [];
  for (let c = 0; c < WEEKS; c++) {
    const col: Cell[] = [];
    for (let r = 0; r < 7; r++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + c * 7 + r, 12);
      const iso = toLocalISODate(d);
      col.push({ date: iso, day: byDate.get(iso) ?? null, isFuture: iso > todayIso, isToday: iso === todayIso });
    }
    columns.push(col);
  }
  return columns;
}

/** Month label at the first column of each month; drops a label that would collide with the next. */
function monthLabels(columns: Cell[][], locale: AppLocale) {
  const labels: { col: number; label: string }[] = [];
  let lastMonth = -1;
  columns.forEach((col, c) => {
    const month = parseLocalDate(col[0].date).getMonth();
    if (month !== lastMonth) {
      if (labels.length && c - labels[labels.length - 1].col < 3) labels.pop();
      labels.push({ col: c, label: formatDate(parseLocalDate(col[0].date), locale, { month: "short" }) });
      lastMonth = month;
    }
  });
  return labels;
}

function weekdayLabels(locale: AppLocale) {
  // 2023-12-31 is a Sunday → index i maps to the grid row i.
  return Array.from({ length: 7 }, (_, i) =>
    i % 2 === 1 ? new Date(2023, 11, 31 + i, 12).toLocaleDateString(locale, { weekday: "short" }).replace(".", "") : ""
  );
}

export function ContributionHeatmap({ data, isLoading, selectedDate, onSelectDate, error, onRetry }: ContributionHeatmapProps) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const now = useNow();
  const [hover, setHover] = React.useState<{ text: string; x: number; y: number } | null>(null);

  const ready = !isLoading && data && now > 0;
  const columns = React.useMemo(() => (ready ? buildGrid(now, data) : []), [ready, now, data]);
  const months = React.useMemo(() => monthLabels(columns, fmt.locale), [columns, fmt.locale]);
  const weekdays = React.useMemo(() => weekdayLabels(fmt.locale), [fmt.locale]);

  const summary = React.useMemo(() => {
    let sessions = 0;
    let seconds = 0;
    for (const col of columns) for (const cell of col) {
      sessions += cell.day?.sessionCount ?? 0;
      seconds += cell.day?.totalSeconds ?? 0;
    }
    return { sessions, hours: formatHours(seconds / 3600, fmt.locale) };
  }, [columns, fmt.locale]);

  // One label per cell, computed when data/locale change (not on every hover).
  const labels = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const col of columns) for (const cell of col) {
      const date = fmt.dayMonth(parseLocalDate(cell.date));
      map.set(
        cell.date,
        !cell.day || cell.day.sessionCount === 0
          ? t("dashboard.cellEmpty", { date })
          : t("dashboard.cellLabel", { date, count: cell.day.sessionCount, duration: formatDuration(cell.day.totalSeconds) })
      );
    }
    return map;
  }, [columns, fmt, t]);

  const showTip = React.useCallback((el: HTMLElement, text: string) => {
    const r = el.getBoundingClientRect();
    setHover({ text, x: r.left + r.width / 2, y: r.top });
  }, []);
  const hideTip = React.useCallback(() => setHover(null), []);

  return (
    <Card className="flex h-full min-h-0 flex-col">
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>
          <Activity className="text-primary" />
          {t("dashboard.heatmap")}
        </CardTitle>
        {ready && !error && (
          <span className="truncate text-xs tabular-nums text-muted-foreground">
            {t("dashboard.heatmapSummary", { count: summary.sessions, hours: summary.hours })}
          </span>
        )}
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col justify-center gap-3">
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : !ready ? (
          <Skeleton className="aspect-[26/8] w-full rounded-md" />
        ) : (
          <HeatmapGrid
            columns={columns}
            months={months}
            weekdays={weekdays}
            labels={labels}
            selectedDate={selectedDate}
            onSelectDate={onSelectDate}
            onShowTip={showTip}
            onHideTip={hideTip}
          />
        )}

        <div className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
          <span className="truncate">{t("dashboard.clickDayHint")}</span>
          <span className="flex shrink-0 items-center gap-1" aria-hidden>
            {t("dashboard.less")}
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} className={cn("h-2.5 w-2.5 rounded-[2px]", intensityClasses[l])} />
            ))}
            {t("dashboard.more")}
          </span>
        </div>
      </CardContent>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {hover && (
              <motion.div
                key="heatmap-tip"
                initial={{ opacity: 0, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: motionDuration.fast, ease: ease.out }}
                className="pointer-events-none fixed z-[200] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-popover px-2.5 py-1.5 text-xs font-medium text-popover-foreground shadow-overlay"
                style={{ left: hover.x, top: hover.y - 6 }}
                role="tooltip"
              >
                {hover.text}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </Card>
  );
}

interface HeatmapGridProps {
  columns: Cell[][];
  months: { col: number; label: string }[];
  weekdays: string[];
  labels: Map<string, string>;
  selectedDate?: string | null;
  onSelectDate?: (date: string) => void;
  onShowTip: (el: HTMLElement, text: string) => void;
  onHideTip: () => void;
}

/**
 * The 26×7 cell grid. Memoized so moving the tooltip (parent state) does not
 * re-render every cell; it only re-renders when data, locale or selection change.
 */
const HeatmapGrid = React.memo(function HeatmapGrid({
  columns,
  months,
  weekdays,
  labels,
  selectedDate,
  onSelectDate,
  onShowTip,
  onHideTip,
}: HeatmapGridProps) {
  return (
    <div
      // Stacked: square cells. Desktop: cells share the card height; max-w/max-h keep them near 28px.
      className="mx-auto grid w-full max-w-[52rem] gap-[3px] desktop:my-auto desktop:h-full desktop:max-h-60 desktop:min-h-0 desktop:grid-rows-[auto_repeat(7,minmax(0,1fr))]"
      style={{ gridTemplateColumns: `auto repeat(${WEEKS}, minmax(0, 1fr))` }}
      onMouseLeave={onHideTip}
    >
      {/* Month row */}
      <span />
      {Array.from({ length: WEEKS }, (_, c) => {
        const m = months.find((x) => x.col === c);
        return (
          <span key={`m-${c}`} className="relative h-4">
            {m && (
              <span className="absolute left-0 top-0 whitespace-nowrap text-[10px] leading-4 text-muted-foreground">
                {m.label.replace(".", "")}
              </span>
            )}
          </span>
        );
      })}

      {/* Day rows */}
      {weekdays.map((label, r) => (
        <React.Fragment key={`r-${r}`}>
          <span className="flex items-center pr-1.5 text-[10px] leading-none text-muted-foreground">{label}</span>
          {columns.map((col, c) => {
            const cell = col[r];
            if (cell.isFuture) return <span key={`${c}-${r}`} aria-hidden />;
            const level = cell.day?.intensity ?? 0;
            const active = !!cell.day && cell.day.sessionCount > 0;
            const selected = cell.date === selectedDate;
            const text = labels.get(cell.date) ?? "";
            const base = cn(
              "aspect-square w-full rounded-[3px] transition-[box-shadow,transform] duration-150 desktop:aspect-auto desktop:h-full",
              intensityClasses[level],
              cell.isToday && !selected && "ring-1 ring-foreground/40 ring-offset-1 ring-offset-card",
              selected && "ring-2 ring-primary ring-offset-1 ring-offset-card"
            );
            return active ? (
              <button
                key={`${c}-${r}`}
                type="button"
                aria-label={text}
                aria-pressed={selected}
                onClick={() => onSelectDate?.(cell.date)}
                onMouseEnter={(e) => onShowTip(e.currentTarget, text)}
                onFocus={(e) => onShowTip(e.currentTarget, text)}
                onBlur={onHideTip}
                className={cn(base, "cursor-pointer hover:scale-110 outline-none focus-visible:ring-2 focus-visible:ring-ring")}
              />
            ) : (
              <span key={`${c}-${r}`} aria-hidden className={base} onMouseEnter={(e) => onShowTip(e.currentTarget, text)} />
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
});
