use tauri::State;

use crate::database::DbPool;
use crate::models::{ActivityEntry, ActivityEntryTag};

fn fetch_tags_for_session(
    conn: &rusqlite::Connection,
    session_id: i64,
) -> Vec<ActivityEntryTag> {
    // Runs once per session row: the cached statement skips re-parsing the SQL.
    let mut stmt = match conn.prepare_cached(
        "SELECT t.id, t.name, t.color
         FROM tags t
         INNER JOIN session_tags st ON st.tag_id = t.id
         WHERE st.session_id = ?1",
    ) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };

    stmt.query_map(rusqlite::params![session_id], |row| {
        Ok(ActivityEntryTag {
            id: row.get(0)?,
            name: row.get(1)?,
            color: row.get(2)?,
        })
    })
    .map(|rows| rows.filter_map(|r| r.ok()).collect())
    .unwrap_or_default()
}

fn query_activities(
    conn: &rusqlite::Connection,
    where_clause: &str,
    params: &[&dyn rusqlite::types::ToSql],
    limit: Option<i64>,
) -> Result<Vec<ActivityEntry>, String> {
    let limit_clause = match limit {
        Some(n) => format!("LIMIT {}", n),
        None => String::new(),
    };
    let sql = format!(
        "SELECT s.id, s.type, p.name, p.color,
                s.duration_seconds, s.started_at, s.rating, s.notes, s.project_id,
                s.timer_mode, s.planned_duration_seconds, s.pause_seconds
         FROM sessions s
         LEFT JOIN projects p ON s.project_id = p.id
         WHERE s.status = 'COMPLETED' {}
         ORDER BY s.started_at DESC
         {}",
        where_clause, limit_clause
    );

    let mut stmt = conn.prepare(&sql).map_err(|e| format!("Query error: {}", e))?;

    let rows = stmt
        .query_map(params, |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, i64>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, Option<i64>>(6)?,
                row.get::<_, String>(7)?,
                row.get::<_, Option<i64>>(8)?,
                row.get::<_, String>(9)?,
                row.get::<_, Option<i64>>(10)?,
                row.get::<_, i64>(11)?,
            ))
        })
        .map_err(|e| format!("Query error: {}", e))?;

    let mut entries = Vec::new();
    for row in rows {
        let (id, entry_type, project_name, project_color, duration, started_at, rating, notes, project_id, timer_mode, planned_duration_seconds, pause_seconds) =
            row.map_err(|e| format!("Row error: {}", e))?;

        let tags = fetch_tags_for_session(conn, id);

        entries.push(ActivityEntry {
            id,
            entry_type,
            project_id,
            project_name,
            project_color,
            tags,
            duration_seconds: duration,
            started_at,
            rating,
            notes,
            timer_mode,
            planned_duration_seconds,
            pause_seconds,
        });
    }

    Ok(entries)
}

#[tauri::command(async)]
pub fn get_recent_activities(db: State<'_, DbPool>) -> Result<Vec<ActivityEntry>, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    query_activities(&conn, "", &[], Some(20))
}

#[tauri::command(async)]
pub fn get_activities_by_date(
    db: State<'_, DbPool>,
    date: String,
) -> Result<Vec<ActivityEntry>, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    query_activities(
        &conn,
        "AND DATE(started_at, 'localtime') = ?1",
        &[&date as &dyn rusqlite::types::ToSql],
        None,
    )
}

#[tauri::command(async)]
pub fn get_activities_by_project(
    db: State<'_, DbPool>,
    project_id: i64,
) -> Result<Vec<ActivityEntry>, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    query_activities(
        &conn,
        "AND s.project_id = ?1",
        &[&project_id as &dyn rusqlite::types::ToSql],
        None,
    )
}

