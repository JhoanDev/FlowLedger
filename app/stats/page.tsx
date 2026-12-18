"use client";

import * as React from "react";
import { motion } from "motion/react";
import { BarChart3, BookOpen, Briefcase, CalendarClock, Clock, Star, Timer, TrendingUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AppLayout } from "@/components/layout/app-layout";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ErrorState } from "@/components/ui/error-state";
import { Card } from "@/components/ui/card";
import { ChartCard } from "@/components/stats/chart-kit";
import { EvolutionChart, RatingLine } from "@/components/stats/time-charts";
import { RhythmChart, useRhythmMeta } from "@/components/stats/rhythm-chart";
import { DurationTreemap, RankPie } from "@/components/stats/share-charts";
import { useAsync } from "@/hooks/use-async";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { useFormatters } from "@/hooks/use-formatters";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/lib/motion";
import { getPeriodStats } from "@/services/periodStats";
import type { HourCell } from "@/types";

/**
 * Five tiles flow as 2 columns → 3 + 2 → one row of 5, always filling the row:
 * the last tile spans the orphan slot instead of leaving a hole. On desktop they
 * are always one row of 5 (the page never scrolls, so it can't afford two rows).
 */
const TILES_GRID = "grid grid-cols-2 gap-3 @xl:grid-cols-6 @4xl:grid-cols-5 desktop:grid-cols-5";
const TILE_SPANS = [
  "@xl:col-span-2 @4xl:col-span-1 desktop:col-span-1",
  "@xl:col-span-2 @4xl:col-span-1 desktop:col-span-1",
  "@xl:col-span-2 @4xl:col-span-1 desktop:col-span-1",
  "@xl:col-span-3 @4xl:col-span-1 desktop:col-span-1",
  "col-span-2 @xl:col-span-3 @4xl:col-span-1 desktop:col-span-1",
];

/**
 * Charts: 1 column → 2 → 3 as the page widens (the page scrolls below desktop).
 * On desktop the page never scrolls: a fixed 3 × 2 grid takes the height left by
 * the tiles, and every chart adapts to its cell. Time charts on top, pies below.
 * `grid-cols-1` is `minmax(0, 1fr)`: a wide chart can never stretch the column
 * past the screen (a plain `grid` has an `auto` column that grows to its widest child).
 */
const CHARTS_GRID =
  "grid grid-cols-1 gap-3 @2xl:grid-cols-2 @4xl:grid-cols-3 desktop:min-h-0 desktop:flex-1 desktop:grid-cols-3 desktop:grid-rows-2 xl:gap-4";
/** Below desktop every card keeps a usable height; on desktop the grid row decides. */
const CELL = "min-h-[15rem] min-w-0 desktop:min-h-0";
/** The page root fills the visible height on desktop and spreads it: tiles on top, the chart grid takes the rest. */
const PAGE = "flex flex-col gap-3 desktop:min-h-0 xl:gap-4";

type Period = "7" | "30" | "90" | "365" | "all";
const PERIOD_DAYS: Record<Period, number | null> = { "7": 7, "30": 30, "90": 90, "365": 365, all: null };
/** Stable empty list while the data loads (a new `[]` every render would re-run the memoized peak). */
const NO_CELLS: HourCell[] = [];

function Tile({
  icon: Icon,
  iconClass,
  label,
  value,
  className,
}: {
  icon: React.ElementType;
  /** Tinted chip classes (work / study / warning), like the dashboard tiles. */
  iconClass: string;
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <Card className={cn("flex items-center gap-3 p-4 desktop:gap-2.5 desktop:p-3", className)}>
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-md desktop:h-8 desktop:w-8", iconClass)}>
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="line-clamp-2 text-xs leading-tight text-muted-foreground">{label}</p>
        <p className="truncate text-lg font-semibold tabular-nums text-foreground">{value}</p>
      </div>
    </Card>
  );
}

