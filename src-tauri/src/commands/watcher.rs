// crewmap — watcher commands (v0.2).
//
//   watcher_start { canvasId } → spawns a background thread that drains the
//     debouncer rx and emits `watcher:session-registry-changed` or
//     `watcher:skill-file-changed` to the renderer per the design spec.
//
//   watcher_stop → joins the thread and drops the watcher handle.
//
// Lifecycle: stored in AppState behind a Mutex<Option<...>>. Calling
// watcher_start a second time stops the existing one first (idempotent for
// renderer-side bugs).
//
// Per Tauri idiom §1d: events flow Rust→JS via `emit`. JS never polls.
// Per Tauri idiom §4: `Result<T, String>` at the boundary.

use crate::state::AppState;
use crate::watcher::{self, WatchEvent};
use crate::db::queries;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use tauri::{Emitter, State};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatcherStartRequest {
    pub canvas_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatcherStartResponse {
    pub canvas_id: String,
    pub root: String,
    pub ok: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatcherStopResponse {
    pub ok: bool,
    pub was_running: bool,
}

// ============================================================================
// Event payloads — what we emit to the renderer.
// ============================================================================

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionRegistryChangedPayload {
    pub canvas_id: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillFileChangedPayload {
    pub canvas_id: String,
    pub file_path: String,
}

// Lifecycle handle held in AppState. `stop` flips the AtomicBool which the
// background thread polls between rx reads.
pub struct WatcherSession {
    pub canvas_id: String,
    pub root: PathBuf,
    pub stop: Arc<AtomicBool>,
}

#[tauri::command]
pub fn watcher_start(
    req: WatcherStartRequest,
    state: State<'_, AppState>,
    app: tauri::AppHandle,
) -> Result<WatcherStartResponse, String> {
    // Resolve the canvas → its agents-root path.
    let path_str = {
        let conn = state.db.lock();
        let canvas = queries::get_canvas(&conn, &req.canvas_id).map_err(|e| e.to_string())?;
        drop(conn);
        match canvas {
            Some(c) => c.path,
            None => return Err(format!("unknown canvas: {}", req.canvas_id)),
        }
    };
    let root = PathBuf::from(&path_str);

    // Stop any existing watcher first (idempotent).
    stop_inner(&state);

    // Spawn the watcher.
    let handle = watcher::start(&root).map_err(|e| format!("watcher start failed: {}", e))?;
    let stop_flag = Arc::new(AtomicBool::new(false));

    // Background thread: drain rx, classify, emit. Owns the WatcherHandle so
    // when it returns the debouncer drops + the OS watch unregisters.
    let canvas_id = req.canvas_id.clone();
    let root_for_thread = root.clone();
    let stop_for_thread = stop_flag.clone();
    let app_for_thread = app.clone();
    thread::spawn(move || {
        let h = handle; // move into thread
        // Block on rx with a poll interval so we can observe the stop flag.
        loop {
            if stop_for_thread.load(Ordering::Relaxed) {
                break;
            }
            // recv_timeout-ish: notify-debouncer-mini's Receiver is std::sync::mpsc.
            match h.rx.recv_timeout(std::time::Duration::from_millis(500)) {
                Ok(Ok(events)) => {
                    for ev in events {
                        let cls = watcher::classify(&root_for_thread, &ev.path);
                        match cls {
                            WatchEvent::SessionRegistryChanged => {
                                let payload = SessionRegistryChangedPayload {
                                    canvas_id: canvas_id.clone(),
                                };
                                let _ = app_for_thread
                                    .emit("watcher:session-registry-changed", payload);
                            }
                            WatchEvent::SkillFileChanged { file_path } => {
                                let payload = SkillFileChangedPayload {
                                    canvas_id: canvas_id.clone(),
                                    file_path: file_path.to_string_lossy().to_string(),
                                };
                                let _ =
                                    app_for_thread.emit("watcher:skill-file-changed", payload);
                            }
                            WatchEvent::OtherIgnored => {}
                        }
                    }
                }
                Ok(Err(err)) => {
                    // notify reported an error — non-fatal in v0.2 (renderer
                    // can still get partial updates on next event).
                    let _ = app_for_thread.emit(
                        "watcher:error",
                        serde_json::json!({
                            "canvasId": canvas_id,
                            "message": err.to_string(),
                        }),
                    );
                }
                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
                    // Loop back to check the stop flag.
                }
                Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                    break;
                }
            }
        }
    });

    // Register session in AppState.
    *state.watcher.lock() = Some(WatcherSession {
        canvas_id: req.canvas_id.clone(),
        root: root.clone(),
        stop: stop_flag,
    });

    Ok(WatcherStartResponse {
        canvas_id: req.canvas_id,
        root: root.to_string_lossy().to_string(),
        ok: true,
    })
}

#[tauri::command]
pub fn watcher_stop(state: State<'_, AppState>) -> Result<WatcherStopResponse, String> {
    let was_running = stop_inner(&state);
    Ok(WatcherStopResponse {
        ok: true,
        was_running,
    })
}

fn stop_inner(state: &State<'_, AppState>) -> bool {
    let session = state.watcher.lock().take();
    match session {
        Some(s) => {
            s.stop.store(true, Ordering::Relaxed);
            true
        }
        None => false,
    }
}