#[tauri::command(async)]
pub fn get_activities_by_tag(
    db: State<'_, DbPool>,
    tag_id: i64,
) -> Result<Vec<ActivityEntry>, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    query_activities(
        &conn,
        "AND s.id IN (SELECT session_id FROM session_tags WHERE tag_id = ?1)",
        &[&tag_id as &dyn rusqlite::types::ToSql],
        None,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migrations;
    use rusqlite::Connection;

    fn setup() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        conn.execute_batch(migrations::CREATE_TABLES).unwrap();
        conn
    }

    fn insert_tag(conn: &Connection, name: &str) -> i64 {
        conn.execute(
            "INSERT INTO tags (name, color) VALUES (?1, '#a78bfa')",
            rusqlite::params![name],
        )
        .unwrap();
        conn.last_insert_rowid()
    }

    fn insert_session(conn: &Connection, started_at: &str, tag_ids: &[i64]) -> i64 {
        conn.execute(
            "INSERT INTO sessions (type, timer_mode, status, duration_seconds, started_at)
             VALUES ('STUDY', 'PROGRESSIVE', 'COMPLETED', 600, ?1)",
            rusqlite::params![started_at],
        )
        .unwrap();
        let id = conn.last_insert_rowid();
        for tag_id in tag_ids {
            conn.execute(
                "INSERT INTO session_tags (session_id, tag_id) VALUES (?1, ?2)",
                rusqlite::params![id, tag_id],
            )
            .unwrap();
        }
        id
    }

    fn tag_names(entry: &ActivityEntry) -> Vec<String> {
        let mut names: Vec<String> = entry.tags.iter().map(|t| t.name.clone()).collect();
        names.sort();
        names
    }

    #[test]
    fn tags_are_resolved_per_session_with_cached_statement() {
        let conn = setup();
        let rust = insert_tag(&conn, "Rust");
        let sql = insert_tag(&conn, "SQL");
        let a = insert_session(&conn, "2024-01-03T10:00:00", &[rust, sql]);
        let b = insert_session(&conn, "2024-01-02T10:00:00", &[]);
        let c = insert_session(&conn, "2024-01-01T10:00:00", &[sql]);

        let entries = query_activities(&conn, "", &[], None).unwrap();

        assert_eq!(entries.iter().map(|e| e.id).collect::<Vec<_>>(), vec![a, b, c]);
        assert_eq!(tag_names(&entries[0]), vec!["Rust", "SQL"]);
        assert!(entries[1].tags.is_empty());
        assert_eq!(tag_names(&entries[2]), vec!["SQL"]);
        assert_eq!(entries[2].tags[0].id, sql, "tags carry their id (chips link to them)");
        assert!(entries.iter().all(|e| e.project_id.is_none()));
    }

    #[test]
    fn project_id_is_returned_for_linking() {
        let conn = setup();
        conn.execute("INSERT INTO projects (name) VALUES ('App')", []).unwrap();
        let project = conn.last_insert_rowid();
        conn.execute(
            "INSERT INTO sessions (type, project_id, timer_mode, status, duration_seconds, started_at)
             VALUES ('WORK', ?1, 'PROGRESSIVE', 'COMPLETED', 600, '2024-01-01T10:00:00')",
            rusqlite::params![project],
        )
        .unwrap();
        let entries = query_activities(&conn, "", &[], None).unwrap();
        assert_eq!(entries[0].project_id, Some(project));
        assert_eq!(entries[0].project_name.as_deref(), Some("App"));
    }

    #[test]
    fn timer_mode_and_planned_duration_are_returned_for_repeating() {
        let conn = setup();
        conn.execute(
            "INSERT INTO sessions (type, timer_mode, status, planned_duration_seconds, duration_seconds, started_at)
             VALUES ('STUDY', 'POMODORO', 'COMPLETED', 1500, 1500, '2024-01-01T10:00:00')",
            [],
        )
        .unwrap();
        let entries = query_activities(&conn, "", &[], None).unwrap();
        assert_eq!(entries[0].timer_mode, "POMODORO");
        assert_eq!(entries[0].planned_duration_seconds, Some(1500));
    }

    #[test]
    fn limit_and_tag_filter_are_applied() {
        let conn = setup();
        let rust = insert_tag(&conn, "Rust");
        insert_session(&conn, "2024-01-03T10:00:00", &[rust]);
        insert_session(&conn, "2024-01-02T10:00:00", &[]);
        insert_session(&conn, "2024-01-01T10:00:00", &[rust]);

        assert_eq!(query_activities(&conn, "", &[], Some(2)).unwrap().len(), 2);

        let by_tag = query_activities(
            &conn,
            "AND s.id IN (SELECT session_id FROM session_tags WHERE tag_id = ?1)",
            &[&rust as &dyn rusqlite::types::ToSql],
            None,
        )
        .unwrap();
        assert_eq!(by_tag.len(), 2);
        assert!(by_tag.iter().all(|e| tag_names(e) == vec!["Rust"]));
    }
}
