use std::collections::BTreeMap;

use chrono::{Datelike, NaiveDate};
use rusqlite::Connection;
use tauri::State;

use crate::database::DbPool;
use crate::models::{DurationBucket, HourCell, PeriodStats, RankedItem, WeekPoint};

/// Sessions of the period: COMPLETED and, when `?1` (days) is set, started in
/// the last `?1` days (local time, today included).
const IN_PERIOD: &str = "s.status = 'COMPLETED'
    AND (?1 IS NULL
         OR DATE(s.started_at, 'localtime') > DATE('now', 'localtime', '-' || ?1 || ' days'))";

fn q<T>(r: rusqlite::Result<T>) -> Result<T, String> {
    r.map_err(|e| format!("Query error: {}", e))
}

fn ranked(conn: &Connection, sql: &str, days: Option<i64>) -> Result<Vec<RankedItem>, String> {
    let mut stmt = q(conn.prepare(sql))?;
    let rows = q(stmt.query_map(rusqlite::params![days], |row| {
        Ok(RankedItem {
            id: row.get(0)?,
            name: row.get(1)?,
            color: row.get(2)?,
            seconds: row.get(3)?,
        })
    }))?;
    let mut items = Vec::new();
    for row in rows {
        items.push(q(row)?);
    }
    Ok(items)
}

/// One point per week, including weeks without sessions (so charts keep an even step).
fn weekly(conn: &Connection, days: Option<i64>) -> Result<Vec<WeekPoint>, String> {
    let sql = format!(
        "SELECT DATE(s.started_at, 'localtime', 'weekday 0', '-6 days') AS week,
                COALESCE(SUM(CASE WHEN s.type = 'WORK' THEN s.duration_seconds END), 0),
                COALESCE(SUM(CASE WHEN s.type = 'STUDY' THEN s.duration_seconds END), 0),
                COUNT(*),
                AVG(s.rating)
         FROM sessions s
         WHERE {}
         GROUP BY week
         ORDER BY week",
        IN_PERIOD
    );
    let mut stmt = q(conn.prepare(&sql))?;
    let rows = q(stmt.query_map(rusqlite::params![days], |row| {
        Ok(WeekPoint {
            week_start: row.get(0)?,
            work_seconds: row.get(1)?,
            study_seconds: row.get(2)?,
            session_count: row.get(3)?,
            avg_rating: row.get(4)?,
        })
    }))?;
    let mut by_week: BTreeMap<String, WeekPoint> = BTreeMap::new();
    for row in rows {
        let point = q(row)?;
        by_week.insert(point.week_start.clone(), point);
    }

    // Weeks run from the first with data (or the period start) to the current one.
    let today = chrono::Local::now().date_naive();
    let this_monday = today - chrono::Duration::days(today.weekday().num_days_from_monday() as i64);
    let first = match days {
        Some(n) => {
            let start = today - chrono::Duration::days(n - 1);
            start - chrono::Duration::days(start.weekday().num_days_from_monday() as i64)
        }
        None => by_week
            .keys()
            .next()
            .and_then(|k| NaiveDate::parse_from_str(k, "%Y-%m-%d").ok())
            .unwrap_or(this_monday),
    };

    let mut points = Vec::new();
    let mut cursor = first;
    while cursor <= this_monday {
        let key = cursor.format("%Y-%m-%d").to_string();
        points.push(by_week.remove(&key).unwrap_or(WeekPoint {
            week_start: key,
            work_seconds: 0,
            study_seconds: 0,
            session_count: 0,
            avg_rating: None,
        }));
        cursor += chrono::Duration::days(7);
    }
    Ok(points)
}

