"use client";

import * as React from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { useFormatters } from "@/hooks/use-formatters";
import { formatShortDate } from "@/lib/format";
import type { DurationBucket, HourCell, RankedItem, WeekPoint } from "@/types";

/* Shared frame: title + chart or an empty state. */
function ChartCard({
  title,
  icon: Icon,
  empty,
  children,
  className,
}: {
  title: string;
  icon: React.ElementType;
  empty: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader>
        <CardTitle>
          <Icon />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="min-h-0 flex-1">
        {empty ? <EmptyState icon={Icon} title={t("stats.noData")} size="sm" /> : children}
      </CardContent>
    </Card>
  );
}

export { ChartCard };

/* ─── Weekly evolution: stacked work/study bars ─────────────────── */

export function WeeklyChart({ weeks }: { weeks: WeekPoint[] }) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const max = Math.max(1, ...weeks.map((w) => w.workSeconds + w.studySeconds));
  // Label roughly 6 weeks so they never collide.
  const every = Math.max(1, Math.ceil(weeks.length / 6));

  return (
    <div>
      <div className="flex h-40 items-end gap-1" role="img" aria-label={t("stats.weeklyEvolution")}>
        {weeks.map((w) => {
          const total = w.workSeconds + w.studySeconds;
          return (
            <div
              key={w.weekStart}
              className="flex h-full min-w-0 flex-1 flex-col justify-end"
              title={`${formatShortDate(w.weekStart, fmt.locale)} · ${t("session.work")} ${fmt.duration(w.workSeconds)} · ${t("session.study")} ${fmt.duration(w.studySeconds)}`}
            >
              <div className="flex flex-col justify-end overflow-hidden rounded-t-sm" style={{ height: `${(total / max) * 100}%` }}>
                <div className="bg-study" style={{ height: total ? `${(w.studySeconds / total) * 100}%` : 0 }} />
                <div className="bg-work" style={{ height: total ? `${(w.workSeconds / total) * 100}%` : 0 }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1 text-[10px] text-muted-foreground">
        {weeks.map((w, i) => (
          <span key={w.weekStart} className="min-w-0 flex-1 truncate text-center tabular-nums">
            {i % every === 0 ? formatShortDate(w.weekStart, fmt.locale) : ""}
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
    <div className="overflow-x-auto">
      <div className="min-w-[420px]" role="img" aria-label={t("stats.hourByWeekday")}>
        {weekdays.map((name, weekday) => (
          <div key={name} className="flex items-center gap-1.5">
            <span className="w-8 shrink-0 text-[10px] capitalize text-muted-foreground">{name}</span>
            <div className="grid flex-1 gap-[2px]" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}>
              {Array.from({ length: 24 }, (_, hour) => {
                const seconds = bySlot.get(`${weekday}-${hour}`) ?? 0;
                return (
                  <div
                    key={hour}
                    className="my-[1px] h-4 rounded-[3px] bg-muted"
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
        <div className="mt-1 flex items-center gap-1.5">
          <span className="w-8 shrink-0" />
          <div className="flex flex-1 justify-between text-[10px] tabular-nums text-muted-foreground">
            {[0, 6, 12, 18, 23].map((h) => (
              <span key={h}>{String(h).padStart(2, "0")}h</span>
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
    <ul className="space-y-2">
      {buckets.map((b) => (
        <li key={b.key} className="flex items-center gap-3 text-[13px]">
          <span className="w-24 shrink-0 text-muted-foreground">{t(`stats.bucket.${b.key}`)}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(b.count / max) * 100}%` }} />
          </div>
          <span className="w-8 shrink-0 text-right tabular-nums text-foreground">{b.count}</span>
        </li>
      ))}
    </ul>
  );
}

/* ─── Average rating per week ───────────────────────────────────── */

export function RatingLine({ weeks }: { weeks: WeekPoint[] }) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const W = 300;
  const H = 120;
  const PAD = 10;
  const step = weeks.length > 1 ? (W - 2 * PAD) / (weeks.length - 1) : 0;
  const x = (i: number) => (weeks.length > 1 ? PAD + i * step : W / 2);
  const y = (r: number) => H - PAD - ((r - 1) / 4) * (H - 2 * PAD);

  // A gap (week without ratings) breaks the line.
  const segments: string[][] = [];
  let current: string[] = [];
  weeks.forEach((w, i) => {
    if (w.avgRating === null) {
      if (current.length) segments.push(current);
      current = [];
    } else {
      current.push(`${x(i).toFixed(1)},${y(w.avgRating).toFixed(1)}`);
    }
  });
  if (current.length) segments.push(current);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-32 w-full text-primary" role="img" aria-label={t("stats.ratingEvolution")}>
        {[1, 3, 5].map((r) => (
          <g key={r}>
            <line x1={PAD} x2={W - PAD} y1={y(r)} y2={y(r)} className="stroke-border" strokeWidth={1} strokeDasharray="3 3" />
            <text x={0} y={y(r) + 3} className="fill-muted-foreground" fontSize={8}>{r}</text>
          </g>
        ))}
        {segments.map((points, i) =>
          points.length > 1 ? (
            <polyline key={i} points={points.join(" ")} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ) : null
        )}
        {weeks.map((w, i) =>
          w.avgRating !== null ? (
            <circle key={w.weekStart} cx={x(i)} cy={y(w.avgRating)} r={3} fill="currentColor">
              <title>{`${formatShortDate(w.weekStart, fmt.locale)} · ${w.avgRating.toFixed(1)}`}</title>
            </circle>
          ) : null
        )}
      </svg>
    </div>
  );
}

/* ─── Ranked list (projects / tags) ─────────────────────────────── */

export function RankList({ items, onOpen, openLabel }: { items: RankedItem[]; onOpen: (item: RankedItem) => void; openLabel: (item: RankedItem) => string }) {
  const fmt = useFormatters();
  const total = items.reduce((s, i) => s + i.seconds, 0);
  const max = Math.max(1, ...items.map((i) => i.seconds));
  return (
    <ul className="-mx-2 space-y-1">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onOpen(item)}
            title={openLabel(item)}
            className="block w-full space-y-1.5 rounded-md px-2 py-1 text-left outline-none transition-colors duration-150 hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color }} />
                <span className="truncate font-medium text-foreground">{item.name}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {fmt.duration(item.seconds)} · {total ? Math.round((item.seconds / total) * 100) : 0}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full" style={{ backgroundColor: item.color, width: `${(item.seconds / max) * 100}%` }} />
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
