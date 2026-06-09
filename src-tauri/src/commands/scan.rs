// crewmap — scan command.
//
// scan_run is synchronous in v0.1 (small file counts; ~100-300 .md files for
// the user's actual stack). For the v0.1 budget this comfortably fits in
// <1s on a warm filesystem.
//
// Future: emit `scan:progress` events from a background task. Stubbed out
// in v0.1 since the scan is fast enough that the UI never sees a spinner.

use crate::db::queries;
use crate::error::AppError;
use crate::scanner;
use crate::state::AppState;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::time::Instant;
use tauri::State;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanRunRequest {
    pub canvas_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanRunResponse {
    pub canvas_id: String,
    pub scanned_at: String,
    pub node_count: usize,
    pub edge_count: usize,
    pub duration_ms: u128,
}

#[tauri::command]
pub fn scan_run(
    req: ScanRunRequest,
    state: State<'_, AppState>,
) -> Result<ScanRunResponse, String> {
    let start = Instant::now();

    // Look up the canvas's path.
    let path_str = {
        let conn = state.db.lock();
        let canvas = queries::get_canvas(&conn, &req.canvas_id).map_err(|e| e.to_string())?;
        drop(conn);
        match canvas {
            Some(c) => c.path,
            None => {
                return Err(AppError::InvalidArg(format!(
                    "unknown canvas: {}",
                    req.canvas_id
                ))
                .to_string());
            }
        }
    };

    // Run the scan (no lock held during this — pure FS work).
    let result = scanner::run(Path::new(&path_str), &req.canvas_id).map_err(|e| e.to_string())?;

    let node_count = result.nodes.len();
    let edge_count = result.edges.len();
    let current_node_ids: Vec<String> = result.nodes.iter().map(|n| n.id.clone()).collect();

    // Persist:
    //   1. Wipe ONLY derived edges (v0.3 guard — user-drawn edges survive
    //      re-scan). See db::queries::delete_derived_edges_for_canvas.
    //   2. Delete nodes no longer on disk (user-drawn edges whose endpoint
    //      vanishes get cascaded via the edges FK ON DELETE CASCADE).
    //   3. Upsert nodes + derived edges.
    let mut conn = state.db.lock();
    queries::delete_derived_edges_for_canvas(&conn, &req.canvas_id).map_err(|e| e.to_string())?;
    queries::delete_nodes_not_in_set(&conn, &req.canvas_id, &current_node_ids)
        .map_err(|e| e.to_string())?;
    queries::upsert_nodes_bulk(&mut conn, &result.nodes).map_err(|e| e.to_string())?;
    queries::upsert_edges_bulk(&mut conn, &result.edges).map_err(|e| e.to_string())?;
    queries::touch_canvas_scanned(&conn, &req.canvas_id).map_err(|e| e.to_string())?;
    drop(conn);

    Ok(ScanRunResponse {
        canvas_id: req.canvas_id,
        scanned_at: Utc::now().to_rfc3339(),
        node_count,
        edge_count,
        duration_ms: start.elapsed().as_millis(),
    })
}
