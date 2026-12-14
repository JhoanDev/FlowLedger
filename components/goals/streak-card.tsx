"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Flame, Trophy } from "lucide-react";
import type { StreakInfo } from "@/types";
import { useTranslation } from "react-i18next";

interface StreakCardProps {
  data: StreakInfo | null;
  isLoading: boolean;
}

export function StreakCard({ data, isLoading }: StreakCardProps) {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Flame className="text-primary" />
          {t("goals.streak")}
        </CardTitle>
      </CardHeader>

      <CardContent>
        {isLoading || !data ? (
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
            <Skeleton className="h-20 flex-1 rounded-lg" />
            <Skeleton className="h-20 flex-1 rounded-lg" />
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
            {/* Current Streak */}
            <div className="flex-1 p-4 rounded-lg bg-muted/50 text-center space-y-1">
              <Flame className="h-6 w-6 text-work mx-auto" />
              <div className="text-3xl font-bold tabular-nums">{data.currentStreak}</div>
              <div className="text-xs text-muted-foreground">{t("goals.currentStreak")} ({t("dashboard.days")})</div>
            </div>

            {/* Best Streak */}
            <div className="flex-1 p-4 rounded-lg bg-muted/50 text-center space-y-1">
              <Trophy className="h-6 w-6 text-primary mx-auto" />
              <div className="text-3xl font-bold tabular-nums">{data.bestStreak}</div>
              <div className="text-xs text-muted-foreground">{t("goals.bestStreak")} ({t("dashboard.days")})</div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
