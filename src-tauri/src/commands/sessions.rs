use tauri::State;

use crate::database::DbPool;
use crate::models::{
    CompleteSessionInput, SaveSessionInput, Session, SessionProjectRef, SessionTagRef,
    SessionWithRelations, TodayStats,
};

fn row_to_session(row: &rusqlite::Row) -> rusqlite::Result<Session> {
    Ok(Session {
        id: row.get(0)?,
        session_type: row.get(1)?,
        project_id: row.get(2)?,
        timer_mode: row.get(3)?,
        status: row.get(4)?,
        planned_duration_seconds: row.get(5)?,
        duration_seconds: row.get(6)?,
        started_at: row.get(7)?,
        finished_at: row.get(8)?,
        rating: row.get(9)?,
        notes: row.get(10)?,
        created_at: row.get(11)?,
        pause_seconds: row.get(12)?,
    })
}

const SESSION_COLUMNS: &str =
    "id, type, project_id, timer_mode, status, planned_duration_seconds, \
     duration_seconds, started_at, finished_at, rating, notes, created_at, pause_seconds";

// ─── Inner Functions (testable without Tauri State) ──────────────────────────

fn insert_session_inner(
    conn: &rusqlite::Connection,
    session: &crate::models::session::SaveSessionInput,
) -> Result<Session, String> {
    if session.session_type == "WORK" && session.project_id.is_none() {
        return Err("Project is required for WORK sessions".to_string());
    }

    conn.execute(
        "INSERT INTO sessions (type, project_id, timer_mode, status, planned_duration_seconds,
         duration_seconds, started_at, finished_at, rating, notes, pause_seconds)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        rusqlite::params![
            session.session_type,
            session.project_id,
            session.timer_mode,
            session.status,
            session.planned_duration_seconds,
            session.duration_seconds,
            session.started_at,
            session.finished_at,
            session.rating,
            session.notes,
            session.pause_seconds.max(0),
        ],
    )
    .map_err(|e| format!("Insert error: {}", e))?;

    let id = conn.last_insert_rowid();
    let sql = format!("SELECT {} FROM sessions WHERE id = ?1", SESSION_COLUMNS);
    let mut stmt = conn.prepare(&sql).map_err(|e| format!("Query error: {}", e))?;

    stmt.query_row(rusqlite::params![id], row_to_session)
        .map_err(|e| format!("Fetch error: {}", e))
}

fn insert_manual_session_inner(
    conn: &rusqlite::Connection,
    session: &crate::models::session::SaveSessionInput,
    tag_ids: &[i64],
) -> Result<Session, String> {
    if session.session_type == "WORK" && session.project_id.is_none() {
        return Err("Project is required for WORK sessions".to_string());
    }
    if session.session_type == "STUDY" && tag_ids.is_empty() {
        return Err("At least one tag is required for STUDY sessions".to_string());
    }

    conn.execute(
        "INSERT INTO sessions (type, project_id, timer_mode, status, planned_duration_seconds,
         duration_seconds, started_at, finished_at, rating, notes, pause_seconds)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        rusqlite::params![
            session.session_type,
            session.project_id,
            session.timer_mode,
            session.status,
            session.planned_duration_seconds,
            session.duration_seconds,
            session.started_at,
            session.finished_at,
            session.rating,
            session.notes,
            session.pause_seconds.max(0),
        ],
    )
    .map_err(|e| format!("Insert error: {}", e))?;

    let id = conn.last_insert_rowid();

    for tag_id in tag_ids {
        conn.execute(
            "INSERT INTO session_tags (session_id, tag_id) VALUES (?1, ?2)",
            rusqlite::params![id, tag_id],
        )
        .map_err(|e| format!("Tag link error: {}", e))?;
    }

    let sql = format!("SELECT {} FROM sessions WHERE id = ?1", SESSION_COLUMNS);
    let mut stmt = conn.prepare(&sql).map_err(|e| format!("Query error: {}", e))?;

    stmt.query_row(rusqlite::params![id], row_to_session)
        .map_err(|e| format!("Fetch error: {}", e))
}

fn update_session_review_inner(
    conn: &rusqlite::Connection,
    session_id: i64,
    rating: i64,
    notes: &str,
) -> Result<(), String> {
    conn.execute(
        "UPDATE sessions SET rating = ?1, notes = ?2 WHERE id = ?3",
        rusqlite::params![rating, notes, session_id],
    )
    .map_err(|e| format!("Update error: {}", e))?;
    Ok(())
}

