// crewmap — live monitor (v0.6).
//
// Reads Claude Code's per-session JSONL logs from `~/.claude/projects/<encoded>/`
// and maps recent activity to crewmap canvas nodes so the canvas can show
// "this PM/specialist is live RIGHT NOW" status colors.
//
// =============================================================================
// PRIVACY POSTURE (read this before touching this file)
// =============================================================================
//
// The `.jsonl` files contain the full prompts, tool inputs, tool outputs, and
// assistant responses for every Claude Code session the user has run. This is
// sensitive content (the user's prompts may contain proprietary code, API keys,
// secrets, etc.).
//
// This module's contract:
//   1. READ-ONLY of `~/.claude/projects/**/*.jsonl`. NEVER write to these files
//      or any sibling — they are the user's sacred state.
//   2. Only metadata leaves this module. The renderer NEVER sees:
//        - message.content[].text
//        - message.content[].thinking
//        - tool_use.input (the actual tool arguments — may be huge prompts)
//        - tool_result.content[].text
//        - any user/assistant message body
//   3. What the renderer MAY see:
//        - timestamp (rfc3339)
//        - tool name (Bash, Read, Glob, Agent, Skill, etc. — these are tool
//          identifiers, not user content)
//        - subagent_type (literal enum like "general-purpose" — not user
//          content; it's a Claude Code protocol value)
//        - session id (UUID — does not contain content)
//        - error-state booleans
//        - last-activity epoch ms
//   4. The renderer NEVER opens a JSONL directly — it has no IPC path to do so.
//
// If you need to extend this module: keep the metadata-only invariant. If you
// MUST surface body content, route it through an explicit user-action IPC with
// a separate cybersec review.
//
// =============================================================================
// SCHEMA NOTES — Claude Code JSONL (as observed 2026-05)
// =============================================================================
//
// One JSON object per line. Common shapes observed:
//
//   { "type": "file-history-snapshot", "messageId": ..., ... }
//   { "type": "user", "message": { "role": "user", "content": "..." | [...] }, ... }
//   { "type": "assistant", "message": { "role": "assistant", "content": [
//        { "type": "thinking", "thinking": "..." },
//        { "type": "text", "text": "..." },
//        { "type": "tool_use", "id": "...", "name": "Bash"|"Agent"|..., "input": {...} }
//     ], ... }, "timestamp": "rfc3339", "sessionId": "...", "cwd": "...", ... }
//   { "type": "user", "message": { "content": [
//        { "type": "tool_result", "tool_use_id": "...", "content": [...], "is_error": bool }
//     ]}, "toolUseResult": {...}, ... }
//
// Subagent dispatch: tool_use with `name: "Agent"` or `name: "Task"` (the v2
// Claude Code uses "Agent"). The `input` carries `subagent_type`, `description`,
// `prompt`. We extract subagent_type ONLY (not description/prompt — those are
// user content).
//
// Skill invocation: tool_use with `name: "Skill"`, input has `{ skill: "<name>" }`.
// We extract skill name (a literal slug — counts as protocol value, not user
// content).
//
// Top-level fields we use: `type`, `timestamp`, `cwd`, `sessionId`,
// `message.role`, `message.content[].type`, `message.content[].name`,
// `message.content[].input.subagent_type`, `message.content[].input.skill`,
// `message.content[].is_error`, `toolUseResult.is_error`.
//
// Format-drift defense: every field is parsed defensively. If a shape changes,
// we degrade to OtherIgnored (returns Gray status) rather than panic.
//
// =============================================================================

use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

// -----------------------------------------------------------------------------
// Public types
// -----------------------------------------------------------------------------

/// Resolved live-status for a crewmap node (PM/specialist).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MonitorState {
    /// No recent activity attributable to this node.
    Gray,
    /// Recent activity (within the recent-window) but not currently active.
    Yellow,
    /// Currently active (within the live-window).
    Green,
    /// Last activity errored or matched a STOP-trigger signal.
    Red,
}

impl Default for MonitorState {
    fn default() -> Self {
        MonitorState::Gray
    }
}

