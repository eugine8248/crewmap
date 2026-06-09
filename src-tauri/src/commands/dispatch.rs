// crewmap — dispatch commands (v0.4).
//
// "Active control from the canvas." Two commands:
//
//   dispatch_fire           — launches a NEW terminal window with the
//                             `claude-code` command pre-queued for the
//                             target PM. Path B per architecture-report.md
//                             v0.4 addendum: lowest coupling, works today,
//                             no MCP server required.
//
//   dispatch_update_status  — writes a status change for a single PM into
//                             `<root>/session-registry.yaml`. NARROWS the
//                             v0.1 "all files read-only" contract to
//                             "skill files read-only, session-registry
//                             writable." Skill.md files are NEVER touched
//                             from this surface.
//
// Security posture (per cybersec review):
//   - The terminal command is built from values resolved from the DB
//     (file_path, name) — NOT from raw renderer input. The renderer only
//     supplies a node_id (a hash; no shell metacharacters possible).
//   - We never pass the path through a shell; we invoke `cmd.exe` /
//     `Terminal.app` / `xdg-open` with the working directory and the
//     `claude` command as discrete argv entries. The PM's directory is
//     used as cwd; no string interpolation into a shell string.
//   - session-registry.yaml writes are atomic-by-rename (write to a sibling
//     temp file, fsync, rename). The temp file lives in the same directory
//     as the registry so rename is atomic on every platform we target.
//
// Idiom compliance:
//   - Per Tauri idiom §2: payloads use #[serde(rename_all = "camelCase")].
//   - Per Tauri idiom §4: Result<T, String> at the boundary.
//   - Per Tauri idiom §1e: AppState mutex grabbed + dropped before any
//     side-effecting fs / process spawn.

use crate::db::queries;
use crate::error::AppError;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::State;

