"use client";

import type { CSSProperties } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { cn } from "@/lib/utils";
import { formatDate, formatDuration, parseLocalDate, toLocalISODate } from "@/lib/format";
import { useFormatters } from "@/hooks/use-formatters";
import { useNow } from "@/hooks/use-now";
import type { CalendarDay } from "@/services/logbookService";

interface LogbookCalendarProps {
  currentMonth: Date;
  days: CalendarDay[];
  isLoading: boolean;
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onGoToToday: () => void;
  error?: string | null;
  onRetry?: () => void;
}

/**
 * Desktop: the day grid fills the card height (rows share it; `--rows` is the number of
 * week rows of the month) instead of keeping square cells, so it fits at any window size.
 */
const FILL_ROWS = "desktop:h-full desktop:grid-rows-[repeat(var(--rows),minmax(0,1fr))]";

/** Tint by share of the month's busiest day (4 steps). */
function tone(pct: number) {
  if (pct <= 0) return "";
  if (pct < 25) return "bg-primary/10";
  if (pct < 50) return "bg-primary/[0.17]";
  if (pct < 75) return "bg-primary/25";
  return "bg-primary/35";
}

export function LogbookCalendar({
  currentMonth,
  days,
  isLoading,
  selectedDate,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onGoToToday,
  error,
  onRetry,
}: LogbookCalendarProps) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const now = useNow();
  const todayIso = now ? toLocalISODate(new Date(now)) : "";

  // currentMonth is the first day of the month at UTC midnight.
  const monthLabel = formatDate(new Date(currentMonth.getUTCFullYear(), currentMonth.getUTCMonth(), 1, 12), fmt.locale, {
    month: "long",
    year: "numeric",
  });
  const title = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);
  const startPad = currentMonth.getUTCDay();

  const weekdays = Array.from({ length: 7 }, (_, i) =>
    formatDate(new Date(2021, 0, 3 + i, 12), fmt.locale, { weekday: "short" }).replace(".", "")
  );

  const maxSeconds = Math.max(...days.map((d) => d.totalSeconds || 0), 1);
  const monthSeconds = days.reduce((sum, d) => sum + (d.totalSeconds || 0), 0);

  return (
    <Card className="flex h-full min-h-0 w-full flex-col desktop:overflow-hidden">
      <CardHeader className="flex-row items-center justify-between gap-3 pb-3 xl:pb-3">
        <div className="min-w-0">
          <CardTitle>
            <CalendarDays className="text-primary" />
            <span className="truncate" aria-live="polite">{title}</span>
          </CardTitle>
          {!isLoading && !error && (
            <p className="mt-1 pl-6 text-xs tabular-nums text-muted-foreground">
              {t("logbook.monthTotal", { hours: fmt.hours(monthSeconds / 3600) })}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={onPrevMonth} aria-label={t("common.previousMonth")}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" className="h-8" onClick={onGoToToday}>
            {t("common.today")}
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={onNextMonth} aria-label={t("common.nextMonth")}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="@container flex min-h-0 flex-1 flex-col pt-0 xl:pt-0">
        <div className="mb-1.5 grid shrink-0 grid-cols-7 gap-1.5" aria-hidden>
          {weekdays.map((d) => (
            <div key={d} className="py-1 text-center text-[11px] font-medium capitalize text-muted-foreground">
              <span className="sm:hidden">{d.slice(0, 1)}</span>
              <span className="hidden sm:inline">{d.slice(0, 3)}</span>
            </div>
          ))}
        </div>

        <div className="min-h-0 flex-1 desktop:overflow-y-auto">
          {error ? (
            <ErrorState message={error} onRetry={onRetry} />
          ) : isLoading ? (
            <div className={cn("grid grid-cols-7 gap-1.5", FILL_ROWS)} style={{ "--rows": 5 } as CSSProperties}>
              {Array.from({ length: 35 }).map((_, i) => (
                <div key={i} className="shimmer aspect-square rounded-lg desktop:aspect-auto" />
              ))}
            </div>
          ) : (
            <div className={cn("grid grid-cols-7 gap-1.5", FILL_ROWS)} style={{ "--rows": Math.ceil((startPad + days.length) / 7) } as CSSProperties}>
              {Array.from({ length: startPad }).map((_, i) => (
                <div key={`pad-${i}`} aria-hidden className="aspect-square desktop:aspect-auto" />
              ))}

              {days.map((day) => {
                const dayNum = parseInt(day.date.split("-")[2], 10);
                const selected = day.date === selectedDate;
                const isToday = day.date === todayIso;
                const pct = day.hasActivity ? Math.round(((day.totalSeconds || 0) / maxSeconds) * 100) : 0;
                const dateLabel = fmt.dayMonth(parseLocalDate(day.date), { long: true });

                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => onSelectDate(day.date)}
                    aria-pressed={selected}
                    aria-current={isToday ? "date" : undefined}
                    aria-label={day.hasActivity ? t("logbook.dayCell", { date: dateLabel, duration: formatDuration(day.totalSeconds) }) : dateLabel}
                    className={cn(
                      "group relative flex aspect-square flex-col justify-between overflow-hidden rounded-lg border p-1.5 text-left transition-[border-color,background-color,box-shadow] duration-150 desktop:aspect-auto desktop:min-h-0 xl:p-2",
                      "outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      tone(pct),
                      selected
                        ? "border-primary ring-2 ring-primary/25"
                        : day.hasActivity
                          ? "border-primary/20 hover:border-primary/50"
                          : "border-border/60 hover:border-muted-foreground/30 hover:bg-accent/40"
                    )}
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          "flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-xs font-semibold tabular-nums xl:text-sm",
                          isToday ? "bg-foreground text-background" : day.hasActivity ? "text-foreground" : "text-muted-foreground",
                          selected && !isToday && "text-primary"
                        )}
                      >
                        {dayNum}
                      </span>
                    </span>

                    {day.hasActivity && (
                      <span className="space-y-1">
                        <span className="hidden truncate text-[10px] font-medium tabular-nums text-muted-foreground group-hover:text-foreground xl:block">
                          {fmt.hours((day.totalSeconds || 0) / 3600)}
                        </span>
                        <span className="block h-1 w-full overflow-hidden rounded-full bg-primary/15">
                          <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(pct, 6)}%` }} />
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
