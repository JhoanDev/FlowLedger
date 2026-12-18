"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { BookOpen, Play, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AppLayout } from "@/components/layout/app-layout";
import { Button } from "@/components/ui/button";
import { StatTiles } from "@/components/dashboard/stat-tiles";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { ContributionHeatmap } from "@/components/dashboard/contribution-heatmap";
import { DistributionChartCard } from "@/components/dashboard/distribution-chart";
import { TopRatedRanking } from "@/components/dashboard/top-rated-ranking";
import { StudyTagRanking } from "@/components/dashboard/study-tag-ranking";
import { useAsync } from "@/hooks/use-async";
import { useNow } from "@/hooks/use-now";
import { useFormatters } from "@/hooks/use-formatters";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { fadeUp, stagger } from "@/lib/motion";
import { parseLocalDate } from "@/lib/format";
import {
  getStats,
  getRecentActivities,
  getActivitiesByDate,
  getHeatmap,
  getWorkDistribution,
  getStudyTagRanking,
  getTopRatedWork,
  getTopRatedStudy,
} from "@/services/dashboard";
import type { ActivityEntry } from "@/types";

function useGreeting(now: number) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  if (!now) return "";
  const date = new Date(now);
  const h = date.getHours();
  const greeting = h < 12 ? t("dashboard.greetingMorning") : h < 18 ? t("dashboard.greetingAfternoon") : t("dashboard.greetingEvening");
  return `${greeting} · ${fmt.longDate(date)}`;
}

export default function Dashboard() {
  const { t } = useTranslation();
  const router = useRouter();
  const navigate = useAppNavigate();
  const fmt = useFormatters();
  const now = useNow();
  const subtitle = useGreeting(now);

  const stats = useAsync(getStats);
  const activities = useAsync(getRecentActivities);
  const heatmap = useAsync(getHeatmap);
  const workDist = useAsync(getWorkDistribution);
  const studyTags = useAsync(getStudyTagRanking);
  const topRatedWork = useAsync(getTopRatedWork);
  const topRatedStudy = useAsync(getTopRatedStudy);

  const [selectedDate, setSelectedDate] = React.useState<string | null>(null);
  const [selectedActivities, setSelectedActivities] = React.useState<ActivityEntry[] | null>(null);
  const [isLoadingSelected, setIsLoadingSelected] = React.useState(false);
  const [selectedError, setSelectedError] = React.useState<string | null>(null);
  const requestId = React.useRef(0);

  const loadDay = React.useCallback(async (date: string) => {
    const id = ++requestId.current;
    setIsLoadingSelected(true);
    setSelectedError(null);
    try {
      const data = await getActivitiesByDate(date);
      if (id === requestId.current) setSelectedActivities(data);
    } catch (error) {
      console.error(error);
      if (id === requestId.current) {
        setSelectedActivities(null);
        setSelectedError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (id === requestId.current) setIsLoadingSelected(false);
    }
  }, []);

  const handleSelectDate = (date: string) => {
    if (selectedDate === date) {
      clearSelection();
      return;
    }
    setSelectedDate(date);
    loadDay(date);
  };

  const clearSelection = () => {
    requestId.current++;
    setSelectedDate(null);
    setSelectedActivities(null);
    setSelectedError(null);
    setIsLoadingSelected(false);
  };

  const handleSessionDeleted = () => {
    stats.refetch();
    activities.refetch();
    heatmap.refetch();
    workDist.refetch();
    studyTags.refetch();
    topRatedWork.refetch();
    topRatedStudy.refetch();
    if (selectedDate) loadDay(selectedDate);
  };

  const dayTitle = selectedDate
    ? t("dashboard.daySessions", {
        date: fmt.dayMonth(parseLocalDate(selectedDate)),
      })
    : undefined;

  return (
    <AppLayout
      fit
      title={t("dashboard.title")}
      subtitle={subtitle}
      actions={
        <Button size="sm" onClick={() => router.push("/session")}>
          <Play className="h-3.5 w-3.5 fill-current" />
          {t("session.startSession")}
        </Button>
      }
    >
      <motion.div
        variants={stagger(0.05)}
        initial="hidden"
        animate="show"
        className="grid grid-cols-[minmax(0,1fr)] gap-3 desktop:h-full desktop:grid-rows-[auto_minmax(0,1.15fr)_minmax(0,1fr)] xl:gap-4"
      >
        <StatTiles stats={stats.data} isLoading={stats.isLoading} error={stats.error} onRetry={stats.refetch} />

        {/* Desktop: the two content rows share the free height; lists scroll inside their card. */}
        <div className="grid grid-cols-1 gap-3 desktop:min-h-0 @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:gap-4">
          <motion.div variants={fadeUp} className="min-h-0 min-w-0">
            <ContributionHeatmap
              data={heatmap.data}
              isLoading={heatmap.isLoading}
              error={heatmap.error}
              onRetry={heatmap.refetch}
              selectedDate={selectedDate}
              onSelectDate={handleSelectDate}
            />
          </motion.div>

          <motion.div variants={fadeUp} className="min-h-0 min-w-0">
            <RecentActivity
              data={selectedDate ? selectedActivities : activities.data}
              isLoading={selectedDate ? isLoadingSelected : activities.isLoading}
              error={selectedDate ? selectedError : activities.error}
              onRetry={selectedDate ? () => loadDay(selectedDate) : activities.refetch}
              title={dayTitle}
              emptyMessage={selectedDate ? t("dashboard.noSessions") : undefined}
              listKey={selectedDate ?? "recent"}
              onSessionDeleted={handleSessionDeleted}
              action={
                selectedDate && (
                  <div className="-my-1.5 flex shrink-0 items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => navigate({ to: "/logbook", date: selectedDate })}
                      aria-label={t("dashboard.openInLogbook")}
                      title={t("dashboard.openInLogbook")}
                    >
                      <BookOpen className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={clearSelection} aria-label={t("dashboard.backToRecent")} title={t("dashboard.backToRecent")}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                )
              }
            />
          </motion.div>
        </div>

        <div className="grid grid-cols-1 gap-3 desktop:min-h-0 @2xl:grid-cols-2 @3xl:grid-cols-3 xl:gap-4">
          <motion.div variants={fadeUp} className="min-h-0 min-w-0">
            <DistributionChartCard data={workDist.data} isLoading={workDist.isLoading} error={workDist.error} onRetry={workDist.refetch} />
          </motion.div>

          <motion.div variants={fadeUp} className="min-h-0 min-w-0">
            <StudyTagRanking data={studyTags.data} isLoading={studyTags.isLoading} error={studyTags.error} onRetry={studyTags.refetch} />
          </motion.div>

          <motion.div variants={fadeUp} className="min-h-0 min-w-0 @2xl:col-span-2 @3xl:col-span-1">
            <TopRatedRanking
              workItems={topRatedWork.data || []}
              studyItems={topRatedStudy.data || []}
              isLoading={topRatedWork.isLoading || topRatedStudy.isLoading}
              error={topRatedWork.error ?? topRatedStudy.error}
              onRetry={() => {
                if (topRatedWork.error) topRatedWork.refetch();
                if (topRatedStudy.error) topRatedStudy.refetch();
              }}
            />
          </motion.div>
        </div>
      </motion.div>
    </AppLayout>
  );
}