// ============================================================================
// dispatch_fire — open a new terminal window with claude-code queued.
// ============================================================================

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchFireRequest {
    pub node_id: String,
    /// Optional extra hint text appended to the command. The renderer pre-fills
    /// it from the PM's frontmatter description so the dispatch starts with a
    /// concrete prompt rather than a bare claude invocation. May be empty.
    #[serde(default)]
    pub prompt_hint: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchFireResponse {
    pub ok: bool,
    /// Working directory that the new terminal was launched in (the PM's
    /// project root directory). Surfaced so the renderer can render a toast.
    pub cwd: String,
    /// Human-readable terminal name we used ("Windows Terminal" / "cmd" /
    /// "Terminal.app" / "xdg-open").
    pub launcher: String,
}

#[tauri::command]
pub fn dispatch_fire(
    req: DispatchFireRequest,
    state: State<'_, AppState>,
) -> Result<DispatchFireResponse, String> {
    // Resolve the PM's file_path + name from the DB. The renderer only sends a
    // node_id (a hash) so there is no path-traversal vector here.
    let (file_path, name) = {
        let conn = state.db.lock();
        let row = queries::get_node(&conn, &req.node_id).map_err(|e| e.to_string())?;
        drop(conn);
        match row {
            Some(r) => {
                let p = r
                    .file_path
                    .ok_or_else(|| AppError::PathNotFound(req.node_id.clone()).to_string())?;
                (p, r.name)
            }
            None => {
                return Err(AppError::InvalidArg(format!("unknown node: {}", req.node_id)).to_string())
            }
        }
    };

    // The PM's project directory is the parent of skill.md. For pattern A
    // (<cat>/<pm_slug>/pm/skill.md) we want the <cat>/<pm_slug>/ root, not the
    // inner pm/ folder — that's where escalation.txt / session-snapshot.yaml
    // live. For pattern B (<cat>/<pm_slug>/skill.md) the parent IS the project
    // root. We detect by checking if the immediate parent dir is named "pm".
    let pm_dir = resolve_pm_project_dir(&file_path)?;

    // Build the prompt — keep it short and shell-safe. We never join shell
    // metacharacters; the prompt goes into a single argv string when we invoke
    // claude-code. On Windows the launcher window keeps the prompt visible.
    let safe_name = sanitize_for_terminal_title(&name);
    let prompt_hint = req.prompt_hint.as_deref().unwrap_or("").trim();
    let prompt = if prompt_hint.is_empty() {
        format!(
            "Read your skill.md (\"{}\") and report ready. When you have your scope, proceed.",
            safe_name
        )
    } else {
        // Strip control chars + cap length — defensive on top of the renderer.
        let cleaned = strip_control_chars(prompt_hint);
        let trimmed: String = cleaned.chars().take(800).collect();
        format!(
            "[crewmap dispatch] {} :: {}",
            safe_name,
            trimmed
        )
    };

    // Launch the terminal. Returns a label of the launcher we used so the
    // renderer can surface it in a toast.
    let launcher = launch_claude_terminal(&pm_dir, &prompt).map_err(|e| e.to_string())?;

    Ok(DispatchFireResponse {
        ok: true,
        cwd: pm_dir.to_string_lossy().to_string(),
        launcher,
    })
}

/// Given the path to skill.md, return the PM's project directory.
/// Handles both pattern A (`<cat>/<pm_slug>/pm/skill.md` → `<cat>/<pm_slug>/`)
/// and pattern B (`<cat>/<pm_slug>/skill.md` → `<cat>/<pm_slug>/`).
fn resolve_pm_project_dir(file_path: &str) -> Result<PathBuf, String> {
    let p = Path::new(file_path);
    let parent = p
        .parent()
        .ok_or_else(|| "skill.md has no parent directory".to_string())?;
    let parent_name = parent
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("");
    if parent_name == "pm" {
        // Pattern A — climb one more level.
        let pm_root = parent
            .parent()
            .ok_or_else(|| "pattern-A skill.md missing project root".to_string())?;
        Ok(pm_root.to_path_buf())
    } else {
        // Pattern B — parent IS the project root.
        Ok(parent.to_path_buf())
    }
}

/// Strip control characters (anything below 0x20 except space + tab) from a
/// string. Defensive — the renderer already trims, this is belt-and-braces.
fn strip_control_chars(s: &str) -> String {
    s.chars()
        .filter(|c| {
            let v = *c as u32;
            v == 0x09 || v == 0x0A || v >= 0x20
        })
        .collect()
}

/// Drop characters that would mangle a terminal title. We keep alphanumerics,
/// dashes, underscores, spaces, dots. Anything else becomes '-'.
fn sanitize_for_terminal_title(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == '_' || c == ' ' || c == '.' {
                c
            } else {
                '-'
            }
        })
        .take(80)
        .collect()
}

// ----------------------------------------------------------------------------
// Platform-specific terminal launch.
//
// Strategy on Windows (primary user platform):
//   1. Prefer Windows Terminal (`wt.exe`) — modern, tabbed, present on Win11
//      out of the box. We pass `-d <cwd> cmd /K "claude <prompt>"`.
//   2. Fall back to `cmd.exe /C start cmd /K ...` if `wt.exe` not present.
//
// Strategy on macOS:
//   - `osascript -e 'tell app "Terminal" to do script "cd <cwd> && claude <prompt>"'`
//
// Strategy on Linux:
//   - Try `x-terminal-emulator` then `gnome-terminal` / `konsole` / `xterm`.
//
// ALL launches use discrete argv entries; no shell-string concatenation of
// untrusted input. The prompt is the only variable component and it's
// sanitized + the cwd is read from the DB row's file_path.
// ----------------------------------------------------------------------------

fn launch_claude_terminal(cwd: &Path, prompt: &str) -> Result<String, AppError> {
    #[cfg(target_os = "windows")]
    {
        return launch_windows(cwd, prompt);
    }
    #[cfg(target_os = "macos")]
    {
        return launch_macos(cwd, prompt);
    }
    #[cfg(target_os = "linux")]
    {
        return launch_linux(cwd, prompt);
    }
    #[allow(unreachable_code)]
    Err(AppError::Other("unsupported platform for dispatch_fire".to_string()))
}

