// crewmap — monitor commands (v0.6).
//
// IPC bridge for the live-monitor module. Three commands:
//
//   monitor_start { canvasId }            → tail watcher on ~/.claude/projects/
//   monitor_stop                          → join the background thread
//   monitor_node_states { canvasId }      → Record<nodeId, MonitorState>
//   monitor_session_for_node { canvasId,  → ActivityEntry[] for the timeline panel
//                              nodeId }
//
// Emits two events:
//   monitor:session-activity-changed       → tell renderer to re-fetch node states
//   monitor:error                          → notify thread / fs watch failure
//
// SECURITY POSTURE: this command file is the ONLY IPC surface for the monitor
// module. The renderer cannot pass a JSONL path directly — every command starts
// from a canvasId (DB-resolved) and lets the monitor module compute the JSONL
// dir from `~/.claude/projects/<encoded-canvas-root>/`. Path traversal is
// structurally impossible.
//
// All renderer-visible payloads come from `monitor::ActivityEntry` which is
// metadata-only by construction (see monitor/mod.rs PRIVACY POSTURE block).

use crate::db::queries;
use crate::monitor::{self, ActivityEntry, MonitorIndex, MonitorState, NodeRef};
use crate::state::AppState;
use notify::RecursiveMode;
use notify_debouncer_mini::{new_debouncer, DebounceEventResult};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::channel;
use std::sync::Arc;
use std::thread;
use std::time::{Duration, SystemTime};
use tauri::{Emitter, State};

const MONITOR_DEBOUNCE_MS: u64 = 400; // a bit longer than file-watcher; JSONLs append rapidly
const NODES_CACHE_LIMIT: usize = 5_000; // sanity cap

// ============================================================================
// AppState slot
// ============================================================================

pub struct MonitorSession {
    pub canvas_id: String,
    pub canvas_root: PathBuf,
    pub index: Arc<Mutex<MonitorIndex>>,
    pub stop: Arc<AtomicBool>,
}