/// Edits a COMPLETED session: type, project, tags, start, duration, rating and
/// notes. `finished_at` is recomputed from the new start and duration.
fn update_session_inner(
    conn: &rusqlite::Connection,
    session_id: i64,
    input: &crate::models::session::UpdateSessionInput,
) -> Result<Session, String> {
    if input.session_type != "WORK" && input.session_type != "STUDY" {
        return Err("Invalid session type".to_string());
    }
    if input.session_type == "WORK" && input.project_id.is_none() {
        return Err("Project is required for WORK sessions".to_string());
    }
    if input.session_type == "STUDY" && input.tag_ids.is_empty() {
        return Err("At least one tag is required for STUDY sessions".to_string());
    }
    if input.duration_seconds <= 0 {
        return Err("Duration must be greater than zero".to_string());
    }

    let tx = conn
        .unchecked_transaction()
        .map_err(|e| format!("Transaction error: {}", e))?;

    let affected = tx
        .execute(
            "UPDATE sessions
             SET type = ?1,
                 project_id = ?2,
                 duration_seconds = ?3,
                 started_at = ?4,
                 finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', ?4, '+' || ?3 || ' seconds'),
                 rating = ?5,
                 notes = ?6
             WHERE id = ?7 AND status = 'COMPLETED'",
            rusqlite::params![
                input.session_type,
                if input.session_type == "WORK" { input.project_id } else { None },
                input.duration_seconds,
                input.started_at,
                input.rating,
                input.notes,
                session_id
            ],
        )
        .map_err(|e| format!("Update error: {}", e))?;
    if affected == 0 {
        return Err(format!("Completed session {} not found", session_id));
    }

    tx.execute(
        "DELETE FROM session_tags WHERE session_id = ?1",
        rusqlite::params![session_id],
    )
    .map_err(|e| format!("Tag reset error: {}", e))?;
    for tag_id in &input.tag_ids {
        tx.execute(
            "INSERT INTO session_tags (session_id, tag_id) VALUES (?1, ?2)",
            rusqlite::params![session_id, tag_id],
        )
        .map_err(|e| format!("Tag link error: {}", e))?;
    }
    tx.commit().map_err(|e| format!("Commit error: {}", e))?;

    let sql = format!("SELECT {} FROM sessions WHERE id = ?1", SESSION_COLUMNS);
    let mut stmt = conn.prepare(&sql).map_err(|e| format!("Query error: {}", e))?;
    stmt.query_row(rusqlite::params![session_id], row_to_session)
        .map_err(|e| format!("Fetch error: {}", e))
}

fn delete_session_inner(conn: &rusqlite::Connection, session_id: i64) -> Result<(), String> {
    conn.execute(
        "DELETE FROM session_tags WHERE session_id = ?1",
        rusqlite::params![session_id],
    )
    .map_err(|e| format!("Delete tags error: {}", e))?;

    let affected = conn
        .execute(
            "DELETE FROM sessions WHERE id = ?1",
            rusqlite::params![session_id],
        )
        .map_err(|e| format!("Delete error: {}", e))?;

    if affected == 0 {
        return Err(format!("Session {} not found", session_id));
    }

    Ok(())
}

fn get_session_inner(
    conn: &rusqlite::Connection,
    session_id: i64,
) -> Result<Option<SessionWithRelations>, String> {
    let sql = format!("SELECT {} FROM sessions WHERE id = ?1", SESSION_COLUMNS);
    let mut stmt = conn.prepare(&sql).map_err(|e| format!("Query error: {}", e))?;

    let session = match stmt.query_row(rusqlite::params![session_id], row_to_session) {
        Ok(s) => s,
        Err(rusqlite::Error::QueryReturnedNoRows) => return Ok(None),
        Err(e) => return Err(format!("Query error: {}", e)),
    };

    let project = if let Some(pid) = session.project_id {
        let mut pstmt = conn
            .prepare("SELECT id, name, color FROM projects WHERE id = ?1")
            .map_err(|e| format!("Query error: {}", e))?;
        pstmt
            .query_row(rusqlite::params![pid], |row| {
                Ok(SessionProjectRef {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    color: row.get(2)?,
                })
            })
            .ok()
    } else {
        None
    };

    let mut tstmt = conn
        .prepare(
            "SELECT t.id, t.name, t.color
             FROM tags t
             INNER JOIN session_tags st ON st.tag_id = t.id
             WHERE st.session_id = ?1",
        )
        .map_err(|e| format!("Query error: {}", e))?;

    let tag_rows = tstmt
        .query_map(rusqlite::params![session_id], |row| {
            Ok(SessionTagRef {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
            })
        })
        .map_err(|e| format!("Query error: {}", e))?;

    let mut tags = Vec::new();
    for tag in tag_rows {
        tags.push(tag.map_err(|e| format!("Row error: {}", e))?);
    }

    Ok(Some(SessionWithRelations {
        session,
        project,
        tags,
    }))
}

// ─── Open session lifecycle (persisted while the timer runs) ────────────────

const OPEN_STATUSES: &str = "('ACTIVE', 'PAUSED')";

/// Inserts the session as ACTIVE (with its tags) the moment the timer starts,
/// so closing or crashing the app does not lose it. Atomic: all or nothing.
fn start_session_inner(
    conn: &rusqlite::Connection,
    session: &SaveSessionInput,
    tag_ids: &[i64],
) -> Result<Session, String> {
    let open = SaveSessionInput {
        session_type: session.session_type.clone(),
        project_id: session.project_id,
        timer_mode: session.timer_mode.clone(),
        status: "ACTIVE".to_string(),
        planned_duration_seconds: session.planned_duration_seconds,
        duration_seconds: 0,
        started_at: session.started_at.clone(),
        finished_at: None,
        rating: None,
        notes: String::new(),
        pause_seconds: 0,
    };
    let tx = conn
        .unchecked_transaction()
        .map_err(|e| format!("Transaction error: {}", e))?;
    let created = insert_manual_session_inner(&tx, &open, tag_ids)?;
    tx.commit().map_err(|e| format!("Commit error: {}", e))?;
    Ok(created)
}

/// Checkpoint of an open session: status (ACTIVE/PAUSED) and elapsed seconds.
fn update_session_progress_inner(
    conn: &rusqlite::Connection,
    session_id: i64,
    status: &str,
    duration_seconds: i64,
    pause_seconds: i64,
) -> Result<(), String> {
    if status != "ACTIVE" && status != "PAUSED" {
        return Err(format!("Invalid progress status: {}", status));
    }
    if duration_seconds < 0 || pause_seconds < 0 {
        return Err("Duration cannot be negative".to_string());
    }
    let sql = format!(
        "UPDATE sessions SET status = ?1, duration_seconds = ?2, pause_seconds = ?3
         WHERE id = ?4 AND status IN {}",
        OPEN_STATUSES
    );
    let affected = conn
        .execute(&sql, rusqlite::params![status, duration_seconds, pause_seconds, session_id])
        .map_err(|e| format!("Update error: {}", e))?;
    if affected == 0 {
        return Err(format!("Session {} is not open", session_id));
    }
    Ok(())
}