export default function StatsPage() {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const navigate = useAppNavigate();
  const [period, setPeriod] = React.useState<Period>("30");
  const stats = useAsync(() => getPeriodStats(PERIOD_DAYS[period]), [period]);
  const data = stats.data;
  const granularityLabel = data && t(`stats.granularity.${data.granularity}`);
  const rhythmMeta = useRhythmMeta(data?.hourly ?? NO_CELLS);

  const periodControl = (
    <SegmentedControl<Period>
      size="sm"
      value={period}
      onChange={setPeriod}
      aria-label={t("stats.period")}
      options={[
        { value: "7", label: t("stats.days", { count: 7 }) },
        { value: "30", label: t("stats.days", { count: 30 }) },
        { value: "90", label: t("stats.days", { count: 90 }) },
        { value: "365", label: t("stats.year") },
        { value: "all", label: t("stats.allTime") },
      ]}
    />
  );

  return (
    <AppLayout title={t("stats.title")} subtitle={t("stats.subtitle")} actions={periodControl} fit>
      {stats.error ? (
        <ErrorState message={stats.error} onRetry={stats.refetch} className="h-64" />
      ) : stats.isLoading || !data ? (
        <div className={PAGE}>
          <div className={TILES_GRID}>
            {TILE_SPANS.map((span, i) => (
              <div key={i} className={cn("shimmer h-[74px] rounded-lg desktop:h-14", span)} />
            ))}
          </div>
          {/* Mirrors the loaded layout, so nothing jumps when the data arrives. */}
          <div className={CHARTS_GRID}>
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className={cn("shimmer rounded-lg", CELL)} />
            ))}
          </div>
        </div>
      ) : (
        <motion.div variants={stagger(0.04)} initial="hidden" animate="show" className={PAGE}>
          <motion.div variants={fadeUp} className={TILES_GRID}>
            {[
              { icon: Briefcase, iconClass: "bg-work-muted text-work-muted-foreground", label: t("stats.workTime"), value: fmt.duration(data.workSeconds) },
              { icon: BookOpen, iconClass: "bg-study-muted text-study-muted-foreground", label: t("stats.studyTime"), value: fmt.duration(data.studySeconds) },
              { icon: CalendarClock, iconClass: "bg-primary-muted text-primary-muted-foreground", label: t("stats.sessions"), value: String(data.sessionCount) },
              { icon: Timer, iconClass: "bg-muted text-muted-foreground", label: t("stats.avgDuration"), value: data.sessionCount ? fmt.duration(data.avgDurationSeconds) : "—" },
              { icon: Star, iconClass: "bg-warning/15 text-warning", label: t("stats.avgRating"), value: data.avgRating !== null ? data.avgRating.toFixed(1) : "—" },
            ].map((tile, i) => (
              <Tile key={tile.label} {...tile} className={TILE_SPANS[i]} />
            ))}
          </motion.div>

          {/* `flex` on every cell: the card stretches to the cell height, so each chart fills its space. */}
          <div className={CHARTS_GRID}>
            <motion.div variants={fadeUp} className={cn("flex", CELL)}>
              <ChartCard title={t("stats.evolution")} icon={BarChart3} iconClass="text-primary" meta={granularityLabel} empty={data.sessionCount === 0}>
                <EvolutionChart points={data.series} granularity={data.granularity} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className={cn("flex", CELL)}>
              <ChartCard title={t("stats.ratingEvolution")} icon={TrendingUp} iconClass="text-warning" meta={granularityLabel} empty={data.avgRating === null}>
                <RatingLine points={data.series} granularity={data.granularity} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className={cn("flex", CELL)}>
              <ChartCard title={t("stats.rhythm")} icon={Clock} iconClass="text-primary" meta={rhythmMeta} empty={data.hourly.length === 0}>
                <RhythmChart cells={data.hourly} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className={cn("flex", CELL)}>
              <ChartCard title={t("stats.sessionLength")} icon={Timer} iconClass="text-primary" empty={data.sessionCount === 0}>
                <DurationTreemap buckets={data.durationBuckets} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className={cn("flex", CELL)}>
              <ChartCard title={t("stats.workByProject")} icon={Briefcase} iconClass="text-work" empty={data.workByProject.length === 0}>
                <RankPie
                  items={data.workByProject}
                  label={t("stats.workByProject")}
                  onOpen={(item) => navigate({ to: "/projects", tab: "PROJECTS", projectId: item.id })}
                  openLabel={(item) => t("session.openProject", { name: item.name })}
                />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className={cn("flex", CELL)}>
              <ChartCard title={t("stats.studyByTag")} icon={BookOpen} iconClass="text-study" empty={data.studyByTag.length === 0}>
                <RankPie
                  items={data.studyByTag}
                  label={t("stats.studyByTag")}
                  onOpen={(item) => navigate({ to: "/projects", tab: "TAGS", tagId: item.id })}
                  openLabel={(item) => t("session.openTag", { name: item.name })}
                />
              </ChartCard>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AppLayout>
  );
}