fn period_stats_inner(conn: &Connection, days: Option<i64>) -> Result<PeriodStats, String> {
    if let Some(n) = days {
        if n < 1 {
            return Err("Period must be at least 1 day".to_string());
        }
    }

    let totals_sql = format!(
        "SELECT COUNT(*),
                COALESCE(SUM(CASE WHEN s.type = 'WORK' THEN s.duration_seconds END), 0),
                COALESCE(SUM(CASE WHEN s.type = 'STUDY' THEN s.duration_seconds END), 0),
                COALESCE(AVG(s.duration_seconds), 0),
                AVG(s.rating)
         FROM sessions s WHERE {}",
        IN_PERIOD
    );
    let (session_count, work_seconds, study_seconds, avg_duration, avg_rating): (i64, i64, i64, f64, Option<f64>) =
        q(conn.query_row(&totals_sql, rusqlite::params![days], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))
        }))?;

    // Hour of day × weekday (by session start, local time); Monday = 0.
    let hourly_sql = format!(
        "SELECT (CAST(strftime('%w', s.started_at, 'localtime') AS INTEGER) + 6) % 7 AS weekday,
                CAST(strftime('%H', s.started_at, 'localtime') AS INTEGER) AS hour,
                SUM(s.duration_seconds)
         FROM sessions s WHERE {}
         GROUP BY weekday, hour
         ORDER BY weekday, hour",
        IN_PERIOD
    );
    let mut stmt = q(conn.prepare(&hourly_sql))?;
    let hourly = q(stmt.query_map(rusqlite::params![days], |row| {
        Ok(HourCell {
            weekday: row.get(0)?,
            hour: row.get(1)?,
            seconds: row.get(2)?,
        })
    }))?
    .collect::<Result<Vec<_>, _>>()
    .map_err(|e| format!("Row error: {}", e))?;

    let buckets_sql = format!(
        "SELECT CASE
                  WHEN s.duration_seconds < 900  THEN 'lt15'
                  WHEN s.duration_seconds < 1800 THEN '15to30'
                  WHEN s.duration_seconds < 3600 THEN '30to60'
                  WHEN s.duration_seconds < 7200 THEN '60to120'
                  ELSE 'gt120'
                END AS bucket,
                COUNT(*)
         FROM sessions s WHERE {}
         GROUP BY bucket",
        IN_PERIOD
    );
    let mut stmt = q(conn.prepare(&buckets_sql))?;
    let counted: BTreeMap<String, i64> = q(stmt.query_map(rusqlite::params![days], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
    }))?
    .collect::<Result<_, _>>()
    .map_err(|e| format!("Row error: {}", e))?;
    let duration_buckets = ["lt15", "15to30", "30to60", "60to120", "gt120"]
        .iter()
        .map(|key| DurationBucket {
            key: key.to_string(),
            count: counted.get(*key).copied().unwrap_or(0),
        })
        .collect();

    let work_by_project = ranked(
        conn,
        &format!(
            "SELECT p.id, p.name, p.color, SUM(s.duration_seconds) AS total
             FROM sessions s INNER JOIN projects p ON p.id = s.project_id
             WHERE s.type = 'WORK' AND {} GROUP BY p.id ORDER BY total DESC",
            IN_PERIOD
        ),
        days,
    )?;
    let study_by_tag = ranked(
        conn,
        &format!(
            "SELECT t.id, t.name, t.color, SUM(s.duration_seconds) AS total
             FROM sessions s
             INNER JOIN session_tags st ON st.session_id = s.id
             INNER JOIN tags t ON t.id = st.tag_id
             WHERE s.type = 'STUDY' AND {} GROUP BY t.id ORDER BY total DESC",
            IN_PERIOD
        ),
        days,
    )?;

    Ok(PeriodStats {
        days,
        session_count,
        work_seconds,
        study_seconds,
        avg_duration_seconds: avg_duration.round() as i64,
        avg_rating: avg_rating.map(|r| (r * 10.0).round() / 10.0),
        weekly: weekly(conn, days)?,
        hourly,
        duration_buckets,
        work_by_project,
        study_by_tag,
    })
}

