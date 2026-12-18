pub const CREATE_TABLES: &str = "
CREATE TABLE IF NOT EXISTS projects (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL UNIQUE,
    color       TEXT    NOT NULL DEFAULT '#8b5cf6',
    archived    INTEGER NOT NULL DEFAULT 0,
    created_at  DATETIME NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tags (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL UNIQUE,
    color       TEXT    NOT NULL DEFAULT '#a78bfa',
    created_at  DATETIME NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
    id                       INTEGER PRIMARY KEY AUTOINCREMENT,
    type                     TEXT    NOT NULL CHECK (type IN ('WORK', 'STUDY')),
    project_id               INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    timer_mode               TEXT    NOT NULL CHECK (timer_mode IN ('PROGRESSIVE', 'POMODORO')),
    status                   TEXT    NOT NULL DEFAULT 'ACTIVE'
                                     CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED')),
    planned_duration_seconds INTEGER,
    duration_seconds         INTEGER NOT NULL DEFAULT 0,
    started_at               DATETIME NOT NULL,
    finished_at              DATETIME,
    rating                   INTEGER CHECK (rating BETWEEN 1 AND 5),
    notes                    TEXT    NOT NULL DEFAULT '',
    created_at               DATETIME NOT NULL DEFAULT (datetime('now')),
    pause_seconds            INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_sessions_type       ON sessions(type);
CREATE INDEX IF NOT EXISTS idx_sessions_project    ON sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON sessions(started_at);
CREATE INDEX IF NOT EXISTS idx_sessions_status     ON sessions(status);

CREATE TABLE IF NOT EXISTS session_tags (
    session_id  INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    tag_id      INTEGER NOT NULL REFERENCES tags(id)     ON DELETE CASCADE,
    PRIMARY KEY (session_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_session_tags_tag ON session_tags(tag_id);

CREATE TABLE IF NOT EXISTS weekly_goals (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    type         TEXT    NOT NULL CHECK (type IN ('WORK', 'STUDY')),
    label        TEXT    NOT NULL,
    target_hours INTEGER NOT NULL,
    project_id   INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    tag_id       INTEGER REFERENCES tags(id) ON DELETE SET NULL,
    week_start   DATE    NOT NULL,
    created_at   DATETIME NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_weekly_goals_week ON weekly_goals(week_start);

CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

INSERT OR IGNORE INTO settings (key, value) VALUES ('theme', 'system');
INSERT OR IGNORE INTO settings (key, value) VALUES ('language', 'en');
INSERT OR IGNORE INTO settings (key, value) VALUES ('timeFormat', '24h');
INSERT OR IGNORE INTO settings (key, value) VALUES ('dateFormat', 'BR');
INSERT OR IGNORE INTO settings (key, value) VALUES ('strictModeDefault', 'false');
";

pub fn migrate_regressive_to_pomodoro(conn: &rusqlite::Connection) -> Result<(), rusqlite::Error> {
    let schema: String = conn.query_row(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='sessions'",
        [],
        |r| r.get(0),
    )?;

    if !schema.contains("REGRESSIVE") {
        return Ok(());
    }

    conn.execute_batch("
        PRAGMA foreign_keys = OFF;
        BEGIN;

        CREATE TABLE sessions_migrated (
            id                       INTEGER PRIMARY KEY AUTOINCREMENT,
            type                     TEXT    NOT NULL CHECK (type IN ('WORK', 'STUDY')),
            project_id               INTEGER REFERENCES projects(id) ON DELETE SET NULL,
            timer_mode               TEXT    NOT NULL CHECK (timer_mode IN ('PROGRESSIVE', 'POMODORO')),
            status                   TEXT    NOT NULL DEFAULT 'ACTIVE'
                                             CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED')),
            planned_duration_seconds INTEGER,
            duration_seconds         INTEGER NOT NULL DEFAULT 0,
            started_at               DATETIME NOT NULL,
            finished_at              DATETIME,
            rating                   INTEGER CHECK (rating BETWEEN 1 AND 5),
            notes                    TEXT    NOT NULL DEFAULT '',
            created_at               DATETIME NOT NULL DEFAULT (datetime('now'))
        );

        INSERT INTO sessions_migrated
        SELECT
            id, type, project_id,
            CASE timer_mode WHEN 'REGRESSIVE' THEN 'POMODORO' ELSE timer_mode END,
            status, planned_duration_seconds, duration_seconds,
            started_at, finished_at, rating, notes, created_at
        FROM sessions;

        DROP TABLE sessions;
        ALTER TABLE sessions_migrated RENAME TO sessions;

        CREATE INDEX IF NOT EXISTS idx_sessions_type       ON sessions(type);
        CREATE INDEX IF NOT EXISTS idx_sessions_project    ON sessions(project_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON sessions(started_at);
        CREATE INDEX IF NOT EXISTS idx_sessions_status     ON sessions(status);

        COMMIT;
        PRAGMA foreign_keys = ON;
    ")
}

/// Adds `sessions.pause_seconds` to databases created before it existed.
/// Idempotent: does nothing when the column is already there.
pub fn migrate_add_pause_seconds(conn: &rusqlite::Connection) -> Result<(), rusqlite::Error> {
    let has_column: bool = conn.query_row(
        "SELECT COUNT(*) FROM pragma_table_info('sessions') WHERE name = 'pause_seconds'",
        [],
        |r| r.get::<_, i64>(0),
    )? > 0;
    if has_column {
        return Ok(());
    }
    conn.execute_batch("ALTER TABLE sessions ADD COLUMN pause_seconds INTEGER NOT NULL DEFAULT 0;")
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    fn columns(conn: &Connection) -> Vec<String> {
        let mut stmt = conn.prepare("SELECT name FROM pragma_table_info('sessions')").unwrap();
        stmt.query_map([], |r| r.get::<_, String>(0)).unwrap().map(|r| r.unwrap()).collect()
    }

    #[test]
    fn tc_m_pause01_fresh_database_already_has_the_column() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(CREATE_TABLES).unwrap();
        assert!(columns(&conn).contains(&"pause_seconds".to_string()));
        migrate_add_pause_seconds(&conn).unwrap();
    }

    #[test]
    fn tc_m_pause02_legacy_database_gets_the_column_and_keeps_rows() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                type TEXT NOT NULL, project_id INTEGER, timer_mode TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'ACTIVE', planned_duration_seconds INTEGER,
                duration_seconds INTEGER NOT NULL DEFAULT 0, started_at DATETIME NOT NULL,
                finished_at DATETIME, rating INTEGER, notes TEXT NOT NULL DEFAULT '',
                created_at DATETIME NOT NULL DEFAULT (datetime('now'))
            );
            INSERT INTO sessions (type, timer_mode, status, duration_seconds, started_at)
            VALUES ('WORK', 'PROGRESSIVE', 'COMPLETED', 600, '2024-01-01T10:00:00');",
        )
        .unwrap();

        migrate_add_pause_seconds(&conn).unwrap();
        migrate_add_pause_seconds(&conn).unwrap(); // idempotent

        let pause: i64 = conn
            .query_row("SELECT pause_seconds FROM sessions", [], |r| r.get(0))
            .unwrap();
        assert_eq!(pause, 0);
    }
}