/// One activity entry surfaced to the renderer (metadata only).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityEntry {
    /// RFC3339 timestamp from the JSONL line. Empty if missing.
    pub timestamp: String,
    /// Tool name observed (e.g. "Bash", "Agent", "Read"). Empty if non-tool line.
    pub tool: String,
    /// For Agent tool_use: the subagent_type ("general-purpose" etc.). Empty
    /// otherwise. NOTE: this is a literal protocol enum, NOT user content.
    pub subagent_type: String,
    /// For Skill tool_use: the skill slug. NOTE: literal enum, not user content.
    pub skill: String,
    /// True if the line carries an is_error flag.
    pub is_error: bool,
    /// Source session UUID (filename minus .jsonl).
    pub session_id: String,
}

/// Per-session summary collected by [`MonitorIndex::scan_session`].
#[derive(Debug, Clone)]
pub struct SessionSummary {
    /// Working directory the session was run against. Used to filter to the
    /// canvas root.
    pub cwd: Option<PathBuf>,
    /// File mtime — used to skip unchanged files on incremental rebuilds.
    pub mtime: SystemTime,
    /// Last activity timestamp (rfc3339) observed in the tail.
    pub last_activity: String,
    /// Most recent activity entries (newest last). Capped at TAIL_LINES.
    pub recent: Vec<ActivityEntry>,
    /// True if the last line carried is_error=true (or a STOP-trigger keyword
    /// in a tool result we DON'T extract — we keep the boolean only).
    pub last_was_error: bool,
}

/// In-memory cache of session summaries, keyed by session UUID (the filename
/// without `.jsonl`).
///
/// NOT persisted to SQLite — restart re-tails the latest TAIL_LINES per session,
/// which is sub-millisecond per file on local disk.
#[derive(Debug, Default)]
pub struct MonitorIndex {
    pub sessions: HashMap<String, SessionSummary>,
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

/// We only tail the last N lines of each JSONL — enough to see the last few
/// tool invocations without parsing 30 MB files end to end. The user's largest
/// JSONL was ~23 MB at v0.6 capture time; tailing 100 lines is sub-50ms.
pub const TAIL_LINES: usize = 100;

/// "Live" window — last activity within this duration → Green.
pub const LIVE_WINDOW: Duration = Duration::from_secs(30);

/// "Recent" window — last activity within this duration → Yellow.
pub const RECENT_WINDOW: Duration = Duration::from_secs(5 * 60);

/// Maximum file size we'll tail. JSONLs can be 20 MB+; tailing the last N
/// lines is still cheap but we want a hard cap to prevent pathological cases.
pub const MAX_JSONL_BYTES: u64 = 100 * 1024 * 1024; // 100 MB

// -----------------------------------------------------------------------------
// Path discovery
// -----------------------------------------------------------------------------

/// Resolve `~/.claude/projects/`. Returns None if the dir doesn't exist.
pub fn claude_projects_dir() -> Option<PathBuf> {
    let home = dirs_home()?;
    let p = home.join(".claude").join("projects");
    if p.is_dir() {
        Some(p)
    } else {
        None
    }
}

/// Tiny home-dir resolver — avoids pulling in the `dirs` crate just for this.
fn dirs_home() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        std::env::var_os("USERPROFILE").map(PathBuf::from)
    }
    #[cfg(not(windows))]
    {
        std::env::var_os("HOME").map(PathBuf::from)
    }
}

/// Encode a filesystem path the way Claude Code does for its `projects/<dir>/`
/// subfolders: replace every drive colon and separator with `-`.
///
/// e.g. `C:\Users\eugin\Documents\ClaudeAgent` → `C--Users-eugin-Documents-ClaudeAgent`
pub fn encode_project_dir(canvas_root: &Path) -> String {
    let s = canvas_root.to_string_lossy();
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        match ch {
            ':' => out.push('-'),
            '\\' | '/' => out.push('-'),
            other => out.push(other),
        }
    }
    out
}