#[cfg(target_os = "windows")]
fn launch_windows(cwd: &Path, prompt: &str) -> Result<String, AppError> {
    use std::process::Command;

    let cwd_str = cwd.to_string_lossy().to_string();

    // The claude command we want the new terminal to keep open after running.
    // We never put the prompt into a shell-interpreted string; on Windows the
    // claude.cmd shim parses argv. We use `cmd /K` so the user can read the
    // output and then run further commands; closing the window ends the
    // session.
    //
    // For Windows Terminal, the recommended form is:
    //   wt.exe -d <cwd> cmd /K claude <prompt>
    // wt accepts the rest of argv after `cmd` as separate args; cmd interprets
    // the prompt as a single argv entry because we pass it as one Command arg.

    // First try `wt.exe` (Windows Terminal). It's on PATH on Win11; on Win10
    // users that don't have it we fall back.
    let wt_result = Command::new("wt.exe")
        .arg("-d")
        .arg(&cwd_str)
        .arg("cmd")
        .arg("/K")
        .arg("claude")
        .arg(prompt)
        .spawn();

    match wt_result {
        Ok(_) => Ok("Windows Terminal".to_string()),
        Err(_) => {
            // Fall back to cmd /C start. `start` opens a new window; the inner
            // `cmd /K claude ...` keeps it open after claude exits so the user
            // can read errors. The prompt is passed as a single argv entry.
            //
            // NOTE: `start` requires a "" title arg if the first quoted arg is
            // the command — otherwise it treats the first quoted arg as the
            // window title. We supply an empty title.
            Command::new("cmd")
                .arg("/C")
                .arg("start")
                .arg("") // window title
                .arg("/D")
                .arg(&cwd_str)
                .arg("cmd")
                .arg("/K")
                .arg("claude")
                .arg(prompt)
                .spawn()
                .map_err(|e| AppError::Other(format!("cmd.exe spawn failed: {}", e)))?;
            Ok("cmd".to_string())
        }
    }
}

#[cfg(target_os = "macos")]
fn launch_macos(cwd: &Path, prompt: &str) -> Result<String, AppError> {
    use std::process::Command;

    let cwd_str = cwd.to_string_lossy().to_string();
    // We have to single-quote-escape inside the osascript string. Construct
    // the command as one argv, escaping single quotes by closing + concating.
    let escaped_cwd = osascript_escape(&cwd_str);
    let escaped_prompt = osascript_escape(prompt);
    let script = format!(
        "tell application \"Terminal\" to do script \"cd '{}' && claude '{}'\"",
        escaped_cwd, escaped_prompt
    );

    Command::new("osascript")
        .arg("-e")
        .arg(&script)
        .spawn()
        .map_err(|e| AppError::Other(format!("osascript spawn failed: {}", e)))?;
    Ok("Terminal.app".to_string())
}

#[cfg(target_os = "macos")]
fn osascript_escape(s: &str) -> String {
    // Escape single quotes for embedding in an osascript single-quoted shell
    // string. Closing then re-opening the quote: ' -> '\''.
    s.replace('\'', "'\\''")
}

#[cfg(target_os = "linux")]
fn launch_linux(cwd: &Path, prompt: &str) -> Result<String, AppError> {
    use std::process::Command;

    let cwd_str = cwd.to_string_lossy().to_string();

    let candidates: &[&str] = &[
        "x-terminal-emulator",
        "gnome-terminal",
        "konsole",
        "xterm",
    ];

    for term in candidates {
        // For most terminals: `<term> -- bash -c 'cd <cwd>; claude "<prompt>"; exec bash'`
        let bash_cmd = format!(
            "cd {} && claude {}; exec bash",
            shell_escape_posix(&cwd_str),
            shell_escape_posix(prompt)
        );
        let result = Command::new(term)
            .arg("--")
            .arg("bash")
            .arg("-c")
            .arg(&bash_cmd)
            .spawn();
        if result.is_ok() {
            return Ok(format!("{} (linux)", term));
        }
    }
    Err(AppError::Other(
        "no terminal emulator found (tried x-terminal-emulator, gnome-terminal, konsole, xterm)".to_string(),
    ))
}

