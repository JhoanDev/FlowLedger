//! System tray icon (open / new session / pause-resume / quit), a global
//! shortcut for pause-resume, and the tooltip that shows the running timer.
//! The tray only emits events; the frontend decides what they do.

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};

pub const TOGGLE_EVENT: &str = "session-toggle-requested";
pub const NEW_SESSION_EVENT: &str = "session-new-requested";
const TRAY_ID: &str = "main";

/// Text of the tray menu; follows the app language chosen at startup.
#[derive(Debug, PartialEq)]
pub struct TrayLabels {
    pub open: &'static str,
    pub new_session: &'static str,
    pub toggle: &'static str,
    pub quit: &'static str,
}

pub fn tray_labels(language: &str) -> TrayLabels {
    match language {
        "pt" => TrayLabels {
            open: "Abrir FlowLedger",
            new_session: "Nova sessão",
            toggle: "Pausar / retomar sessão",
            quit: "Sair",
        },
        _ => TrayLabels {
            open: "Open FlowLedger",
            new_session: "New session",
            toggle: "Pause / resume session",
            quit: "Quit",
        },
    }
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn setup_tray(app: &AppHandle, language: &str) -> tauri::Result<()> {
    let labels = tray_labels(language);
    let open = MenuItem::with_id(app, "open", labels.open, true, None::<&str>)?;
    let new_session = MenuItem::with_id(app, "new", labels.new_session, true, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle", labels.toggle, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", labels.quit, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &new_session, &toggle, &quit])?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .tooltip("FlowLedger")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_main_window(app),
            "new" => {
                show_main_window(app);
                let _ = app.emit(NEW_SESSION_EVENT, ());
            }
            "toggle" => {
                let _ = app.emit(TOGGLE_EVENT, ());
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

/// Shows the running timer in the tray tooltip (called by the frontend).
#[tauri::command]
pub fn set_tray_tooltip(app: AppHandle, text: String) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_tooltip(Some(text))
            .map_err(|e| format!("Tray error: {}", e))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tc_tray01_labels_follow_the_language() {
        assert_eq!(tray_labels("pt").quit, "Sair");
        assert_eq!(tray_labels("en").quit, "Quit");
    }

    #[test]
    fn tc_tray02_unknown_language_falls_back_to_english() {
        assert_eq!(tray_labels("es"), tray_labels("en"));
    }
}
