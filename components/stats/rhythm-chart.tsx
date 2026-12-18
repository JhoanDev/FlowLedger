"use client";

import * as React from "react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useFormatters } from "@/hooks/use-formatters";
import { useElementSize } from "@/hooks/use-element-size";
import { ChartTip, useChartTip } from "@/components/stats/chart-kit";
import type { HourCell } from "@/types";

const TAU = Math.PI * 2;
/** Air between two neighbouring hours (radians). */
const WEDGE_GAP = 0.05;
/** Room around the clock for the hour labels. */
const LABEL_PAD = 16;

/** Time per hour of the day and per weekday (Monday = 0), plus the busiest hour × weekday slot. */
function summarize(cells: HourCell[]) {
  const byHour = Array<number>(24).fill(0);
  const byDay = Array<number>(7).fill(0);
  let peak: HourCell | null = null;
  for (const c of cells) {
    byHour[c.hour] += c.seconds;
    byDay[c.weekday] += c.seconds;
    if (!peak || c.seconds > peak.seconds) peak = c;
  }
  return { byHour, byDay, peak };
}

/** Short weekday names in the UI language (2024-01-01 is a Monday), without the trailing dot some locales add. */
function weekdayNames(language: string, style: "short" | "long" | "narrow") {
  return Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(language, { weekday: style }).format(new Date(2024, 0, 1 + i)).replace(".", "")
  );
}

/** "Peak Thu 10h": the busiest hour × weekday slot, for the card header. */
export function useRhythmMeta(cells: HourCell[]): string | null {
  const { t, i18n } = useTranslation();
  return React.useMemo(() => {
    const { peak } = summarize(cells);
    if (!peak || peak.seconds <= 0) return null;
    return `${t("stats.peak")} ${weekdayNames(i18n.language, "short")[peak.weekday]} ${String(peak.hour).padStart(2, "0")}h`;
  }, [cells, t, i18n.language]);
}

/** Ring segment between two radii and two angles (clockwise, 0 rad = 3 o'clock). */
function ringSegment(c: number, rIn: number, rOut: number, a0: number, a1: number) {
  const p = (r: number, a: number) => `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`;
  return `M${p(rOut, a0)} A${rOut} ${rOut} 0 0 1 ${p(rOut, a1)} L${p(rIn, a1)} A${rIn} ${rIn} 0 0 0 ${p(rIn, a0)} Z`;
}

/**
 * When do you work? A 24h clock (each hour is a spoke as long as the time spent in it, midnight at
 * the top) next to the same time summed per weekday. The busiest hour and the busiest weekday are
 * the strong ones; everything else is a lighter step of the same hue. It measures its box and
 * always fits it: wide → clock on the left; tall → clock above the weekdays.
 */
