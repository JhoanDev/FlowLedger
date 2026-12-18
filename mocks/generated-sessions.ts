import type { Session, SessionTag, TimerMode } from "@/types";

/**
 * Browser preview only. Extends the hand-written seed in `sessions.ts` with
 * generated sessions from the day after the seed ends until "now", so every
 * period filter (7d / 30d / 90d / 1y / all) has data whenever the preview is
 * opened.
 *
 * Deterministic: a seeded PRNG is consumed day by day from a fixed start, so
 * the same day always yields the same sessions (no reshuffle on reload; each
 * new day only appends).
 */

const MIN = 60;

/** Local weekday, Monday = 0 (same convention as the stats hour grid). */
const weekdayOf = (d: Date) => (d.getDay() + 6) % 7;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** mulberry32: tiny seeded PRNG, uniform in [0, 1). */
function createRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Weights ────────────────────────────────────────────────────

/** Projects 1–5 (the archived "Dotfiles" gets no new work). The focus shifts with the season. */
const PROJECT_WEIGHTS: number[][] = [
  [0.12, 0.25, 0.38, 0.1, 0.15], // spring: ZAPAPI
  [0.1, 0.2, 0.15, 0.35, 0.2], // summer: Portfolio + DevBlog
  [0.25, 0.4, 0.1, 0.1, 0.15], // autumn → now: FlowLedger
];
const PROJECT_IDS = [1, 2, 3, 4, 5];

/** Technology tags used while working on each project. */
const PROJECT_TAGS: Record<number, number[]> = {
  1: [2, 7],
  2: [1, 3, 9, 2],
  3: [4, 10, 7],
  4: [1, 3, 9],
  5: [3, 9],
};

/** Study tags (ids from mocks/tags.ts), weighted per season. */
const STUDY_TAG_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const STUDY_TAG_WEIGHTS: number[][] = [
  [0.02, 0.2, 0.02, 0.25, 0.05, 0.2, 0.1, 0.1, 0.03, 0.03],
  [0.05, 0.1, 0.02, 0.08, 0.22, 0.25, 0.05, 0.2, 0.05, 0],
  [0.05, 0.3, 0.05, 0.1, 0.0, 0.1, 0.1, 0.0, 0.15, 0.15],
];

const WORK_NOTES: Record<number, string[]> = {
  1: [
    "Added a --since filter to the export command.",
    "Wrote integration tests for the SQLite reader.",
    "Refactored argument parsing with clap derive.",
    "Fixed a panic on empty databases.",
    "Improved the error messages for invalid dates.",
  ],
  2: [
    "Polished the dashboard cards and spacing.",
    "Wired the stats screen to the new commands.",
    "Fixed timer drift when the window loses focus.",
    "Reworked the session form validation.",
    "Added keyboard shortcuts to the logbook.",
    "Tuned motion presets and reduced-motion handling.",
  ],
  3: [
    "Implemented rate limiting per API key.",
    "Added webhook retries with backoff.",
    "Profiled the hot path and cut allocations.",
    "Wrote OpenAPI docs for the new endpoints.",
    "Fixed a race in the queue consumer.",
  ],
  4: [
    "Rebuilt the projects grid with case studies.",
    "Optimised images and fonts for Lighthouse.",
    "Wrote the About page copy.",
    "Added dark mode and a contact form.",
  ],
  5: [
    "Drafted a post about local-first apps.",
    "Edited and published the SQLite WAL article.",
    "Set up RSS and the sitemap.",
    "Wrote code samples for the Tauri post.",
  ],
};

const STUDY_NOTES: Record<number, string> = {
  1: "Reviewed hooks patterns and effect pitfalls.",
  2: "Worked through ownership, traits and iterators.",
  3: "Studied static export and caching.",
  4: "Practised goroutines and channels.",
  5: "Solved problems with STL containers.",
  6: "Reviewed graph algorithms and dynamic programming.",
  7: "Practised shell scripting and systemd units.",
  8: "Solved a Codeforces round.",
  9: "Studied advanced generics and utility types.",
  10: "Built multi-stage images and compose files.",
};

/** Days with no activity at all (trips, holidays). */
const OFF_RANGES: [string, string][] = [
  ["2026-04-03", "2026-04-05"],
  ["2026-07-06", "2026-07-12"],
  ["2026-09-21", "2026-09-24"],
  ["2026-11-02", "2026-11-02"],
];

/** Chance of working on a given weekday (Mon → Sun). */
const ACTIVE_PROBABILITY = [0.93, 0.95, 0.94, 0.92, 0.86, 0.55, 0.32];

// ─── Generator ──────────────────────────────────────────────────

interface GenerateOptions {
  /** Last day (inclusive) already covered by the seed. */
  seedEndsOn: Date;
  firstId: number;
  now: Date;
}

