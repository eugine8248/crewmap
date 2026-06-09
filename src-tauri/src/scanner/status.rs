// crewmap — session-registry.yaml reader + status applier.
//
// Reads `<root>/session-registry.yaml`. Format expected:
//   pms:
//     - name: framedeck-pm
//       status: running     # idle|running|paused|done|failed (or active|completed)
//       last_run: 2026-05-21T15:30Z
//     - ...
//
// Also accepts a flat map style:
//   framedeck-pm: running
//   taskpulse-pm: idle
//
// On parse failure, returns an empty map (status defaults to 'idle').

use crate::db::queries::NodeRow;
use crate::error::AppError;
use serde_yaml::Value as Y;
use std::collections::HashMap;
use std::path::Path;

#[derive(Debug, Default, Clone)]
pub struct StatusMap {
    /// name → (status, last_run)
    pub by_name: HashMap<String, (String, Option<String>)>,
}

pub fn read_registry(root: &Path) -> Result<StatusMap, AppError> {
    let candidate = root.join("session-registry.yaml");
    if !candidate.exists() {
        return Ok(StatusMap::default());
    }
    let text = std::fs::read_to_string(&candidate)?;
    let val: Y = serde_yaml::from_str(&text).map_err(|e| AppError::Yaml {
        path: candidate.display().to_string(),
        message: e.to_string(),
    })?;

    let mut map: HashMap<String, (String, Option<String>)> = HashMap::new();

    // List-style: pms: [{ name, status, last_run }, ...]
    if let Some(list) = val
        .as_mapping()
        .and_then(|m| m.get("pms"))
        .and_then(|v| v.as_sequence())
    {
        for entry in list {
            if let Some(m) = entry.as_mapping() {
                let name = m.get("name").and_then(|v| v.as_str()).map(|s| s.to_string());
                let status = m
                    .get("status")
                    .and_then(|v| v.as_str())
                    .map(normalize_status);
                let last_run = m
                    .get("last_run")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string());
                if let (Some(n), Some(s)) = (name, status) {
                    map.insert(n.to_lowercase(), (s, last_run));
                }
            }
        }
    }

    // Flat-map style: <name>: <status>
    if let Some(top) = val.as_mapping() {
        for (k, v) in top {
            let key = k.as_str().map(|s| s.to_string());
            if key.as_deref() == Some("pms") {
                continue;
            }
            let status = match v {
                Y::String(s) => Some(normalize_status(s.as_str())),
                Y::Mapping(m) => m.get("status").and_then(|x| x.as_str()).map(normalize_status),
                _ => None,
            };
            if let (Some(k), Some(s)) = (key, status) {
                map.entry(k.to_lowercase()).or_insert((s, None));
            }
        }
    }

    Ok(StatusMap { by_name: map })
}

fn normalize_status(s: &str) -> String {
    let lower = s.to_lowercase();
    match lower.as_str() {
        "active" | "running" | "in_progress" | "in-progress" => "running".to_string(),
        "paused" | "blocked" | "waiting" => "paused".to_string(),
        "completed" | "done" => "done".to_string(),
        "failed" | "error" | "crashed" => "failed".to_string(),
        _ => "idle".to_string(),
    }
}

/// Apply the status map to all PM nodes in-place.
pub fn apply(nodes: &mut [NodeRow], statuses: &StatusMap) {
    for n in nodes.iter_mut() {
        if n.kind != "pm" {
            continue;
        }
        // Try matching by display name first, then by frontmatter `name` field.
        let candidates = [n.name.to_lowercase()];
        for cand in &candidates {
            if let Some((status, last_run)) = statuses.by_name.get(cand) {
                n.status = status.clone();
                n.last_run_at = last_run.clone();
                break;
            }
            // Also try with -pm suffix appended.
            let with_pm = format!("{}-pm", cand);
            if let Some((status, last_run)) = statuses.by_name.get(&with_pm) {
                n.status = status.clone();
                n.last_run_at = last_run.clone();
                break;
            }
        }

        // Escalation marker: if the project root has an escalation.txt with
        // non-empty content, mark as failed.
        if let Some(fp) = &n.file_path {
            // PM file path: <root>/<cat>/<pm_slug>/pm/skill.md
            // Project root is two levels up from skill.md, then up once more
            // — actually the project's escalation.txt convention is at <root>/<cat>/<pm_slug>/escalation.txt
            let path = std::path::Path::new(fp);
            if let Some(pm_dir) = path.parent().and_then(|p| p.parent()) {
                let esc = pm_dir.join("escalation.txt");
                if let Ok(meta) = std::fs::metadata(&esc) {
                    if meta.is_file() && meta.len() > 0 {
                        n.status = "failed".to_string();
                    }
                }
                let breach = pm_dir.join("breach-handoff.json");
                if let Ok(meta) = std::fs::metadata(&breach) {
                    if meta.is_file() && meta.len() > 0 {
                        n.status = "failed".to_string();
                    }
                }
            }
        }
    }
}
