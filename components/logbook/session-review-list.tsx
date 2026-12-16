"use client";

import { AnimatePresence, motion } from "motion/react";
import { BookOpen, CalendarSearch, Inbox } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SessionItem, SessionItemSkeleton } from "@/components/sessions/session-item";
import { duration, ease, fadeUp, stagger } from "@/lib/motion";
import { formatDuration, formatLongDate, parseLocalDate } from "@/lib/format";
import { useFormatters } from "@/hooks/use-formatters";
import type { ActivityEntry } from "@/types";

interface SessionReviewListProps {
  date: string | null;
  activities: ActivityEntry[];
  isLoading: boolean;
  onSessionDeleted?: () => void;
  error?: string | null;
  onRetry?: () => void;
}

export function SessionReviewList({ date, activities, isLoading, onSessionDeleted, error, onRetry }: SessionReviewListProps) {
  const { t } = useTranslation();
  const { locale } = useFormatters();

  if (!date) {
    return (
      <Card className="flex h-auto min-h-[260px] items-center justify-center border-dashed bg-transparent lg:h-full lg:min-h-0">
        <EmptyState icon={CalendarSearch} title={t("logbook.selectDayTitle")} description={t("logbook.selectDay")} />
      </Card>
    );
  }

  const totalSeconds = activities.reduce((sum, a) => sum + a.durationSeconds, 0);

  return (
    <Card className="flex h-auto min-h-0 flex-col lg:h-full">
      <CardHeader className="border-b border-border pb-4 xl:pb-4">
        <CardTitle>
          <BookOpen className="text-primary" />
          {formatLongDate(parseLocalDate(date), locale)}
        </CardTitle>
        <p className="pl-6 text-xs tabular-nums text-muted-foreground">
          {isLoading || error ? " " : t("logbook.daySummary", { count: activities.length, duration: formatDuration(totalSeconds) })}
        </p>
      </CardHeader>

      <CardContent className="min-h-0 flex-1 md:overflow-y-auto">
        <AnimatePresence mode="wait" initial={false}>
          {error ? (
            <motion.div key={`error-${date}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.base, ease: ease.out }}>
              <ErrorState message={error} onRetry={onRetry} />
            </motion.div>
          ) : isLoading ? (
            <motion.div key="loading" exit={{ opacity: 0 }} transition={{ duration: duration.fast }} className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <SessionItemSkeleton key={i} variant="detailed" />
              ))}
            </motion.div>
          ) : activities.length === 0 ? (
            <motion.div key={`empty-${date}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.base, ease: ease.out }}>
              <EmptyState icon={Inbox} title={t("logbook.noSessionsDate")} />
            </motion.div>
          ) : (
            <motion.ul key={`list-${date}`} variants={stagger(0.04)} initial="hidden" animate="show" className="space-y-3">
              {activities.map((activity) => (
                <motion.li key={activity.id} variants={fadeUp}>
                  <SessionItem activity={activity} variant="detailed" onDeleted={onSessionDeleted} />
                </motion.li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
