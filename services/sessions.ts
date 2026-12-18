import type {
  CompleteSessionInput,
  OpenSessionStatus,
  Session,
  SessionReviewData,
  SessionWithRelations,
  TodayStats,
  UpdateSessionInput,
} from "@/types";
import { invokeTauri, isTauri } from "@/services/tauri";
import { mockSessions, mockSessionTags } from "@/mocks/sessions";
import { mockProjects } from "@/mocks/projects";
import { mockTags } from "@/mocks/tags";

const SIMULATED_DELAY = 300;

let nextId = Math.max(...mockSessions.map((s) => s.id)) + 1;

export async function saveSession(
  session: Omit<Session, "id" | "createdAt">
): Promise<Session> {
  if (isTauri()) return invokeTauri<Session>("save_session", { session });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const newSession: Session = {
    ...session,
    id: nextId++,
    createdAt: new Date().toISOString(),
  };
  mockSessions.push(newSession);
  return newSession;
}

export async function saveSessionReview(
  sessionId: number,
  review: SessionReviewData
): Promise<void> {
  if (isTauri()) return invokeTauri<void>("save_session_review", {
    sessionId,
    rating: review.rating,
    notes: review.notes,
  });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const session = mockSessions.find((s) => s.id === sessionId);
  if (session) {
    session.rating = review.rating;
    session.notes = review.notes;
  }
}

export async function getSessionWithRelations(
  sessionId: number
): Promise<SessionWithRelations | null> {
  if (isTauri()) return invokeTauri<SessionWithRelations>("get_session", { sessionId });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const session = mockSessions.find((s) => s.id === sessionId);
  if (!session) return null;

  const project = session.projectId
    ? mockProjects.find((p) => p.id === session.projectId) ?? null
    : null;

  const tagIds = mockSessionTags
    .filter((st) => st.sessionId === sessionId)
    .map((st) => st.tagId);
  const tags = mockTags.filter((t) => tagIds.includes(t.id));

  return {
    ...session,
    project: project ?? undefined,
    tags,
  };
}

export async function saveManualSession(
  session: Omit<Session, "id" | "createdAt">,
  tagIds: number[]
): Promise<Session> {
  if (isTauri()) return invokeTauri<Session>("save_manual_session", { session, tagIds });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const newSession: Session = {
    ...session,
    id: nextId++,
    createdAt: new Date().toISOString(),
  };
  mockSessions.push(newSession);
  for (const tagId of tagIds) {
    mockSessionTags.push({ sessionId: newSession.id, tagId });
  }
  return newSession;
}

export async function updateSession(sessionId: number, input: UpdateSessionInput): Promise<Session> {
  if (isTauri()) return invokeTauri<Session>("update_session", { sessionId, session: input });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const session = mockSessions.find((s) => s.id === sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);
  Object.assign(session, {
    type: input.type,
    projectId: input.type === "WORK" ? input.projectId : null,
    durationSeconds: input.durationSeconds,
    startedAt: input.startedAt,
    finishedAt: new Date(new Date(input.startedAt).getTime() + input.durationSeconds * 1000).toISOString(),
    rating: input.rating,
    notes: input.notes,
  });
  for (let i = mockSessionTags.length - 1; i >= 0; i--) {
    if (mockSessionTags[i].sessionId === sessionId) mockSessionTags.splice(i, 1);
  }
  for (const tagId of input.tagIds) mockSessionTags.push({ sessionId, tagId });
  return { ...session };
}

export async function deleteSession(sessionId: number): Promise<void> {
  if (isTauri()) return invokeTauri<void>("delete_session", { sessionId });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const idx = mockSessions.findIndex((s) => s.id === sessionId);
  if (idx !== -1) mockSessions.splice(idx, 1);
  // Also remove session_tags
  for (let i = mockSessionTags.length - 1; i >= 0; i--) {
    if (mockSessionTags[i].sessionId === sessionId) {
      mockSessionTags.splice(i, 1);
    }
  }
}

export async function getTodayStats(): Promise<TodayStats> {
  if (isTauri()) return invokeTauri<TodayStats>("get_today_stats");

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const today = new Date().toISOString().split("T")[0];
  const todaySessions = mockSessions.filter(
    (s) => s.status === "COMPLETED" && s.startedAt.split("T")[0] === today
  );
  const totalSeconds = todaySessions.reduce((sum, s) => sum + s.durationSeconds, 0);
  const sumOf = (type: string) =>
    todaySessions.filter((s) => s.type === type).reduce((sum, s) => sum + s.durationSeconds, 0);
  return {
    workSeconds: sumOf("WORK"),
    studySeconds: sumOf("STUDY"),
    sessionCount: todaySessions.length,
    totalSeconds,
    avgSeconds: todaySessions.length > 0 ? Math.round(totalSeconds / todaySessions.length) : 0,
  };
}

// ─── Open session lifecycle (persisted while the timer runs) ────────────────

/** Persists the session as ACTIVE (with its tags) when the timer starts. */
export async function startSession(
  session: Omit<Session, "id" | "createdAt">,
  tagIds: number[]
): Promise<Session> {
  if (isTauri()) return invokeTauri<Session>("start_session", { session, tagIds });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const open: Session = {
    ...session,
    status: "ACTIVE",
    durationSeconds: 0,
    finishedAt: null,
    rating: null,
    notes: "",
    id: nextId++,
    createdAt: new Date().toISOString(),
  };
  mockSessions.push(open);
  for (const tagId of tagIds) mockSessionTags.push({ sessionId: open.id, tagId });
  return open;
}

/** Checkpoint: status and elapsed seconds of an open session. */
export async function updateSessionProgress(
  sessionId: number,
  status: OpenSessionStatus,
  durationSeconds: number,
  pauseSeconds = 0
): Promise<void> {
  if (isTauri()) return invokeTauri<void>("update_session_progress", { sessionId, status, durationSeconds, pauseSeconds });

  const session = mockSessions.find((s) => s.id === sessionId);
  if (session) {
    session.status = status;
    session.durationSeconds = durationSeconds;
    session.pauseSeconds = pauseSeconds;
  }
}

/** Closes an open session with the review (status → COMPLETED). */
export async function completeSession(sessionId: number, input: CompleteSessionInput): Promise<Session> {
  if (isTauri()) return invokeTauri<Session>("complete_session", { sessionId, input });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const session = mockSessions.find((s) => s.id === sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);
  Object.assign(session, { ...input, status: "COMPLETED" as const });
  return { ...session };
}

/** Discards an open session (status → CANCELLED). */
export async function cancelSession(sessionId: number): Promise<void> {
  if (isTauri()) return invokeTauri<void>("cancel_session", { sessionId });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const session = mockSessions.find((s) => s.id === sessionId);
  if (session) session.status = "CANCELLED";
}

/** Most recent session left open (the app was closed while it ran). */
export async function getOpenSession(): Promise<SessionWithRelations | null> {
  if (isTauri()) return invokeTauri<SessionWithRelations | null>("get_open_session");

  const open = [...mockSessions]
    .filter((s) => s.status === "ACTIVE" || s.status === "PAUSED")
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  return open ? getSessionWithRelations(open.id) : null;
}
