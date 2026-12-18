"use client";

import * as React from "react";
import { CheckCircle2, Circle, History } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { parseLocalDate } from "@/lib/format";
import { useFormatters } from "@/hooks/use-formatters";
import type { WeeklyGoal, WeeklyGoalSummary } from "@/types";

interface GoalsHistoryProps {
  history: { weekStart: string; goals: WeeklyGoal[] }[] | null;
  summary: WeeklyGoalSummary | null;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function SummaryStats({ summary }: { summary: WeeklyGoalSummary }) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const successRate = summary.totalCreated > 0 ? Math.round((summary.totalMet / summary.totalCreated) * 100) : 0;
  const stats = [
    { label: t("goals.totalGoals"), value: summary.totalCreated },
    { label: t("dashboard.goalsMet"), value: summary.totalMet, className: "text-success" },
    { label: t("goals.successRate"), value: `${successRate}%` },
    { label: t("goals.avgHours"), value: `${fmt.hours(summary.avgHoursPerWeek)}`, suffix: t("goals.perWeekSuffix") },
  ];
  return (
    <dl className="grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border @[22rem]:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="bg-card px-2.5 py-2 @[22rem]:px-3">
          <dt className="truncate text-[11px] text-muted-foreground" title={s.label}>{s.label}</dt>
          <dd className={cn("mt-0.5 text-base font-semibold tabular-nums", s.className)}>
            {s.value}
            {s.suffix && <span className="text-xs font-normal text-muted-foreground">{s.suffix}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function weekLabel(weekStart: string, fmt: ReturnType<typeof useFormatters>): string {
  const start = parseLocalDate(weekStart);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 12);
  const f = fmt.dayMonthShort;
  return `${f(start)} – ${f(end)}`;
}

function WeekBlock({ weekStart, goals }: { weekStart: string; goals: WeeklyGoal[] }) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const met = goals.filter((g) => g.currentHours >= g.targetHours).length;
  const allMet = met === goals.length && goals.length > 0;

  return (
    <section className="space-y-2.5">
      <header className="flex items-center justify-between gap-2">
        <h4 className="text-[13px] font-medium">{weekLabel(weekStart, fmt)}</h4>
        <span className={cn("text-[11px] tabular-nums", allMet ? "font-medium text-success" : "text-muted-foreground")}>
          {t("goals.weekMet", { met, total: goals.length })}
        </span>
      </header>
      <ul className="space-y-2">
        {goals.map((goal) => {
          const pct = goal.targetHours > 0 ? Math.min(100, Math.round((goal.currentHours / goal.targetHours) * 100)) : 0;
          const done = goal.currentHours >= goal.targetHours;
          const isWork = goal.type === "WORK";
          return (
            <li key={goal.id} className="flex items-center gap-3">
              {done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-label={t("goals.goalMet")} />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-muted-foreground/50" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", isWork ? "bg-work" : "bg-study")} />
                    <span className="truncate text-xs font-medium">{goal.label}</span>
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                    {fmt.hours(goal.currentHours)} / {goal.targetHours}h
                  </span>
                </div>
                <Progress
                  value={pct}
                  className="h-1.5"
                  indicatorClassName={done ? "bg-success" : isWork ? "bg-work" : "bg-study"}
                  aria-label={goal.label}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function GoalsHistory({ history, summary, isLoading, error, onRetry }: GoalsHistoryProps) {
  const { t } = useTranslation();
  // Skip the current week — it lives in the "This week" card.
  const pastWeeks = history?.slice(1) ?? [];

  return (
    <Card className="flex h-full min-h-0 flex-col">
      <CardHeader>
        <CardTitle>
          <History className="text-muted-foreground" />
          {t("goals.history")}
        </CardTitle>
      </CardHeader>

      {error ? (
        <CardContent className="flex flex-1 items-center justify-center">
          <ErrorState message={error} onRetry={onRetry} />
        </CardContent>
      ) : (
      <CardContent className="@container flex min-h-0 flex-1 flex-col gap-3 xl:gap-4">
        {isLoading || !summary ? <div className="shimmer h-[58px] w-full shrink-0 rounded-lg" /> : <SummaryStats summary={summary} />}

        {/* Only the week list scrolls; the summary above stays put. */}
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto">
          {isLoading || !history ? (
            Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="space-y-2.5">
                <div className="shimmer h-4 w-36 rounded" />
                <div className="shimmer h-6 w-full rounded" />
                <div className="shimmer h-6 w-full rounded" />
              </div>
            ))
          ) : pastWeeks.length === 0 ? (
            <EmptyState icon={History} title={t("goals.noHistory")} description={t("goals.noHistoryDesc")} size="sm" />
          ) : (
            pastWeeks.map(({ weekStart, goals }) => <WeekBlock key={weekStart} weekStart={weekStart} goals={goals} />)
          )}
        </div>
      </CardContent>
      )}
    </Card>
  );
}
