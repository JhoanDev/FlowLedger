import type {
  DashboardStats,
  ActivityEntry,
  HeatmapDay,
  DistributionChart,
  StudyTagRankingItem,
} from "@/types";
import {
  getMockStats,
  getMockActivities,
  getMockActivitiesByDate,
  getMockActivitiesByProject,
  getMockActivitiesByTag,
  getMockHeatmap,
  getMockWorkDistribution,
  getMockStudyTagRanking,
  getMockTopRatedWork,
  getMockTopRatedStudy,
  type TopRatedItem,
} from "@/mocks/dashboard";
import { invokeTauri, isTauri } from "@/services/tauri";

const SIMULATED_DELAY = 300;

export async function getStats(): Promise<DashboardStats> {
  if (isTauri()) return invokeTauri<DashboardStats>("get_dashboard_stats");
  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return getMockStats();
}

export async function getRecentActivities(): Promise<ActivityEntry[]> {
  if (isTauri()) return invokeTauri<ActivityEntry[]>("get_recent_activities");
  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return getMockActivities();
}

export async function getActivitiesByDate(date: string): Promise<ActivityEntry[]> {
  if (isTauri()) return invokeTauri<ActivityEntry[]>("get_activities_by_date", { date });
  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return getMockActivitiesByDate(date);
}

export async function getActivitiesByProject(projectId: number): Promise<ActivityEntry[]> {
  if (isTauri()) return invokeTauri<ActivityEntry[]>("get_activities_by_project", { projectId });
  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return getMockActivitiesByProject(projectId);
}

export async function getActivitiesByTag(tagId: number): Promise<ActivityEntry[]> {
  if (isTauri()) return invokeTauri<ActivityEntry[]>("get_activities_by_tag", { tagId });
  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return getMockActivitiesByTag(tagId);
}

export async function getHeatmap(): Promise<HeatmapDay[]> {
  if (isTauri()) return invokeTauri<HeatmapDay[]>("get_heatmap");
  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return getMockHeatmap();
}

export async function getWorkDistribution(): Promise<DistributionChart> {
  if (isTauri()) return invokeTauri<DistributionChart>("get_work_distribution");
  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return getMockWorkDistribution();
}

export async function getStudyTagRanking(): Promise<StudyTagRankingItem[]> {
  if (isTauri()) return invokeTauri<StudyTagRankingItem[]>("get_study_tag_ranking");
  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return getMockStudyTagRanking();
}

export async function getTopRatedWork(): Promise<TopRatedItem[]> {
  if (isTauri()) return invokeTauri<TopRatedItem[]>("get_top_rated_work");
  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return getMockTopRatedWork();
}

export async function getTopRatedStudy(): Promise<TopRatedItem[]> {
  if (isTauri()) return invokeTauri<TopRatedItem[]>("get_top_rated_study");
  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return getMockTopRatedStudy();
}
