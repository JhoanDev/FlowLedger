"use client";

import { Flame, Trophy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { cn } from "@/lib/utils";
import type { StreakInfo } from "@/types";

interface StreakCardProps {
  data: StreakInfo | null;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function StreakStat({
  icon: Icon,
  iconClass,
  label,
  value,
  isLoading,
}: {
  icon: React.ElementType;
  iconClass: string;
  label: string;
  value?: number;
  isLoading: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-border bg-muted/30 p-3 @xs:p-4">
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", iconClass)} aria-hidden>
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs text-muted-foreground">{label}</p>
        {isLoading || value === undefined ? (
          <div className="shimmer mt-1 h-7 w-20 rounded" />
        ) : (
          <p className="whitespace-nowrap text-xl font-semibold leading-8 tracking-tight tabular-nums">
            {t("dashboard.daysCount", { count: value })}
          </p>
        )}
      </div>
    </div>
  );
}

export function StreakCard({ data, isLoading, error, onRetry }: StreakCardProps) {
  const { t } = useTranslation();
  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle>
          <Flame className="text-warning" />
          {t("goals.streak")}
        </CardTitle>
      </CardHeader>
      {error ? (
        <CardContent className="flex flex-1 items-center justify-center">
          <ErrorState message={error} onRetry={onRetry} />
        </CardContent>
      ) : (
        <CardContent className="@container flex flex-1 flex-col">
          <div className="flex flex-1 gap-3">
            <StreakStat
              icon={Flame}
              iconClass="bg-warning/15 text-warning"
              label={t("goals.currentStreak")}
              value={data?.currentStreak}
              isLoading={isLoading || !data}
            />
            <StreakStat
              icon={Trophy}
              iconClass="bg-primary-muted text-primary-muted-foreground"
              label={t("goals.bestStreak")}
              value={data?.bestStreak}
              isLoading={isLoading || !data}
            />
          </div>
        </CardContent>
      )}
    </Card>
  );
}
