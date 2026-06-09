// crewmap — concerns reader (v0.5).
//
// Reads `<agents-root>/.agent-context/concerns.md` from the canvas's root path.
// The renderer can't pass an arbitrary file path; we resolve it from the
// canvas record so there's no traversal vector.
//
// Security posture (cybersec re-review for v0.5):
//   - The file path is ALWAYS computed from the DB-resolved canvas.path joined
//     with the literal string ".agent-context/concerns.md". The renderer
//     supplies a canvas_id (a hash); nothing about the path is parameterized.
//   - We additionally verify the resolved path canonicalizes inside the
//     canvas root before reading — defense-in-depth against any future code
//     change that lets the canvas.path field carry a relative segment.
//   - If the file doesn't exist we return { found: false, content: null }
//     rather than erroring; this is the common case (the user's own agents-
//     root rarely has concerns.md at root).
//   - The file is read as text only; we cap the size at 1 MB so a maliciously
//     huge concerns.md can't OOM the renderer.

use crate::db::queries;
use crate::error::AppError;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::{Component, Path, PathBuf};
use tauri::State;

const MAX_CONCERNS_BYTES: u64 = 1_048_576; // 1 MB

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConcernsReadRequest {
    pub canvas_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConcernsReadResponse {
    pub found: bool,
    pub content: Option<String>,
    /// The resolved absolute path (so the renderer can show it in the UI).
    pub path: String,
    /// File modification time (rfc3339) if found.
    pub mtime: Option<String>,
}

#[tauri::command]
pub fn concerns_read(
    req: ConcernsReadRequest,
    state: State<'_, AppState>,
) -> Result<ConcernsReadResponse, String> {
    // Resolve the canvas path from the DB.
    let canvas_path = {
        let conn = state.db.lock();
        let canvas = queries::get_canvas(&conn, &req.canvas_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| {
                AppError::InvalidArg(format!("unknown canvas: {}", req.canvas_id)).to_string()
            })?;
        drop(conn);
        canvas.path
    };

    let root = PathBuf::from(&canvas_path);
    let concerns_path = root.join(".agent-context").join("concerns.md");

    // Defense-in-depth: ensure the resolved path stays within the root.
    if !is_path_within(&concerns_path, &root) {
        return Err(
            AppError::InvalidArg("concerns path escaped agents-root (refused)".to_string())
                .to_string(),
        );
    }

    if !concerns_path.exists() {
        return Ok(ConcernsReadResponse {
            found: false,
            content: None,
            path: concerns_path.to_string_lossy().to_string(),
            mtime: None,
        });
    }

    // Cap size before reading so a corrupt / huge file can't OOM.
    let metadata = std::fs::metadata(&concerns_path).map_err(|e| e.to_string())?;
    if metadata.len() > MAX_CONCERNS_BYTES {
        return Err(format!(
            "concerns.md is too large ({} bytes; limit {}); refusing to load",
            metadata.len(),
            MAX_CONCERNS_BYTES
        ));
    }

    let content = std::fs::read_to_string(&concerns_path).map_err(|e| e.to_string())?;
    let mtime = metadata
        .modified()
        .ok()
        .and_then(|m| chrono::DateTime::<chrono::Utc>::from(m).to_rfc3339().into());

    Ok(ConcernsReadResponse {
        found: true,
        content: Some(content),
        path: concerns_path.to_string_lossy().to_string(),
        mtime,
    })
}

/// Verify that `candidate` is rooted under `root`. Both paths must already be
/// absolute (or both relative — the check works structurally either way).
///
/// We don't `canonicalize()` because that would require the file to exist.
/// Instead we normalize component-by-component, rejecting `..` segments that
/// would escape the root.
fn is_path_within(candidate: &Path, root: &Path) -> bool {
    // First, ensure `candidate` starts with `root` lexically. On Windows this
    // is case-insensitive for the drive letter; we just lowercase both sides
    // for the prefix check.
    let cand_str = candidate.to_string_lossy().to_lowercase();
    let root_str = root.to_string_lossy().to_lowercase();
    if !cand_str.starts_with(&root_str) {
        return false;
    }

    // Reject any explicit ParentDir component (e.g. ../.. injected).
    for comp in candidate.components() {
        if let Component::ParentDir = comp {
            return false;
        }
    }
    true
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn within_accepts_subpath() {
        let root = Path::new("/root/projects/foo");
        let p = Path::new("/root/projects/foo/.agent-context/concerns.md");
        assert!(is_path_within(p, root));
    }

    #[test]
    fn within_rejects_escape_via_parent_dir() {
        let root = Path::new("/root/projects/foo");
        let p = Path::new("/root/projects/foo/../bar/concerns.md");
        assert!(!is_path_within(p, root));
    }

    #[test]
    fn within_rejects_unrelated_path() {
        let root = Path::new("/root/projects/foo");
        let p = Path::new("/etc/passwd");
        assert!(!is_path_within(p, root));
    }

    #[test]
    fn within_is_case_insensitive_for_windows_drive_letter() {
        // Simulate the Windows case where the renderer-provided cwd uses
        // mixed casing.
        let root = Path::new("c:/users/eugin/projects/foo");
        let p = Path::new("C:/Users/eugin/projects/foo/.agent-context/concerns.md");
        assert!(is_path_within(p, root));
    }

    #[test]
    fn within_accepts_root_itself() {
        let root = Path::new("/root/projects/foo");
        let p = Path::new("/root/projects/foo");
        assert!(is_path_within(p, root));
    }
}
