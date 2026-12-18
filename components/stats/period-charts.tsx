"use client";

import * as React from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { useFormatters } from "@/hooks/use-formatters";
import { useElementSize } from "@/hooks/use-element-size";
import { formatDate, parseLocalDate } from "@/lib/format";
import type { DurationBucket, HourCell, RankedItem, TimeGranularity, TimePoint } from "@/types";

/**
 * Shared frame: title + chart or an empty state.
 * Meant to sit in a grid cell wrapped in a `flex` element: the card stretches to
 * the row height and its body grows, so cards on the same row always match.
 */
function ChartCard({
  title,
  icon: Icon,
  meta,
  empty,
  children,
  className,
}: {
  title: string;
  icon: React.ElementType;
  /** Small note on the right of the header (e.g. the bucket size of the chart). */
  meta?: React.ReactNode;
  empty: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <Card className={cn("flex min-w-0 flex-1 flex-col", className)}>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>
          <Icon />
          {title}
        </CardTitle>
        {meta && <span className="shrink-0 text-xs text-muted-foreground">{meta}</span>}
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        {empty ? <EmptyState icon={Icon} title={t("stats.noData")} size="sm" className="flex-1" /> : children}
      </CardContent>
    </Card>
  );
}

export { ChartCard };

/** Width of the value axis (labels) shared by the weekly bars, so the legend lines up with the plot. */
const AXIS_W = "w-10";

/**
 * Rounds up to a "nice" axis top. Every step has a round half (the middle gridline):
 * 1 → 0.5, 1.2 → 0.6, 1.6 → 0.8, 2 → 1, 2.4 → 1.2, 3 → 1.5, 4, 5, 6, 8, 10.
 */
