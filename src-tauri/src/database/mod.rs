pub mod connection;
pub mod migrations;

pub use connection::DbPool;

use std::path::Path;
use tauri::Manager;

/// Current database file name.
pub const DB_FILE: &str = "flowledger.db";

/// App identifier used before the FlowState → FlowLedger rename.
const LEGACY_IDENTIFIER: &str = "com.flowstate.desktop";
/// Database file name used before the FlowState → FlowLedger rename.
const LEGACY_DB_FILE: &str = "flowstate.db";

pub fn init_db(app: &tauri::App) -> Result<DbPool, Box<dyn std::error::Error>> {
    let app_dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&app_dir)?;

    if migrate_legacy_db(&app_dir)? {
        log::info!("Migrated legacy FlowState database into {:?}", app_dir);
    }

    let db_path = app_dir.join(DB_FILE);

    let pool = DbPool::open(&db_path)?;

    // Run migrations
    {
        let conn = pool.0.lock().map_err(|e| format!("Lock error: {}", e))?;
        conn.execute_batch(migrations::CREATE_TABLES)
            .map_err(|e| format!("Migration error: {}", e))?;
        migrations::migrate_regressive_to_pomodoro(&conn)
            .map_err(|e| format!("Migration v2 error: {}", e))?;
        migrations::migrate_add_pause_seconds(&conn)
            .map_err(|e| format!("Migration v3 error: {}", e))?;
    }

    log::info!("Database initialized at {:?}", db_path);
    Ok(pool)
}

/// Copies the database left by the old FlowState app into the FlowLedger data dir.
///
/// The app data dir is `<platform data dir>/<identifier>`, so the legacy dir is a
/// sibling of `app_dir`. Runs only when the new database does not exist yet, and
/// leaves the legacy files untouched as a backup. Returns `true` if it copied.
pub fn migrate_legacy_db(app_dir: &Path) -> Result<bool, String> {
    let new_db = app_dir.join(DB_FILE);
    if new_db.exists() {
        return Ok(false);
    }

    let Some(parent) = app_dir.parent() else {
        return Ok(false);
    };
    let legacy_dir = parent.join(LEGACY_IDENTIFIER);
    let legacy_db = legacy_dir.join(LEGACY_DB_FILE);
    if !legacy_db.exists() {
        return Ok(false);
    }

    std::fs::create_dir_all(app_dir).map_err(|e| format!("Data dir error: {}", e))?;

    // Copy the WAL/SHM sidecars first so the main file only appears once the
    // set is complete; uncheckpointed writes live in the WAL.
    for suffix in ["-wal", "-shm"] {
        let src = legacy_dir.join(format!("{}{}", LEGACY_DB_FILE, suffix));
        if src.exists() {
            let dst = app_dir.join(format!("{}{}", DB_FILE, suffix));
            std::fs::copy(&src, &dst)
                .map_err(|e| format!("Legacy {} copy error: {}", suffix, e))?;
        }
    }
    std::fs::copy(&legacy_db, &new_db).map_err(|e| format!("Legacy DB copy error: {}", e))?;

    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;
    use std::path::PathBuf;

    /// Fresh `<tmp>/<unique>/` root holding sibling identifier dirs.
    fn temp_root(name: &str) -> Result<PathBuf, String> {
        let root = std::env::temp_dir().join(format!(
            "flowledger-test-{}-{}",
            name,
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(&root).map_err(|e| e.to_string())?;
        Ok(root)
    }

    #[test]
    fn copies_legacy_db_with_data() -> Result<(), String> {
        let root = temp_root("copy")?;
        let legacy_dir = root.join(LEGACY_IDENTIFIER);
        std::fs::create_dir_all(&legacy_dir).map_err(|e| e.to_string())?;
        {
            let conn = Connection::open(legacy_dir.join(LEGACY_DB_FILE)).map_err(|e| e.to_string())?;
            conn.execute_batch(migrations::CREATE_TABLES).map_err(|e| e.to_string())?;
            conn.execute(
                "INSERT INTO projects (name, color) VALUES (?1, ?2)",
                rusqlite::params!["Legacy", "#000000"],
            )
            .map_err(|e| e.to_string())?;
        }

        let app_dir = root.join("com.flowledger.desktop");
        assert!(migrate_legacy_db(&app_dir)?);

        let conn = Connection::open(app_dir.join(DB_FILE)).map_err(|e| e.to_string())?;
        let name: String = conn
            .query_row("SELECT name FROM projects", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        assert_eq!(name, "Legacy");
        assert!(legacy_dir.join(LEGACY_DB_FILE).exists(), "legacy file must be kept");

        let _ = std::fs::remove_dir_all(&root);
        Ok(())
    }

    #[test]
    fn does_not_overwrite_existing_db() -> Result<(), String> {
        let root = temp_root("keep")?;
        let legacy_dir = root.join(LEGACY_IDENTIFIER);
        let app_dir = root.join("com.flowledger.desktop");
        std::fs::create_dir_all(&legacy_dir).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&app_dir).map_err(|e| e.to_string())?;
        std::fs::write(legacy_dir.join(LEGACY_DB_FILE), b"old").map_err(|e| e.to_string())?;
        std::fs::write(app_dir.join(DB_FILE), b"new").map_err(|e| e.to_string())?;

        assert!(!migrate_legacy_db(&app_dir)?);
        let content = std::fs::read(app_dir.join(DB_FILE)).map_err(|e| e.to_string())?;
        assert_eq!(content, b"new");

        let _ = std::fs::remove_dir_all(&root);
        Ok(())
    }

    #[test]
    fn no_legacy_db_is_a_noop() -> Result<(), String> {
        let root = temp_root("none")?;
        let app_dir = root.join("com.flowledger.desktop");

        assert!(!migrate_legacy_db(&app_dir)?);
        assert!(!app_dir.join(DB_FILE).exists());

        let _ = std::fs::remove_dir_all(&root);
        Ok(())
    }
}
