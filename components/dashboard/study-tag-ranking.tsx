"use client";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BookOpen } from "lucide-react";
import type { StudyTagRankingItem } from "@/types";
import { useTranslation } from "react-i18next";

interface StudyTagRankingProps {
  data: StudyTagRankingItem[] | null;
  isLoading: boolean;
}

export function StudyTagRanking({ data, isLoading }: StudyTagRankingProps) {
  const maxHours = data && data.length > 0 ? data[0].hours : 0;
  const { t } = useTranslation();

  return (
    <Card className="flex flex-col overflow-hidden h-full min-h-0 border-border bg-card">
      <CardHeader>
        <CardTitle>
          <BookOpen className="text-study" />
          {t("dashboard.studyFocus")}
        </CardTitle>
      </CardHeader>

      <CardContent className="flex-1 min-h-0 md:overflow-y-auto">
        {isLoading || !data ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-5 w-full rounded" />
              </div>
            ))}
          </div>
        ) : data.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground italic">
            {t("common.empty")}
          </div>
        ) : (
          <div className="space-y-3 xl:space-y-4">
            {data.map((item) => {
              const pct = maxHours > 0 ? (item.hours / maxHours) * 100 : 0;
              return (
                <div 
                  key={item.label} 
                  className="space-y-1 p-2 -mx-2 rounded-md hover:bg-accent/40 cursor-default transition-all"
                >
                  <div className="flex items-center justify-between text-[10px] xl:text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="h-2 w-2 xl:h-2.5 xl:w-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-medium text-foreground truncate">
                        {item.label}
                      </span>
                    </div>
                    <span className="tabular-nums font-medium text-foreground shrink-0 ml-2">
                      {Number(item.hours.toFixed(1))}h
                    </span>
                  </div>
                  <div className="h-4 xl:h-5 w-full rounded bg-accent/40 overflow-hidden">
                    <div
                      className="h-full rounded transition-all duration-500 ease-out"
                      style={{
                        width: `${Math.max(pct, 2)}%`,
                        backgroundColor: item.color,
                        opacity: 0.7,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
