"use client";

import * as React from "react";
import { BookOpen, Briefcase, Star, Trophy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ErrorState } from "@/components/ui/error-state";
import { cn } from "@/lib/utils";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import type { TopRatedItem } from "@/types";

interface TopRatedRankingProps {
  workItems: TopRatedItem[];
  studyItems: TopRatedItem[];
  isLoading: boolean;
  /** Load failure: replaces the body with an error state. */
  error?: string | null;
  onRetry?: () => void;
}

type Tab = "WORK" | "STUDY";

export function TopRatedRanking({ workItems, studyItems, isLoading, error, onRetry }: TopRatedRankingProps) {
  const [tab, setTab] = React.useState<Tab>("WORK");
  const navigate = useAppNavigate();
  const open = (item: TopRatedItem) => {
    if (item.id < 0) return; // "Other" (no project/tag) has nothing to open
    if (tab === "WORK") navigate({ to: "/projects", tab: "PROJECTS", projectId: item.id });
    else navigate({ to: "/projects", tab: "TAGS", tagId: item.id });
  };
  const { t, i18n } = useTranslation();
  const items = tab === "WORK" ? workItems : studyItems;
  const ratingFmt = React.useMemo(
    () => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    [i18n.language]
  );

  return (
    <Card className="flex min-h-[260px] flex-col md:h-full md:min-h-0">
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle className="min-w-0">
          <Trophy className="text-warning" />
          <span className="truncate">{t("dashboard.topRated")}</span>
        </CardTitle>
        <div className={tab === "WORK" ? "theme-work" : "theme-study"}>
          <SegmentedControl<Tab>
            size="sm"
            tone="primary"
            value={tab}
            onChange={setTab}
            aria-label={t("dashboard.topRated")}
            options={[
              { value: "WORK", label: t("session.work"), icon: Briefcase },
              { value: "STUDY", label: t("session.study"), icon: BookOpen },
            ]}
          />
        </div>
      </CardHeader>

      <CardContent className="min-h-0 flex-1 px-2 pt-2 xl:px-3 xl:pt-2 md:overflow-y-auto">
        {error ? (
          <ErrorState message={error} onRetry={onRetry} className="h-full" />
        ) : isLoading ? (
          <div className="space-y-1">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="shimmer h-11 w-full rounded-md" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={Trophy} title={t("common.empty")} size="sm" className="h-full" />
        ) : (
          <ol className="space-y-0.5">
            {items.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => open(item)}
                  title={t(tab === "WORK" ? "session.openProject" : "session.openTag", { name: item.name })}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors duration-150",
                    "hover:bg-accent/50 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  )}
                >
                  <span
                    className={cn(
                      "w-5 shrink-0 text-center text-xs font-semibold tabular-nums",
                      index === 0 ? "text-warning" : "text-muted-foreground"
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color || undefined }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{item.name}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {t("dashboard.sessionsCount", { count: item.totalSessions })}
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-warning/10 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-warning">
                    <Star className="h-3 w-3 fill-warning" aria-hidden />
                    {ratingFmt.format(item.averageRating || 0)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
