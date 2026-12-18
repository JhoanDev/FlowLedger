"use client";

import * as React from "react";
import { Briefcase, BookOpen, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Tooltip } from "@/components/ui/tooltip";
import { useAsync } from "@/hooks/use-async";
import { useFormatters } from "@/hooks/use-formatters";
import { getTodayStats } from "@/services/sessions";
import { useSessionsChanged } from "@/lib/sessions-events";

const REFRESH_MS = 60_000;

/** Hours done today (work / study) for the sidebar footer. */
export function TodaySummary({ collapsed }: { collapsed: boolean }) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const { data, refetch } = useAsync(getTodayStats);

  useSessionsChanged(refetch);
  React.useEffect(() => {
    const id = setInterval(refetch, REFRESH_MS);
    return () => clearInterval(id);
  }, [refetch]);

  // Failures are silent here: it's a glanceable extra, not a flow step.
  if (!data) return null;

  const total = fmt.duration(data.totalSeconds);
  const label = t("shell.today");

  if (collapsed) {
    return (
      <Tooltip content={`${label}: ${total}`}>
        <div
          role="status"
          aria-label={`${label}: ${total}`}
          className="flex h-9 w-full items-center px-[11px] text-muted-foreground"
        >
          <Sun className="h-[18px] w-[18px] shrink-0" aria-hidden />
        </div>
      </Tooltip>
    );
  }

  return (
    <div role="status" aria-label={`${label}: ${total}`} className="space-y-1.5 px-[11px] pb-2 pt-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
        <span className="text-sm font-semibold tabular-nums text-foreground">{total}</span>
      </div>
      <div className="flex items-center gap-3 text-[11px] tabular-nums text-muted-foreground">
        <span className="inline-flex items-center gap-1" title={t("session.work")}>
          <Briefcase className="h-3 w-3" aria-hidden />
          {fmt.duration(data.workSeconds)}
        </span>
        <span className="inline-flex items-center gap-1" title={t("session.study")}>
          <BookOpen className="h-3 w-3" aria-hidden />
          {fmt.duration(data.studySeconds)}
        </span>
      </div>
    </div>
  );
}
