// crewmap — OS shell extension commands.
//
//   node_open_in_editor      — launch system default for .md (usually VS Code
//                              or whatever is registered)
//   node_reveal_in_explorer  — open File Explorer / Finder / xdg-open on the
//                              file's parent dir
//
// v0.2: migrated from deprecated `tauri-plugin-shell::open` to
// `tauri-plugin-opener` per the v0.1 concerns.md entry.
//
// tauri-plugin-opener handles platform branching (Win ShellExecute /
// macOS `open` / Linux `xdg-open`). Business code stays clean — only
// this command and its capability allowlist mention the plugin.
//
// Frontend's `shell.os.openInEditor()` calls these commands.

use crate::db::queries;
use crate::error::AppError;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::Path;
use tauri::State;
use tauri_plugin_opener::OpenerExt;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenInEditorRequest {
    pub node_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpResponse {
    pub ok: bool,
}

#[tauri::command]
pub async fn node_open_in_editor(
    req: OpenInEditorRequest,
    state: State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<OpResponse, String> {
    let file_path = {
        let conn = state.db.lock();
        let row = queries::get_node(&conn, &req.node_id).map_err(|e| e.to_string())?;
        drop(conn);
        row.and_then(|r| r.file_path)
            .ok_or_else(|| AppError::PathNotFound(req.node_id.clone()).to_string())?
    };

    app.opener()
        .open_path(&file_path, None::<&str>)
        .map_err(|e| e.to_string())?;

    Ok(OpResponse { ok: true })
}

#[tauri::command]
pub async fn node_reveal_in_explorer(
    req: OpenInEditorRequest,
    state: State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<OpResponse, String> {
    let file_path = {
        let conn = state.db.lock();
        let row = queries::get_node(&conn, &req.node_id).map_err(|e| e.to_string())?;
        drop(conn);
        row.and_then(|r| r.file_path)
            .ok_or_else(|| AppError::PathNotFound(req.node_id.clone()).to_string())?
    };

    // Reveal the parent directory. tauri-plugin-opener's `reveal_item_in_dir`
    // would highlight the file itself in Explorer/Finder, but we keep parity
    // with v0.1 semantics (open parent folder) to avoid behaviour drift.
    let parent = Path::new(&file_path)
        .parent()
        .ok_or_else(|| "no parent directory".to_string())?
        .to_string_lossy()
        .to_string();

    app.opener()
        .open_path(&parent, None::<&str>)
        .map_err(|e| e.to_string())?;

    Ok(OpResponse { ok: true })
}