/// Stats for the last `days` days (None = all time).
#[tauri::command(async)]
pub fn get_period_stats(db: State<'_, DbPool>, days: Option<i64>) -> Result<PeriodStats, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    period_stats_inner(&conn, days)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migrations;

    fn setup() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        conn.execute_batch(migrations::CREATE_TABLES).unwrap();
        conn.execute("INSERT INTO projects (name, color) VALUES ('App', '#111111')", []).unwrap();
        conn.execute("INSERT INTO tags (name, color) VALUES ('Rust', '#222222')", []).unwrap();
        conn
    }

    /// Inserts a COMPLETED session started `days_ago` days ago at local noon.
    fn insert(conn: &Connection, kind: &str, days_ago: i64, seconds: i64, rating: Option<i64>) -> i64 {
        conn.execute(
            "INSERT INTO sessions (type, project_id, timer_mode, status, duration_seconds, started_at, rating)
             VALUES (?1, ?2, 'PROGRESSIVE', 'COMPLETED', ?3,
                     strftime('%Y-%m-%dT%H:%M:%SZ', datetime(DATE('now','localtime','-' || ?4 || ' days') || ' 12:00:00', 'utc')),
                     ?5)",
            rusqlite::params![kind, if kind == "WORK" { Some(1) } else { None }, seconds, days_ago, rating],
        )
        .unwrap();
        let id = conn.last_insert_rowid();
        if kind == "STUDY" {
            conn.execute("INSERT INTO session_tags (session_id, tag_id) VALUES (?1, 1)", rusqlite::params![id]).unwrap();
        }
        id
    }

    #[test]
    fn tc_ps01_period_filters_sessions() {
        let conn = setup();
        insert(&conn, "WORK", 1, 3600, Some(4));
        insert(&conn, "WORK", 20, 1800, Some(2));
        insert(&conn, "STUDY", 100, 600, None);

        let week = period_stats_inner(&conn, Some(7)).unwrap();
        assert_eq!((week.session_count, week.work_seconds), (1, 3600));
        let month = period_stats_inner(&conn, Some(30)).unwrap();
        assert_eq!((month.session_count, month.work_seconds, month.study_seconds), (2, 5400, 0));
        let all = period_stats_inner(&conn, None).unwrap();
        assert_eq!((all.session_count, all.study_seconds), (3, 600));
        assert_eq!(all.avg_rating, Some(3.0), "sessions without a rating are ignored");
    }

    #[test]
    fn tc_ps02_other_statuses_are_ignored() {
        let conn = setup();
        conn.execute(
            "INSERT INTO sessions (type, project_id, timer_mode, status, duration_seconds, started_at)
             VALUES ('WORK', 1, 'PROGRESSIVE', 'CANCELLED', 999, datetime('now'))",
            [],
        )
        .unwrap();
        assert_eq!(period_stats_inner(&conn, None).unwrap().session_count, 0);
    }

    #[test]
    fn tc_ps03_duration_buckets_cover_all_ranges() {
        let conn = setup();
        for secs in [600, 1200, 2400, 5400, 9000, 9000] {
            insert(&conn, "WORK", 0, secs, None);
        }
        let stats = period_stats_inner(&conn, Some(30)).unwrap();
        let counts: Vec<(String, i64)> = stats.duration_buckets.iter().map(|b| (b.key.clone(), b.count)).collect();
        assert_eq!(
            counts,
            vec![
                ("lt15".to_string(), 1),
                ("15to30".to_string(), 1),
                ("30to60".to_string(), 1),
                ("60to120".to_string(), 1),
                ("gt120".to_string(), 2),
            ]
        );
    }

    #[test]
    fn tc_ps04_weekly_fills_empty_weeks_up_to_this_one() {
        let conn = setup();
        insert(&conn, "WORK", 0, 3600, Some(5));
        insert(&conn, "STUDY", 0, 1800, Some(3));
        let stats = period_stats_inner(&conn, Some(30)).unwrap();

        assert!(stats.weekly.len() >= 5, "30 days span at least 5 calendar weeks");
        let last = stats.weekly.last().unwrap();
        assert_eq!((last.work_seconds, last.study_seconds, last.session_count), (3600, 1800, 2));
        assert_eq!(last.avg_rating, Some(4.0));
        assert!(stats.weekly[..stats.weekly.len() - 1].iter().all(|w| w.session_count == 0));
        // Weeks are 7 days apart.
        let a = NaiveDate::parse_from_str(&stats.weekly[0].week_start, "%Y-%m-%d").unwrap();
        let b = NaiveDate::parse_from_str(&stats.weekly[1].week_start, "%Y-%m-%d").unwrap();
        assert_eq!((b - a).num_days(), 7);
        assert_eq!(a.weekday().num_days_from_monday(), 0, "weeks start on Monday");
    }

    #[test]
    fn tc_ps05_hourly_cells_use_monday_zero_and_local_hour() {
        let conn = setup();
        insert(&conn, "WORK", 0, 3600, None);
        insert(&conn, "WORK", 0, 1800, None);
        let stats = period_stats_inner(&conn, Some(7)).unwrap();

        assert_eq!(stats.hourly.len(), 1, "same weekday and hour are merged");
        let cell = &stats.hourly[0];
        assert_eq!(cell.hour, 12);
        assert_eq!(cell.seconds, 5400);
        let expected = chrono::Local::now().date_naive().weekday().num_days_from_monday() as i64;
        assert_eq!(cell.weekday, expected);
    }

    #[test]
    fn tc_ps06_rankings_split_projects_and_tags() {
        let conn = setup();
        insert(&conn, "WORK", 1, 3600, None);
        insert(&conn, "STUDY", 1, 1200, None);
        let stats = period_stats_inner(&conn, Some(30)).unwrap();

        assert_eq!(stats.work_by_project.len(), 1);
        assert_eq!(stats.work_by_project[0].name, "App");
        assert_eq!(stats.work_by_project[0].seconds, 3600);
        assert_eq!(stats.study_by_tag.len(), 1);
        assert_eq!(stats.study_by_tag[0].seconds, 1200);
    }

    #[test]
    fn tc_ps07_invalid_period_is_an_error_and_empty_db_is_fine() {
        let conn = setup();
        assert!(period_stats_inner(&conn, Some(0)).is_err());
        let stats = period_stats_inner(&conn, None).unwrap();
        assert_eq!(stats.session_count, 0);
        assert_eq!(stats.avg_rating, None);
        assert!(stats.hourly.is_empty());
        assert_eq!(stats.duration_buckets.len(), 5);
        assert_eq!(stats.weekly.len(), 1, "an empty history still has the current week");
    }
}
