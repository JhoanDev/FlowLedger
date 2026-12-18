"use client";

import * as React from "react";
import { motion } from "motion/react";
import { BarChart3, BookOpen, Briefcase, CalendarClock, Clock, Star, Timer, TrendingUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AppLayout } from "@/components/layout/app-layout";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ErrorState } from "@/components/ui/error-state";
import { Card } from "@/components/ui/card";
import { ChartCard, DurationHistogram, HourGrid, RankList, RatingLine, WeeklyChart } from "@/components/stats/period-charts";
import { useAsync } from "@/hooks/use-async";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { useFormatters } from "@/hooks/use-formatters";
import { fadeUp, stagger } from "@/lib/motion";
import { getPeriodStats } from "@/services/periodStats";

type Period = "7" | "30" | "90" | "365" | "all";
const PERIOD_DAYS: Record<Period, number | null> = { "7": 7, "30": 30, "90": 90, "365": 365, all: null };

function Tile({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs text-muted-foreground">{label}</p>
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
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="shimmer h-[74px] rounded-lg" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="shimmer h-56 rounded-lg" />
            ))}
          </div>
        </div>
      ) : (
        <motion.div variants={stagger(0.04)} initial="hidden" animate="show" className="space-y-4 xl:space-y-6">
          <motion.div variants={fadeUp} className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Tile icon={Briefcase} label={t("stats.workTime")} value={fmt.duration(data.workSeconds)} />
            <Tile icon={BookOpen} label={t("stats.studyTime")} value={fmt.duration(data.studySeconds)} />
            <Tile icon={CalendarClock} label={t("stats.sessions")} value={String(data.sessionCount)} />
            <Tile icon={Timer} label={t("stats.avgDuration")} value={data.sessionCount ? fmt.duration(data.avgDurationSeconds) : "—"} />
            <Tile icon={Star} label={t("stats.avgRating")} value={data.avgRating !== null ? data.avgRating.toFixed(1) : "—"} />
          </motion.div>

          <div className="grid gap-4 lg:grid-cols-2 xl:gap-6">
            <motion.div variants={fadeUp} className="lg:col-span-2">
              <ChartCard title={t("stats.weeklyEvolution")} icon={BarChart3} empty={data.sessionCount === 0}>
                <WeeklyChart weeks={data.weekly} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp}>
              <ChartCard title={t("stats.hourByWeekday")} icon={Clock} empty={data.hourly.length === 0}>
                <HourGrid cells={data.hourly} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp}>
              <ChartCard title={t("stats.sessionLength")} icon={Timer} empty={data.sessionCount === 0}>
                <DurationHistogram buckets={data.durationBuckets} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp}>
              <ChartCard title={t("stats.ratingEvolution")} icon={TrendingUp} empty={data.avgRating === null}>
                <RatingLine weeks={data.weekly} />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp}>
              <ChartCard title={t("stats.workByProject")} icon={Briefcase} empty={data.workByProject.length === 0}>
                <RankList
                  items={data.workByProject}
                  onOpen={(item) => navigate({ to: "/projects", tab: "PROJECTS", projectId: item.id })}
                  openLabel={(item) => t("session.openProject", { name: item.name })}
                />
              </ChartCard>
            </motion.div>
            <motion.div variants={fadeUp} className="lg:col-span-2">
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
