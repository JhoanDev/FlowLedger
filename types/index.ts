// ─── Core Domain Types ───────────────────────────────────────────
// Mirrors Rust/SQLite structs exactly. Keep in sync with backend.

export type SessionType = "WORK" | "STUDY";

export type TimerMode = "PROGRESSIVE" | "POMODORO";

export type PomodoroPhase = "WORK" | "SHORT_BREAK" | "LONG_BREAK";

export type SessionStatus = "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED";

// ─── Entity Types (map 1:1 to SQLite tables) ────────────────────

export interface Project {
  id: number;
  name: string;
  color: string; // hex e.g. "#8b5cf6"
  archived: boolean;
  createdAt: string; // ISO 8601
}

export interface Tag {
  id: number;
  name: string;
  color: string; // hex
  createdAt: string;
}

export interface Session {
  id: number;
  type: SessionType;
  projectId: number | null;
  timerMode: TimerMode;
  status: SessionStatus;
  plannedDurationSeconds: number | null; // for POMODORO mode (single work interval)
  durationSeconds: number;
  startedAt: string; // ISO 8601
  finishedAt: string | null;
  rating: number | null; // 1-5, set on review
  notes: string;
  createdAt: string;
  /** Seconds spent paused (not counted in durationSeconds). */
  pauseSeconds: number;
}

export interface SessionTag {
  sessionId: number;
  tagId: number;
}

export interface WeeklyGoal {
  id: number;
  type: SessionType;
  label: string; // derived from project.name or tag.name
  targetHours: number;
  projectId: number | null; // FK → projects (used when type = 'WORK')
  tagId: number | null; // FK → tags (used when type = 'STUDY')
  currentHours: number; // computed from sessions, not stored in DB
  weekStart: string; // ISO date (YYYY-MM-DD), always a Monday
  createdAt: string;
}

// ─── Derived / View Types (not stored directly) ─────────────────

export interface ActivityEntryTag {
  id: number;
  name: string;
  color: string; // hex from tag entity
}

export interface ActivityEntry {
  id: number;
  type: SessionType;
  projectId: number | null;
  projectName: string | null;
  projectColor: string | null; // hex from project entity
  tags: ActivityEntryTag[];
  durationSeconds: number;
  startedAt: string;
  rating: number | null;
  notes: string;
  timerMode: TimerMode;
  plannedDurationSeconds: number | null;
  pauseSeconds: number;
}

export interface DashboardStats {
  workHours: number;
  workTrend: number; // percentage vs previous period
  studyHours: number;
  studyTrend: number;
  currentStreak: number;
  bestStreak: number;
  goalsMet: number;
  goalsTotal: number;
}

/** Edits a saved session (`tagIds` replaces its tags). */
export interface UpdateSessionInput {
  type: SessionType;
  projectId: number | null;
  tagIds: number[];
  durationSeconds: number;
  startedAt: string; // ISO 8601
  rating: number | null;
  notes: string;
}

export interface SessionReviewData {
  rating: number;
  notes: string;
}

/** Closes a session that was persisted when its timer started. */
export interface CompleteSessionInput {
  durationSeconds: number;
  finishedAt: string;
  rating: number | null;
  notes: string;
  pauseSeconds: number;
}

/** Checkpoint status of a session that is still open. */
export type OpenSessionStatus = "ACTIVE" | "PAUSED";

export interface SessionStartConfig {
  type: SessionType;
  timerMode: TimerMode;
  plannedDurationSeconds: number | null;
  projectId: number | null;
  tagIds: number[];
  // Pomodoro-only fields (undefined when timerMode !== "POMODORO")
  shortBreakSeconds?: number;
  longBreakSeconds?: number;
  cyclesBeforeLongBreak?: number;
}

export interface TodayStats {
  sessionCount: number;
  totalSeconds: number;
  avgSeconds: number; // average per session
  workSeconds: number;
  studySeconds: number;
}

// ─── Dashboard Visualization Types ──────────────────────────────

export interface HeatmapDay {
  date: string; // ISO date (YYYY-MM-DD)
  totalSeconds: number;
  sessionCount: number;
  intensity: number; // 0-4 (computed from totalSeconds)
}

export interface DistributionSlice {
  /** Project (WORK) / tag (STUDY) id; null when there is nothing to open. */
  id: number | null;
  label: string;
  value: number; // hours
  color: string; // hex from project/tag color
  type: SessionType | "other";
}

export interface DistributionChart {
  title: string;
  total: number;
  slices: DistributionSlice[];
}

/** Top-rated project (work) or tag (study). Mirrors the Rust struct. */
export interface TopRatedItem {
  /** Project id (work ranking) or tag id (study ranking); -1 for "Other" (mock only). */
  id: number;
  name: string;
  color: string;
  averageRating: number;
  totalSessions: number;
}

export interface StudyTagRankingItem {
  id: number;
  label: string;
  hours: number; // full session time attributed to this tag (no splitting)
  color: string; // hex from tag color
}

// ─── Weekly Goals Management ────────────────────────────────────

export interface WeeklyGoalInput {
  type: SessionType;
  targetHours: number;
  projectId: number | null; // set when type = 'WORK'
  tagId: number | null; // set when type = 'STUDY'
}

export interface WeeklyGoalSummary {
  totalCreated: number;
  totalMet: number;
  avgHoursPerWeek: number;
}

// ─── Streaks & Consistency ──────────────────────────────────────

export interface StreakInfo {
  currentStreak: number;
  bestStreak: number;
}

export interface ConsistencyDay {
  date: string; // YYYY-MM-DD
  hasActivity: boolean;
}

// ─── Session with Relations (joined query result) ───────────────

export interface SessionWithRelations extends Session {
  project?: Project;
  tags: Tag[];
}

export type ThemeOption = "light" | "dark" | "system";
export type LanguageOption = "en" | "pt";
export type TimeFormatOption = "12h" | "24h";
export type DateFormatOption = "US" | "BR";

export interface AppSettings {
  theme: ThemeOption;
  language: LanguageOption;
  timeFormat: TimeFormatOption;
  dateFormat: DateFormatOption;
  strictModeDefault: boolean;
  notificationsEnabled: boolean;
}

// ─── Period stats (/stats) ──────────────────────────────────────

/** Size of one point of the evolution charts; shorter periods get finer buckets. */
export type TimeGranularity = "day" | "week" | "month";

export interface TimePoint {
  start: string; // first day of the bucket, YYYY-MM-DD: the day, the week's Monday or the 1st of the month
  workSeconds: number;
  studySeconds: number;
  sessionCount: number;
  avgRating: number | null;
}

export interface HourCell {
  weekday: number; // 0 = Monday … 6 = Sunday
  hour: number; // 0-23
  seconds: number;
}

export type DurationBucketKey = "lt15" | "15to30" | "30to60" | "60to120" | "gt120";

export interface DurationBucket {
  key: DurationBucketKey;
  count: number;
}

export interface RankedItem {
  id: number;
  name: string;
  color: string;
  seconds: number;
}

export interface PeriodStats {
  days: number | null; // null = all time
  sessionCount: number;
  workSeconds: number;
  studySeconds: number;
  avgDurationSeconds: number;
  avgRating: number | null;
  granularity: TimeGranularity;
  series: TimePoint[]; // one point per bucket, empty ones included
  hourly: HourCell[];
  durationBuckets: DurationBucket[];
  workByProject: RankedItem[];
  studyByTag: RankedItem[];
}