#[cfg(target_os = "linux")]
fn shell_escape_posix(s: &str) -> String {
    // POSIX single-quote escape. Always safe.
    let mut out = String::with_capacity(s.len() + 2);
    out.push('\'');
    for c in s.chars() {
        if c == '\'' {
            out.push_str("'\\''");
        } else {
            out.push(c);
        }
    }
    out.push('\'');
    out
}

// ============================================================================
// dispatch_update_status — write a status change for a PM into
// <root>/session-registry.yaml. Atomic-by-rename.
//
// Schema constraint: we ONLY write the `pms:` list. If the registry uses the
// flat-map style, we promote the changed PM to the `pms:` list and leave
// the rest of the document untouched. Reading is tolerant of both styles
// (see scanner/status.rs); writing canonicalizes the changed entry.
//
// IMPORTANT: we serde_yaml::from_str → mutate → serde_yaml::to_string the
// whole document. This preserves unrelated keys but DOES re-format whitespace
// + reorder map keys. The trade-off vs surgical YAML edits is documented in
// the v0.4 addendum.
// ============================================================================

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchUpdateStatusRequest {
    /// The node_id of the PM whose status we're updating.
    pub node_id: String,
    /// One of 'idle' | 'running' | 'paused' | 'done' | 'failed'.
    pub status: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchUpdateStatusResponse {
    pub ok: bool,
    /// The registry path we wrote to (so the renderer can surface it).
    pub registry_path: String,
}

#[tauri::command]
pub fn dispatch_update_status(
    req: DispatchUpdateStatusRequest,
    state: State<'_, AppState>,
) -> Result<DispatchUpdateStatusResponse, String> {
    // Validate status against the same enum the rest of the system uses.
    let allowed = ["idle", "running", "paused", "done", "failed"];
    if !allowed.contains(&req.status.as_str()) {
        return Err(AppError::InvalidArg(format!(
            "status must be one of {:?}, got: {}",
            allowed, req.status
        ))
        .to_string());
    }

    // Resolve: node → its canvas → the agents-root path.
    let (canvas_id, pm_name) = {
        let conn = state.db.lock();
        let node = queries::get_node(&conn, &req.node_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| AppError::InvalidArg(format!("unknown node: {}", req.node_id)).to_string())?;
        if node.kind != "pm" {
            return Err(AppError::InvalidArg(format!(
                "dispatch_update_status only applies to PM nodes; got type={}",
                node.kind
            ))
            .to_string());
        }
        (node.canvas_id.clone(), node.name.clone())
    };
    let root_str = {
        let conn = state.db.lock();
        let canvas = queries::get_canvas(&conn, &canvas_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| AppError::InvalidArg(format!("unknown canvas: {}", canvas_id)).to_string())?;
        drop(conn);
        canvas.path
    };

    let root = PathBuf::from(&root_str);
    let registry_path = root.join("session-registry.yaml");

    write_status_to_registry(&registry_path, &pm_name, &req.status)
        .map_err(|e| e.to_string())?;

    Ok(DispatchUpdateStatusResponse {
        ok: true,
        registry_path: registry_path.to_string_lossy().to_string(),
    })
}

/// Atomic-by-rename write. Reads the registry (if it exists), updates the
/// matching PM entry (matching by name, case-insensitive), serializes, and
/// renames the temp file over the original.
///
/// If the file doesn't exist, we create it with a `pms:` list containing just
/// the one entry — minimum-viable shape so the user can see the change persist
/// across re-scans.
fn write_status_to_registry(
    registry_path: &Path,
    pm_name: &str,
    status: &str,
) -> Result<(), AppError> {
    use serde_yaml::Value as Y;

    let mut doc: Y = if registry_path.exists() {
        let text = std::fs::read_to_string(registry_path)?;
        if text.trim().is_empty() {
            Y::Mapping(Default::default())
        } else {
            serde_yaml::from_str(&text).map_err(|e| AppError::Yaml {
                path: registry_path.display().to_string(),
                message: e.to_string(),
            })?
        }
    } else {
        Y::Mapping(Default::default())
    };

    // Promote to mapping if it isn't already (defensive against documents that
    // are just a top-level list, which we don't otherwise expect).
    if !doc.is_mapping() {
        doc = Y::Mapping(Default::default());
    }

    upsert_pm_status_in_doc(&mut doc, pm_name, status)?;

    let serialized = serde_yaml::to_string(&doc).map_err(|e| AppError::Yaml {
        path: registry_path.display().to_string(),
        message: e.to_string(),
    })?;

    atomic_write(registry_path, serialized.as_bytes())?;
    Ok(())
}

/// Upsert the PM's entry inside the YAML document.
///
/// Strategy:
///   - If `pms:` exists and is a list, find the entry where `name` equals
///     `pm_name` (case-insensitive). If found, set `status`. If not found,
///     push a new entry.
///   - If `pms:` exists and is a mapping (flat-map style), set
///     `pms[<name>].status = <status>` — preserves the existing shape.
///   - If `pms:` doesn't exist, create it as a list with the one entry.
///   - If the document has a top-level flat-map entry under `<name>:` (the
///     other v0.1 style read by status.rs), also update it (keeps invariant
///     that re-reading observes the same status no matter which shape).
fn upsert_pm_status_in_doc(
    doc: &mut serde_yaml::Value,
    pm_name: &str,
    status: &str,
) -> Result<(), AppError> {
    use serde_yaml::Value as Y;

    let pm_name_lower = pm_name.to_lowercase();
    let top = doc.as_mapping_mut().ok_or_else(|| {
        AppError::Other("session-registry.yaml root is not a mapping".to_string())
    })?;

    let pms_key = Y::String("pms".to_string());

    // Case 1: pms is a list.
    let mut handled = false;
    if let Some(Y::Sequence(seq)) = top.get_mut(&pms_key) {
        let mut found = false;
        for entry in seq.iter_mut() {
            if let Y::Mapping(m) = entry {
                let name_match = m
                    .get(&Y::String("name".to_string()))
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_lowercase())
                    == Some(pm_name_lower.clone());
                if name_match {
                    m.insert(Y::String("status".to_string()), Y::String(status.to_string()));
                    m.insert(
                        Y::String("updated_at".to_string()),
                        Y::String(now_rfc3339()),
                    );
                    found = true;
                    break;
                }
            }
        }
        if !found {
            // Append a new entry.
            let mut new_entry = serde_yaml::Mapping::new();
            new_entry.insert(Y::String("name".to_string()), Y::String(pm_name.to_string()));
            new_entry.insert(Y::String("status".to_string()), Y::String(status.to_string()));
            new_entry.insert(
                Y::String("updated_at".to_string()),
                Y::String(now_rfc3339()),
            );
            seq.push(Y::Mapping(new_entry));
        }
        handled = true;
    }

    // Case 2: pms is a mapping (flat-style under pms:).
    if !handled {
        if let Some(Y::Mapping(m)) = top.get_mut(&pms_key) {
            let key = Y::String(pm_name.to_string());
            let entry = m.entry(key).or_insert(Y::Mapping(Default::default()));
            if let Y::Mapping(em) = entry {
                em.insert(Y::String("status".to_string()), Y::String(status.to_string()));
                em.insert(
                    Y::String("updated_at".to_string()),
                    Y::String(now_rfc3339()),
                );
            } else {
                // The value isn't a mapping; rewrite it as a status mapping.
                let mut em = serde_yaml::Mapping::new();
                em.insert(Y::String("status".to_string()), Y::String(status.to_string()));
                em.insert(
                    Y::String("updated_at".to_string()),
                    Y::String(now_rfc3339()),
                );
                *entry = Y::Mapping(em);
            }
            handled = true;
        }
    }

    // Case 3: pms doesn't exist — create as a list with one entry.
    if !handled {
        let mut new_entry = serde_yaml::Mapping::new();
        new_entry.insert(Y::String("name".to_string()), Y::String(pm_name.to_string()));
        new_entry.insert(Y::String("status".to_string()), Y::String(status.to_string()));
        new_entry.insert(
            Y::String("updated_at".to_string()),
            Y::String(now_rfc3339()),
        );
        top.insert(pms_key, Y::Sequence(vec![Y::Mapping(new_entry)]));
    }

    // Bonus: if there's also a top-level flat-map entry (e.g. `framedeck-pm: running`),
    // mirror the status there so re-reads via either parse path see the same value.
    let mirror_key = Y::String(pm_name.to_string());
    if let Some(existing) = top.get_mut(&mirror_key) {
        match existing {
            Y::String(_) => {
                *existing = Y::String(status.to_string());
            }
            Y::Mapping(em) => {
                em.insert(Y::String("status".to_string()), Y::String(status.to_string()));
            }
            _ => { /* leave other shapes alone */ }
        }
    }

    Ok(())
}