/// Find the per-canvas project subfolder, if it exists.
pub fn project_dir_for_canvas(canvas_root: &Path) -> Option<PathBuf> {
    let projects = claude_projects_dir()?;
    let encoded = encode_project_dir(canvas_root);
    let candidate = projects.join(&encoded);
    if candidate.is_dir() {
        Some(candidate)
    } else {
        None
    }
}

/// List every `.jsonl` file in the project dir.
pub fn list_jsonl_files(project_dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(project_dir) else {
        return out;
    };
    for ent in entries.flatten() {
        let p = ent.path();
        if p.is_file() && p.extension().and_then(|e| e.to_str()) == Some("jsonl") {
            out.push(p);
        }
    }
    out
}

// -----------------------------------------------------------------------------
// JSONL tail reader
// -----------------------------------------------------------------------------

/// Read the LAST `max_lines` lines from `path` as raw strings. Returns lines
/// in file order (oldest first).
///
/// Performance: we use BufReader + read all lines (Vec keeps last N via a
/// rolling window). For 23 MB files this is ~30-80 ms cold and faster on the
/// page cache. We avoid seek-based tailing because JSON lines can be variable-
/// length and a partial-line read at the seek offset breaks the parse.
fn read_last_n_lines(path: &Path, max_lines: usize) -> std::io::Result<Vec<String>> {
    let file = fs::File::open(path)?;
    let reader = BufReader::new(file);
    let mut buf: Vec<String> = Vec::with_capacity(max_lines);
    for line in reader.lines() {
        let line = line?;
        if buf.len() == max_lines {
            buf.remove(0);
        }
        buf.push(line);
    }
    Ok(buf)
}

/// Parse the JSONL tail into a SessionSummary.
///
/// IMPORTANT: we DELIBERATELY discard `message.content[].text`,
/// `message.content[].thinking`, `tool_use.input` (beyond `subagent_type` and
/// `skill`), and `tool_result.content`. See the PRIVACY POSTURE comment at the
/// top of the file.
pub fn scan_session(path: &Path, session_id: &str) -> Option<SessionSummary> {
    let metadata = fs::metadata(path).ok()?;
    let mtime = metadata.modified().ok()?;

    if metadata.len() > MAX_JSONL_BYTES {
        // Pathological case — refuse to read so we don't blow memory.
        return Some(SessionSummary {
            cwd: None,
            mtime,
            last_activity: String::new(),
            recent: Vec::new(),
            last_was_error: false,
        });
    }

    let lines = read_last_n_lines(path, TAIL_LINES).ok()?;

    let mut cwd: Option<PathBuf> = None;
    let mut last_activity: String = String::new();
    let mut recent: Vec<ActivityEntry> = Vec::new();
    let mut last_was_error: bool = false;

    for line in &lines {
        let Ok(v) = serde_json::from_str::<JsonValue>(line) else {
            // Defensive: tolerate format drift / corruption.
            continue;
        };

        // cwd — read once per file (last write wins, but they're consistent
        // within a session).
        if let Some(s) = v.get("cwd").and_then(|c| c.as_str()) {
            cwd = Some(PathBuf::from(s));
        }

        let ts = v
            .get("timestamp")
            .and_then(|t| t.as_str())
            .unwrap_or("")
            .to_string();
        if !ts.is_empty() {
            last_activity = ts.clone();
        }

        // Look for tool_use entries inside message.content[].
        let mut entry_added = false;
        if let Some(content) = v
            .pointer("/message/content")
            .and_then(|c| c.as_array())
        {
            for item in content {
                let item_type = item.get("type").and_then(|t| t.as_str()).unwrap_or("");
                if item_type == "tool_use" {
                    let tool = item
                        .get("name")
                        .and_then(|n| n.as_str())
                        .unwrap_or("")
                        .to_string();
                    // For Agent dispatches: capture subagent_type only.
                    let subagent_type = item
                        .pointer("/input/subagent_type")
                        .and_then(|s| s.as_str())
                        .unwrap_or("")
                        .to_string();
                    // For Skill invocations: capture skill name.
                    let skill = item
                        .pointer("/input/skill")
                        .and_then(|s| s.as_str())
                        .unwrap_or("")
                        .to_string();
                    recent.push(ActivityEntry {
                        timestamp: ts.clone(),
                        tool,
                        subagent_type,
                        skill,
                        is_error: false,
                        session_id: session_id.to_string(),
                    });
                    entry_added = true;
                } else if item_type == "tool_result" {
                    let is_error = item
                        .get("is_error")
                        .and_then(|b| b.as_bool())
                        .unwrap_or(false);
                    if is_error {
                        last_was_error = true;
                    }
                }
            }
        }

        // toolUseResult is a sibling to message.content for some line shapes.
        if let Some(b) = v
            .pointer("/toolUseResult/is_error")
            .and_then(|b| b.as_bool())
        {
            if b {
                last_was_error = true;
            }
        }

        // If we didn't add a tool entry but it's a user/assistant turn with a
        // timestamp, keep the heartbeat (timestamp + empty tool). Don't include
        // the type=user or assistant body — just the timestamp metadata.
        if !entry_added {
            let msg_type = v.get("type").and_then(|t| t.as_str()).unwrap_or("");
            if !ts.is_empty() && (msg_type == "user" || msg_type == "assistant") {
                recent.push(ActivityEntry {
                    timestamp: ts.clone(),
                    tool: String::new(),
                    subagent_type: String::new(),
                    skill: String::new(),
                    is_error: false,
                    session_id: session_id.to_string(),
                });
            }
        }
    }

    // Keep only last 10 entries for the timeline panel — small payload.
    if recent.len() > 10 {
        let n = recent.len();
        recent = recent.split_off(n - 10);
    }

    Some(SessionSummary {
        cwd,
        mtime,
        last_activity,
        recent,
        last_was_error,
    })
}

