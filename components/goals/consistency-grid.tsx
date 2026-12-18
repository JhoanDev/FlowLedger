"use client";

import { CalendarCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tooltip } from "@/components/ui/tooltip";
import { ErrorState } from "@/components/ui/error-state";
import { cn } from "@/lib/utils";
import { formatDate, parseLocalDate, toLocalISODate } from "@/lib/format";
import { useFormatters } from "@/hooks/use-formatters";
import { useNow } from "@/hooks/use-now";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import type { ConsistencyDay } from "@/types";

/** Short windows (≤ 736px high, e.g. the app's 960×600 minimum): thinner cells, so the page still fits without scrolling. */
const CELL_COMPACT = "[@media(max-height:46rem)]:h-8";

interface ConsistencyGridProps {
  data: ConsistencyDay[] | null;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function ConsistencyGrid({ data, isLoading, error, onRetry }: ConsistencyGridProps) {
  const { t } = useTranslation();
  const navigate = useAppNavigate();
  const fmt = useFormatters();
  const { locale } = fmt;
  const now = useNow();
  const todayIso = now ? toLocalISODate(new Date(now)) : "";

  const activeDays = data?.filter((d) => d.hasActivity).length ?? 0;
  const totalDays = data?.length ?? 30;
  const rate = totalDays > 0 ? Math.round((activeDays / totalDays) * 100) : 0;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>
          <CalendarCheck className="text-success" />
          {t("goals.consistency")}
        </CardTitle>
        <span className="text-xs text-muted-foreground">{t("goals.last30")}</span>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3">
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : isLoading || !data ? (
          <div className="grid grid-cols-10 gap-1.5">
            {Array.from({ length: 30 }).map((_, i) => (
              <div key={i} className={cn("shimmer h-10 rounded-md", CELL_COMPACT)} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-10 gap-1.5" role="list">
            {data.map((day) => {
              // Parse as a local date: `new Date("YYYY-MM-DD")` is UTC and shows the previous day west of GMT.
              const date = parseLocalDate(day.date);
              const label = fmt.dayMonth(date);
              const isToday = day.date === todayIso;
              const description = t(day.hasActivity ? "goals.activeDay" : "goals.inactiveDay", { date: label });
              return (
                <div key={day.date} role="listitem" className="min-w-0">
                  <Tooltip side="top" content={`${description} · ${t("dashboard.openInLogbook")}`}>
                    <button
                      type="button"
                      onClick={() => navigate({ to: "/logbook", date: day.date })}
                      aria-label={`${description} · ${t("dashboard.openInLogbook")}`}
                      className={cn(
                        "flex h-10 w-full flex-col items-center justify-center rounded-md text-center outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
                        CELL_COMPACT,
                        day.hasActivity
                          ? "bg-success-muted text-success-muted-foreground hover:bg-success-muted/80"
                          : "bg-muted/60 text-muted-foreground hover:bg-muted",
                        isToday && "ring-1 ring-foreground/40 ring-offset-1 ring-offset-card"
                      )}
                    >
                      <span className="text-[9px] leading-none opacity-80">
                        {formatDate(date, locale, { weekday: "short" }).replace(".", "").slice(0, 3)}
                      </span>
                      <span className="text-[13px] font-medium leading-4 tabular-nums">{date.getDate()}</span>
                    </button>
                  </Tooltip>
                </div>
              );
            })}
          </div>
        )}

        {!error && (
          <div className="mt-auto flex items-center gap-3">
            <Progress value={rate} className="h-1.5 flex-1" indicatorClassName="bg-success" aria-label={t("goals.consistency")} />
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {t("goals.activeDaysValue", { active: activeDays, total: totalDays })} · <span className="font-medium text-foreground">{rate}%</span>
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
