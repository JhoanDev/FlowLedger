"use client";

import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarCheck } from "lucide-react";
import type { ConsistencyDay } from "@/types";
import { useSettings } from "@/providers/settings-provider";
import { useTranslation } from "react-i18next";

interface ConsistencyGridProps {
  data: ConsistencyDay[] | null;
  isLoading: boolean;
}

function DayCell({ day, locale }: { day: ConsistencyDay, locale: string }) {
  const date = new Date(day.date);
  const dayNum = date.getDate();
  const dayName = date.toLocaleDateString(locale, { weekday: "short" }).slice(0, 2);
  const todayStr = new Date().toISOString().split("T")[0];
  const isToday = day.date === todayStr;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-md p-1.5 transition-colors duration-200",
        day.hasActivity
          ? "bg-success/15 text-success"
          : "bg-muted/50 text-muted-foreground",
        isToday && "ring-1 ring-primary/50"
      )}
      title={`${day.date}${day.hasActivity ? " — active" : " — no activity"}`}
    >
      <span className="text-[10px] leading-none">{dayName}</span>
      <span className="text-sm font-medium tabular-nums leading-tight">{dayNum}</span>
    </div>
  );
}

export function ConsistencyGrid({ data, isLoading }: ConsistencyGridProps) {
  const { settings } = useSettings();
  const { t } = useTranslation();
  const locale = settings?.dateFormat === "BR" ? "pt-BR" : "en-US";

  const activeDays = data?.filter((d) => d.hasActivity).length ?? 0;
  const totalDays = data?.length ?? 30;
  const rate = totalDays > 0 ? Math.round((activeDays / totalDays) * 100) : 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>
            <CalendarCheck className="text-primary" />
            {t("goals.consistency")}
          </CardTitle>
          {data && (
            <span className="text-[10px] xl:text-xs text-muted-foreground">
              {activeDays}/{totalDays} {t("dashboard.days")} ({rate}%)
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent>
        {isLoading || !data ? (
          <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
            {Array.from({ length: 30 }).map((_, i) => (
              <Skeleton key={i} className="h-8 sm:h-11 rounded-md" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
            {data.map((day) => (
              <DayCell key={day.date} day={day} locale={locale} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