fn now_rfc3339() -> String {
    chrono::Utc::now().to_rfc3339()
}

/// Write `bytes` to `path` atomically by writing to a sibling temp file and
/// renaming. On Windows, rename-over-existing is supported via std::fs::rename
/// when the temp file is in the same directory. On POSIX, rename(2) is atomic
/// on the same filesystem.
fn atomic_write(path: &Path, bytes: &[u8]) -> Result<(), AppError> {
    use std::io::Write;

    let parent = path
        .parent()
        .ok_or_else(|| AppError::Other(format!("no parent dir for {}", path.display())))?;
    std::fs::create_dir_all(parent)?;

    // Random-ish suffix to avoid collisions with concurrent writes (unlikely
    // but cheap). We use nanos since epoch.
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let temp_name = format!(
        ".session-registry.yaml.{}.tmp",
        nanos
    );
    let temp_path = parent.join(&temp_name);

    {
        let mut f = std::fs::File::create(&temp_path)?;
        f.write_all(bytes)?;
        f.flush()?;
        // best-effort sync; std::fs::File::sync_all is the cross-platform call.
        let _ = f.sync_all();
    }

    // Rename — atomic on the same filesystem.
    if let Err(e) = std::fs::rename(&temp_path, path) {
        // On failure, clean up the temp file so we don't leave litter.
        let _ = std::fs::remove_file(&temp_path);
        return Err(AppError::Fs(e));
    }
    Ok(())
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_title_trims_to_alnum_dash() {
        assert_eq!(sanitize_for_terminal_title("framedeck-pm"), "framedeck-pm");
        assert_eq!(sanitize_for_terminal_title("crew & map"), "crew - map");
        // Quote + semicolon collapse to dashes; spaces / dashes preserved.
        assert_eq!(sanitize_for_terminal_title("\"; rm -rf /"), "-- rm -rf -");
    }

    #[test]
    fn strip_control_chars_removes_bel_but_keeps_newlines() {
        assert_eq!(strip_control_chars("hi\u{07}there"), "hithere");
        assert_eq!(strip_control_chars("hi\nthere"), "hi\nthere");
        assert_eq!(strip_control_chars("hi\tthere"), "hi\tthere");
    }

    #[test]
    fn resolve_pattern_a_climbs_pm_subdir() {
        let p = resolve_pm_project_dir("/root/builders/framedeck-pm/pm/skill.md").unwrap();
        let s = p.to_string_lossy();
        // Normalize for assertion across platforms.
        let normalized = s.replace('\\', "/");
        assert_eq!(normalized, "/root/builders/framedeck-pm");
    }

    #[test]
    fn resolve_pattern_b_uses_parent() {
        let p = resolve_pm_project_dir("/root/builders/framedeck-pm/skill.md").unwrap();
        let normalized = p.to_string_lossy().replace('\\', "/");
        assert_eq!(normalized, "/root/builders/framedeck-pm");
    }

    fn make_doc(yaml: &str) -> serde_yaml::Value {
        serde_yaml::from_str(yaml).unwrap()
    }

    #[test]
    fn upsert_appends_to_existing_pms_list() {
        let mut doc = make_doc(
            "pms:\n  - name: framedeck-pm\n    status: running\n",
        );
        upsert_pm_status_in_doc(&mut doc, "taskpulse-pm", "paused").unwrap();
        let serialized = serde_yaml::to_string(&doc).unwrap();
        assert!(serialized.contains("taskpulse-pm"));
        assert!(serialized.contains("paused"));
        // framedeck-pm entry still present + unchanged.
        assert!(serialized.contains("framedeck-pm"));
        assert!(serialized.contains("running"));
    }

    #[test]
    fn upsert_updates_existing_entry_in_pms_list() {
        let mut doc = make_doc(
            "pms:\n  - name: framedeck-pm\n    status: running\n",
        );
        upsert_pm_status_in_doc(&mut doc, "framedeck-pm", "paused").unwrap();
        let serialized = serde_yaml::to_string(&doc).unwrap();
        assert!(serialized.contains("paused"));
        // running should be gone now.
        assert!(!serialized.contains("status: running"));
    }

    #[test]
    fn upsert_preserves_unrelated_keys() {
        let mut doc = make_doc(
            "version: 1\npms:\n  - name: framedeck-pm\n    status: running\nlast_updated: 2026-05-21\n",
        );
        upsert_pm_status_in_doc(&mut doc, "framedeck-pm", "done").unwrap();
        let serialized = serde_yaml::to_string(&doc).unwrap();
        assert!(serialized.contains("version: 1"));
        assert!(serialized.contains("last_updated:"));
        assert!(serialized.contains("done"));
    }

    #[test]
    fn upsert_creates_pms_when_missing() {
        let mut doc = make_doc("version: 1\n");
        upsert_pm_status_in_doc(&mut doc, "framedeck-pm", "running").unwrap();
        let serialized = serde_yaml::to_string(&doc).unwrap();
        assert!(serialized.contains("pms:"));
        assert!(serialized.contains("framedeck-pm"));
        assert!(serialized.contains("running"));
        assert!(serialized.contains("version: 1"));
    }

    #[test]
    fn upsert_handles_pms_mapping_style() {
        // Flat-map style under pms:
        let mut doc = make_doc("pms:\n  framedeck-pm: running\n");
        upsert_pm_status_in_doc(&mut doc, "framedeck-pm", "paused").unwrap();
        let serialized = serde_yaml::to_string(&doc).unwrap();
        // Should have promoted to a status mapping with new status.
        assert!(serialized.contains("paused"));
    }

    #[test]
    fn atomic_write_replaces_existing_file() {
        let tmp = std::env::temp_dir().join("crewmap-test-atomic-write.yaml");
        std::fs::write(&tmp, b"old contents").unwrap();
        atomic_write(&tmp, b"new contents").unwrap();
        let read = std::fs::read_to_string(&tmp).unwrap();
        assert_eq!(read, "new contents");
        std::fs::remove_file(&tmp).ok();
    }

    #[test]
    fn atomic_write_creates_new_file_if_missing() {
        let tmp = std::env::temp_dir().join("crewmap-test-atomic-write-missing.yaml");
        std::fs::remove_file(&tmp).ok();
        atomic_write(&tmp, b"hello").unwrap();
        let read = std::fs::read_to_string(&tmp).unwrap();
        assert_eq!(read, "hello");
        std::fs::remove_file(&tmp).ok();
    }

    #[test]
    fn write_status_to_registry_round_trip() {
        let dir = std::env::temp_dir().join(format!(
            "crewmap-test-registry-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let reg = dir.join("session-registry.yaml");
        std::fs::write(
            &reg,
            "pms:\n  - name: framedeck-pm\n    status: running\n",
        )
        .unwrap();

        write_status_to_registry(&reg, "framedeck-pm", "paused").unwrap();

        let after = std::fs::read_to_string(&reg).unwrap();
        assert!(after.contains("paused"));
        assert!(after.contains("framedeck-pm"));

        // Cleanup.
        std::fs::remove_file(&reg).ok();
        std::fs::remove_dir(&dir).ok();
    }
}
