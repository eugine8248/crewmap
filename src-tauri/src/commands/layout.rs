// crewmap — layout commands.
//
//   layout_load       — return saved Layout[] for a canvas
//   layout_save_bulk  — bulk upsert (transactional)

use crate::db::queries::{self, LayoutRow};
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutLoadRequest {
    pub canvas_id: String,
}

#[tauri::command]
pub fn layout_load(
    req: LayoutLoadRequest,
    state: State<'_, AppState>,
) -> Result<Vec<LayoutRow>, String> {
    let conn = state.db.lock();
    let rows = queries::layouts_for_canvas(&conn, &req.canvas_id).map_err(|e| e.to_string())?;
    drop(conn);
    Ok(rows)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutSaveBulkRequest {
    pub canvas_id: String,
    pub layouts: Vec<LayoutRow>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutSaveBulkResponse {
    pub saved: usize,
}

#[tauri::command]
pub fn layout_save_bulk(
    req: LayoutSaveBulkRequest,
    state: State<'_, AppState>,
) -> Result<LayoutSaveBulkResponse, String> {
    let mut conn = state.db.lock();
    let saved = queries::save_layouts_bulk(&mut conn, &req.canvas_id, &req.layouts)
        .map_err(|e| e.to_string())?;
    drop(conn);
    Ok(LayoutSaveBulkResponse { saved })
}

// v1.0.1 — Reset Layout UI affordance backend.
//
//   layout_reset — wipe all stored layout rows for a canvas so the next
//                  render recomputes positions via layoutByCategory.

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutResetRequest {
    pub canvas_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutResetResponse {
    pub removed: usize,
}

#[tauri::command]
pub fn layout_reset(
    req: LayoutResetRequest,
    state: State<'_, AppState>,
) -> Result<LayoutResetResponse, String> {
    let conn = state.db.lock();
    let removed = queries::delete_layouts_for_canvas(&conn, &req.canvas_id)
        .map_err(|e| e.to_string())?;
    drop(conn);
    Ok(LayoutResetResponse { removed })
}
