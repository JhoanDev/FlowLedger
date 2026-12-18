"use client";

import * as React from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

/**
 * Shared frame: title + chart or an empty state.
 * Meant to sit in a grid cell wrapped in a `flex` element: the card stretches to
 * the cell height and its body grows, so every chart fills the space it is given
 * (the stats page fits the screen on desktop) and cards on the same row match.
 */
export function ChartCard({
  title,
  icon: Icon,
  iconClass,
  meta,
  empty,
  children,
  className,
}: {
  title: string;
  icon: React.ElementType;
  /** Colour of the title icon (a text token such as `text-primary`). */
  iconClass?: string;
  /** Small note on the right of the header (a bucket size, the peak...). */
  meta?: React.ReactNode;
  empty: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <Card className={cn("flex min-w-0 flex-1 flex-col", className)}>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle className="min-w-0">
          <Icon className={iconClass} />
          <span className="truncate">{title}</span>
        </CardTitle>
        {meta && <span className="shrink-0 truncate text-xs text-muted-foreground">{meta}</span>}
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        {empty ? <EmptyState icon={Icon} title={t("stats.noData")} size="sm" className="flex-1" /> : children}
      </CardContent>
    </Card>
  );
}

/* ─── Colour & scale helpers ────────────────────────────────────── */

/** Translucent mix of a theme colour (the same trick Tailwind's `/25` opacity modifiers use). */
export const tint = (token: string, percent: number) => `color-mix(in oklab, var(${token}) ${percent}%, transparent)`;

/** Strength (%) of step `i` of `n` on a one-hue ramp, light → strong: an ordered scale reads as one colour getting darker. */
export const rampPercent = (i: number, n: number) => Math.round(30 + (70 * i) / Math.max(1, n - 1));

/**
 * Rounds up to a "nice" axis top. Every step has a round half (the middle gridline):
 * 1 → 0.5, 1.2 → 0.6, 1.6 → 0.8, 2 → 1, 2.4 → 1.2, 3 → 1.5, 4, 5, 6, 8, 10.
 */
export function niceCeil(value: number) {
  const pow = 10 ** Math.floor(Math.log10(value));
  const norm = value / pow;
  return ([1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find((n) => norm <= n) ?? 10) * pow;
}

/**
 * Label every Nth bucket (always including the latest), as many as fit at ~64px each,
 * so date labels never collide on a phone and use the room on a wide screen.
 */
export const labelStep = (count: number, plotWidth: number) =>
  Math.max(1, Math.ceil(count / (plotWidth > 0 ? Math.max(2, Math.floor(plotWidth / 64)) : 6)));

/* ─── Hover tooltip ─────────────────────────────────────────────── */

export interface TipRow {
  label: string;
  value: string;
  /** Key stroke colour (any CSS colour) or a background class such as `bg-work`. */
  color?: string;
  keyClass?: string;
}

export interface TipContent {
  title: string;
  rows: TipRow[];
}

interface TipState extends TipContent {
  x: number;
  y: number;
}

/**
 * Hover tooltip for a chart. Give it the ref of the chart's `relative` box (the one
 * measured by `useElementSize`, for instance): `show` takes viewport coordinates and the
 * bubble is positioned inside that box. Tooltips only enhance: the values stay reachable
 * through the axes, the legend and the accessible labels.
 */
export function useChartTip(bounds: React.RefObject<HTMLElement | null>) {
  const [state, setState] = React.useState<TipState | null>(null);
  const show = React.useCallback(
    (clientX: number, clientY: number, content: TipContent) => {
      const box = bounds.current?.getBoundingClientRect();
      if (!box) return;
      setState({ ...content, x: clientX - box.left, y: clientY - box.top });
    },
    [bounds]
  );
  const hide = React.useCallback(() => setState(null), []);
  return { state, show, hide, bounds };
}

export function ChartTip({ tip }: { tip: ReturnType<typeof useChartTip> }) {
  const { state, bounds } = tip;
  if (!state) return null;
  const width = bounds.current?.clientWidth ?? 0;
  // Keep the bubble inside the box horizontally; flip it under the pointer near the top edge.
  const left = width ? Math.min(Math.max(state.x, 72), Math.max(72, width - 72)) : state.x;
  const below = state.y < 72;
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 w-max max-w-[14rem] rounded-md bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-overlay"
      style={{ left, top: state.y, transform: below ? "translate(-50%, 14px)" : "translate(-50%, calc(-100% - 10px))" }}
    >
      <p className="text-muted-foreground">{state.title}</p>
      {state.rows.map((row) => (
        <p key={row.label} className="mt-0.5 flex items-center gap-1.5">
          {(row.color || row.keyClass) && (
            <span className={cn("h-0.5 w-3 shrink-0 rounded-full", row.keyClass)} style={row.color ? { backgroundColor: row.color } : undefined} aria-hidden />
          )}
          <span className="font-semibold tabular-nums">{row.value}</span>
          <span className="truncate text-muted-foreground">{row.label}</span>
        </p>
      ))}
    </div>
  );
}
