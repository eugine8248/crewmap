// crewmap — edge derivation.
//
// Derives edges from:
//   1. Containment — parent_id set on each NodeRow (specialist → PM).
//      Also category → PM (PM → category-frame).
//   2. Team — PM's frontmatter `team: [name1, name2]` → dispatch edges to
//      matching specialists.
//   3. Dispatch — frontmatter `dispatch: [...]` or `handoff: [...]` → dispatch
//      edges to nodes matching by name.
//   4. Escalation — frontmatter `escalates_to: [...]` → escalation edges.
//
// Edges are deduplicated by (source_id, target_id, type).

use crate::db::queries::{EdgeRow, NodeRow};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};

fn edge_id(source_id: &str, target_id: &str, kind: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(source_id.as_bytes());
    hasher.update(b"|");
    hasher.update(target_id.as_bytes());
    hasher.update(b"|");
    hasher.update(kind.as_bytes());
    let bytes = hasher.finalize();
    let hex: String = bytes.iter().map(|b| format!("{:02x}", b)).collect();
    hex[..16].to_string()
}

pub fn derive(canvas_id: &str, nodes: &[NodeRow]) -> Vec<EdgeRow> {
    let mut edges: Vec<EdgeRow> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    // Indexes for lookup.
    let mut by_name: HashMap<String, Vec<&NodeRow>> = HashMap::new();
    let mut by_id: HashMap<String, &NodeRow> = HashMap::new();
    for n in nodes {
        by_name.entry(n.name.to_lowercase()).or_default().push(n);
        by_id.insert(n.id.clone(), n);
    }

    let push_edge = |edges: &mut Vec<EdgeRow>,
                     seen: &mut HashSet<String>,
                     source_id: &str,
                     target_id: &str,
                     kind: &str,
                     derived: Option<String>| {
        if source_id == target_id {
            return;
        }
        let id = edge_id(source_id, target_id, kind);
        if seen.contains(&id) {
            return;
        }
        seen.insert(id.clone());
        edges.push(EdgeRow {
            id,
            canvas_id: canvas_id.to_string(),
            source_id: source_id.to_string(),
            target_id: target_id.to_string(),
            kind: kind.to_string(),
            derived_from: derived,
            metadata: serde_json::Value::Object(serde_json::Map::new()),
            // v0.3: scanner output is always 'derived'. User-drawn edges
            // (source='user') are persisted via the edges_create command and
            // protected from re-scan wipe by delete_derived_edges_for_canvas.
            source: "derived".to_string(),
        });
    };

    // 1. Containment: parent_id → child (PM → specialist).
    for n in nodes {
        if let Some(parent_id) = &n.parent_id {
            push_edge(
                &mut edges,
                &mut seen,
                parent_id,
                &n.id,
                "containment",
                Some("folder".to_string()),
            );
        }
    }

    // 1b. Containment: category → PM (category-frame contains its PMs/routines/specs).
    for n in nodes {
        if n.kind == "category" {
            continue;
        }
        if n.parent_id.is_some() {
            continue;
        }
        if let Some(cat) = &n.category {
            let cat_id = format!("category:{}:{}", canvas_id, cat);
            if by_id.contains_key(&cat_id) {
                push_edge(
                    &mut edges,
                    &mut seen,
                    &cat_id,
                    &n.id,
                    "containment",
                    Some("category".to_string()),
                );
            }
        }
    }

    // 2. Team edges (PM → specialists named in `team:`).
    for n in nodes {
        if n.kind != "pm" {
            continue;
        }
        if let Some(team) = n.frontmatter.get("team").and_then(|v| v.as_array()) {
            for entry in team {
                let target_name = entry.as_str().map(|s| s.to_string()).or_else(|| {
                    // Could be `{ name: ..., role: ... }`.
                    entry
                        .get("name")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string())
                });
                if let Some(target_name) = target_name {
                    if let Some(matches) = by_name.get(&target_name.to_lowercase()) {
                        for target in matches {
                            push_edge(
                                &mut edges,
                                &mut seen,
                                &n.id,
                                &target.id,
                                "dispatch",
                                Some("team".to_string()),
                            );
                        }
                    }
                }
            }
        }
    }

    // 3. Dispatch / handoff edges.
    for n in nodes {
        for key in ["dispatch", "handoff"] {
            if let Some(list) = n.frontmatter.get(key).and_then(|v| v.as_array()) {
                for entry in list {
                    let target_name = entry.as_str().map(|s| s.to_string());
                    if let Some(target_name) = target_name {
                        if let Some(matches) = by_name.get(&target_name.to_lowercase()) {
                            for target in matches {
                                push_edge(
                                    &mut edges,
                                    &mut seen,
                                    &n.id,
                                    &target.id,
                                    "dispatch",
                                    Some(key.to_string()),
                                );
                            }
                        }
                    }
                }
            }
        }
    }

    // 4. Escalation edges.
    for n in nodes {
        if let Some(list) = n
            .frontmatter
            .get("escalates_to")
            .and_then(|v| v.as_array())
        {
            for entry in list {
                if let Some(target_name) = entry.as_str() {
                    if let Some(matches) = by_name.get(&target_name.to_lowercase()) {
                        for target in matches {
                            push_edge(
                                &mut edges,
                                &mut seen,
                                &n.id,
                                &target.id,
                                "escalation",
                                Some("escalates_to".to_string()),
                            );
                        }
                    }
                }
            }
        }
    }

    edges
}
