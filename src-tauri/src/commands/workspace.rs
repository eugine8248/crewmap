// crewmap — workspace commands.
//
//   workspace_pick_folder  — IPC convenience over plugin-dialog (we proxy
//                            via the frontend's `shell.dialog.openFolder()` —
//                            BUT keeping this command means JS-only callers
//                            don't need the plugin direct).
//   workspace_open_root    — register/load a canvas record for the given root
//   workspace_list_recent  — return the recently opened canvas paths
//
// We keep dialog usage on the frontend side via the JS plugin (cleaner) but
// expose a convenience here that always returns null in v0.1 (frontend uses
// plugin directly).

use crate::db::queries;
use crate::error::AppError;
use crate::scanner::walker::stable_id;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::Path;
use tauri::State;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PickFolderResponse {
    pub path: Option<String>,
}

#[tauri::command]
pub fn workspace_pick_folder() -> Result<PickFolderResponse, String> {
    // The actual folder-picker UI is invoked from the JS side via the
    // tauri-plugin-dialog JS API for a richer UX (cancellation handling,
    // typed result). This command is kept for IPC-only callers (none in
    // v0.1) and always returns null.
    Ok(PickFolderResponse { path: None })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenRootRequest {
    pub path: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenRootResponse {
    pub canvas_id: String,
}

#[tauri::command]
pub fn workspace_open_root(
    req: OpenRootRequest,
    state: State<'_, AppState>,
) -> Result<OpenRootResponse, String> {
    let path = Path::new(&req.path);
    if !path.exists() {
        return Err(AppError::PathNotFound(req.path.clone()).to_string());
    }
    if !path.is_dir() {
        return Err(AppError::InvalidArg(format!("not a directory: {}", req.path)).to_string());
    }

    let canvas_id = stable_id(path);
    let label = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("crewmap")
        .to_string();

    let conn = state.db.lock();
    queries::upsert_canvas(&conn, &canvas_id, &req.path, &label).map_err(|e| e.to_string())?;
    drop(conn);

    Ok(OpenRootResponse { canvas_id })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ListRecentResponse {
    pub canvases: Vec<RecentCanvas>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentCanvas {
    pub canvas_id: String,
    pub path: String,
    pub label: String,
    pub last_opened_at: String,
}

#[tauri::command]
pub fn workspace_list_recent(state: State<'_, AppState>) -> Result<ListRecentResponse, String> {
    let conn = state.db.lock();
    let rows = queries::list_recent_canvases(&conn, 5).map_err(|e| e.to_string())?;
    drop(conn);
    Ok(ListRecentResponse {
        canvases: rows
            .into_iter()
            .map(|r| RecentCanvas {
                canvas_id: r.id,
                path: r.path,
                label: r.label,
                last_opened_at: r.last_opened_at,
            })
            .collect(),
    })
}
