"use client";

import * as React from "react";
import { motion } from "motion/react";
import { BookOpen, Briefcase, Flame, Minus, Target, TrendingDown, TrendingUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ErrorState } from "@/components/ui/error-state";
import { cn } from "@/lib/utils";
import { fadeUp } from "@/lib/motion";
import { useFormatters } from "@/hooks/use-formatters";
import { useAppNavigate } from "@/hooks/use-app-navigate";
import type { DashboardStats } from "@/types";

interface TileProps {
  label: string;
  icon: React.ElementType;
  iconClass: string;
  value: React.ReactNode;
  footer?: React.ReactNode;
  isLoading: boolean;
  /** Makes the tile a button that opens the related screen. */
  onOpen?: () => void;
  /** Tooltip/accessible hint for `onOpen` (e.g. "Open goals"). */
  openLabel?: string;
}

function Tile({ label, icon: Icon, iconClass, value, footer, isLoading, onOpen, openLabel }: TileProps) {
  const clickable = Boolean(onOpen) && !isLoading;
  return (
    <motion.div variants={fadeUp} className="min-w-0">
      <Card
        interactive={clickable}
        role={clickable ? "button" : undefined}
        tabIndex={clickable ? 0 : undefined}
        title={clickable ? openLabel : undefined}
        onClick={clickable ? onOpen : undefined}
        onKeyDown={
          clickable
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpen?.();
                }
              }
            : undefined
        }
        className="flex h-full flex-col gap-2 p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 text-xs font-medium leading-4 text-muted-foreground">{label}</span>
          <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-md", iconClass)} aria-hidden>
            <Icon className="h-3.5 w-3.5" />
          </span>
        </div>
        {isLoading ? (
          <div className="space-y-2 pt-0.5">
            <div className="shimmer h-7 w-20 rounded" />
            <div className="shimmer h-3 w-32 rounded" />
          </div>
        ) : (
          <>
            <div className="text-2xl font-semibold leading-8 tracking-tight tabular-nums text-foreground">{value}</div>
            {footer && <div className="min-h-4 text-xs text-muted-foreground">{footer}</div>}
          </>
        )}
      </Card>
    </motion.div>
  );
}

function Trend({ value }: { value: number }) {
  const { t } = useTranslation();
  const { locale } = useFormatters();
  if (value === 0) {
    return (
      <span className="inline-flex items-center gap-1">
        <Minus className="h-3 w-3" aria-hidden />
        {t("dashboard.trendFlat")}
      </span>
    );
  }
  const up = value > 0;
  const formatted = new Intl.NumberFormat(locale, { signDisplay: "exceptZero", maximumFractionDigits: 0 }).format(value);
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <Icon className={cn("h-3 w-3 shrink-0", up ? "text-success" : "text-destructive")} aria-hidden />
      <span className={cn("font-medium tabular-nums", up ? "text-success" : "text-destructive")}>{formatted}%</span>
      <span className="truncate">{t("dashboard.vsPrevious")}</span>
    </span>
  );
}

interface StatTilesProps {
  stats: DashboardStats | null;
  isLoading: boolean;
  /** Load failure: replaces the body with an error state. */
  error?: string | null;
  onRetry?: () => void;
}

export function StatTiles({ stats, isLoading, error, onRetry }: StatTilesProps) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const navigate = useAppNavigate();
  const router = useRouter();
  const loading = isLoading || !stats;

  const goalsPct = stats && stats.goalsTotal > 0 ? (stats.goalsMet / stats.goalsTotal) * 100 : 0;

  if (error) {
    return (
      <Card className="shrink-0">
        <ErrorState message={error} onRetry={onRetry} />
      </Card>
    );
  }

  return (
    <div className="grid shrink-0 grid-cols-2 gap-3 @3xl:grid-cols-4 xl:gap-4">
      <Tile
        label={`${t("dashboard.workHours")} · ${t("dashboard.last30Days")}`}
        icon={Briefcase}
        iconClass="bg-work-muted text-work-muted-foreground"
        isLoading={loading}
        value={stats ? fmt.hours(stats.workHours) : null}
        footer={stats && <Trend value={stats.workTrend} />}
        onOpen={() => navigate({ to: "/projects", tab: "PROJECTS" })}
        openLabel={t("dashboard.openProjects")}
      />
      <Tile
        label={`${t("dashboard.studyHours")} · ${t("dashboard.last30Days")}`}
        icon={BookOpen}
        iconClass="bg-study-muted text-study-muted-foreground"
        isLoading={loading}
        value={stats ? fmt.hours(stats.studyHours) : null}
        footer={stats && <Trend value={stats.studyTrend} />}
        onOpen={() => navigate({ to: "/projects", tab: "TAGS" })}
        openLabel={t("dashboard.openTags")}
      />
      <Tile
        label={t("dashboard.streak")}
        icon={Flame}
        iconClass="bg-warning/15 text-warning"
        isLoading={loading}
        value={stats ? t("dashboard.daysCount", { count: stats.currentStreak }) : null}
        footer={stats && t("dashboard.bestStreakValue", { count: stats.bestStreak })}
        onOpen={() => router.push("/goals")}
        openLabel={t("dashboard.openGoals")}
      />
      <Tile
        label={`${t("dashboard.goalsMet")} · ${t("dashboard.thisWeek")}`}
        icon={Target}
        iconClass="bg-primary-muted text-primary-muted-foreground"
        isLoading={loading}
        value={
          stats && stats.goalsTotal > 0
            ? t("dashboard.goalsMetValue", { met: stats.goalsMet, total: stats.goalsTotal })
            : <span className="text-base font-medium text-muted-foreground">{t("dashboard.noGoalsThisWeek")}</span>
        }
        footer={stats && stats.goalsTotal > 0 && <Progress value={goalsPct} className="mt-1.5 h-1.5" aria-label={t("dashboard.goalsMet")} />}
        onOpen={() => router.push("/goals")}
        openLabel={t("dashboard.openGoals")}
      />
    </div>
  );
}
