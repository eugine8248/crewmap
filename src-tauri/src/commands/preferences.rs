// crewmap — preferences commands.
//
// Key/value store. Values are JSON-stringified strings on disk; the IPC
// boundary accepts them as `serde_json::Value` for convenience.

use crate::db::queries;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreferencesGetResponse {
    /// 'system' | 'dark' | 'light'
    pub theme: String,
    pub sidebar_collapsed: bool,
    pub detail_pane_open: bool,
}

#[tauri::command]
pub fn preferences_get(state: State<'_, AppState>) -> Result<PreferencesGetResponse, String> {
    let conn = state.db.lock();
    let theme = queries::pref_get(&conn, "theme")
        .map_err(|e| e.to_string())?
        .unwrap_or_else(|| "system".to_string());
    let sidebar = queries::pref_get(&conn, "sidebar_collapsed")
        .map_err(|e| e.to_string())?
        .map(|v| v == "true")
        .unwrap_or(false);
    let detail = queries::pref_get(&conn, "detail_pane_open")
        .map_err(|e| e.to_string())?
        .map(|v| v == "true")
        .unwrap_or(true);
    drop(conn);
    Ok(PreferencesGetResponse {
        theme,
        sidebar_collapsed: sidebar,
        detail_pane_open: detail,
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreferencesSetRequest {
    pub key: String,
    pub value: serde_json::Value,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreferencesSetResponse {
    pub ok: bool,
}

#[tauri::command]
pub fn preferences_set(
    req: PreferencesSetRequest,
    state: State<'_, AppState>,
) -> Result<PreferencesSetResponse, String> {
    let conn = state.db.lock();
    let v_str = match &req.value {
        serde_json::Value::String(s) => s.clone(),
        serde_json::Value::Bool(b) => b.to_string(),
        serde_json::Value::Number(n) => n.to_string(),
        other => other.to_string(),
    };
    queries::pref_set(&conn, &req.key, &v_str).map_err(|e| e.to_string())?;
    drop(conn);
    Ok(PreferencesSetResponse { ok: true })
}