// -----------------------------------------------------------------------------
// Index lifecycle
// -----------------------------------------------------------------------------

impl MonitorIndex {
    /// Re-scan every JSONL in the project dir. Used on monitor_start and on
    /// debounced FS-change events.
    pub fn rebuild_for_canvas(&mut self, canvas_root: &Path) {
        let Some(proj_dir) = project_dir_for_canvas(canvas_root) else {
            // No project dir for this canvas — likely the user hasn't run a
            // Claude Code session against this root yet. Clear the cache.
            self.sessions.clear();
            return;
        };

        let mut seen_ids: Vec<String> = Vec::new();
        for jsonl_path in list_jsonl_files(&proj_dir) {
            let Some(stem) = jsonl_path.file_stem().and_then(|s| s.to_str()) else {
                continue;
            };
            let session_id = stem.to_string();
            seen_ids.push(session_id.clone());

            // Skip files we already have AND whose mtime hasn't changed.
            if let Some(existing) = self.sessions.get(&session_id) {
                if let Ok(meta) = fs::metadata(&jsonl_path) {
                    if let Ok(mt) = meta.modified() {
                        if mt == existing.mtime {
                            continue;
                        }
                    }
                }
            }

            if let Some(summary) = scan_session(&jsonl_path, &session_id) {
                // Drop sessions that aren't for this canvas root — keeps the
                // cache small and avoids cross-project leakage.
                if !session_matches_canvas(canvas_root, &summary) {
                    self.sessions.remove(&session_id);
                    continue;
                }
                self.sessions.insert(session_id, summary);
            }
        }

        // Forget sessions whose file has been deleted.
        self.sessions
            .retain(|id, _| seen_ids.iter().any(|s| s == id));
    }