/// Closes an open session with the review data (status → COMPLETED).
fn complete_session_inner(
    conn: &rusqlite::Connection,
    session_id: i64,
    input: &CompleteSessionInput,
) -> Result<Session, String> {
    if input.duration_seconds < 1 {
        return Err("Duration must be at least 1 second".to_string());
    }
    let sql = format!(
        "UPDATE sessions
         SET status = 'COMPLETED', duration_seconds = ?1, finished_at = ?2, rating = ?3, notes = ?4,
             pause_seconds = ?5
         WHERE id = ?6 AND status IN {}",
        OPEN_STATUSES
    );
    let affected = conn
        .execute(
            &sql,
            rusqlite::params![
                input.duration_seconds,
                input.finished_at,
                input.rating,
                input.notes,
                input.pause_seconds.max(0),
                session_id
            ],
        )
        .map_err(|e| format!("Update error: {}", e))?;
    if affected == 0 {
        return Err(format!("Session {} is not open", session_id));
    }

    let sql = format!("SELECT {} FROM sessions WHERE id = ?1", SESSION_COLUMNS);
    let mut stmt = conn.prepare(&sql).map_err(|e| format!("Query error: {}", e))?;
    stmt.query_row(rusqlite::params![session_id], row_to_session)
        .map_err(|e| format!("Fetch error: {}", e))
}

/// Discards an open session (status → CANCELLED; stats only count COMPLETED).
fn cancel_session_inner(conn: &rusqlite::Connection, session_id: i64) -> Result<(), String> {
    let sql = format!(
        "UPDATE sessions SET status = 'CANCELLED' WHERE id = ?1 AND status IN {}",
        OPEN_STATUSES
    );
    let affected = conn
        .execute(&sql, rusqlite::params![session_id])
        .map_err(|e| format!("Update error: {}", e))?;
    if affected == 0 {
        return Err(format!("Session {} is not open", session_id));
    }
    Ok(())
}

/// Most recent session left open (app closed or crashed while it ran).
fn get_open_session_inner(
    conn: &rusqlite::Connection,
) -> Result<Option<SessionWithRelations>, String> {
    let sql = format!(
        "SELECT id FROM sessions WHERE status IN {} ORDER BY started_at DESC, id DESC LIMIT 1",
        OPEN_STATUSES
    );
    let id: Option<i64> = match conn.query_row(&sql, [], |row| row.get(0)) {
        Ok(id) => Some(id),
        Err(rusqlite::Error::QueryReturnedNoRows) => None,
        Err(e) => return Err(format!("Query error: {}", e)),
    };
    match id {
        Some(id) => get_session_inner(conn, id),
        None => Ok(None),
    }
}

// ─── Tauri Commands (thin wrappers) ──────────────────────────────────────────

#[tauri::command(async)]
pub fn save_session(
    db: State<'_, DbPool>,
    session: crate::models::session::SaveSessionInput,
) -> Result<Session, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    insert_session_inner(&conn, &session)
}

#[tauri::command(async)]
pub fn save_session_review(
    db: State<'_, DbPool>,
    session_id: i64,
    rating: i64,
    notes: String,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    update_session_review_inner(&conn, session_id, rating, &notes)
}

#[tauri::command(async)]
pub fn update_session(
    db: State<'_, DbPool>,
    session_id: i64,
    session: crate::models::session::UpdateSessionInput,
) -> Result<Session, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    update_session_inner(&conn, session_id, &session)
}

#[tauri::command(async)]
pub fn get_session(
    db: State<'_, DbPool>,
    session_id: i64,
) -> Result<Option<SessionWithRelations>, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    get_session_inner(&conn, session_id)
}

#[tauri::command(async)]
pub fn save_manual_session(
    db: State<'_, DbPool>,
    session: crate::models::session::SaveSessionInput,
    tag_ids: Vec<i64>,
) -> Result<Session, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    insert_manual_session_inner(&conn, &session, &tag_ids)
}

fn get_today_stats_inner(conn: &rusqlite::Connection) -> Result<TodayStats, String> {
    conn.query_row(
        "SELECT COUNT(*),
                COALESCE(SUM(duration_seconds), 0),
                COALESCE(SUM(CASE WHEN type = 'WORK' THEN duration_seconds ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN type = 'STUDY' THEN duration_seconds ELSE 0 END), 0)
         FROM sessions
         WHERE status = 'COMPLETED'
           AND DATE(started_at, 'localtime') = DATE('now', 'localtime')",
        [],
        |row| {
            let count: i64 = row.get(0)?;
            let total: i64 = row.get(1)?;
            Ok(TodayStats {
                session_count: count,
                total_seconds: total,
                avg_seconds: if count > 0 { total / count } else { 0 },
                work_seconds: row.get(2)?,
                study_seconds: row.get(3)?,
            })
        },
    )
    .map_err(|e| format!("Query error: {}", e))
}

#[tauri::command(async)]
pub fn get_today_stats(db: State<'_, DbPool>) -> Result<TodayStats, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    get_today_stats_inner(&conn)
}

#[tauri::command(async)]
pub fn delete_session(db: State<'_, DbPool>, session_id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    delete_session_inner(&conn, session_id)
}