// ============================================================================
// Request / response payloads
// ============================================================================

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorStartRequest {
    pub canvas_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorStartResponse {
    pub canvas_id: String,
    pub ok: bool,
    /// True if `~/.claude/projects/<encoded-canvas-root>/` exists. False means
    /// the monitor is running but has nothing to read yet (the user hasn't
    /// run Claude Code against this folder).
    pub project_dir_present: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorStopResponse {
    pub ok: bool,
    pub was_running: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorStatesRequest {
    pub canvas_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorStatesResponse {
    /// nodeId → state. Nodes not in the map default to Gray.
    pub states: HashMap<String, MonitorState>,
    /// Convenience: ms-since-epoch of the last index rebuild.
    pub computed_at_ms: u64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorTimelineRequest {
    pub canvas_id: String,
    pub node_id: String,
    pub limit: Option<u32>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorTimelineResponse {
    pub entries: Vec<ActivityEntry>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityChangedPayload {
    pub canvas_id: String,
}

// ============================================================================
// Commands
// ============================================================================

#[tauri::command]
pub fn monitor_start(
    req: MonitorStartRequest,
    state: State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<MonitorStartResponse, String> {
    // Resolve canvas.path from the DB. Renderer never supplies a path directly.
    let canvas_root = {
        let conn = state.db.lock();
        let canvas = queries::get_canvas(&conn, &req.canvas_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("unknown canvas: {}", req.canvas_id))?;
        drop(conn);
        PathBuf::from(canvas.path)
    };

    // Idempotent: stop any existing monitor first.
    stop_inner(&state);

    // Resolve ~/.claude/projects/ — if missing, we still start (and emit
    // a single error event) so the renderer can show "monitor offline".
    let Some(projects_dir) = monitor::claude_projects_dir() else {
        let _ = app.emit(
            "monitor:error",
            serde_json::json!({
                "canvasId": req.canvas_id,
                "message": "~/.claude/projects/ not found — monitor inactive"
            }),
        );
        // Still create a session record so monitor_node_states is a no-op rather
        // than an error.
        *state.monitor.lock() = Some(MonitorSession {
            canvas_id: req.canvas_id.clone(),
            canvas_root: canvas_root.clone(),
            index: Arc::new(Mutex::new(MonitorIndex::default())),
            stop: Arc::new(AtomicBool::new(false)),
        });
        return Ok(MonitorStartResponse {
            canvas_id: req.canvas_id,
            ok: true,
            project_dir_present: false,
        });
    };

    // Initial scan.
    let index = Arc::new(Mutex::new(MonitorIndex::default()));
    index.lock().rebuild_for_canvas(&canvas_root);

    // Spawn debounced watcher on the projects dir.
    let stop_flag = Arc::new(AtomicBool::new(false));
    let canvas_id = req.canvas_id.clone();
    let canvas_root_for_thread = canvas_root.clone();
    let index_for_thread = index.clone();
    let stop_for_thread = stop_flag.clone();
    let app_for_thread = app.clone();

    let (tx, rx) = channel::<DebounceEventResult>();
    let mut debouncer = match new_debouncer(Duration::from_millis(MONITOR_DEBOUNCE_MS), move |res| {
        let _ = tx.send(res);
    }) {
        Ok(d) => d,
        Err(e) => return Err(format!("monitor debouncer init failed: {}", e)),
    };

    if let Err(e) = debouncer
        .watcher()
        .watch(&projects_dir, RecursiveMode::Recursive)
    {
        return Err(format!("monitor watch start failed: {}", e));
    }

    thread::spawn(move || {
        // Keep the debouncer alive for the lifetime of this thread.
        let _d = debouncer;
        let project_dir_present = monitor::project_dir_for_canvas(&canvas_root_for_thread).is_some();
        if project_dir_present {
            // Emit one initial event so the renderer's first node-state fetch
            // sees the seeded data.
            let _ = app_for_thread.emit(
                "monitor:session-activity-changed",
                ActivityChangedPayload {
                    canvas_id: canvas_id.clone(),
                },
            );
        }
        loop {
            if stop_for_thread.load(Ordering::Relaxed) {
                break;
            }
            match rx.recv_timeout(Duration::from_millis(500)) {
                Ok(Ok(_events)) => {
                    // Coalesce: rebuild once per debounce window rather than
                    // per-event. Cheaper for high-frequency JSONL appends.
                    index_for_thread.lock().rebuild_for_canvas(&canvas_root_for_thread);
                    let _ = app_for_thread.emit(
                        "monitor:session-activity-changed",
                        ActivityChangedPayload {
                            canvas_id: canvas_id.clone(),
                        },
                    );
                }
                Ok(Err(err)) => {
                    let _ = app_for_thread.emit(
                        "monitor:error",
                        serde_json::json!({
                            "canvasId": canvas_id,
                            "message": err.to_string(),
                        }),
                    );
                }
                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
                    // Loop back to check stop flag.
                }
                Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                    break;
                }
            }
        }
    });

    let project_dir_present = monitor::project_dir_for_canvas(&canvas_root).is_some();
    *state.monitor.lock() = Some(MonitorSession {
        canvas_id: req.canvas_id.clone(),
        canvas_root,
        index,
        stop: stop_flag,
    });

    Ok(MonitorStartResponse {
        canvas_id: req.canvas_id,
        ok: true,
        project_dir_present,
    })
}

#[tauri::command]
pub fn monitor_stop(state: State<'_, AppState>) -> Result<MonitorStopResponse, String> {
    let was_running = stop_inner(&state);
    Ok(MonitorStopResponse {
        ok: true,
        was_running,
    })
}

fn stop_inner(state: &State<'_, AppState>) -> bool {
    let session = state.monitor.lock().take();
    match session {
        Some(s) => {
            s.stop.store(true, Ordering::Relaxed);
            true
        }
        None => false,
    }
}

#[tauri::command]
pub fn monitor_node_states(
    req: MonitorStatesRequest,
    state: State<'_, AppState>,
) -> Result<MonitorStatesResponse, String> {
    // Pull the index from AppState — if no monitor is running, return empty.
    let index = {
        let guard = state.monitor.lock();
        match guard.as_ref() {
            Some(s) if s.canvas_id == req.canvas_id => s.index.clone(),
            _ => {
                return Ok(MonitorStatesResponse {
                    states: HashMap::new(),
                    computed_at_ms: epoch_ms_now(),
                });
            }
        }
    };

    // Pull nodes for this canvas.
    let conn = state.db.lock();
    let nodes = queries::nodes_for_canvas(&conn, &req.canvas_id).map_err(|e| e.to_string())?;
    drop(conn);

    if nodes.len() > NODES_CACHE_LIMIT {
        return Err(format!(
            "monitor: canvas has {} nodes (limit {}); refusing to classify",
            nodes.len(),
            NODES_CACHE_LIMIT
        ));
    }

    let node_refs: Vec<NodeRef<'_>> = nodes
        .iter()
        .map(|n| NodeRef {
            id: n.id.as_str(),
            name: n.name.as_str(),
        })
        .collect();

    let idx = index.lock();
    let states = idx.classify_nodes(&node_refs, SystemTime::now());

    Ok(MonitorStatesResponse {
        states,
        computed_at_ms: epoch_ms_now(),
    })
}

#[tauri::command]
pub fn monitor_session_for_node(
    req: MonitorTimelineRequest,
    state: State<'_, AppState>,
) -> Result<MonitorTimelineResponse, String> {
    let index = {
        let guard = state.monitor.lock();
        match guard.as_ref() {
            Some(s) if s.canvas_id == req.canvas_id => s.index.clone(),
            _ => {
                return Ok(MonitorTimelineResponse {
                    entries: Vec::new(),
                });
            }
        }
    };

    // Resolve the node name from the DB (renderer supplies an id only — name is
    // re-fetched server-side so a malicious renderer can't bait the heuristic
    // with a different display string).
    let node_name = {
        let conn = state.db.lock();
        let n = queries::get_node(&conn, &req.node_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("unknown node: {}", req.node_id))?;
        drop(conn);
        n.name
    };

    let limit = req.limit.map(|l| l as usize).unwrap_or(10).min(50);
    let entries = index.lock().recent_for_node(&node_name, limit);
    Ok(MonitorTimelineResponse { entries })
}

fn epoch_ms_now() -> u64 {
    SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

// ============================================================================
// Tests — IPC payload shape sanity. Heavy lifting is in monitor::tests.
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn monitor_state_serializes_lowercase() {
        let s = serde_json::to_string(&MonitorState::Green).unwrap();
        assert_eq!(s, "\"green\"");
        let s = serde_json::to_string(&MonitorState::Gray).unwrap();
        assert_eq!(s, "\"gray\"");
    }

    #[test]
    fn activity_entry_carries_no_body_fields() {
        // Compile-time-ish: ActivityEntry fields are timestamp, tool,
        // subagent_type, skill, is_error, session_id. No "text", "thinking",
        // "prompt", "content".
        let e = ActivityEntry {
            timestamp: "t".into(),
            tool: "Bash".into(),
            subagent_type: String::new(),
            skill: String::new(),
            is_error: false,
            session_id: "s".into(),
        };
        let blob = serde_json::to_string(&e).unwrap();
        // The serialized field set is fixed by the struct — adding a leaky
        // field would require modifying monitor/mod.rs which would surface
        // here.
        for forbidden in &["prompt", "thinking", "text", "content", "command", "input"] {
            assert!(
                !blob.contains(forbidden),
                "ActivityEntry leaked field: {}",
                forbidden
            );
        }
    }
}
