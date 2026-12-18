use rusqlite::Connection;
use tauri::State;

use crate::database::DbPool;

const HEADER: &[&str] = &[
    "id",
    "date",
    "start_time",
    "type",
    "project",
    "tags",
    "timer_mode",
    "duration_seconds",
    "duration_minutes",
    "pause_seconds",
    "rating",
    "notes",
];

/// One CSV field (RFC 4180): quoted when it holds a comma, quote or line break.
/// Text starting with `= + - @` gets a leading `'` so spreadsheets don't run it
/// as a formula.
fn field(value: &str, is_text: bool) -> String {
    let mut v = value.to_string();
    if is_text && matches!(v.chars().next(), Some('=' | '+' | '-' | '@' | '\t' | '\r')) {
        v.insert(0, '\'');
    }
    if v.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", v.replace('"', "\"\""))
    } else {
        v
    }
}

/// All COMPLETED sessions as CSV (UTF-8 with BOM so Excel detects the encoding),
/// oldest first. Dates and times are in the user's local time.
fn sessions_csv_inner(conn: &Connection) -> Result<String, String> {
    let mut stmt = conn
        .prepare(
            "SELECT s.id,
                    DATE(s.started_at, 'localtime'),
                    strftime('%H:%M', s.started_at, 'localtime'),
                    s.type,
                    COALESCE(p.name, ''),
                    COALESCE((SELECT GROUP_CONCAT(t.name, '; ')
                              FROM session_tags st JOIN tags t ON t.id = st.tag_id
                              WHERE st.session_id = s.id), ''),
                    s.timer_mode,
                    s.duration_seconds,
                    s.pause_seconds,
                    s.rating,
                    s.notes
             FROM sessions s
             LEFT JOIN projects p ON p.id = s.project_id
             WHERE s.status = 'COMPLETED'
             ORDER BY s.started_at ASC, s.id ASC",
        )
        .map_err(|e| format!("Query error: {}", e))?;

    let rows = stmt
        .query_map([], |row| {
            let duration: i64 = row.get(7)?;
            let rating: Option<i64> = row.get(9)?;
            Ok(vec![
                field(&row.get::<_, i64>(0)?.to_string(), false),
                field(&row.get::<_, String>(1)?, false),
                field(&row.get::<_, String>(2)?, false),
                field(&row.get::<_, String>(3)?, false),
                field(&row.get::<_, String>(4)?, true),
                field(&row.get::<_, String>(5)?, true),
                field(&row.get::<_, String>(6)?, false),
                duration.to_string(),
                format!("{:.1}", duration as f64 / 60.0),
                row.get::<_, i64>(8)?.to_string(),
                rating.map(|r| r.to_string()).unwrap_or_default(),
                field(&row.get::<_, String>(10)?, true),
            ])
        })
        .map_err(|e| format!("Query error: {}", e))?;

    let mut out = String::from("\u{FEFF}");
    out.push_str(&HEADER.join(","));
    out.push_str("\r\n");
    for row in rows {
        out.push_str(&row.map_err(|e| format!("Row error: {}", e))?.join(","));
        out.push_str("\r\n");
    }
    Ok(out)
}

/// Writes the sessions CSV to `path`; returns how many sessions were exported.
#[tauri::command(async)]
pub fn export_sessions_csv(db: State<'_, DbPool>, path: String) -> Result<i64, String> {
    let csv = {
        let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
        sessions_csv_inner(&conn)?
    };
    std::fs::write(&path, &csv).map_err(|e| format!("Export error: {}", e))?;
    // Header line + one per session.
    Ok((csv.lines().count() as i64 - 1).max(0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migrations;

    fn setup() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        conn.execute_batch(migrations::CREATE_TABLES).unwrap();
        conn
    }

    fn insert(conn: &Connection, status: &str, started: &str, notes: &str) -> i64 {
        conn.execute(
            "INSERT INTO sessions (type, project_id, timer_mode, status, duration_seconds, started_at, rating, notes, pause_seconds)
             VALUES ('WORK', 1, 'PROGRESSIVE', ?1, 5400, ?2, 4, ?3, 120)",
            rusqlite::params![status, started, notes],
        )
        .unwrap();
        conn.last_insert_rowid()
    }

    #[test]
    fn tc_csv01_header_bom_and_completed_only() {
        let conn = setup();
        conn.execute("INSERT INTO projects (name) VALUES ('App')", []).unwrap();
        insert(&conn, "COMPLETED", "2024-03-02T12:00:00Z", "ok");
        insert(&conn, "CANCELLED", "2024-03-03T12:00:00Z", "dropped");

        let csv = sessions_csv_inner(&conn).unwrap();
        assert!(csv.starts_with('\u{FEFF}'));
        let lines: Vec<&str> = csv.trim_end().split("\r\n").collect();
        assert_eq!(lines.len(), 2, "header + the completed session");
        assert!(lines[0].ends_with("duration_seconds,duration_minutes,pause_seconds,rating,notes"));
        assert!(lines[1].contains(",WORK,App,"));
        assert!(lines[1].contains(",5400,90.0,120,4,ok"));
    }

    #[test]
    fn tc_csv02_text_is_escaped_and_formulas_neutralised() {
        let conn = setup();
        conn.execute("INSERT INTO projects (name) VALUES ('App')", []).unwrap();
        insert(&conn, "COMPLETED", "2024-03-02T12:00:00Z", "said \"hi\", then\nleft");
        insert(&conn, "COMPLETED", "2024-03-03T12:00:00Z", "=HYPERLINK(\"x\")");

        let csv = sessions_csv_inner(&conn).unwrap();
        assert!(csv.contains("\"said \"\"hi\"\", then\nleft\""));
        assert!(csv.contains("\"'=HYPERLINK(\"\"x\"\")\""), "formula is prefixed with an apostrophe");
    }

    #[test]
    fn tc_csv03_tags_are_joined_and_rows_are_oldest_first() {
        let conn = setup();
        conn.execute("INSERT INTO projects (name) VALUES ('App')", []).unwrap();
        conn.execute("INSERT INTO tags (name) VALUES ('Rust'), ('SQL')", []).unwrap();
        let late = insert(&conn, "COMPLETED", "2024-03-05T12:00:00Z", "late");
        let early = insert(&conn, "COMPLETED", "2024-03-01T12:00:00Z", "early");
        conn.execute("INSERT INTO session_tags VALUES (?1, 1), (?1, 2)", rusqlite::params![early]).unwrap();

        let csv = sessions_csv_inner(&conn).unwrap();
        let lines: Vec<&str> = csv.trim_end().split("\r\n").collect();
        assert!(lines[1].starts_with(&format!("{},", early)));
        assert!(lines[1].contains("Rust; SQL"));
        assert!(lines[2].starts_with(&format!("{},", late)));
    }

    #[test]
    fn tc_csv04_empty_database_has_only_the_header() {
        let conn = setup();
        let csv = sessions_csv_inner(&conn).unwrap();
        assert_eq!(csv.trim_end().split("\r\n").count(), 1);
    }
}
