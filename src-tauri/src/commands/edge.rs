// crewmap — edge commands.
//
// v0.3 added `edges_create` + `edges_delete` for user-drawn edges. Scanner-
// derived edges stay flowing through `scan_run` → `upsert_edges_bulk`; user
// edges land here.

use crate::db::queries;
use crate::error::AppError;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::State;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgesListRequest {
    pub canvas_id: String,
}

#[tauri::command]
pub fn edges_list(
    req: EdgesListRequest,
    state: State<'_, AppState>,
) -> Result<Vec<queries::EdgeRow>, String> {
    let conn = state.db.lock();
    let rows = queries::edges_for_canvas(&conn, &req.canvas_id).map_err(|e| e.to_string())?;
    drop(conn);
    Ok(rows)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgesCreateRequest {
    pub canvas_id: String,
    pub source_id: String,
    pub target_id: String,
    /// One of 'dispatch' | 'handoff' | 'escalation'. User-drawn edges may not
    /// be 'containment' or 'reference' (those are scanner-only concepts).
    #[serde(rename = "type")]
    pub kind: String,
}

#[tauri::command]
pub fn edges_create(
    req: EdgesCreateRequest,
    state: State<'_, AppState>,
) -> Result<queries::EdgeRow, String> {
    // Validate kind — keep the surface tight so the UI can't accidentally
    // insert containment/reference user-edges that the scanner would then
    // ignore on re-scan.
    let allowed = ["dispatch", "handoff", "escalation"];
    if !allowed.contains(&req.kind.as_str()) {
        return Err(
            AppError::InvalidArg(format!(
                "edge kind must be one of {:?}, got: {}",
                allowed, req.kind
            ))
            .to_string(),
        );
    }
    if req.source_id == req.target_id {
        return Err(AppError::InvalidArg("self-edges are not allowed".to_string()).to_string());
    }

    // Stable id: sha256(source|target|kind|'user') — keeps idempotency if the
    // same user-edge is drawn twice (it just upserts).
    let id = edge_id(&req.source_id, &req.target_id, &req.kind);
    let row = queries::EdgeRow {
        id,
        canvas_id: req.canvas_id,
        source_id: req.source_id,
        target_id: req.target_id,
        kind: req.kind,
        derived_from: Some("user".to_string()),
        metadata: serde_json::Value::Object(serde_json::Map::new()),
        source: "user".to_string(),
    };

    let conn = state.db.lock();
    queries::insert_user_edge(&conn, &row).map_err(|e| e.to_string())?;
    drop(conn);
    Ok(row)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgesDeleteRequest {
    pub edge_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgesDeleteResponse {
    pub deleted: usize,
}

#[tauri::command]
pub fn edges_delete(
    req: EdgesDeleteRequest,
    state: State<'_, AppState>,
) -> Result<EdgesDeleteResponse, String> {
    let conn = state.db.lock();
    let n = queries::delete_edge_by_id(&conn, &req.edge_id).map_err(|e| e.to_string())?;
    drop(conn);
    Ok(EdgesDeleteResponse { deleted: n })
}

fn edge_id(source_id: &str, target_id: &str, kind: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(source_id.as_bytes());
    hasher.update(b"|");
    hasher.update(target_id.as_bytes());
    hasher.update(b"|");
    hasher.update(kind.as_bytes());
    hasher.update(b"|user");
    let bytes = hasher.finalize();
    let hex: String = bytes.iter().map(|b| format!("{:02x}", b)).collect();
    hex[..16].to_string()
}
