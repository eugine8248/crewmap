// crewmap — node commands.
//
//   nodes_list      — all nodes for a canvas
//   nodes_get       — single node record (frontmatter, NO body)
//   nodes_get_body  — lazy read of the body from disk on demand

use crate::db::queries;
use crate::error::AppError;
use crate::scanner::frontmatter;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::Path;
use tauri::State;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NodesListRequest {
    pub canvas_id: String,
}

#[tauri::command]
pub fn nodes_list(
    req: NodesListRequest,
    state: State<'_, AppState>,
) -> Result<Vec<queries::NodeRow>, String> {
    let conn = state.db.lock();
    let rows = queries::nodes_for_canvas(&conn, &req.canvas_id).map_err(|e| e.to_string())?;
    drop(conn);
    Ok(rows)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NodesGetRequest {
    pub node_id: String,
}

#[tauri::command]
pub fn nodes_get(
    req: NodesGetRequest,
    state: State<'_, AppState>,
) -> Result<queries::NodeRow, String> {
    let conn = state.db.lock();
    let row = queries::get_node(&conn, &req.node_id).map_err(|e| e.to_string())?;
    drop(conn);
    row.ok_or_else(|| AppError::PathNotFound(req.node_id.clone()).to_string())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NodeBodyResponse {
    pub body: String,
}

#[tauri::command]
pub fn nodes_get_body(
    req: NodesGetRequest,
    state: State<'_, AppState>,
) -> Result<NodeBodyResponse, String> {
    let conn = state.db.lock();
    let row = queries::get_node(&conn, &req.node_id).map_err(|e| e.to_string())?;
    drop(conn);

    let row = row.ok_or_else(|| AppError::PathNotFound(req.node_id.clone()).to_string())?;
    let fp = row
        .file_path
        .ok_or_else(|| "node has no file_path (synthetic)".to_string())?;
    let body = frontmatter::read_body(Path::new(&fp)).map_err(|e| e.to_string())?;
    Ok(NodeBodyResponse { body })
}
