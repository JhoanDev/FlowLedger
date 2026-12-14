"use client";

import * as React from "react";
import { AppLayout } from "@/components/layout/app-layout";
import { CurrentWeekGoals } from "@/components/goals/current-week-goals";
import { GoalsHistory } from "@/components/goals/goals-history";
import { StreakCard } from "@/components/goals/streak-card";
import { ConsistencyGrid } from "@/components/goals/consistency-grid";

import { useGoals } from "@/hooks/useGoals";
import { useStats } from "@/hooks/useStats";
import { useAsync } from "@/hooks/use-async";

import { getProjects } from "@/services/projects";
import { getTags } from "@/services/tags";
import type { SessionType, WeeklyGoalInput } from "@/types";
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
    removeGoal 
  } = useGoals();
  const { t } = useTranslation();
  const toast = useToast();
  
  const { 
    streakInfo, 
    consistencyDays, 
    isLoading: isLoadingStats 
  } = useStats();

  const projectsQuery = useAsync(getProjects);
  const tagsQuery = useAsync(getTags);

  const handleAddGoal = async (input: WeeklyGoalInput) => {
    try {
      await addGoal(input);
      toast.success(t("toast.goalCreated"));
    } catch (err) {
      console.error(err);
      toast.error(t("toast.goalFailed"), t("toast.tryAgain"));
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

  const handleRemoveGoal = async (id: number) => {
    try {
      await removeGoal(id);
      toast.success(t("toast.goalDeleted"));
    } catch (err) {
      console.error(err);
      toast.error(t("toast.goalFailed"), t("toast.tryAgain"));
    }
  };

  return (
    <AppLayout title={t("goals.title")}>
      <div className="flex flex-col gap-4 lg:gap-6 h-auto lg:h-full lg:overflow-hidden w-full max-w-full">
        {/* Row 1 — Streak + Consistency */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6 shrink-0">
          <StreakCard data={streakInfo} isLoading={isLoadingStats} />
          <ConsistencyGrid data={consistencyDays} isLoading={isLoadingStats} />
        </div>

        {/* Row 2 — Current Week Goals + History */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6 h-auto lg:h-full lg:flex-1 min-h-0">
          <CurrentWeekGoals
            goals={goals}
            projects={projectsQuery.data ?? []}
            tags={tagsQuery.data ?? []}
            isLoading={isLoadingGoals}
            onAdd={handleAddGoal}
            onEdit={handleEditGoal}
            onRemove={handleRemoveGoal}
          />
          <GoalsHistory
            history={history}
            summary={summary}
            isLoading={isLoadingGoals}
          />
        </div>
      </div>
    </AppLayout>
  );
}