function niceCeil(value: number) {
  const pow = 10 ** Math.floor(Math.log10(value));
  const norm = value / pow;
  return ([1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find((n) => norm <= n) ?? 10) * pow;
}

/**
 * Label every Nth week (always including the latest), as many as fit at ~64px each,
 * so date labels never collide on a phone and use the room on a wide screen.
 */
const labelStep = (count: number, plotWidth: number) =>
  Math.max(1, Math.ceil(count / (plotWidth > 0 ? Math.max(2, Math.floor(plotWidth / 64)) : 6)));

/* ─── Evolution (same chart for every period; only the bucket size changes) ─── */

/**
 * Labels for the buckets: day and week show the first day, month shows the
 * month name (with the year on the first label and on every January).
 */
function useBucketLabels(points: TimePoint[], granularity: TimeGranularity) {
  const fmt = useFormatters();
  return React.useMemo(() => {
    const tick = (p: TimePoint, i: number) => {
      if (granularity !== "month") return fmt.shortDate(p.start);
      const date = parseLocalDate(p.start);
      const withYear = i === 0 || date.getMonth() === 0;
      return formatDate(date, fmt.locale, withYear ? { month: "short", year: "numeric" } : { month: "short" }).replace(".", "");
    };
    const title = (p: TimePoint) =>
      granularity === "month"
        ? formatDate(parseLocalDate(p.start), fmt.locale, { month: "long", year: "numeric" })
        : fmt.shortDate(p.start, true);
    // Few buckets: label them all; many: about six labels so they never collide.
    const every = points.length <= 8 ? 1 : Math.ceil(points.length / 6);
    return { tick, title, every };
  }, [points, granularity, fmt]);
}

export function EvolutionChart({ points, granularity }: { points: TimePoint[]; granularity: TimeGranularity }) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const { tick, title, every } = useBucketLabels(points, granularity);
  const max = Math.max(1, ...points.map((p) => p.workSeconds + p.studySeconds));

  return (
    <div>
      <div className="flex h-40 items-end justify-center gap-1.5" role="img" aria-label={t("stats.evolution")}>
        {points.map((p) => {
          const total = p.workSeconds + p.studySeconds;
          return (
            <div
              key={p.start}
              className="flex h-full min-w-0 max-w-28 flex-1 flex-col justify-end"
              title={`${title(p)} · ${t("session.work")} ${fmt.duration(p.workSeconds)} · ${t("session.study")} ${fmt.duration(p.studySeconds)}`}
            >
              <div className="flex flex-col justify-end overflow-hidden rounded-t-sm" style={{ height: `${(total / max) * 100}%` }}>
                <div className="bg-study" style={{ height: total ? `${(p.studySeconds / total) * 100}%` : 0 }} />
                <div className="bg-work" style={{ height: total ? `${(p.workSeconds / total) * 100}%` : 0 }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-center gap-1.5 text-[10px] text-muted-foreground">
        {points.map((p, i) => (
          <span key={p.start} className="min-w-0 max-w-28 flex-1 truncate text-center tabular-nums">
            {i % every === 0 ? tick(p, i) : ""}
          </span>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-work" />{t("session.work")}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-study" />{t("session.study")}</span>
      </div>
    </div>
  );
}

/* ─── Hour of day × weekday ─────────────────────────────────────── */

const HOUR_COLUMNS = { gridTemplateColumns: "repeat(24, minmax(0, 1fr))" };

export function HourGrid({ cells }: { cells: HourCell[] }) {
  const { t, i18n } = useTranslation();
  const fmt = useFormatters();
  const max = Math.max(1, ...cells.map((c) => c.seconds));
  const bySlot = new Map(cells.map((c) => [`${c.weekday}-${c.hour}`, c.seconds]));
  // 2024-01-01 is a Monday: short weekday names in the UI language.
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(i18n.language, { weekday: "short" }).format(new Date(2024, 0, 1 + i))
  );

  return (
    <div className="flex flex-1 flex-col justify-center overflow-x-auto">
      <div className="min-w-[240px]" role="img" aria-label={t("stats.hourByWeekday")}>
        {weekdays.map((name, weekday) => (
          <div key={name} className="flex items-center gap-1.5">
            <span className="w-8 shrink-0 text-[10px] capitalize text-muted-foreground">{name}</span>
            <div className="grid flex-1 gap-[2px]" style={HOUR_COLUMNS}>
              {Array.from({ length: 24 }, (_, hour) => {
                const seconds = bySlot.get(`${weekday}-${hour}`) ?? 0;
                return (
                  <div
                    key={hour}
                    className="my-[1px] h-4 rounded-[3px] bg-muted @2xl:h-5"
                    title={`${name} ${String(hour).padStart(2, "0")}:00 · ${seconds ? fmt.duration(seconds) : "—"}`}
                  >
                    {seconds > 0 && (
                      <div className="h-full w-full rounded-[3px] bg-primary" style={{ opacity: 0.2 + 0.8 * (seconds / max) }} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {/* Same 24 columns as the cells, so each label sits right under its hour. */}
        <div className="mt-1 flex items-center gap-1.5" aria-hidden>
          <span className="w-8 shrink-0" />
          <div className="grid flex-1 gap-[2px] text-[10px] tabular-nums text-muted-foreground" style={HOUR_COLUMNS}>
            {[0, 6, 12, 18, 23].map((h) => (
              <span
                key={h}
                className={cn("whitespace-nowrap", h === 0 ? "justify-self-start" : h === 23 ? "justify-self-end" : "justify-self-center")}
                style={{ gridColumn: h + 1, gridRow: 1 }}
              >
                {String(h).padStart(2, "0")}h
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Session length histogram ──────────────────────────────────── */

export function DurationHistogram({ buckets }: { buckets: DurationBucket[] }) {
  const { t } = useTranslation();
  const max = Math.max(1, ...buckets.map((b) => b.count));
  return (
    // Rows share the card height, so the histogram matches the chart next to it.
    <ul className="flex flex-1 flex-col justify-between gap-2 py-1">
      {buckets.map((b) => (
        <li key={b.key} className="flex items-center gap-3 text-[13px]">
          <span className="w-24 shrink-0 text-muted-foreground">{t(`stats.bucket.${b.key}`)}</span>
          <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(b.count / max) * 100}%` }} />
          </div>
          <span className="w-8 shrink-0 text-right tabular-nums text-foreground">{b.count}</span>
        </li>
      ))}
    </ul>
  );
}

/* ─── Average rating per week ───────────────────────────────────── */

const RATING_MIN_H = 152;
const PAD = { left: 18, right: 8, top: 8, bottom: 22 };

export function RatingLine({ points, granularity }: { points: TimePoint[]; granularity: TimeGranularity }) {
  const { t } = useTranslation();
  const { title } = useBucketLabels(points, granularity);
  const [ref, { width, height }] = useElementSize<HTMLDivElement>();
  const W = width;
  const H = Math.max(height, RATING_MIN_H);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => (weeks.length > 1 ? PAD.left + (i / (weeks.length - 1)) * plotW : PAD.left + plotW / 2);
  const y = (r: number) => PAD.top + (1 - (r - 1) / 4) * plotH;
  const step = labelStep(weeks.length, plotW);

  // Weeks/months without ratings break the line; by day most points are empty, so the dots are joined.
  const breaksOnGaps = granularity !== "day";
  const segments: string[][] = [];
  let current: string[] = [];
  points.forEach((p, i) => {
    if (p.avgRating === null) {
      if (breaksOnGaps) {
        if (current.length) segments.push(current);
        current = [];
      }
    } else {
      current.push(`${x(i).toFixed(1)},${y(p.avgRating).toFixed(1)}`);
    }
  });
  if (current.length) segments.push(current);

  return (
    // The svg is drawn at the real pixel size of this box (no scaling), and fills the card body.
    <div ref={ref} className="relative min-w-0 flex-1" style={{ minHeight: RATING_MIN_H }}>
      {W > 0 && (
        <svg width={W} height={H} className="absolute inset-0 text-primary" role="img" aria-label={t("stats.ratingEvolution")}>
          {[1, 3, 5].map((r) => (
            <g key={r}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(r)} y2={y(r)} className="stroke-border" strokeWidth={1} strokeDasharray="3 3" />
              <text x={0} y={y(r) + 3.5} className="fill-muted-foreground tabular-nums" fontSize={10}>{r}</text>
            </g>
          ))}
          {segments.map((points, i) =>
            points.length > 1 ? (
              <polyline key={i} points={points.join(" ")} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ) : null
          )}
          {weeks.map((w, i) =>
            w.avgRating !== null ? (
              <circle key={w.weekStart} cx={x(i)} cy={y(w.avgRating)} r={3.5} fill="currentColor">
                <title>{`${fmt.shortDate(w.weekStart)} · ${w.avgRating.toFixed(1)}`}</title>
              </circle>
            ) : null
          )}
          {weeks.map((w, i) =>
            (weeks.length - 1 - i) % step === 0 ? (
              <text
                key={`x-${w.weekStart}`}
                x={x(i)}
                y={H - 6}
                fontSize={10}
                textAnchor={x(i) < PAD.left + 14 ? "start" : x(i) > W - PAD.right - 14 ? "end" : "middle"}
                className="fill-muted-foreground tabular-nums"
              >
                {fmt.shortDate(w.weekStart)}
              </text>
            ) : null
          )}
        </svg>
      )}
    </div>
  );
}

/* ─── Ranked list (projects / tags) ─────────────────────────────── */

/** Longest list drawn: beyond it the tail is folded into one "N others" row, so paired lists stay balanced. */
const RANK_MAX_ROWS = 6;
/** A row grows with the card, but never past ~52px: a list of 1-2 items must not stretch. */
const ROW_CLASS = "flex max-h-[3.25rem] min-h-0 flex-1 basis-auto flex-col justify-center";

export function RankList({
  items,
  onOpen,
  openLabel,
  maxRows = RANK_MAX_ROWS,
}: {
  items: RankedItem[];
  onOpen: (item: RankedItem) => void;
  openLabel: (item: RankedItem) => string;
  maxRows?: number;
}) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const total = items.reduce((s, i) => s + i.seconds, 0);
  const max = Math.max(1, ...items.map((i) => i.seconds));
  const folded = items.length > maxRows;
  const visible = folded ? items.slice(0, maxRows - 1) : items;
  const rest = folded ? items.slice(maxRows - 1) : [];
  const restSeconds = rest.reduce((s, i) => s + i.seconds, 0);
  const share = (seconds: number) => (total ? Math.round((seconds / total) * 100) : 0);

  // Rows share the card height (up to ROW_MAX_H each), so a shorter list lines up with the one next to it.
  return (
    <ul className="-mx-2 flex flex-1 flex-col gap-1">
      {visible.map((item) => (
        <li key={item.id} className={ROW_CLASS}>
          <button
            type="button"
            onClick={() => onOpen(item)}
            title={openLabel(item)}
            className="block w-full rounded-md px-2 py-1 text-left outline-none transition-colors duration-150 hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color }} />
                <span className="truncate font-medium text-foreground">{item.name}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {fmt.duration(item.seconds)} · {share(item.seconds)}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full" style={{ backgroundColor: item.color, width: `${(item.seconds / max) * 100}%` }} />
            </div>
          </button>
        </li>
      ))}
      {folded && (
        <li className={cn(ROW_CLASS, "px-2 py-1")}>
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-[2px] bg-muted-foreground/50" />
              <span className="truncate text-muted-foreground">{t("stats.others", { count: rest.length })}</span>
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {fmt.duration(restSeconds)} · {share(restSeconds)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-muted-foreground/50" style={{ width: `${Math.min(100, (restSeconds / max) * 100)}%` }} />
          </div>
        </li>
      )}
    </ul>
  );
}
