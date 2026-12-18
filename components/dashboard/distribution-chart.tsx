"use client";

import * as React from "react";
import { motion } from "motion/react";
import { Briefcase, PieChart } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { cn } from "@/lib/utils";
import { ease } from "@/lib/motion";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { useFormatters } from "@/hooks/use-formatters";
import type { DistributionChart } from "@/types";

interface DistributionChartProps {
  data: DistributionChart | null;
  isLoading: boolean;
  /** Load failure: replaces the body with an error state. */
  error?: string | null;
  onRetry?: () => void;
}

const SIZE = 132;
const STROKE = 14;
const RADIUS = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * RADIUS;
const GAP = 2; // px of air between slices

function Donut({
  data,
  active,
  onActive,
  onOpen,
}: {
  data: DistributionChart;
  active: string | null;
  onActive: (label: string | null) => void;
  onOpen: (slice: DistributionChart["slices"][number]) => void;
}) {
  const { t } = useTranslation();
  const fmt = useFormatters();

  // Precompute arc starts (no mutation during render).
  const arcs = data.slices.reduce<{ label: string; color: string; value: number; start: number; len: number }[]>(
    (acc, s) => {
      const prev = acc[acc.length - 1];
      const start = prev ? prev.start + prev.len : 0;
      const len = data.total > 0 ? (s.value / data.total) * CIRC : 0;
      return [...acc, { label: s.label, color: s.color, value: s.value, start, len }];
    },
    []
  );

  const focused = arcs.find((a) => a.label === active);
  const pct = focused && data.total > 0 ? Math.round((focused.value / data.total) * 100) : null;

  return (
    <div className="relative aspect-square w-full max-w-[132px] shrink-0">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full -rotate-90" aria-hidden>
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" strokeWidth={STROKE} className="stroke-muted" />
        {arcs.map((a, i) => {
          const visible = Math.max(0, a.len - (arcs.length > 1 ? GAP : 0));
          const dimmed = active !== null && active !== a.label;
          return (
            <motion.circle
              key={a.label}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke={a.color}
              strokeWidth={active === a.label ? STROKE + 3 : STROKE}
              strokeDashoffset={-a.start}
              initial={{ strokeDasharray: `0 ${CIRC}`, opacity: 1 }}
              animate={{ strokeDasharray: `${visible} ${CIRC - visible}`, opacity: dimmed ? 0.3 : 1 }}
              transition={{ duration: 0.6, delay: i * 0.04, ease: ease.out }}
              className="cursor-pointer transition-[stroke-width] duration-150"
              onMouseEnter={() => onActive(a.label)}
              onMouseLeave={() => onActive(null)}
              onClick={() => onOpen(data.slices[i])}
            />
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg font-semibold leading-6 tracking-tight tabular-nums text-foreground">
          {fmt.hours(focused ? focused.value : data.total)}
        </span>
        <span className="max-w-[84px] truncate text-[11px] text-muted-foreground">
          {focused ? `${pct}% ${t("dashboard.ofTotal")}` : t("dashboard.total")}
        </span>
      </div>
    </div>
  );
}

export function DistributionChartCard({ data, isLoading, error, onRetry }: DistributionChartProps) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const [active, setActive] = React.useState<string | null>(null);
  const navigate = useAppNavigate();
  const openSlice = (slice: DistributionChart["slices"][number]) => {
    if (slice.id !== null) navigate({ to: "/projects", tab: "PROJECTS", projectId: slice.id });
  };

  return (
    <Card className="flex h-full min-h-0 flex-col">
      <CardHeader>
        <CardTitle>
          <Briefcase className="text-work" />
          {t("dashboard.workDistribution")}
        </CardTitle>
      </CardHeader>

      {/* The container is the CardContent; the layout lives on its child (a container never matches its own queries). */}
      <CardContent className="@container min-h-0 flex-1 overflow-y-auto">
        {/* Narrow card: donut above the legend. Wider: side by side. */}
        <div className="flex flex-col items-center gap-4 @xs:flex-row @xs:items-start @xs:gap-5">
          {error ? (
            <ErrorState message={error} onRetry={onRetry} className="w-full" />
          ) : isLoading || !data ? (
            <>
              <div className="shimmer aspect-square w-full max-w-[132px] shrink-0 rounded-full" />
              <div className="w-full flex-1 space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="shimmer h-3.5 w-full rounded" />
                ))}
              </div>
            </>
          ) : data.slices.length === 0 ? (
            <EmptyState icon={PieChart} title={t("common.empty")} size="sm" className="w-full" />
          ) : (
            <>
              <Donut data={data} active={active} onActive={setActive} onOpen={openSlice} />
              <ul className="w-full min-w-0 flex-1 space-y-0.5" onMouseLeave={() => setActive(null)}>
                {data.slices.map((slice) => {
                  const pct = data.total > 0 ? Math.round((slice.value / data.total) * 100) : 0;
                  const isActive = active === slice.label;
                  return (
                    <li key={slice.label}>
                      <button
                        type="button"
                        onClick={() => openSlice(slice)}
                        title={slice.id !== null ? t("session.openProject", { name: slice.label }) : undefined}
                        onMouseEnter={() => setActive(slice.label)}
                        onFocus={() => setActive(slice.label)}
                        onBlur={() => setActive(null)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors duration-150",
                          "outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isActive ? "bg-accent/70 text-foreground" : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: slice.color }} />
                        <span className="min-w-0 flex-1 truncate font-medium">{slice.label}</span>
                        <span className="shrink-0 tabular-nums text-foreground">{fmt.hours(slice.value)}</span>
                        <span className="w-9 shrink-0 text-right tabular-nums text-muted-foreground @xs:hidden @sm:block">{pct}%</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