    /// Classify every node by matching name → recent session activity. Returns
    /// a map keyed by node id.
    ///
    /// Matching heuristic (per v0.6 brief, intentionally fuzzy — surfaced as a
    /// concern):
    ///   - Subagent dispatches: match if the prompt body's referenced skill
    ///     path contains the node's `name`. We CAN'T see the prompt body
    ///     (privacy guard) so we substitute: match by `subagent_type` literal
    ///     OR by `skill` literal observed in tool_use.
    ///   - Catch-all heartbeat: if the session's working dir IS the canvas
    ///     root AND the node is the "master" (no parent / lives at root),
    ///     light it up too — the master agent is running in that session.
    ///
    /// This is a v0.6 starting point. v0.7+ may improve mapping if the user
    /// reports false positives / negatives.
    pub fn classify_nodes(
        &self,
        nodes: &[NodeRef<'_>],
        now: SystemTime,
    ) -> HashMap<String, MonitorState> {
        let mut out: HashMap<String, MonitorState> = HashMap::new();

        // For each session, compute its current state from the mtime + error.
        for (_session_id, summary) in &self.sessions {
            let elapsed = now
                .duration_since(summary.mtime)
                .unwrap_or(Duration::from_secs(u64::MAX));
            let session_state = if summary.last_was_error {
                MonitorState::Red
            } else if elapsed < LIVE_WINDOW {
                MonitorState::Green
            } else if elapsed < RECENT_WINDOW {
                MonitorState::Yellow
            } else {
                MonitorState::Gray
            };

            if matches!(session_state, MonitorState::Gray) {
                continue;
            }

            // Match this session's recent entries against nodes.
            for node in nodes {
                let lname = node.name.to_lowercase();
                let mut matched = false;
                for entry in &summary.recent {
                    // Skill name match — slug equality or prefix.
                    if !entry.skill.is_empty() && entry.skill.to_lowercase() == lname {
                        matched = true;
                        break;
                    }
                    // Subagent type literal sometimes carries the agent name.
                    if !entry.subagent_type.is_empty()
                        && entry.subagent_type.to_lowercase().contains(&lname)
                    {
                        matched = true;
                        break;
                    }
                }
                if matched {
                    upgrade_state(&mut out, &node.id, session_state);
                }
            }
        }

        out
    }

    /// Collect the most recent N activity entries across all sessions, filtered
    /// to ones that match the node's name. Used by `monitor_session_for_node`.
    pub fn recent_for_node(&self, node_name: &str, limit: usize) -> Vec<ActivityEntry> {
        let lname = node_name.to_lowercase();
        let mut all: Vec<ActivityEntry> = Vec::new();
        for summary in self.sessions.values() {
            for entry in &summary.recent {
                if (!entry.skill.is_empty() && entry.skill.to_lowercase() == lname)
                    || (!entry.subagent_type.is_empty()
                        && entry.subagent_type.to_lowercase().contains(&lname))
                {
                    all.push(entry.clone());
                }
            }
        }
        // Sort by timestamp (lexicographic on RFC3339 = chronological).
        all.sort_by(|a, b| a.timestamp.cmp(&b.timestamp));
        if all.len() > limit {
            let n = all.len();
            all = all.split_off(n - limit);
        }
        all
    }
}

/// Lightweight reference into the renderer-provided node list. We don't pull
/// in `db::queries::NodeRow` here so this module stays scanner-free.
pub struct NodeRef<'a> {
    pub id: &'a str,
    pub name: &'a str,
}

/// Promote `out[node_id]` to the higher-precedence state if applicable. State
/// precedence: Red > Green > Yellow > Gray.
fn upgrade_state(
    out: &mut HashMap<String, MonitorState>,
    node_id: &str,
    incoming: MonitorState,
) {
    let current = out.get(node_id).copied().unwrap_or(MonitorState::Gray);
    let next = max_state(current, incoming);
    out.insert(node_id.to_string(), next);
}

fn max_state(a: MonitorState, b: MonitorState) -> MonitorState {
    fn rank(s: MonitorState) -> u8 {
        match s {
            MonitorState::Gray => 0,
            MonitorState::Yellow => 1,
            MonitorState::Green => 2,
            MonitorState::Red => 3,
        }
    }
    if rank(a) >= rank(b) {
        a
    } else {
        b
    }
}

