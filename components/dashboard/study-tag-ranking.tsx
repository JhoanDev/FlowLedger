"use client";

import { motion } from "motion/react";
import { BookOpen, GraduationCap } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ease } from "@/lib/motion";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import { useFormatters } from "@/hooks/use-formatters";
import type { StudyTagRankingItem } from "@/types";

interface StudyTagRankingProps {
  data: StudyTagRankingItem[] | null;
  isLoading: boolean;
  /** Load failure: replaces the body with an error state. */
  error?: string | null;
  onRetry?: () => void;
}

export function StudyTagRanking({ data, isLoading, error, onRetry }: StudyTagRankingProps) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const maxHours = data?.reduce((m, d) => Math.max(m, d.hours), 0) ?? 0;
  const navigate = useAppNavigate();

  return (
    <Card className="flex min-h-[260px] flex-col md:h-full md:min-h-0">
      <CardHeader>
        <CardTitle>
          <BookOpen className="text-study" />
          {t("dashboard.studyFocus")}
        </CardTitle>
      </CardHeader>

      <CardContent className="min-h-0 flex-1 md:overflow-y-auto">
        {error ? (
          <ErrorState message={error} onRetry={onRetry} className="h-full" />
        ) : isLoading || !data ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="flex justify-between">
                  <div className="shimmer h-3 w-24 rounded" />
                  <div className="shimmer h-3 w-8 rounded" />
                </div>
                <div className="shimmer h-1.5 w-full rounded-full" />
              </div>
            ))}
          </div>
        ) : data.length === 0 ? (
          <EmptyState icon={GraduationCap} title={t("common.empty")} size="sm" className="h-full" />
        ) : (
          <ul className="-mx-2 -my-1 space-y-1.5">
            {data.map((item, i) => {
              const pct = maxHours > 0 ? Math.max((item.hours / maxHours) * 100, 3) : 0;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigate({ to: "/projects", tab: "TAGS", tagId: item.id })}
                    title={t("session.openTag", { name: item.label })}
                    className="block w-full space-y-1.5 rounded-md px-2 py-1 text-left outline-none transition-colors duration-150 hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color }} />
                      <span className="truncate font-medium text-foreground">{item.label}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{fmt.hours(item.hours)}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ backgroundColor: item.color }}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.6, delay: i * 0.05, ease: ease.out }}
                    />
                  </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
