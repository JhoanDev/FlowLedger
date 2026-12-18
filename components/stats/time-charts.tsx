"use client";

import * as React from "react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useFormatters } from "@/hooks/use-formatters";
import { useElementSize } from "@/hooks/use-element-size";
import { formatDate, parseLocalDate } from "@/lib/format";
import { ChartTip, labelStep, niceCeil, useChartTip } from "@/components/stats/chart-kit";
import type { TimeGranularity, TimePoint } from "@/types";

/** Width of the value axis (labels) of the column chart, so the x labels line up with the plot. */
const AXIS_W = "w-9";

/** Gap between columns: narrower when there are many (30 daily columns in a small card). */
const barGap = (count: number) => (count > 40 ? "gap-px" : count > 18 ? "gap-0.5" : "gap-1.5");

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
    return { tick, title };
  }, [granularity, fmt]);
}

/* ─── Evolution: stacked work/study columns ─────────────────────── */

export function EvolutionChart({ points, granularity }: { points: TimePoint[]; granularity: TimeGranularity }) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const { tick, title } = useBucketLabels(points, granularity);
  const [plotRef, { width }] = useElementSize<HTMLDivElement>();
  const tip = useChartTip(plotRef);
  const [active, setActive] = React.useState<number | null>(null);

  const max = Math.max(0, ...points.map((p) => p.workSeconds + p.studySeconds));
  const top = niceCeil(Math.max(max / 3600, 1 / 60)) * 3600;
  const step = labelStep(points.length, width);
  // Equal columns spread the bars over the whole card; each bar is centered in its column.
  const columns = { gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` };
  const gap = barGap(points.length);
  // Short axis labels ("30m", "6h", "100h"): they must fit the narrow axis column on one line.
  const axis = (seconds: number) => (seconds < 7200 ? `${Math.round(seconds / 60)}m` : fmt.hours(seconds / 3600));

  const leave = () => {
    setActive(null);
    tip.hide();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5">
      {/* The plot takes whatever height the card has (never less than ~4rem). */}
      <div className="flex min-h-16 flex-1 gap-2">
        <div className={cn("relative shrink-0 whitespace-nowrap text-[10px] tabular-nums text-muted-foreground", AXIS_W)} aria-hidden>
          <span className="absolute right-0 top-0 -translate-y-1/2">{axis(top)}</span>
          <span className="absolute right-0 top-1/2 -translate-y-1/2">{axis(top / 2)}</span>
          <span className="absolute bottom-0 right-0 translate-y-1/2">0</span>
        </div>
        <div ref={plotRef} className="relative min-w-0 flex-1" role="img" aria-label={t("stats.evolution")} onPointerLeave={leave}>
          {/* Hairline grid: recessive, behind the columns. */}
          <div className="absolute inset-x-0 top-0 border-t border-border/70" />
          <div className="absolute inset-x-0 top-1/2 border-t border-border/70" />
          <div className="absolute inset-x-0 bottom-0 border-t border-border" />
          <div className={cn("absolute inset-0 grid items-end", gap)} style={columns}>
            {points.map((p, i) => {
              const total = p.workSeconds + p.studySeconds;
              return (
                <div
                  key={p.start}
                  // The whole column slot is the hit target, not only the painted bar.
                  className="flex h-full min-w-0 items-end justify-center transition-opacity duration-150"
                  style={{ opacity: active !== null && active !== i ? 0.45 : 1 }}
                  onPointerMove={(e) => {
                    setActive(i);
                    tip.show(e.clientX, e.clientY, {
                      title: title(p),
                      rows: [
                        { keyClass: "bg-work", label: t("session.work"), value: fmt.duration(p.workSeconds) },
                        { keyClass: "bg-study", label: t("session.study"), value: fmt.duration(p.studySeconds) },
                      ],
                    });
                  }}
                >
                  {total > 0 ? (
                    <motion.div
                      // Grows from the baseline; 4px rounded top, square bottom, 2px gap between the two parts.
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: duration.slow, ease: ease.out, delay: Math.min(i * 0.012, 0.25) }}
                      className="flex w-full max-w-6 flex-col-reverse gap-0.5"
                      style={{ height: `${(total / top) * 100}%`, originY: 1 }}
                    >
                      {p.workSeconds > 0 && (
                        <div className={cn("min-h-[2px] bg-work", p.studySeconds === 0 && "rounded-t-[4px]")} style={{ flexGrow: p.workSeconds }} />
                      )}
                      {p.studySeconds > 0 && <div className="min-h-[2px] rounded-t-[4px] bg-study" style={{ flexGrow: p.studySeconds }} />}
                    </motion.div>
                  ) : (
                    // An empty bucket keeps its slot, so the rhythm of the axis stays readable.
                    <div className="h-0.5 w-full max-w-6 rounded-full bg-muted" />
                  )}
                </div>
              );
            })}
          </div>
          <ChartTip tip={tip} />
        </div>
      </div>
      <div className="flex shrink-0 gap-2" aria-hidden>
        <div className={cn("shrink-0", AXIS_W)} />
        <div className={cn("grid min-w-0 flex-1 text-[10px] tabular-nums text-muted-foreground", gap)} style={columns}>
          {points.map((p, i) => (
            // The first and last labels hug the plot edges instead of spilling past the card.
            <span
              key={p.start}
              className={cn(
                "whitespace-nowrap",
                i === points.length - 1 ? "justify-self-end" : i === 0 ? "justify-self-start" : "justify-self-center"
              )}
            >
              {(points.length - 1 - i) % step === 0 ? tick(p, i) : ""}
            </span>
          ))}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-work" />{t("session.work")}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-study" />{t("session.study")}</span>
      </div>
    </div>
  );
}

/* ─── Average rating over time ──────────────────────────────────── */

const RATING_MIN_H = 96;
const PAD = { left: 18, right: 12, top: 16, bottom: 22 };

/**
 * Smooth line through the points (monotone cubic: it never overshoots, so a curve
 * between two ratings can't invent a value above or below them).
 */
function monotonePath(pts: [number, number][]): string {
  const n = pts.length;
  if (n === 0) return "";
  const f = (v: number) => v.toFixed(1);
  if (n === 1) return `M${f(pts[0][0])} ${f(pts[0][1])}`;
  if (n === 2) return `M${f(pts[0][0])} ${f(pts[0][1])} L${f(pts[1][0])} ${f(pts[1][1])}`;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0];
    slope[i] = (pts[i + 1][1] - pts[i][1]) / dx[i];
  }
  const tangent: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    tangent[i] =
      slope[i - 1] * slope[i] <= 0
        ? 0
        : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / slope[i - 1] + (dx[i] + 2 * dx[i - 1]) / slope[i]);
  }
  tangent[n - 1] = slope[n - 2];
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    d += ` C${f(x0 + dx[i] / 3)} ${f(y0 + (tangent[i] * dx[i]) / 3)} ${f(x1 - dx[i] / 3)} ${f(y1 - (tangent[i + 1] * dx[i]) / 3)} ${f(x1)} ${f(y1)}`;
  }
  return d;
}

export function RatingLine({ points, granularity }: { points: TimePoint[]; granularity: TimeGranularity }) {
  const { t } = useTranslation();
  const { tick, title } = useBucketLabels(points, granularity);
  const [ref, { width, height }] = useElementSize<HTMLDivElement>();
  const tip = useChartTip(ref);
  const gradientId = React.useId();
  const [hover, setHover] = React.useState<number | null>(null);

  const W = width;
  const H = Math.max(height, RATING_MIN_H);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const baseY = PAD.top + plotH;
  const x = (i: number) => (points.length > 1 ? PAD.left + (i / (points.length - 1)) * plotW : PAD.left + plotW / 2);
  const y = (r: number) => PAD.top + (1 - (r - 1) / 4) * plotH;
  const step = labelStep(points.length, plotW);

  const rated = points.flatMap((p, i) => (p.avgRating === null ? [] : [{ i, p, rating: p.avgRating, x: x(i), y: y(p.avgRating) }]));
  const last = rated[rated.length - 1];
  // Weeks/months without ratings break the line; by day most points are empty, so the dots are joined.
  const breaksOnGaps = granularity !== "day";
  const runs: (typeof rated)[] = [];
  for (const r of rated) {
    const current = runs[runs.length - 1];
    const prev = current?.[current.length - 1];
    if (current && prev && (!breaksOnGaps || r.i === prev.i + 1)) current.push(r);
    else runs.push([r]);
  }
  // Re-draw (line grows in) whenever the period changes.
  const drawKey = `${granularity}|${points.length}|${points[0]?.start}|${rated.length}`;
  const dotsEverywhere = rated.length <= 16;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!rated.length) return;
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left;
    let best = rated[0];
    for (const r of rated) if (Math.abs(r.x - px) < Math.abs(best.x - px)) best = r;
    setHover(best.i);
    tip.show(box.left + best.x, box.top + best.y, {
      title: title(best.p),
      rows: [
        { color: "var(--primary)", label: t("stats.avgRating"), value: best.rating.toFixed(1) },
        { label: t("stats.sessions"), value: String(best.p.sessionCount) },
      ],
    });
  };
  const leave = () => {
    setHover(null);
    tip.hide();
  };
  const hovered = rated.find((r) => r.i === hover);

  return (
    // The svg is drawn at the real pixel size of this box (no scaling), and fills the card body.
    <div ref={ref} className="relative min-h-0 min-w-0 flex-1" style={{ minHeight: RATING_MIN_H }}>
      {W > 0 && (
        <svg
          width={W}
          height={H}
          className="absolute inset-0 text-primary"
          role="img"
          aria-label={t("stats.ratingEvolution")}
          onPointerMove={onMove}
          onPointerLeave={leave}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity={0.22} />
              <stop offset="1" stopColor="currentColor" stopOpacity={0} />
            </linearGradient>
          </defs>

          {[1, 3, 5].map((r) => (
            <g key={r}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(r)} y2={y(r)} className="stroke-border" strokeWidth={1} />
              <text x={0} y={y(r) + 3.5} className="fill-muted-foreground tabular-nums" fontSize={10}>{r}</text>
            </g>
          ))}

          <g key={drawKey}>
            {runs.map((run, k) => {
              if (run.length < 2) return null;
              const line = monotonePath(run.map((r) => [r.x, r.y]));
              return (
                <g key={k}>
                  <motion.path
                    d={`${line} L${run[run.length - 1].x.toFixed(1)} ${baseY} L${run[0].x.toFixed(1)} ${baseY} Z`}
                    fill={`url(#${gradientId})`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: duration.slow, delay: 0.25 }}
                  />
                  <motion.path
                    d={line}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.8, ease: ease.out }}
                  />
                </g>
              );
            })}
          </g>

          {hovered && <line x1={hovered.x} x2={hovered.x} y1={PAD.top} y2={baseY} className="stroke-muted-foreground/40" strokeWidth={1} />}

          {/* Dots carry a 2px ring in the card colour so they stay legible over the line. */}
          {rated.map((r) =>
            dotsEverywhere || r === last || r.i === hover ? (
              <circle key={r.p.start} cx={r.x} cy={r.y} r={r.i === hover ? 5.5 : 4} fill="currentColor" className="stroke-card" strokeWidth={2} />
            ) : null
          )}

          {/* One label on the latest value; the tooltip carries the rest. */}
          {last && hover === null && (
            <text
              x={last.x}
              y={last.y - 10}
              fontSize={11}
              fontWeight={600}
              textAnchor={last.x > W - PAD.right - 16 ? "end" : "middle"}
              className="fill-foreground tabular-nums"
            >
              {last.rating.toFixed(1)}
            </text>
          )}

          {points.map((p, i) =>
            (points.length - 1 - i) % step === 0 ? (
              <text
                key={`x-${p.start}`}
                x={x(i)}
                y={H - 6}
                fontSize={10}
                textAnchor={x(i) < PAD.left + 14 ? "start" : x(i) > W - PAD.right - 14 ? "end" : "middle"}
                className="fill-muted-foreground tabular-nums"
              >
                {tick(p, i)}
              </text>
            ) : null
          )}
        </svg>
      )}
      <ChartTip tip={tip} />
    </div>
  );
}
