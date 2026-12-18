"use client";

import * as React from "react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useFormatters } from "@/hooks/use-formatters";
import { useElementSize } from "@/hooks/use-element-size";
import { ChartTip, rampPercent, tint, useChartTip } from "@/components/stats/chart-kit";
import type { DurationBucket, RankedItem } from "@/types";

/* ─── Pie ───────────────────────────────────────────────────────── */

export interface PieSlice {
  key: string;
  label: string;
  value: number;
  /** Any CSS colour: paints the slice and the legend dot. */
  color: string;
  /** Makes the slice and its legend row open something (a project, a tag). */
  onOpen?: () => void;
  openLabel?: string;
}

/** Radius in a 100×100 box: the margin leaves room for the hover "pop". */
const PIE_R = 48;

/** Slice between two fractions of the turn (0 = 12 o'clock, clockwise). */
function slicePath(from: number, to: number) {
  const point = (f: number) => {
    const a = f * 2 * Math.PI - Math.PI / 2;
    return `${(50 + PIE_R * Math.cos(a)).toFixed(3)} ${(50 + PIE_R * Math.sin(a)).toFixed(3)}`;
  };
  return `M50 50 L${point(from)} A${PIE_R} ${PIE_R} 0 ${to - from > 0.5 ? 1 : 0} 1 ${point(to)} Z`;
}

/**
 * Pie with a legend. It measures its box and always fits it: wide → pie on the left
 * and legend on the right; tall → pie above the legend. Every slice is drawn and listed:
 * a long legend takes two columns when there is room, and scrolls on its own when there
 * still isn't (the card never grows).
 */
