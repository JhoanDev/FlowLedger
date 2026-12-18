mod commands;
mod database;
mod error;
mod models;
mod tray;

use tauri::{Emitter, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Pause/resume the running session without bringing the window forward.
    let toggle_shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyP);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &toggle_shortcut && event.state() == ShortcutState::Pressed {
                        let _ = app.emit(tray::TOGGLE_EVENT, ());
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_log::Builder::default()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .setup(move |app| {
            let db = database::init_db(app)
                .map_err(|e| format!("Failed to initialize database: {}", e))?;
            let language = db
                .0
                .lock()
                .map(|conn| commands::settings::read_setting(&conn, "language", "en"))
                .unwrap_or_else(|_| "en".to_string());
            app.manage(db);

            // The tray and the shortcut are conveniences: failing must not stop the app.
            if let Err(e) = tray::setup_tray(app.handle(), &language) {
                log::warn!("Tray icon unavailable: {}", e);
            }
            if let Err(e) = app.global_shortcut().register(toggle_shortcut) {
                log::warn!("Global shortcut unavailable: {}", e);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Health
            commands::health::ping,
            // Projects
            commands::projects::get_projects,
            commands::projects::create_project,
            commands::projects::update_project,
            commands::projects::delete_project,
            commands::projects::archive_project,
            commands::projects::unarchive_project,
            // Tags
            commands::tags::get_tags,
            commands::tags::create_tag,
            commands::tags::update_tag,
            commands::tags::delete_tag,
            // Sessions
            commands::sessions::save_session,
            commands::sessions::save_session_review,
            commands::sessions::update_session,
            commands::sessions::get_session,
            commands::sessions::save_manual_session,
            commands::sessions::get_today_stats,
            commands::sessions::delete_session,
            commands::sessions::start_session,
            commands::sessions::update_session_progress,
            commands::sessions::complete_session,
            commands::sessions::cancel_session,
            commands::sessions::get_open_session,
            // Goals
            commands::goals::get_weekly_goals,
            commands::goals::create_weekly_goal,
            commands::goals::update_weekly_goal,
            commands::goals::delete_weekly_goal,
            commands::goals::clone_previous_week_goals,
            commands::goals::get_goal_progress,
            commands::goals::get_goals_summary,
            commands::goals::get_goals_history,
            // Stats & Analytics
            commands::stats::get_dashboard_stats,
            commands::stats::get_heatmap,
            commands::stats::get_work_distribution,
            commands::stats::get_study_distribution,
            commands::stats::get_top_rated_work,
            commands::stats::get_top_rated_study,
            commands::stats::get_streak_info,
            commands::stats::get_consistency_days,
            commands::stats::get_calendar_days,
            commands::stats::get_study_tag_ranking,
            commands::period_stats::get_period_stats,
            commands::export::export_sessions_csv,
            tray::set_tray_tooltip,
            // Dashboard / Activities
            commands::dashboard::get_recent_activities,
            commands::dashboard::get_activities_by_date,
            commands::dashboard::get_activities_by_project,
            commands::dashboard::get_activities_by_tag,
            // Settings
            commands::settings::get_settings,
            commands::settings::update_settings,
            commands::settings::export_data_vault,
            commands::settings::import_data_vault,
            commands::settings::wipe_all_data,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