export function generateRecentSessions({ seedEndsOn, firstId, now }: GenerateOptions): {
  sessions: Session[];
  tags: SessionTag[];
} {
  const rand = createRandom(20260318);
  const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  const pick = <T>(items: T[], weights?: number[]): T => {
    if (!weights) return items[Math.floor(rand() * items.length)];
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = rand() * total;
    for (let i = 0; i < items.length; i++) {
      roll -= weights[i];
      if (roll < 0) return items[i];
    }
    return items[items.length - 1];
  };
  /** Roughly bell-shaped noise in [-1, 1]. */
  const noise = () => (rand() + rand() + rand() - 1.5) / 1.5;

  const sessions: Session[] = [];
  const tags: SessionTag[] = [];
  let nextId = firstId;

  const first = addDays(seedEndsOn, 1);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let lightWeek = false;

  for (let day = first, dayIndex = 0; day <= today; day = addDays(day, 1), dayIndex++) {
    const weekday = weekdayOf(day);
    // Draw the per-week and per-day rolls in a fixed order so the sequence never depends on `now`.
    if (weekday === 0) lightWeek = rand() < 0.3;
    const activeRoll = rand();
    const countRoll = rand();
    const styleRoll = rand();
    const startJitter = rand();

    const iso = isoDay(day);
    const isOff = OFF_RANGES.some(([from, to]) => iso >= from && iso <= to);
    const activeProbability = ACTIVE_PROBABILITY[weekday] * (lightWeek ? 0.65 : 1);
    if (isOff || activeRoll > activeProbability) continue;

    const season = Math.min(2, Math.floor(dayIndex / 90));
    const progress = Math.min(1, dayIndex / 280);

    let count =
      weekday < 5
        ? countRoll < 0.15 ? 1 : countRoll < 0.55 ? 2 : countRoll < 0.9 ? 3 : 4
        : countRoll < 0.65 ? 1 : 2;
    if (lightWeek) count = Math.min(count, 2);

    // Where the day starts: most mornings, some afternoons, a few evenings.
    let cursor: number;
    if (weekday >= 5) cursor = 9 * 60 + Math.floor(startJitter * 180);
    else if (styleRoll < 0.65) cursor = 7 * 60 + 30 + Math.floor(startJitter * 150);
    else if (styleRoll < 0.92) cursor = 13 * 60 + Math.floor(startJitter * 120);
    else cursor = 19 * 60 + Math.floor(startJitter * 60);

    for (let n = 0; n < count; n++) {
      if (cursor > 20 * 60 + 30) break;

      const isStudy = rand() < (weekday >= 5 ? 0.45 : 0.32);
      const timerMode: TimerMode = rand() < (isStudy ? 0.45 : 0.15) ? "POMODORO" : "PROGRESSIVE";

      // Duration in seconds, spread over every histogram bucket.
      let minutes: number;
      if (timerMode === "POMODORO") {
        minutes = pick([25, 30, 45, 50]);
      } else {
        const bucket = pick(
          ["lt15", "15to30", "30to60", "60to120", "gt120"] as const,
          isStudy ? [0.03, 0.2, 0.37, 0.32, 0.08] : [0.05, 0.1, 0.25, 0.38, 0.22]
        );
        minutes =
          bucket === "lt15" ? between(6, 14)
          : bucket === "15to30" ? between(15, 29)
          : bucket === "30to60" ? between(30, 59)
          : bucket === "60to120" ? between(60, 119)
          : between(120, 215);
        if (minutes >= 30) minutes = Math.round(minutes / 5) * 5;
      }
      const pauseMinutes = timerMode === "PROGRESSIVE" && minutes >= 45 && rand() < 0.25 ? between(3, 18) : 0;

      // Never run past 22:30 local, so a session stays on its calendar day in any timezone.
      const room = 22 * 60 + 30 - cursor - pauseMinutes;
      if (room < 10) break;
      if (minutes > room) {
        if (timerMode === "POMODORO") break;
        minutes = Math.max(10, Math.floor(room / 5) * 5);
      }

      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, cursor);
      const end = new Date(start.getTime() + (minutes + pauseMinutes) * MIN * 1000);
      cursor += minutes + pauseMinutes + between(20, 170);
      // Today: only what has already finished.
      if (end > now) continue;

      const projectId = isStudy ? null : pick(PROJECT_IDS, PROJECT_WEIGHTS[season]);
      const sessionTagIds = new Set<number>();
      if (isStudy) {
        const primary = pick(STUDY_TAG_IDS, STUDY_TAG_WEIGHTS[season]);
        sessionTagIds.add(primary);
        if (rand() < 0.35) sessionTagIds.add(pick(STUDY_TAG_IDS, STUDY_TAG_WEIGHTS[season]));
      } else if (projectId !== null) {
        const pool = PROJECT_TAGS[projectId];
        sessionTagIds.add(pool[0]);
        if (rand() < 0.5) sessionTagIds.add(pick(pool));
      }

      // Ratings trend upwards over time; weekends and very short sessions rate lower / less often.
      const mean = 3.4 + 1.0 * progress - (weekday >= 5 ? 0.2 : 0);
      const rating =
        rand() < (minutes < 15 ? 0.5 : 0.1)
          ? null
          : Math.min(5, Math.max(1, Math.round(mean + noise() * 1.3)));

      let notes = "";
      if (rand() < 0.85) {
        notes = isStudy
          ? STUDY_NOTES[[...sessionTagIds][0]]
          : pick(WORK_NOTES[projectId as number]);
      }

      const id = nextId++;
      sessions.push({
        id,
        type: isStudy ? "STUDY" : "WORK",
        projectId,
        timerMode,
        status: "COMPLETED",
        plannedDurationSeconds: timerMode === "POMODORO" ? minutes * MIN : null,
        durationSeconds: minutes * MIN,
        pauseSeconds: pauseMinutes * MIN,
        startedAt: start.toISOString(),
        finishedAt: end.toISOString(),
        rating,
        notes,
        createdAt: start.toISOString(),
      });
      for (const tagId of sessionTagIds) tags.push({ sessionId: id, tagId });
    }
  }

  // Newest first, like the seed.
  return { sessions: sessions.reverse(), tags };
}