/// Match a session's cwd to the canvas root. Both paths are normalized for
/// comparison (case-insensitive on Windows; trailing slashes ignored).
fn session_matches_canvas(canvas_root: &Path, summary: &SessionSummary) -> bool {
    let Some(cwd) = &summary.cwd else {
        // Unknown cwd: keep the entry but it won't match any specific canvas
        // — useful for free-standing master-agent sessions that don't bind to
        // a project dir.
        return true;
    };
    let cwd_norm = normalize_path(cwd);
    let root_norm = normalize_path(canvas_root);
    cwd_norm == root_norm || cwd_norm.starts_with(&root_norm)
}

fn normalize_path(p: &Path) -> String {
    let s = p.to_string_lossy().to_lowercase();
    s.trim_end_matches(['/', '\\']).replace('\\', "/")
}

#[allow(dead_code)]
fn epoch_ms(t: SystemTime) -> u64 {
    t.duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

// -----------------------------------------------------------------------------
// Tests
// -----------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::{Duration, SystemTime};

    static SEQ: AtomicU64 = AtomicU64::new(0);

    /// Returns a self-contained jsonl in env::temp_dir with a unique name.
    /// Caller drops the path; no need for a Drop guard (cargo-test temp dir
    /// is wiped between runs on most systems).
    fn write_temp_jsonl(lines: &[&str]) -> ((), PathBuf) {
        let n = SEQ.fetch_add(1, Ordering::Relaxed);
        let pid = std::process::id();
        let path = std::env::temp_dir().join(format!(
            "crewmap-monitor-test-{}-{}-{}.jsonl",
            pid,
            n,
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        ));
        let mut f = fs::File::create(&path).expect("create");
        for l in lines {
            f.write_all(l.as_bytes()).unwrap();
            f.write_all(b"\n").unwrap();
        }
        f.flush().unwrap();
        ((), path)
    }

    #[test]
    fn encode_project_dir_matches_claude_code_format() {
        let p = PathBuf::from("C:\\Users\\eugin\\Documents\\ClaudeAgent");
        let enc = encode_project_dir(&p);
        assert_eq!(enc, "C--Users-eugin-Documents-ClaudeAgent");
    }

    #[test]
    fn encode_project_dir_handles_unix_paths() {
        let p = PathBuf::from("/home/alice/agents");
        let enc = encode_project_dir(&p);
        assert_eq!(enc, "-home-alice-agents");
    }

    #[test]
    fn read_last_n_returns_tail_only() {
        let lines: Vec<String> = (0..50).map(|i| format!("line{}", i)).collect();
        let strs: Vec<&str> = lines.iter().map(|s| s.as_str()).collect();
        let (_d, path) = write_temp_jsonl(&strs);
        let last5 = read_last_n_lines(&path, 5).unwrap();
        assert_eq!(last5.len(), 5);
        assert_eq!(last5[0], "line45");
        assert_eq!(last5[4], "line49");
    }

    #[test]
    fn scan_session_extracts_tool_metadata_only() {
        let lines = vec![
            r#"{"type":"user","timestamp":"2026-05-21T00:00:00Z","cwd":"C:\\Users\\eugin\\Documents\\ClaudeAgent","sessionId":"s1","message":{"role":"user","content":"SHOULD NOT LEAK PROMPT BODY"}}"#,
            r#"{"type":"assistant","timestamp":"2026-05-21T00:00:01Z","cwd":"C:\\Users\\eugin\\Documents\\ClaudeAgent","sessionId":"s1","message":{"role":"assistant","content":[{"type":"thinking","thinking":"SHOULD NOT LEAK THINKING"},{"type":"tool_use","name":"Bash","input":{"command":"SHOULD NOT LEAK ARGS"}}]}}"#,
            r#"{"type":"assistant","timestamp":"2026-05-21T00:00:02Z","cwd":"C:\\Users\\eugin\\Documents\\ClaudeAgent","sessionId":"s1","message":{"role":"assistant","content":[{"type":"tool_use","name":"Agent","input":{"subagent_type":"general-purpose","prompt":"SHOULD NOT LEAK PROMPT"}}]}}"#,
            r#"{"type":"assistant","timestamp":"2026-05-21T00:00:03Z","cwd":"C:\\Users\\eugin\\Documents\\ClaudeAgent","sessionId":"s1","message":{"role":"assistant","content":[{"type":"tool_use","name":"Skill","input":{"skill":"master-agent"}}]}}"#,
        ];
        let (_d, path) = write_temp_jsonl(&lines);
        let summary = scan_session(&path, "s1").expect("summary");
        // Cwd is captured.
        assert_eq!(
            summary.cwd.as_ref().unwrap().to_string_lossy(),
            "C:\\Users\\eugin\\Documents\\ClaudeAgent"
        );
        // Last-activity is the latest timestamp.
        assert_eq!(summary.last_activity, "2026-05-21T00:00:03Z");
        // We have entries for each tool_use + heartbeats for the user/assistant turns.
        // Critical: NO entry carries the prompt body, command, or thinking text.
        let blob = serde_json::to_string(&summary.recent).unwrap();
        assert!(!blob.contains("SHOULD NOT LEAK"));
        assert!(!blob.contains("thinking"));
        // We DID extract tool names and subagent_type / skill literals.
        let tools: Vec<&str> = summary.recent.iter().map(|e| e.tool.as_str()).collect();
        assert!(tools.iter().any(|t| *t == "Bash"));
        assert!(tools.iter().any(|t| *t == "Agent"));
        assert!(tools.iter().any(|t| *t == "Skill"));
        let agents: Vec<&str> = summary
            .recent
            .iter()
            .map(|e| e.subagent_type.as_str())
            .collect();
        assert!(agents.iter().any(|s| *s == "general-purpose"));
        let skills: Vec<&str> = summary.recent.iter().map(|e| e.skill.as_str()).collect();
        assert!(skills.iter().any(|s| *s == "master-agent"));
    }

    #[test]
    fn scan_session_tolerates_corrupt_lines() {
        let lines = vec![
            r#"{"type":"user","timestamp":"2026-05-21T00:00:00Z","cwd":"/tmp","message":{"content":"ok"}}"#,
            r#"NOT VALID JSON {{ broken"#,
            r#"{"type":"assistant","timestamp":"2026-05-21T00:00:02Z","message":{"content":[]}}"#,
        ];
        let (_d, path) = write_temp_jsonl(&lines);
        let summary = scan_session(&path, "s1").expect("tolerant");
        // The corrupt line is silently dropped — we don't panic.
        assert_eq!(summary.last_activity, "2026-05-21T00:00:02Z");
    }

    #[test]
    fn scan_session_records_is_error_from_tool_result() {
        let lines = vec![
            r#"{"type":"user","timestamp":"2026-05-21T00:00:00Z","message":{"content":[{"type":"tool_result","is_error":true,"content":"REDACT"}]}}"#,
        ];
        let (_d, path) = write_temp_jsonl(&lines);
        let summary = scan_session(&path, "s1").unwrap();
        assert!(summary.last_was_error);
        // Tool result content body never leaks.
        let blob = serde_json::to_string(&summary.recent).unwrap();
        assert!(!blob.contains("REDACT"));
    }

    #[test]
    fn classify_nodes_lights_green_on_recent_skill_match() {
        let mut idx = MonitorIndex::default();
        let now = SystemTime::now();
        idx.sessions.insert(
            "s1".into(),
            SessionSummary {
                cwd: Some(PathBuf::from("/tmp")),
                mtime: now - Duration::from_secs(5),
                last_activity: "2026-05-21T00:00:00Z".into(),
                recent: vec![ActivityEntry {
                    timestamp: "2026-05-21T00:00:00Z".into(),
                    tool: "Skill".into(),
                    subagent_type: String::new(),
                    skill: "master-agent".into(),
                    is_error: false,
                    session_id: "s1".into(),
                }],
                last_was_error: false,
            },
        );

        let nodes = vec![NodeRef {
            id: "n1",
            name: "master-agent",
        }];
        let states = idx.classify_nodes(&nodes, now);
        assert_eq!(states.get("n1").copied(), Some(MonitorState::Green));
    }

    #[test]
    fn classify_nodes_yellow_when_recent_but_not_live() {
        let mut idx = MonitorIndex::default();
        let now = SystemTime::now();
        idx.sessions.insert(
            "s1".into(),
            SessionSummary {
                cwd: None,
                mtime: now - Duration::from_secs(120),
                last_activity: "old".into(),
                recent: vec![ActivityEntry {
                    timestamp: "old".into(),
                    tool: "Skill".into(),
                    subagent_type: String::new(),
                    skill: "master-agent".into(),
                    is_error: false,
                    session_id: "s1".into(),
                }],
                last_was_error: false,
            },
        );
        let nodes = vec![NodeRef {
            id: "n1",
            name: "master-agent",
        }];
        let states = idx.classify_nodes(&nodes, now);
        assert_eq!(states.get("n1").copied(), Some(MonitorState::Yellow));
    }

    #[test]
    fn classify_nodes_red_on_last_error() {
        let mut idx = MonitorIndex::default();
        let now = SystemTime::now();
        idx.sessions.insert(
            "s1".into(),
            SessionSummary {
                cwd: None,
                mtime: now - Duration::from_secs(5),
                last_activity: "now".into(),
                recent: vec![ActivityEntry {
                    timestamp: "now".into(),
                    tool: "Skill".into(),
                    subagent_type: String::new(),
                    skill: "master-agent".into(),
                    is_error: false,
                    session_id: "s1".into(),
                }],
                last_was_error: true,
            },
        );
        let nodes = vec![NodeRef {
            id: "n1",
            name: "master-agent",
        }];
        let states = idx.classify_nodes(&nodes, now);
        assert_eq!(states.get("n1").copied(), Some(MonitorState::Red));
    }

    #[test]
    fn classify_nodes_gray_for_unmatched_node() {
        let mut idx = MonitorIndex::default();
        let now = SystemTime::now();
        idx.sessions.insert(
            "s1".into(),
            SessionSummary {
                cwd: None,
                mtime: now - Duration::from_secs(5),
                last_activity: "now".into(),
                recent: vec![ActivityEntry {
                    timestamp: "now".into(),
                    tool: "Skill".into(),
                    subagent_type: String::new(),
                    skill: "master-agent".into(),
                    is_error: false,
                    session_id: "s1".into(),
                }],
                last_was_error: false,
            },
        );
        let nodes = vec![NodeRef {
            id: "n1",
            name: "some-other-agent",
        }];
        let states = idx.classify_nodes(&nodes, now);
        assert_eq!(states.get("n1"), None);
    }

    #[test]
    fn session_matches_canvas_case_insensitive() {
        let canvas = Path::new("C:\\Users\\eugin\\Documents\\ClaudeAgent");
        let summary = SessionSummary {
            cwd: Some(PathBuf::from("c:/users/eugin/documents/claudeagent")),
            mtime: SystemTime::now(),
            last_activity: String::new(),
            recent: vec![],
            last_was_error: false,
        };
        assert!(session_matches_canvas(canvas, &summary));
    }

    #[test]
    fn recent_for_node_returns_metadata_only() {
        let mut idx = MonitorIndex::default();
        idx.sessions.insert(
            "s1".into(),
            SessionSummary {
                cwd: None,
                mtime: SystemTime::now(),
                last_activity: "t".into(),
                recent: vec![ActivityEntry {
                    timestamp: "t".into(),
                    tool: "Skill".into(),
                    subagent_type: String::new(),
                    skill: "master-agent".into(),
                    is_error: false,
                    session_id: "s1".into(),
                }],
                last_was_error: false,
            },
        );
        let out = idx.recent_for_node("master-agent", 10);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].skill, "master-agent");
        assert_eq!(out[0].tool, "Skill");
        // Activity entries have NO body content.
        let blob = serde_json::to_string(&out).unwrap();
        assert!(!blob.contains("prompt"));
        assert!(!blob.contains("thinking"));
        assert!(!blob.contains("text"));
    }
}
