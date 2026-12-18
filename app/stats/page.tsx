"use client";

import * as React from "react";
import { motion } from "motion/react";
import { BarChart3, BookOpen, Briefcase, CalendarClock, Clock, Star, Timer, TrendingUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AppLayout } from "@/components/layout/app-layout";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ErrorState } from "@/components/ui/error-state";
import { Card } from "@/components/ui/card";
import { ChartCard, DurationHistogram, EvolutionChart, HourGrid, RankList, RatingLine } from "@/components/stats/period-charts";
import { useAsync } from "@/hooks/use-async";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { useFormatters } from "@/hooks/use-formatters";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/lib/motion";
import { getPeriodStats } from "@/services/periodStats";

/**
 * Five tiles flow as 2 columns → 3 + 2 → one row of 5, always filling the row:
 * the last tile spans the orphan slot instead of leaving a hole.
 */
const TILES_GRID = "grid grid-cols-2 gap-3 @xl:grid-cols-6 @4xl:grid-cols-5";
const TILE_SPANS = [
  "@xl:col-span-2 @4xl:col-span-1",
  "@xl:col-span-2 @4xl:col-span-1",
  "@xl:col-span-2 @4xl:col-span-1",
  "@xl:col-span-3 @4xl:col-span-1",
  "col-span-2 @xl:col-span-3 @4xl:col-span-1",
];

/**
 * Charts: one column, then paired rows from @4xl. `grid-cols-1` is
 * `minmax(0, 1fr)`: a wide chart can never stretch the column past the screen
 * (a plain `grid` has an `auto` column that grows to its widest child).
 */
const CHARTS_GRID = "grid grid-cols-1 gap-4 @4xl:grid-cols-2 xl:gap-6";
const FULL_ROW = "@4xl:col-span-2";
/** Skeleton heights ≈ the loaded cards: two full rows, then two pairs. */
const CHART_SKELETONS = [
  cn("h-[17rem]", FULL_ROW),
  cn("h-[14rem]", FULL_ROW),
  "h-[15rem]",
  "h-[15rem]",
  "h-[19rem]",
  "h-[19rem]",
];

type Period = "7" | "30" | "90" | "365" | "all";
const PERIOD_DAYS: Record<Period, number | null> = { "7": 7, "30": 30, "90": 90, "365": 365, all: null };

function Tile({ icon: Icon, label, value, className }: { icon: React.ElementType; label: string; value: string; className?: string }) {
  return (
    <Card className={cn("flex items-center gap-3 p-4", className)}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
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
    <AppLayout title={t("stats.title")} subtitle={t("stats.subtitle")} actions={periodControl}>
      {stats.error ? (
        <ErrorState message={stats.error} onRetry={stats.refetch} className="h-64" />
      ) : stats.isLoading || !data ? (
        <div className="space-y-4">
          <div className={TILES_GRID}>
            {TILE_SPANS.map((span, i) => (
              <div key={i} className={cn("shimmer h-[74px] rounded-lg", span)} />
            ))}
          </div>
          {/* Mirrors the loaded layout, so nothing jumps when the data arrives. */}
          <div className={CHARTS_GRID}>
            {CHART_SKELETONS.map((cls, i) => (
              <div key={i} className={cn("shimmer rounded-lg", cls)} />
            ))}
          </div>
        </div>
      ) : (
        <motion.div variants={stagger(0.04)} initial="hidden" animate="show" className="space-y-4 xl:space-y-6">
          <motion.div variants={fadeUp} className={TILES_GRID}>
            {[
              { icon: Briefcase, label: t("stats.workTime"), value: fmt.duration(data.workSeconds) },
              { icon: BookOpen, label: t("stats.studyTime"), value: fmt.duration(data.studySeconds) },
              { icon: CalendarClock, label: t("stats.sessions"), value: String(data.sessionCount) },
              { icon: Timer, label: t("stats.avgDuration"), value: data.sessionCount ? fmt.duration(data.avgDurationSeconds) : "—" },
              { icon: Star, label: t("stats.avgRating"), value: data.avgRating !== null ? data.avgRating.toFixed(1) : "—" },
            ].map((tile, i) => (
              <Tile key={tile.label} {...tile} className={TILE_SPANS[i]} />
            ))}
          </motion.div>

          {/* `flex` on every cell: the card stretches to the row height, so paired cards always match. */}
          <div className={CHARTS_GRID}>
            <motion.div variants={fadeUp} className={cn("flex min-w-0", FULL_ROW)}>
              <ChartCard title={t("stats.evolution")} icon={BarChart3} meta={granularityLabel} empty={data.sessionCount === 0}>
                <EvolutionChart points={data.series} granularity={data.granularity} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className={cn("flex min-w-0", FULL_ROW)}>
              <ChartCard title={t("stats.hourByWeekday")} icon={Clock} empty={data.hourly.length === 0}>
                <HourGrid cells={data.hourly} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className="flex min-w-0">
              <ChartCard title={t("stats.sessionLength")} icon={Timer} empty={data.sessionCount === 0}>
                <DurationHistogram buckets={data.durationBuckets} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className="flex min-w-0">
              <ChartCard title={t("stats.ratingEvolution")} icon={TrendingUp} meta={granularityLabel} empty={data.avgRating === null}>
                <RatingLine points={data.series} granularity={data.granularity} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className="flex min-w-0">
              <ChartCard title={t("stats.workByProject")} icon={Briefcase} empty={data.workByProject.length === 0}>
                <RankList
                  items={data.workByProject}
                  onOpen={(item) => navigate({ to: "/projects", tab: "PROJECTS", projectId: item.id })}
                  openLabel={(item) => t("session.openProject", { name: item.name })}
                />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className="flex min-w-0">
              <ChartCard title={t("stats.studyByTag")} icon={BookOpen} empty={data.studyByTag.length === 0}>
                <RankList
                  items={data.studyByTag}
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