export function RhythmChart({ cells }: { cells: HourCell[] }) {
  const { t, i18n } = useTranslation();
  const fmt = useFormatters();
  const [ref, { width, height }] = useElementSize<HTMLDivElement>();
  const tip = useChartTip(ref);
  const [hour, setHour] = React.useState<number | null>(null);
  const [day, setDay] = React.useState<number | null>(null);

  const { byHour, byDay } = React.useMemo(() => summarize(cells), [cells]);
  const maxHour = Math.max(1, ...byHour);
  const maxDay = Math.max(1, ...byDay);
  const peakHour = byHour.indexOf(maxHour);
  const peakDay = byDay.indexOf(maxDay);

  const gap = 12;
  const side = width >= height * 1.45;
  const clock = Math.max(0, Math.floor(side ? Math.min(height, width * 0.58) : Math.min(width, height * 0.62)));
  const daysW = side ? width - clock - gap : width;
  const daysH = side ? height : height - clock - gap;
  const showDays = daysW >= 72 && daysH >= 56;

  const c = clock / 2;
  const rMax = Math.max(0, c - LABEL_PAD);
  const rMin = rMax * 0.42;
  const labelHour = hour ?? peakHour;
  const columnW = (daysW - 6 * 4) / 7;
  const dayNames = weekdayNames(i18n.language, columnW >= 26 ? "short" : "narrow");
  const dayLongNames = weekdayNames(i18n.language, "long");

  const clear = () => {
    setHour(null);
    setDay(null);
    tip.hide();
  };

  return (
    <div
      ref={ref}
      // The min-h only matters when the page flows (below desktop); on desktop the grid cell fixes the height.
      className={cn("relative flex min-h-[10rem] min-w-0 flex-1 items-center desktop:min-h-0", side ? "flex-row" : "flex-col")}
      style={{ gap }}
      role="group"
      aria-label={t("stats.rhythm")}
      onPointerLeave={clear}
    >
      {width > 0 && clock > 60 && (
        <>
          <div className="relative shrink-0" style={{ width: clock, height: clock }}>
            <svg width={clock} height={clock} aria-hidden>
              <circle cx={c} cy={c} r={rMin - 3} className="fill-none stroke-border" strokeWidth={1} />
              <circle cx={c} cy={c} r={rMax} className="fill-none stroke-border/60" strokeWidth={1} />

              {byHour.map((seconds, h) => {
                const a0 = (h / 24) * TAU - Math.PI / 2 + WEDGE_GAP / 2;
                const a1 = ((h + 1) / 24) * TAU - Math.PI / 2 - WEDGE_GAP / 2;
                const outer = rMin + Math.max(2, (rMax - rMin) * (seconds / maxHour));
                const strength = seconds > 0 ? 0.3 + 0.7 * (seconds / maxHour) : 0.12;
                const isPeak = h === peakHour && seconds > 0;
                return (
                  <g key={h}>
                    {/* Same colour for fill and stroke (a round-joined stroke softens the corners); opacity on the
                        element, not the colour, so the two don't stack where they overlap. */}
                    <motion.path
                      d={ringSegment(c, rMin, outer, a0, a1)}
                      className="fill-primary stroke-primary"
                      strokeWidth={1.5}
                      strokeLinejoin="round"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: hour !== null && hour !== h ? strength * 0.5 : isPeak && hour === null ? 1 : strength }}
                      transition={{ duration: duration.base, ease: ease.out, delay: h * 0.012 }}
                    />
                    {/* Hit area: the whole spoke, so a short one is as easy to hover as a long one. */}
                    <path
                      d={ringSegment(c, rMin, rMax, a0 - WEDGE_GAP / 2, a1 + WEDGE_GAP / 2)}
                      fill="transparent"
                      onPointerMove={(e) => {
                        setHour(h);
                        setDay(null);
                        tip.show(e.clientX, e.clientY, {
                          title: `${String(h).padStart(2, "0")}:00 – ${String((h + 1) % 24).padStart(2, "0")}:00`,
                          rows: [{ value: seconds ? fmt.duration(seconds) : "—", label: t("stats.timeLabel") }],
                        });
                      }}
                    />
                  </g>
                );
              })}

              {c > 44 &&
                [0, 6, 12, 18].map((h) => {
                  const a = (h / 24) * TAU - Math.PI / 2;
                  return (
                    <text
                      key={h}
                      x={c + (rMax + 9) * Math.cos(a)}
                      y={c + (rMax + 9) * Math.sin(a)}
                      fontSize={10}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className="fill-muted-foreground tabular-nums"
                    >
                      {String(h).padStart(2, "0")}
                    </text>
                  );
                })}
            </svg>

            {/* Centre: the hovered hour, or the busiest one. */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
              <span className={cn("font-semibold tabular-nums text-foreground", rMin >= 22 ? "text-lg" : "text-sm")}>
                {String(labelHour).padStart(2, "0")}h
              </span>
              {rMin >= 30 && (
                <span className="mt-1 max-w-full truncate px-1 text-[10px] text-muted-foreground">
                  {hour === null ? t("stats.peak") : fmt.duration(byHour[labelHour])}
                </span>
              )}
            </div>
          </div>

          {showDays && (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch">
              <div className="grid min-h-0 flex-1 grid-cols-7 items-end gap-1">
                {byDay.map((seconds, d) => (
                  <div
                    key={d}
                    // The whole column is the hit target.
                    className="flex h-full min-w-0 items-end justify-center transition-opacity duration-150"
                    style={{ opacity: day !== null && day !== d ? 0.5 : 1 }}
                    onPointerMove={(e) => {
                      setDay(d);
                      setHour(null);
                      tip.show(e.clientX, e.clientY, {
                        title: dayLongNames[d],
                        rows: [{ value: seconds ? fmt.duration(seconds) : "—", label: t("stats.timeLabel") }],
                      });
                    }}
                  >
                    {seconds > 0 ? (
                      <motion.div
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{ duration: duration.slow, ease: ease.out, delay: d * 0.03 }}
                        className={cn("w-full max-w-5 rounded-t-[4px]", d === peakDay ? "bg-primary" : "bg-primary/35")}
                        style={{ height: `${Math.max(4, (seconds / maxDay) * 100)}%`, originY: 1 }}
                      />
                    ) : (
                      <div className="h-0.5 w-full max-w-5 rounded-full bg-muted" />
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-1 grid shrink-0 grid-cols-7 gap-1 text-center text-[10px] capitalize text-muted-foreground" aria-hidden>
                {dayNames.map((name, d) => (
                  <span key={d} className={cn("truncate", d === peakDay && "font-semibold text-foreground")}>
                    {name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      <ChartTip tip={tip} />
    </div>
  );
}
