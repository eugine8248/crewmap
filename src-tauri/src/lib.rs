// crewmap — Tauri 2 shell entry point.
//
// Single source of truth for plugin registration + IPC command wiring.
// Mobile-ready per Tauri v2 idiom: #[cfg_attr(mobile, tauri::mobile_entry_point)]
// and lib.rs holds run() while main.rs is a one-liner.
//
// See _meta/idioms/rust-tauri-patterns/SKILL.md for the v2 footguns this
// pattern avoids.

pub mod db;
pub mod error;
pub mod monitor;
pub mod scanner;
pub mod state;
pub mod commands;
pub mod watcher;

use parking_lot::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        // tauri-plugin-shell retained (no business calls now, but plugin
        // initialisation is cheap and other Tauri APIs may still rely on it).
        .plugin(tauri_plugin_shell::init())
        // v0.2: opener replaces the deprecated tauri-plugin-shell::open path.
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // Resolve app-data-dir (created if missing) and open the SQLite DB.
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data dir");
            std::fs::create_dir_all(&app_data_dir).ok();
            let db_path = app_data_dir.join("crewmap.db");
            let conn = db::open(&db_path).expect("failed to open crewmap.db");
            db::migrate(&conn).expect("failed to run crewmap.db migrations");

            app.manage(state::AppState {
                db: Mutex::new(conn),
                watcher: Mutex::new(None),
                monitor: Mutex::new(None),
            });
            Ok(())
        })
        // IMPORTANT (per Tauri idiom §1a): one command per line, do NOT let
        // cargo fmt collapse this list — the macro reads left-to-right and
        // silent drops on reorder are a known v2 trap.
        .invoke_handler(tauri::generate_handler![
            commands::workspace::workspace_pick_folder,
            commands::workspace::workspace_open_root,
            commands::workspace::workspace_list_recent,
            commands::scan::scan_run,
            commands::node::nodes_list,
            commands::node::nodes_get,
            commands::node::nodes_get_body,
            commands::edge::edges_list,
            // v0.3 — user-drawn edges
            commands::edge::edges_create,
            commands::edge::edges_delete,
            commands::layout::layout_load,
            commands::layout::layout_save_bulk,
            // v1.0.1 — Reset Layout affordance (wipes stored positions for a canvas)
            commands::layout::layout_reset,
            commands::shell_ext::node_open_in_editor,
            commands::shell_ext::node_reveal_in_explorer,
            commands::preferences::preferences_get,
            commands::preferences::preferences_set,
            // v0.2 — file watcher
            commands::watcher::watcher_start,
            commands::watcher::watcher_stop,
            // v0.4 — dispatch actions (fire + status update)
            commands::dispatch::dispatch_fire,
            commands::dispatch::dispatch_update_status,
            // v0.5 — read agents-root concerns.md for the in-app concerns view
            commands::concerns::concerns_read,
            // v0.6 — live monitor: read ~/.claude/projects/ JSONLs, surface
            // session activity → node-state map on the canvas. Metadata-only.
            commands::monitor::monitor_start,
            commands::monitor::monitor_stop,
            commands::monitor::monitor_node_states,
            commands::monitor::monitor_session_for_node,
        ])
        .run(tauri::generate_context!())
        .expect("error while running crewmap");
}