export function PieChart({ slices, formatValue, label }: { slices: PieSlice[]; formatValue: (value: number) => string; label: string }) {
  const [ref, { width, height }] = useElementSize<HTMLDivElement>();
  const tip = useChartTip(ref);
  const [active, setActive] = React.useState<string | null>(null);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const share = (value: number) => (total > 0 ? Math.round((value / total) * 100) : 0);

  // Narrow card (the app's smallest window): a smaller pie and gap leave the names more room.
  const gap = width < 300 ? 12 : 16;
  const sideBySide = width >= height * 1.3;
  const pieShare = width >= 420 ? 0.5 : 0.4;
  const diameter = Math.max(0, Math.floor(sideBySide ? Math.min(height, width * pieShare) : Math.min(width, height * 0.55)));
  const legendWidth = sideBySide ? width - diameter - gap : width;
  const legendHeight = sideBySide ? height : height - diameter - gap;
  const twoColumns = slices.length > Math.max(1, Math.floor(legendHeight / 20)) && legendWidth >= 220;
  const showValue = !twoColumns && legendWidth >= 170;
  const roomy = !twoColumns && legendHeight / Math.max(1, slices.length) >= 28;

  // Arc start/end per slice; empty slices stay in the legend but draw nothing.
  const arcs = slices.reduce<{ slice: PieSlice; from: number; to: number }[]>((acc, slice) => {
    if (slice.value <= 0 || total <= 0) return acc;
    const from = acc.length ? acc[acc.length - 1].to : 0;
    return [...acc, { slice, from, to: from + slice.value / total }];
  }, []);

  const over = (e: React.PointerEvent, slice: PieSlice) => {
    setActive(slice.key);
    tip.show(e.clientX, e.clientY, { title: slice.label, rows: [{ value: formatValue(slice.value), label: `${share(slice.value)}%` }] });
  };
  const leave = () => {
    setActive(null);
    tip.hide();
  };

  return (
    <div
      ref={ref}
      // The min-h only matters when the page flows (below desktop); on desktop the grid cell fixes the height.
      className={cn("relative flex min-h-[10rem] min-w-0 flex-1 items-center desktop:min-h-0", sideBySide ? "flex-row" : "flex-col")}
      style={{ gap }}
      role="group"
      aria-label={label}
    >
      {width > 0 && diameter > 0 && (
        <>
          <svg width={diameter} height={diameter} viewBox="0 0 100 100" className="shrink-0" aria-hidden onPointerLeave={leave}>
            {arcs.length === 1 ? (
              <circle
                cx={50}
                cy={50}
                r={PIE_R}
                style={{ fill: arcs[0].slice.color }}
                className={arcs[0].slice.onOpen ? "cursor-pointer" : undefined}
                onClick={arcs[0].slice.onOpen}
                onPointerMove={(e) => over(e, arcs[0].slice)}
              />
            ) : (
              arcs.map(({ slice, from, to }) => (
                <path
                  key={slice.key}
                  d={slicePath(from, to)}
                  style={{
                    fill: slice.color,
                    transformOrigin: "50px 50px",
                    transform: active === slice.key ? "scale(1.04)" : undefined,
                    opacity: active !== null && active !== slice.key ? 0.4 : 1,
                  }}
                  // A 2px stroke in the card colour leaves an even gap between slices in any theme.
                  className={cn("stroke-card transition-[transform,opacity] duration-150", slice.onOpen && "cursor-pointer")}
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                  onClick={slice.onOpen}
                  onPointerMove={(e) => over(e, slice)}
                />
              ))
            )}
          </svg>

          <ul
            className={cn(
              "min-h-0 min-w-0 overflow-y-auto",
              sideBySide ? "max-h-full flex-1" : "w-full flex-1",
              twoColumns && "grid grid-cols-2 content-start gap-x-2"
            )}
            onMouseLeave={leave}
          >
            {slices.map((s) => {
              const isActive = active === s.key;
              const rowClass = cn(
                "flex w-full items-center gap-1.5 rounded-md px-1 text-left text-xs transition-colors duration-150",
                roomy ? "py-1" : "py-0.5",
                isActive ? "bg-accent/70 text-foreground" : "text-muted-foreground"
              );
              const content = (
                <>
                  <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: s.color }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium text-foreground">{s.label}</span>
                  {showValue && <span className="shrink-0 tabular-nums">{formatValue(s.value)}</span>}
                  <span className="w-8 shrink-0 text-right tabular-nums text-foreground">{share(s.value)}%</span>
                </>
              );
              const summary = `${s.label} · ${formatValue(s.value)} · ${share(s.value)}%`;
              return (
                <li key={s.key} className="min-w-0">
                  {s.onOpen ? (
                    <button
                      type="button"
                      onClick={s.onOpen}
                      title={s.openLabel ?? summary}
                      onMouseEnter={() => setActive(s.key)}
                      onFocus={() => setActive(s.key)}
                      onBlur={() => setActive(null)}
                      className={cn(rowClass, "outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring")}
                    >
                      {content}
                    </button>
                  ) : (
                    <div title={summary} onMouseEnter={() => setActive(s.key)} className={rowClass}>
                      {content}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <ChartTip tip={tip} />
    </div>
  );
}

/* ─── Time share per project / tag ──────────────────────────────── */

/** Every project or tag with time in the period is a slice (and a legend row): nothing is folded into "others". */
export function RankPie({
  items,
  label,
  onOpen,
  openLabel,
}: {
  items: RankedItem[];
  label: string;
  onOpen: (item: RankedItem) => void;
  openLabel: (item: RankedItem) => string;
}) {
  const fmt = useFormatters();
  const slices: PieSlice[] = items.map((item) => ({
    key: String(item.id),
    label: item.name,
    value: item.seconds,
    color: item.color,
    onOpen: () => onOpen(item),
    openLabel: openLabel(item),
  }));
  return <PieChart slices={slices} formatValue={fmt.duration} label={label} />;
}

/* ─── Treemap ───────────────────────────────────────────────────── */

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Squarified treemap (Bruls et al.): rectangles whose areas are proportional to `values`, kept
 * as close to squares as possible. Returns one box per value, in the same order (zero → empty box).
 */
function squarify(values: number[], width: number, height: number): Box[] {
  const out: Box[] = values.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
  const total = values.reduce((sum, v) => sum + v, 0);
  if (total <= 0 || width <= 0 || height <= 0) return out;

  const scale = (width * height) / total;
  const order = values.map((_, i) => i).filter((i) => values[i] > 0).sort((a, b) => values[b] - values[a]);
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;
  let row: number[] = [];

  const area = (i: number) => values[i] * scale;
  const rowArea = (r: number[]) => r.reduce((sum, i) => sum + area(i), 0);
  /** Worst aspect ratio of the row if it were laid along a side of length `side`. */
  const worst = (r: number[], side: number) => {
    const s = rowArea(r);
    const areas = r.map(area);
    return Math.max((side * side * Math.max(...areas)) / (s * s), (s * s) / (side * side * Math.min(...areas)));
  };
  const flush = () => {
    if (!row.length) return;
    const s = rowArea(row);
    if (w >= h) {
      // Wide space: the row is a column on the left.
      const colW = s / h;
      let cy = y;
      for (const i of row) {
        out[i] = { x, y: cy, w: colW, h: area(i) / colW };
        cy += area(i) / colW;
      }
      x += colW;
      w -= colW;
    } else {
      // Tall space: the row runs along the top.
      const rowH = s / w;
      let cx = x;
      for (const i of row) {
        out[i] = { x: cx, y, w: area(i) / rowH, h: rowH };
        cx += area(i) / rowH;
      }
      y += rowH;
      h -= rowH;
    }
    row = [];
  };

  for (const i of order) {
    const side = Math.min(w, h);
    if (row.length === 0 || worst([...row, i], side) <= worst(row, side)) row = [...row, i];
    else {
      flush();
      row = [i];
    }
  }
  flush();
  return out;
}

/**
 * Session length as a treemap: one tile per duration range, its area the number of sessions.
 * The colour is the range itself (short → long is one hue getting stronger), not its size, so
 * a range keeps its colour when the period changes. Tiles that are too small for a name show
 * only what fits; the tooltip and the accessible list carry every value.
 */
export function DurationTreemap({ buckets }: { buckets: DurationBucket[] }) {
  const { t } = useTranslation();
  const [ref, { width, height }] = useElementSize<HTMLDivElement>();
  const tip = useChartTip(ref);
  const [active, setActive] = React.useState<string | null>(null);
  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  const boxes = squarify(
    buckets.map((b) => b.count),
    width,
    height
  );

  const leave = () => {
    setActive(null);
    tip.hide();
  };

  return (
    <div
      ref={ref}
      // The min-h only matters when the page flows (below desktop); on desktop the grid cell fixes the height.
      className="relative min-h-[10rem] min-w-0 flex-1 desktop:min-h-0"
      role="group"
      aria-label={t("stats.sessionLength")}
      onPointerLeave={leave}
    >
      {width > 0 &&
        buckets.map((b, i) => {
          if (b.count <= 0) return null;
          // 1px of air on each side: neighbouring tiles are 2px apart.
          const box = { left: boxes[i].x + 1, top: boxes[i].y + 1, width: Math.max(0, boxes[i].w - 2), height: Math.max(0, boxes[i].h - 2) };
          const percent = Math.round((b.count / total) * 100);
          const strength = rampPercent(i, buckets.length);
          const label = t(`stats.bucket.${b.key}`);
          const big = box.width >= 92 && box.height >= 64;
          const named = box.width >= 56 && box.height >= 40;
          const tiny = box.width < 28 || box.height < 22;
          return (
            <motion.div
              key={b.key}
              initial={{ opacity: 0, scale: 0.92, ...box }}
              animate={{ opacity: active !== null && active !== b.key ? 0.55 : 1, scale: 1, ...box }}
              transition={{ duration: duration.slow, ease: ease.out, delay: i * 0.04 }}
              className={cn(
                "absolute flex flex-col justify-between overflow-hidden rounded-lg p-2 leading-none transition-shadow duration-150",
                strength >= 60 ? "text-primary-foreground" : "text-foreground",
                active === b.key && "ring-2 ring-foreground/40"
              )}
              style={{ backgroundColor: tint("--primary", strength) }}
              onPointerMove={(e) => {
                setActive(b.key);
                tip.show(e.clientX, e.clientY, {
                  title: label,
                  rows: [
                    { value: String(b.count), label: t("stats.sessions") },
                    { value: `${percent}%`, label: t("dashboard.ofTotal") },
                  ],
                });
              }}
            >
              {!tiny && (
                <>
                  {named ? <span className="truncate text-xs font-medium">{label}</span> : <span />}
                  <span className="flex items-baseline gap-1.5">
                    <span className={cn("font-semibold tabular-nums", big ? "text-2xl" : "text-sm")}>{b.count}</span>
                    {big && <span className="text-[11px] tabular-nums opacity-80">{percent}%</span>}
                  </span>
                </>
              )}
            </motion.div>
          );
        })}
      <ul className="sr-only">
        {buckets.map((b) => (
          <li key={b.key}>{`${t(`stats.bucket.${b.key}`)}: ${b.count}`}</li>
        ))}
      </ul>
      <ChartTip tip={tip} />
    </div>
  );
}
