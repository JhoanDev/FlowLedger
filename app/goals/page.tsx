"use client";

import * as React from "react";
import { motion } from "motion/react";
import { AppLayout } from "@/components/layout/app-layout";
import { fadeUp, stagger } from "@/lib/motion";
import { CurrentWeekGoals } from "@/components/goals/current-week-goals";
import { GoalsHistory } from "@/components/goals/goals-history";
import { StreakCard } from "@/components/goals/streak-card";
import { ConsistencyGrid } from "@/components/goals/consistency-grid";

import { useGoals } from "@/hooks/useGoals";
import { useStats } from "@/hooks/useStats";
import { useAsync } from "@/hooks/use-async";

import { getProjects } from "@/services/projects";
import { getTags } from "@/services/tags";
import type { WeeklyGoalInput } from "@/types";
import { useIntent, type GoalPreset } from "@/lib/navigation-intent";
import { useTranslation } from "react-i18next";
import { useToast } from "@/providers/toast-provider";


export default function GoalsPage() {
  const { 
    goals, 
    history, 
    summary, 
    isLoading: isLoadingGoals, 
    addGoal, 
    editGoal,
    removeGoal,
    copyPreviousWeek,
    error: goalsError,
    historyError,
    refreshGoals,
    refreshHistory,
  } = useGoals();
  const { t } = useTranslation();
  const toast = useToast();
  
  const { 
    streakInfo, 
    consistencyDays, 
    isLoading: isLoadingStats,
    error: statsError,
    refreshStats,
  } = useStats();

  // "Create goal for project/tag X" from Projects & Tags.
  const [addPreset, setAddPreset] = React.useState<GoalPreset | null>(null);
  const [addPresetKey, setAddPresetKey] = React.useState(0);
  useIntent("/goals", (intent) => {
    setAddPreset(intent.addGoal);
    setAddPresetKey((k) => k + 1);
  });

  const projectsQuery = useAsync(getProjects);
  const tagsQuery = useAsync(getTags);

  const handleAddGoal = async (input: WeeklyGoalInput) => {
    try {
      await addGoal(input);
      toast.success(t("toast.goalCreated"));
    } catch (err) {
      console.error(err);
      toast.error(t("toast.goalFailed"), t("toast.tryAgain"));
      throw err;
    }
  };

  const handleEditGoal = async (id: number, data: { targetHours?: number }) => {
    try {
      await editGoal(id, data);
    } catch (err) {
      console.error(err);
      toast.error(t("toast.goalFailed"), t("toast.tryAgain"));
    }
  };

  const handleCopyPreviousWeek = async () => {
    try {
      const copied = await copyPreviousWeek();
      if (copied > 0) toast.success(t("toast.goalsCopied", { count: copied }));
      else toast.info(t("toast.goalsNothingToCopy"));
    } catch (err) {
      console.error(err);
      toast.error(t("toast.goalFailed"), err instanceof Error ? err.message : t("toast.tryAgain"));
    }
  };

  const handleRemoveGoal = async (id: number) => {
    try {
      await removeGoal(id);
      toast.success(t("toast.goalDeleted"));
    } catch (err) {
      console.error(err);
      toast.error(t("toast.goalFailed"), t("toast.tryAgain"));
      throw err;
    }
  };

  return (
    <AppLayout title={t("goals.title")} fit>
      {/* Desktop: no page scroll. The summary row keeps its height; the goals/history row takes the rest and its lists scroll inside their card. */}
      <motion.div
        variants={stagger(0.05)}
        initial="hidden"
        animate="show"
        className="grid grid-cols-[minmax(0,1fr)] gap-4 desktop:min-h-0 desktop:grid-rows-[auto_minmax(0,1fr)] xl:gap-6"
      >
        {/* Row 1 — Streak + Consistency */}
        <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-[2fr_3fr] xl:gap-6">
          <motion.div variants={fadeUp} className="min-w-0">
            <StreakCard data={streakInfo} isLoading={isLoadingStats} error={statsError} onRetry={refreshStats} />
          </motion.div>
          <motion.div variants={fadeUp} className="min-w-0">
            <ConsistencyGrid data={consistencyDays} isLoading={isLoadingStats} error={statsError} onRetry={refreshStats} />
          </motion.div>
        </div>

        {/* Row 2 — This week + History */}
        <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-2 desktop:min-h-0 desktop:grid-cols-2 desktop:grid-rows-[minmax(0,1fr)] xl:gap-6">
          <motion.div variants={fadeUp} className="min-h-0 min-w-0">
            <CurrentWeekGoals
              goals={goals}
              projects={projectsQuery.data ?? []}
              tags={tagsQuery.data ?? []}
              isLoading={isLoadingGoals}
              error={goalsError}
              onRetry={refreshGoals}
              addPreset={addPreset}
              addPresetKey={addPresetKey}
              optionsError={projectsQuery.error ?? tagsQuery.error}
              onRetryOptions={() => {
                if (projectsQuery.error) projectsQuery.refetch();
                if (tagsQuery.error) tagsQuery.refetch();
              }}
              onAdd={handleAddGoal}
              onEdit={handleEditGoal}
              onRemove={handleRemoveGoal}
              onCopyPrevious={handleCopyPreviousWeek}
            />
          </motion.div>
          <motion.div variants={fadeUp} className="min-h-0 min-w-0">
            <GoalsHistory history={history} summary={summary} isLoading={isLoadingGoals} error={historyError} onRetry={refreshHistory} />
          </motion.div>
        </div>
      </motion.div>
    </AppLayout>
  );
}
