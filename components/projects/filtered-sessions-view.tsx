"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Briefcase, Inbox, MousePointerClick, Play, Target, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SessionItem, SessionItemSkeleton } from "@/components/sessions/session-item";
import { duration, ease } from "@/lib/motion";
import { useFormatters } from "@/hooks/use-formatters";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { getActivitiesByProject, getActivitiesByTag } from "@/services/dashboard";
import type { ActivityEntry } from "@/types";

interface FilteredSessionsViewProps {
  type: "PROJECT" | "TAG" | null;
  id: number | null;
  itemName: string;
  itemColor: string;
  onClear: () => void;
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 px-4 py-3">
      <dt className="truncate text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-lg font-semibold leading-6 tracking-tight tabular-nums">{value}</dd>
    </div>
  );
}

export function FilteredSessionsView({ type, id, itemName, itemColor, onClear }: FilteredSessionsViewProps) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const navigate = useAppNavigate();
  const [activities, setActivities] = React.useState<ActivityEntry[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (!type || id === null) return;
    let active = true;
    setIsLoading(true);
    setError(null);
    (type === "PROJECT" ? getActivitiesByProject(id) : getActivitiesByTag(id))
      .then((data) => active && setActivities(data))
      .catch((err) => {
        console.error(err);
        if (active) {
          setActivities([]);
          setError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [type, id, attempt]);

  if (!type || id === null) {
    return (
      <Card className="flex h-full min-h-[20rem] items-center justify-center border-dashed bg-transparent desktop:min-h-0">
        <EmptyState icon={MousePointerClick} title={t("projects.exploreData")} description={t("projects.exploreDataDesc")} />
      </Card>
    );
  }

  const totalSeconds = activities.reduce((sum, s) => sum + s.durationSeconds, 0);
  const rated = activities.filter((a) => a.rating !== null);
  const avg = rated.length ? rated.reduce((sum, s) => sum + (s.rating ?? 0), 0) / rated.length : null;
  const ratingFmt = new Intl.NumberFormat(fmt.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const TypeIcon = type === "PROJECT" ? Briefcase : BookOpen;

  return (
    <Card className="flex h-full min-h-0 flex-col desktop:overflow-hidden">
      <CardHeader className="flex-row items-center justify-between gap-3 pb-4 xl:pb-4">
        <CardTitle className="min-w-0">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: itemColor }} />
          <span className="truncate">{itemName}</span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            <TypeIcon className="h-3 w-3" aria-hidden />
            {type === "PROJECT" ? t("session.work") : t("session.study")}
          </span>
        </CardTitle>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() =>
              navigate(
                type === "PROJECT"
                  ? { to: "/session", panel: "config", type: "WORK", projectId: id }
                  : { to: "/session", panel: "config", type: "STUDY", tagIds: [id] }
              )
            }
            aria-label={t("projects.startSession")}
            title={t("projects.startSession")}
          >
            <Play className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() =>
              navigate({
                to: "/goals",
                addGoal: type === "PROJECT" ? { type: "WORK", projectId: id } : { type: "STUDY", tagId: id },
              })
            }
            aria-label={t("projects.createGoal")}
            title={t("projects.createGoal")}
          >
            <Target className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={onClear} aria-label={t("common.clear")} title={t("common.clear")}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>

      <dl className="grid shrink-0 grid-cols-3 divide-x divide-border border-y border-border bg-muted/20">
        <Stat label={t("projects.totalTime")} value={isLoading || error ? "—" : fmt.hours(totalSeconds / 3600)} />
        <Stat label={t("projects.sessionsLabel")} value={isLoading || error ? "—" : activities.length} />
        <Stat label={t("projects.avgRating")} value={isLoading || error || avg === null ? "—" : ratingFmt.format(avg)} />
      </dl>

      <CardContent className="min-h-0 flex-1 desktop:overflow-y-auto">
        <h4 className="mb-3 text-xs font-medium text-muted-foreground">{t("projects.sessionHistory")}</h4>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${type}-${id}-${isLoading}-${Boolean(error)}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.fast, ease: ease.out }}
          >
            {error ? (
              <ErrorState message={error} onRetry={() => setAttempt((n) => n + 1)} />
            ) : isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <SessionItemSkeleton key={i} variant="detailed" />
                ))}
              </div>
            ) : activities.length === 0 ? (
              <EmptyState icon={Inbox} title={t("projects.noSessions")} size="sm" />
            ) : (
              <ul className="space-y-3">
                {activities.map((activity) => (
                  <li key={activity.id}>
                    <SessionItem
                      activity={activity}
                      variant="detailed"
                      showDate
                      onDeleted={() => setActivities((prev) => prev.filter((a) => a.id !== activity.id))}
                    />
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