#[tauri::command(async)]
pub fn start_session(
    db: State<'_, DbPool>,
    session: SaveSessionInput,
    tag_ids: Vec<i64>,
) -> Result<Session, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    start_session_inner(&conn, &session, &tag_ids)
}

#[tauri::command(async)]
pub fn update_session_progress(
    db: State<'_, DbPool>,
    session_id: i64,
    status: String,
    duration_seconds: i64,
    pause_seconds: Option<i64>,
) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    update_session_progress_inner(&conn, session_id, &status, duration_seconds, pause_seconds.unwrap_or(0))
}

#[tauri::command(async)]
pub fn complete_session(
    db: State<'_, DbPool>,
    session_id: i64,
    input: CompleteSessionInput,
) -> Result<Session, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    complete_session_inner(&conn, session_id, &input)
}

#[tauri::command(async)]
pub fn cancel_session(db: State<'_, DbPool>, session_id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    cancel_session_inner(&conn, session_id)
}

#[tauri::command(async)]
pub fn get_open_session(db: State<'_, DbPool>) -> Result<Option<SessionWithRelations>, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    get_open_session_inner(&conn)
}

// ─── Tests ───────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migrations;
    use crate::models::session::SaveSessionInput;
    use rusqlite::Connection;

    fn setup() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        conn.execute_batch(migrations::CREATE_TABLES).unwrap();
        conn
    }

    fn insert_project(conn: &Connection, name: &str) -> i64 {
        conn.execute(
            "INSERT INTO projects (name, color) VALUES (?1, '#8b5cf6')",
            rusqlite::params![name],
        )
        .unwrap();
        conn.last_insert_rowid()
    }

    fn insert_tag(conn: &Connection, name: &str) -> i64 {
        conn.execute(
            "INSERT INTO tags (name, color) VALUES (?1, '#a78bfa')",
            rusqlite::params![name],
        )
        .unwrap();
        conn.last_insert_rowid()
    }

    fn work_input(project_id: Option<i64>) -> SaveSessionInput {
        SaveSessionInput {
            session_type: "WORK".into(),
            project_id,
            timer_mode: "PROGRESSIVE".into(),
            status: "ACTIVE".into(),
            planned_duration_seconds: None,
            duration_seconds: 0,
            started_at: "2024-06-01T10:00:00".into(),
            finished_at: None,
            rating: None,
            notes: "".into(),
            pause_seconds: 0,
        }
    }

    fn study_input() -> SaveSessionInput {
        SaveSessionInput {
            session_type: "STUDY".into(),
            project_id: None,
            timer_mode: "PROGRESSIVE".into(),
            status: "ACTIVE".into(),
            planned_duration_seconds: None,
            duration_seconds: 0,
            started_at: "2024-06-01T10:00:00".into(),
            finished_at: None,
            rating: None,
            notes: "".into(),
            pause_seconds: 0,
        }
    }

    // ── RF-S01 Grupo A: Regras de negócio WORK ───────────────────────────────

    #[test]
    fn tc_s01_a01_work_com_projeto_sem_tags_ok() {
        let conn = setup();
        let pid = insert_project(&conn, "Backend");
        let result = insert_manual_session_inner(&conn, &work_input(Some(pid)), &[]);
        assert!(result.is_ok(), "WORK + projeto + sem tags deve ser aceito");
    }

    #[test]
    fn tc_s01_a02_work_com_projeto_com_tags_ok() {
        let conn = setup();
        let pid = insert_project(&conn, "Backend");
        let tid = insert_tag(&conn, "Rust");
        let result = insert_manual_session_inner(&conn, &work_input(Some(pid)), &[tid]);
        assert!(result.is_ok(), "WORK + projeto + tags deve ser aceito");
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM session_tags WHERE session_id = ?1",
                rusqlite::params![result.unwrap().id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 1);
    }

    #[test]
    fn tc_s01_a03_work_sem_projeto_sem_tags_err() {
        let conn = setup();
        let result = insert_manual_session_inner(&conn, &work_input(None), &[]);
        assert!(result.is_err(), "WORK sem projeto deve retornar Err");
        assert!(result.unwrap_err().contains("Project is required"));
    }

    #[test]
    fn tc_s01_a04_work_sem_projeto_com_tags_err() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let result = insert_manual_session_inner(&conn, &work_input(None), &[tid]);
        assert!(result.is_err(), "WORK sem projeto (mesmo com tags) deve retornar Err");
        assert!(result.unwrap_err().contains("Project is required"));
    }

    // ── RF-S01 Grupo B: Regras de negócio STUDY ──────────────────────────────

    #[test]
    fn tc_s01_b01_study_com_uma_tag_ok() {
        let conn = setup();
        let tid = insert_tag(&conn, "Matemática");
        let result = insert_manual_session_inner(&conn, &study_input(), &[tid]);
        assert!(result.is_ok(), "STUDY + 1 tag deve ser aceito");
    }

    #[test]
    fn tc_s01_b02_study_com_multiplas_tags_ok() {
        let conn = setup();
        let t1 = insert_tag(&conn, "Física");
        let t2 = insert_tag(&conn, "Química");
        let t3 = insert_tag(&conn, "Biologia");
        let result = insert_manual_session_inner(&conn, &study_input(), &[t1, t2, t3]);
        assert!(result.is_ok());
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM session_tags WHERE session_id = ?1",
                rusqlite::params![result.unwrap().id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 3);
    }

    #[test]
    fn tc_s01_b03_study_sem_tags_err() {
        let conn = setup();
        let result = insert_manual_session_inner(&conn, &study_input(), &[]);
        assert!(result.is_err(), "STUDY sem tags deve retornar Err");
        assert!(result.unwrap_err().contains("tag is required"));
    }

    // ── RF-S01 Grupo C: Constraints de schema ────────────────────────────────

    #[test]
    fn tc_s01_c01_insercao_base_retorna_entidade_com_id() {
        let conn = setup();
        let pid = insert_project(&conn, "Projeto");
        let s = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        assert!(s.id > 0);
        assert_eq!(s.session_type, "WORK");
        assert_eq!(s.timer_mode, "PROGRESSIVE");
        assert_eq!(s.status, "ACTIVE");
        assert_eq!(s.duration_seconds, 0);
        assert!(s.planned_duration_seconds.is_none());
        assert!(s.finished_at.is_none());
        assert!(s.rating.is_none());
    }

    #[test]
    fn tc_s01_c02_pomodoro_salva_planned_duration() {
        let conn = setup();
        let pid = insert_project(&conn, "Projeto");
        let mut input = work_input(Some(pid));
        input.timer_mode = "POMODORO".into();
        input.planned_duration_seconds = Some(1500);
        let s = insert_session_inner(&conn, &input).unwrap();
        assert_eq!(s.timer_mode, "POMODORO");
        assert_eq!(s.planned_duration_seconds, Some(1500));
    }

    #[test]
    fn tc_s01_c03_tipo_invalido_rejeitado() {
        let conn = setup();
        let mut input = work_input(Some(1));
        input.session_type = "MEETING".into();
        assert!(insert_session_inner(&conn, &input).is_err());
    }

    #[test]
    fn tc_s01_c04_timer_mode_invalido_rejeitado() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let mut input = work_input(Some(pid));
        input.timer_mode = "COUNTDOWN".into();
        assert!(insert_session_inner(&conn, &input).is_err());
    }

    #[test]
    fn tc_s01_c05_project_id_fk_inexistente_rejeitado() {
        let conn = setup();
        let result = insert_session_inner(&conn, &work_input(Some(9999)));
        assert!(result.is_err());
    }

    #[test]
    fn tc_s01_c06_started_at_preservado() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let mut input = work_input(Some(pid));
        input.started_at = "2024-03-15T09:30:00".into();
        let s = insert_session_inner(&conn, &input).unwrap();
        assert_eq!(s.started_at, "2024-03-15T09:30:00");
    }

    #[test]
    fn tc_s01_c07_ids_unicos_e_crescentes() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let s1 = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        let s2 = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        let s3 = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        assert!(s1.id < s2.id);
        assert!(s2.id < s3.id);
    }

    // ── RF-S03: Salvar review ─────────────────────────────────────────────────

    #[test]
    fn tc_s03_01_review_salva_rating_e_notes() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let s = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        update_session_review_inner(&conn, s.id, 4, "Foco excelente").unwrap();
        let (rating, notes): (i64, String) = conn
            .query_row(
                "SELECT rating, notes FROM sessions WHERE id = ?1",
                rusqlite::params![s.id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert_eq!(rating, 4);
        assert_eq!(notes, "Foco excelente");
    }

    #[test]
    fn tc_s03_02_rating_minimo_aceito() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let s = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        assert!(update_session_review_inner(&conn, s.id, 1, "").is_ok());
    }

    #[test]
    fn tc_s03_03_rating_maximo_aceito() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let s = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        assert!(update_session_review_inner(&conn, s.id, 5, "").is_ok());
    }

    #[test]
    fn tc_s03_04_rating_zero_rejeitado() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let s = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        assert!(update_session_review_inner(&conn, s.id, 0, "").is_err());
    }

    #[test]
    fn tc_s03_05_rating_seis_rejeitado() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let s = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        assert!(update_session_review_inner(&conn, s.id, 6, "").is_err());
    }

    #[test]
    fn tc_s03_06_notes_vazio_aceito() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let s = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        assert!(update_session_review_inner(&conn, s.id, 3, "").is_ok());
    }

    // ── RF-S04 Grupo A: Manual WORK ──────────────────────────────────────────

    #[test]
    fn tc_s04_a01_work_manual_com_projeto_sem_tags_ok() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        assert!(insert_manual_session_inner(&conn, &work_input(Some(pid)), &[]).is_ok());
    }

    #[test]
    fn tc_s04_a02_work_manual_com_projeto_e_tags_ok() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let t1 = insert_tag(&conn, "Rust");
        let t2 = insert_tag(&conn, "Backend");
        let s = insert_manual_session_inner(&conn, &work_input(Some(pid)), &[t1, t2]).unwrap();
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM session_tags WHERE session_id = ?1",
                rusqlite::params![s.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 2);
    }

    #[test]
    fn tc_s04_a03_work_manual_sem_projeto_err() {
        let conn = setup();
        let result = insert_manual_session_inner(&conn, &work_input(None), &[]);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Project is required"));
    }

    // ── RF-S04 Grupo B: Manual STUDY ─────────────────────────────────────────

    #[test]
    fn tc_s04_b01_study_manual_com_tags_ok() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        assert!(insert_manual_session_inner(&conn, &study_input(), &[tid]).is_ok());
    }

    #[test]
    fn tc_s04_b02_study_manual_sem_tags_err() {
        let conn = setup();
        let result = insert_manual_session_inner(&conn, &study_input(), &[]);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("tag is required"));
    }

    // ── RF-S04 Grupo C: Constraints session_tags ─────────────────────────────

    #[test]
    fn tc_s04_c01_tag_id_inexistente_rejeitado() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let _ = tid;
        let result = insert_manual_session_inner(&conn, &study_input(), &[9999]);
        assert!(result.is_err());
    }

    #[test]
    fn tc_s04_c02_tag_duplicada_rejeitada() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let result = insert_manual_session_inner(&conn, &study_input(), &[tid, tid]);
        assert!(result.is_err());
    }

    // ── RF-S06: Excluir sessão ────────────────────────────────────────────────

    #[test]
    fn tc_s06_01_sessao_existente_excluida() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let s = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        assert!(delete_session_inner(&conn, s.id).is_ok());
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sessions WHERE id = ?1",
                rusqlite::params![s.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn tc_s06_02_session_tags_removidas_junto() {
        let conn = setup();
        let t1 = insert_tag(&conn, "T1");
        let t2 = insert_tag(&conn, "T2");
        let s = insert_manual_session_inner(&conn, &study_input(), &[t1, t2]).unwrap();
        delete_session_inner(&conn, s.id).unwrap();
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM session_tags WHERE session_id = ?1",
                rusqlite::params![s.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn tc_s06_03_tags_nao_afetadas_pela_exclusao() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let s = insert_manual_session_inner(&conn, &study_input(), &[tid]).unwrap();
        delete_session_inner(&conn, s.id).unwrap();
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM tags WHERE id = ?1",
                rusqlite::params![tid],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 1);
    }

    #[test]
    fn tc_s06_04_sessao_inexistente_retorna_err() {
        let conn = setup();
        assert!(delete_session_inner(&conn, 9999).is_err());
    }

    #[test]
    fn tc_s06_05_outras_sessoes_nao_afetadas() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let s1 = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        let s2 = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        delete_session_inner(&conn, s1.id).unwrap();
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sessions WHERE id = ?1",
                rusqlite::params![s2.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 1);
    }

    // ── RF-S07: Lifecycle de status ───────────────────────────────────────────

    #[test]
    fn tc_s07_01_todos_status_validos_aceitos() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        for status in &["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"] {
            let mut input = work_input(Some(pid));
            input.status = status.to_string();
            assert!(
                insert_session_inner(&conn, &input).is_ok(),
                "status '{}' deve ser aceito",
                status
            );
        }
    }

    #[test]
    fn tc_s07_02_status_invalido_rejeitado() {
        let conn = setup();
        let pid = insert_project(&conn, "P");
        let mut input = work_input(Some(pid));
        input.status = "RUNNING".into();
        assert!(insert_session_inner(&conn, &input).is_err());
    }

    #[test]
    fn tc_s07_03_migrations_sao_idempotentes() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        conn.execute_batch(migrations::CREATE_TABLES).unwrap();
        conn.execute_batch(migrations::CREATE_TABLES).unwrap();
    }

    // ── RF-S08: Sessão em andamento persistida e recuperável ─────────────────

    fn status_of(conn: &Connection, id: i64) -> String {
        conn.query_row("SELECT status FROM sessions WHERE id = ?1", rusqlite::params![id], |r| r.get(0))
            .unwrap()
    }

    fn review(duration: i64) -> CompleteSessionInput {
        CompleteSessionInput {
            duration_seconds: duration,
            finished_at: "2024-06-01T11:00:00".into(),
            rating: Some(4),
            notes: "foco bom".into(),
            pause_seconds: 0,
        }
    }

    #[test]
    fn tc_s08_01_start_grava_sessao_active_com_tags() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let s = start_session_inner(&conn, &study_input(), &[tid]).unwrap();
        assert_eq!(s.status, "ACTIVE");
        assert_eq!(s.duration_seconds, 0);
        assert!(s.finished_at.is_none());
        let tags: i64 = conn
            .query_row("SELECT COUNT(*) FROM session_tags WHERE session_id = ?1", rusqlite::params![s.id], |r| r.get(0))
            .unwrap();
        assert_eq!(tags, 1);
    }

    #[test]
    fn tc_s08_02_start_ignora_status_duracao_e_review_enviados() {
        let conn = setup();
        let pid = insert_project(&conn, "Backend");
        let mut input = work_input(Some(pid));
        input.status = "COMPLETED".into();
        input.duration_seconds = 500;
        input.rating = Some(5);
        input.finished_at = Some("2024-06-01T11:00:00".into());
        let s = start_session_inner(&conn, &input, &[]).unwrap();
        assert_eq!(s.status, "ACTIVE");
        assert_eq!(s.duration_seconds, 0);
        assert_eq!(s.rating, None);
        assert!(s.finished_at.is_none());
    }

    #[test]
    fn tc_s08_03_start_mantem_regras_de_negocio() {
        let conn = setup();
        assert!(start_session_inner(&conn, &work_input(None), &[]).is_err(), "WORK sem projeto");
        assert!(start_session_inner(&conn, &study_input(), &[]).is_err(), "STUDY sem tag");
    }

    #[test]
    fn tc_s08_04_start_com_tag_inexistente_nao_deixa_sessao_orfa() {
        let conn = setup();
        assert!(start_session_inner(&conn, &study_input(), &[999]).is_err());
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM sessions", [], |r| r.get(0)).unwrap();
        assert_eq!(count, 0, "a transação deve desfazer o INSERT da sessão");
    }

    #[test]
    fn tc_s08_05_progress_atualiza_status_e_duracao() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let s = start_session_inner(&conn, &study_input(), &[tid]).unwrap();
        update_session_progress_inner(&conn, s.id, "PAUSED", 300, 0).unwrap();
        let (status, dur): (String, i64) = conn
            .query_row("SELECT status, duration_seconds FROM sessions WHERE id = ?1", rusqlite::params![s.id], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .unwrap();
        assert_eq!((status.as_str(), dur), ("PAUSED", 300));
        update_session_progress_inner(&conn, s.id, "ACTIVE", 330, 0).unwrap();
        assert_eq!(status_of(&conn, s.id), "ACTIVE");
    }

    #[test]
    fn tc_s08_06_progress_status_ou_duracao_invalidos_err() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let s = start_session_inner(&conn, &study_input(), &[tid]).unwrap();
        assert!(update_session_progress_inner(&conn, s.id, "COMPLETED", 10, 0).is_err());
        assert!(update_session_progress_inner(&conn, s.id, "ACTIVE", -1, 0).is_err());
        assert!(update_session_progress_inner(&conn, 999, "ACTIVE", 10, 0).is_err(), "sessão inexistente");
    }

    #[test]
    fn tc_s08_07_complete_fecha_sessao_com_review() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let s = start_session_inner(&conn, &study_input(), &[tid]).unwrap();
        let done = complete_session_inner(&conn, s.id, &review(3600)).unwrap();
        assert_eq!(done.status, "COMPLETED");
        assert_eq!(done.duration_seconds, 3600);
        assert_eq!(done.rating, Some(4));
        assert_eq!(done.notes, "foco bom");
        assert_eq!(done.finished_at.as_deref(), Some("2024-06-01T11:00:00"));
    }

    #[test]
    fn tc_s08_08_sessao_fechada_nao_aceita_progresso_complete_ou_cancel() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let s = start_session_inner(&conn, &study_input(), &[tid]).unwrap();
        complete_session_inner(&conn, s.id, &review(60)).unwrap();
        assert!(update_session_progress_inner(&conn, s.id, "ACTIVE", 10, 0).is_err());
        assert!(complete_session_inner(&conn, s.id, &review(60)).is_err());
        assert!(cancel_session_inner(&conn, s.id).is_err());
    }

    #[test]
    fn tc_s08_09_complete_duracao_zero_err() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let s = start_session_inner(&conn, &study_input(), &[tid]).unwrap();
        assert!(complete_session_inner(&conn, s.id, &review(0)).is_err());
        assert_eq!(status_of(&conn, s.id), "ACTIVE");
    }

    #[test]
    fn tc_s08_10_cancel_marca_cancelled_e_nao_conta_nas_stats() {
        let conn = setup();
        let tid = insert_tag(&conn, "Rust");
        let s = start_session_inner(&conn, &study_input(), &[tid]).unwrap();
        update_session_progress_inner(&conn, s.id, "PAUSED", 900, 0).unwrap();
        cancel_session_inner(&conn, s.id).unwrap();
        assert_eq!(status_of(&conn, s.id), "CANCELLED");
        let completed: i64 = conn
            .query_row("SELECT COUNT(*) FROM sessions WHERE status = 'COMPLETED'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(completed, 0);
    }

    #[test]
    fn tc_s08_11_get_open_retorna_a_mais_recente_com_relacoes() {
        let conn = setup();
        let pid = insert_project(&conn, "Backend");
        let tid = insert_tag(&conn, "Rust");
        let mut older = work_input(Some(pid));
        older.started_at = "2024-06-01T08:00:00".into();
        start_session_inner(&conn, &older, &[]).unwrap();
        let mut newer = work_input(Some(pid));
        newer.started_at = "2024-06-01T09:00:00".into();
        let latest = start_session_inner(&conn, &newer, &[tid]).unwrap();

        let open = get_open_session_inner(&conn).unwrap().unwrap();
        assert_eq!(open.session.id, latest.id);
        assert_eq!(open.project.as_ref().map(|p| p.name.as_str()), Some("Backend"));
        assert_eq!(open.tags.len(), 1);
    }

    #[test]
    fn tc_s08_12_get_open_ignora_sessoes_fechadas() {
        let conn = setup();
        assert!(get_open_session_inner(&conn).unwrap().is_none(), "banco vazio");
        let tid = insert_tag(&conn, "Rust");
        let a = start_session_inner(&conn, &study_input(), &[tid]).unwrap();
        let b = start_session_inner(&conn, &study_input(), &[tid]).unwrap();
        complete_session_inner(&conn, a.id, &review(60)).unwrap();
        cancel_session_inner(&conn, b.id).unwrap();
        assert!(get_open_session_inner(&conn).unwrap().is_none());
    }

    #[test]
    fn tc_s_today01_splits_work_and_study_and_ignores_other_days() {
        let conn = setup();
        let insert = |kind: &str, status: &str, secs: i64, started: &str| {
            conn.execute(
                "INSERT INTO sessions (type, timer_mode, status, duration_seconds, started_at)
                 VALUES (?1, 'PROGRESSIVE', ?2, ?3, ?4)",
                rusqlite::params![kind, status, secs, started],
            )
            .unwrap();
        };
        let now = "strftime('%Y-%m-%dT%H:%M:%S','now')";
        let started: String = conn.query_row(&format!("SELECT {}", now), [], |r| r.get(0)).unwrap();
        insert("WORK", "COMPLETED", 3600, &started);
        insert("STUDY", "COMPLETED", 1800, &started);
        insert("WORK", "CANCELLED", 999, &started);
        insert("WORK", "COMPLETED", 7200, "2000-01-01T10:00:00");

        let stats = get_today_stats_inner(&conn).unwrap();

        assert_eq!(stats.session_count, 2);
        assert_eq!(stats.work_seconds, 3600);
        assert_eq!(stats.study_seconds, 1800);
        assert_eq!(stats.total_seconds, 5400);
    }

    #[test]
    fn tc_s_today02_empty_day_is_all_zero() {
        let conn = setup();
        let stats = get_today_stats_inner(&conn).unwrap();
        assert_eq!((stats.session_count, stats.total_seconds, stats.work_seconds, stats.study_seconds), (0, 0, 0, 0));
    }

    fn completed_session(conn: &Connection, project: i64) -> i64 {
        conn.execute(
            "INSERT INTO sessions (type, project_id, timer_mode, status, duration_seconds, started_at, finished_at, rating, notes)
             VALUES ('WORK', ?1, 'PROGRESSIVE', 'COMPLETED', 600, '2024-01-01T10:00:00Z', '2024-01-01T10:10:00Z', 3, 'old')",
            rusqlite::params![project],
        )
        .unwrap();
        conn.last_insert_rowid()
    }

    fn edit(kind: &str, project: Option<i64>, tags: Vec<i64>) -> crate::models::session::UpdateSessionInput {
        crate::models::session::UpdateSessionInput {
            session_type: kind.to_string(),
            project_id: project,
            tag_ids: tags,
            duration_seconds: 1800,
            started_at: "2024-02-02T08:00:00Z".to_string(),
            rating: Some(5),
            notes: "new".to_string(),
        }
    }

    #[test]
    fn tc_s_upd01_updates_fields_and_recomputes_finish() {
        let conn = setup();
        let p1 = insert_project(&conn, "A");
        let p2 = insert_project(&conn, "B");
        let id = completed_session(&conn, p1);

        let s = update_session_inner(&conn, id, &edit("WORK", Some(p2), vec![])).unwrap();

        assert_eq!(s.project_id, Some(p2));
        assert_eq!(s.duration_seconds, 1800);
        assert_eq!(s.started_at, "2024-02-02T08:00:00Z");
        assert_eq!(s.finished_at.as_deref(), Some("2024-02-02T08:30:00.000Z"));
        assert_eq!(s.rating, Some(5));
        assert_eq!(s.notes, "new");
    }

    #[test]
    fn tc_s_upd02_work_to_study_swaps_project_for_tags() {
        let conn = setup();
        let p = insert_project(&conn, "A");
        let t1 = insert_tag(&conn, "Rust");
        let t2 = insert_tag(&conn, "SQL");
        let id = completed_session(&conn, p);

        let s = update_session_inner(&conn, id, &edit("STUDY", Some(p), vec![t1, t2])).unwrap();

        assert_eq!(s.session_type, "STUDY");
        assert_eq!(s.project_id, None, "study sessions keep no project");
        let n: i64 = conn
            .query_row("SELECT COUNT(*) FROM session_tags WHERE session_id = ?1", rusqlite::params![id], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 2);

        update_session_inner(&conn, id, &edit("STUDY", None, vec![t2])).unwrap();
        let n: i64 = conn
            .query_row("SELECT COUNT(*) FROM session_tags WHERE session_id = ?1", rusqlite::params![id], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 1, "tags are replaced, not appended");
    }

    #[test]
    fn tc_s_upd03_validation_errors() {
        let conn = setup();
        let p = insert_project(&conn, "A");
        let id = completed_session(&conn, p);

        assert!(update_session_inner(&conn, id, &edit("WORK", None, vec![])).is_err());
        assert!(update_session_inner(&conn, id, &edit("STUDY", None, vec![])).is_err());
        assert!(update_session_inner(&conn, id, &edit("OTHER", Some(p), vec![])).is_err());
        let mut zero = edit("WORK", Some(p), vec![]);
        zero.duration_seconds = 0;
        assert!(update_session_inner(&conn, id, &zero).is_err());
    }

    #[test]
    fn tc_s_upd04_only_completed_sessions_can_be_edited() {
        let conn = setup();
        let p = insert_project(&conn, "A");
        assert!(update_session_inner(&conn, 9999, &edit("WORK", Some(p), vec![])).is_err());

        conn.execute(
            "INSERT INTO sessions (type, project_id, timer_mode, status, duration_seconds, started_at)
             VALUES ('WORK', ?1, 'PROGRESSIVE', 'ACTIVE', 0, '2024-01-01T10:00:00Z')",
            rusqlite::params![p],
        )
        .unwrap();
        let active = conn.last_insert_rowid();
        assert!(update_session_inner(&conn, active, &edit("WORK", Some(p), vec![])).is_err());
    }

    #[test]
    fn tc_s_pause01_progress_and_completion_store_pause_seconds() {
        let conn = setup();
        let s = start_session_inner(&conn, &work_input(Some(insert_project(&conn, "A"))), &[]).unwrap();
        assert_eq!(s.pause_seconds, 0);

        update_session_progress_inner(&conn, s.id, "PAUSED", 300, 45).unwrap();
        let open = get_open_session_inner(&conn).unwrap().unwrap();
        assert_eq!(open.session.pause_seconds, 45);

        let mut input = review(600);
        input.pause_seconds = 90;
        let done = complete_session_inner(&conn, s.id, &input).unwrap();
        assert_eq!(done.pause_seconds, 90);
        assert_eq!(done.duration_seconds, 600, "pauses are not part of the active duration");
    }

    #[test]
    fn tc_s_pause02_negative_pause_is_rejected() {
        let conn = setup();
        let s = start_session_inner(&conn, &work_input(Some(insert_project(&conn, "A"))), &[]).unwrap();
        assert!(update_session_progress_inner(&conn, s.id, "ACTIVE", 10, -1).is_err());
    }
}
