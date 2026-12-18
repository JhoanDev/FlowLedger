import type { DurationBucketKey, PeriodStats, RankedItem, TimeGranularity, TimePoint } from "@/types";
import { invokeTauri, isTauri } from "@/services/tauri";
import { mockSessions, mockSessionTags } from "@/mocks/sessions";
import { mockProjects } from "@/mocks/projects";
import { mockTags } from "@/mocks/tags";
import { toLocalISODate } from "@/lib/format";

const SIMULATED_DELAY = 300;
const DAY_MS = 86_400_000;

/** Same rule as the Rust command: up to a month by day, up to a quarter by week, beyond by month. */
function granularityFor(spanDays: number): TimeGranularity {
  if (spanDays <= 31) return "day";
  if (spanDays <= 120) return "week";
  return "month";
}

/** First day of the bucket that contains `d` (local, noon). */
function bucketStart(d: Date, granularity: TimeGranularity): Date {
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  if (granularity === "week") day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  if (granularity === "month") day.setDate(1);
  return day;
}

function nextBucket(d: Date, granularity: TimeGranularity): Date {
  if (granularity === "month") return new Date(d.getFullYear(), d.getMonth() + 1, 1, 12);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (granularity === "week" ? 7 : 1), 12);
}

function bucketOf(seconds: number): DurationBucketKey {
  if (seconds < 900) return "lt15";
  if (seconds < 1800) return "15to30";
  if (seconds < 3600) return "30to60";
  if (seconds < 7200) return "60to120";
  return "gt120";
}

/** Browser preview only: mirrors the `get_period_stats` command over the mock sessions. */
function mockPeriodStats(days: number | null): PeriodStats {
  const now = new Date();
  const cutoff = days === null ? null : new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1);
  const sessions = mockSessions.filter(
    (s) => s.status === "COMPLETED" && (cutoff === null || new Date(s.startedAt) >= cutoff)
  );

  const sum = (type: string) => sessions.filter((s) => s.type === type).reduce((a, s) => a + s.durationSeconds, 0);
  const rated = sessions.filter((s) => s.rating !== null);

  // All time: the granularity follows the span of the history.
  const firstStart = sessions.reduce<Date | null>((min, s) => {
    const d = new Date(s.startedAt);
    return min === null || d < min ? d : min;
  }, null);
  const spanDays = days ?? (firstStart ? Math.floor((now.getTime() - firstStart.getTime()) / DAY_MS) + 1 : 1);
  const granularity = granularityFor(spanDays);

  const byBucket = new Map<string, TimePoint & { ratings: number[] }>();
  const hourly = new Map<string, number>();
  const buckets = new Map<DurationBucketKey, number>();
  for (const s of sessions) {
    const started = new Date(s.startedAt);
    const key = toLocalISODate(bucketStart(started, granularity));
    const point = byBucket.get(key) ?? { start: key, workSeconds: 0, studySeconds: 0, sessionCount: 0, avgRating: null, ratings: [] };
    if (s.type === "WORK") point.workSeconds += s.durationSeconds;
    else point.studySeconds += s.durationSeconds;
    point.sessionCount++;
    if (s.rating !== null) point.ratings.push(s.rating);
    byBucket.set(key, point);

    const cell = `${(started.getDay() + 6) % 7}-${started.getHours()}`;
    hourly.set(cell, (hourly.get(cell) ?? 0) + s.durationSeconds);
    buckets.set(bucketOf(s.durationSeconds), (buckets.get(bucketOf(s.durationSeconds)) ?? 0) + 1);
  }

  // From the period start (or the first session, for all time) to the current bucket.
  const first = bucketStart(days === null ? (firstStart ?? now) : new Date(now.getTime() - (days - 1) * DAY_MS), granularity);
  const last = bucketStart(now, granularity);
  const series: TimePoint[] = [];
  for (let c = first; c <= last; c = nextBucket(c, granularity)) {
    const key = toLocalISODate(c);
    const p = byBucket.get(key);
    series.push({
      start: key,
      workSeconds: p?.workSeconds ?? 0,
      studySeconds: p?.studySeconds ?? 0,
      sessionCount: p?.sessionCount ?? 0,
      avgRating: p && p.ratings.length ? p.ratings.reduce((a, b) => a + b, 0) / p.ratings.length : null,
    });
  }

  const rank = (entries: Map<number, number>, source: { id: number; name: string; color: string }[]): RankedItem[] =>
    [...entries.entries()]
      .map(([id, seconds]) => {
        const e = source.find((x) => x.id === id);
        return e ? { id, name: e.name, color: e.color, seconds } : null;
      })
      .filter((x): x is RankedItem => x !== null)
      .sort((a, b) => b.seconds - a.seconds);

  const byProject = new Map<number, number>();
  const byTag = new Map<number, number>();
  for (const s of sessions) {
    if (s.type === "WORK" && s.projectId !== null) byProject.set(s.projectId, (byProject.get(s.projectId) ?? 0) + s.durationSeconds);
    if (s.type === "STUDY") {
      for (const st of mockSessionTags.filter((x) => x.sessionId === s.id)) {
        byTag.set(st.tagId, (byTag.get(st.tagId) ?? 0) + s.durationSeconds);
      }
    }
  }

  return {
    days,
    sessionCount: sessions.length,
    workSeconds: sum("WORK"),
    studySeconds: sum("STUDY"),
    avgDurationSeconds: sessions.length ? Math.round(sessions.reduce((a, s) => a + s.durationSeconds, 0) / sessions.length) : 0,
    avgRating: rated.length ? Math.round((rated.reduce((a, s) => a + (s.rating ?? 0), 0) / rated.length) * 10) / 10 : null,
    granularity,
    series,
    hourly: [...hourly.entries()].map(([k, seconds]) => {
      const [weekday, hour] = k.split("-").map(Number);
      return { weekday, hour, seconds };
    }),
    durationBuckets: (["lt15", "15to30", "30to60", "60to120", "gt120"] as const).map((key) => ({ key, count: buckets.get(key) ?? 0 })),
    workByProject: rank(byProject, mockProjects),
    studyByTag: rank(byTag, mockTags),
  };
}

/** Stats for the last `days` days (null = all time). */
export async function getPeriodStats(days: number | null): Promise<PeriodStats> {
  if (isTauri()) return invokeTauri<PeriodStats>("get_period_stats", { days });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  return mockPeriodStats(days);
}
