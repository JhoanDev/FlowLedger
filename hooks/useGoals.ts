import { useState, useCallback, useEffect } from "react";
import { goalsService } from "@/services/goalsService";
import type { WeeklyGoal, WeeklyGoalInput, WeeklyGoalSummary } from "@/types";

export function useGoals(weekStart?: string) {
  const [goals, setGoals] = useState<WeeklyGoal[]>([]);
  const [history, setHistory] = useState<{ weekStart: string; goals: WeeklyGoal[] }[]>([]);
  const [summary, setSummary] = useState<WeeklyGoalSummary | null>(null);
  
  const [isLoading, setIsLoading] = useState(true);
  /** Load failures only (mutations rethrow and the caller shows a toast). */
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const fetchGoals = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const g = await goalsService.getWeeklyGoalsWithProgression(weekStart);
      setGoals(g);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  }, [weekStart]);

  const fetchHistoryAndSummary = useCallback(async () => {
    setHistoryError(null);
    try {
      const [h, s] = await Promise.all([
        goalsService.getGoalsHistory(),
        goalsService.getGoalsSummary()
      ]);
      setHistory(h);
      setSummary(s);
    } catch (err) {
      console.error("Failed to fetch history/summary", err);
      setHistoryError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    fetchGoals();
    fetchHistoryAndSummary();
  }, [fetchGoals, fetchHistoryAndSummary]);

  // Mutations don't toggle `isLoading`: the list stays visible (no skeleton
  // flash) and callers surface success/failure themselves.
  const addGoal = async (input: WeeklyGoalInput) => {
    const newGoal = await goalsService.createWeeklyGoal(input);
    setGoals((prev) => [...prev, newGoal]);
    await fetchHistoryAndSummary(); // Refresh summary and history
    return newGoal;
  };

  const editGoal = async (id: number, data: { targetHours?: number }) => {
    const updated = await goalsService.updateWeeklyGoal(id, data);
    setGoals((prev) => prev.map((g) => (g.id === id ? updated : g)));
    return updated;
  };

  /** Copies last week's goals; resolves to how many were copied. */
  const copyPreviousWeek = async () => {
    const copied = await goalsService.clonePreviousWeekGoals();
    if (copied > 0) {
      await Promise.all([fetchGoals(), fetchHistoryAndSummary()]);
    }
    return copied;
  };

  const removeGoal = async (id: number) => {
    await goalsService.deleteWeeklyGoal(id);
    setGoals((prev) => prev.filter((g) => g.id !== id));
    await fetchHistoryAndSummary(); // Refresh summary and history
  };

  return {
    goals,
    history,
    summary,
    isLoading,
    error,
    historyError,
    refreshHistory: fetchHistoryAndSummary,
    addGoal,
    editGoal,
    removeGoal,
    copyPreviousWeek,
    refreshGoals: fetchGoals,
  };
}
