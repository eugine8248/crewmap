// crewmap — scanner.
//
// Pure, framework-agnostic. Takes a Path, returns ScanResult with classified
// Nodes + derived Edges. The commands layer turns that into IPC payloads +
// DB upserts.
//
// Per design/backend-design.md pipeline:
//   1. walk the tree
//   2. classify by path pattern → NodeKind
//   3. parse YAML frontmatter (lazy: body NOT loaded)
//   4. derive edges from frontmatter + folder containment
//   5. read session-registry.yaml → status map
//   6. apply statuses to PM nodes

pub mod edges;
pub mod frontmatter;
pub mod status;
pub mod walker;

use crate::db::queries::{EdgeRow, NodeRow};
use crate::error::AppError;
use std::path::Path;

pub use walker::{classify_path, ClassifiedFile, NodeKind};

#[derive(Debug, Clone)]
pub struct ScanResult {
    pub nodes: Vec<NodeRow>,
    pub edges: Vec<EdgeRow>,
}

/// Run a full scan on the given agents-root.
pub fn run(root: &Path, canvas_id: &str) -> Result<ScanResult, AppError> {
    if !root.exists() {
        return Err(AppError::PathNotFound(root.display().to_string()));
    }

    // 1. Walk + classify in one pass.
    let classified = walker::walk(root)?;

    // 2. Parse frontmatter for each .md, build NodeRows.
    let mut nodes: Vec<NodeRow> = Vec::with_capacity(classified.len());
    for cf in &classified {
        match frontmatter::parse(&cf.path) {
            Ok(fm) => {
                nodes.push(walker::to_node_row(canvas_id, cf, fm));
            }
            Err(e) => {
                // Yaml parse failures: log the error in frontmatter as a
                // sentinel object so the UI can surface it, but don't fail
                // the whole scan.
                let mut err_obj = serde_json::Map::new();
                err_obj.insert(
                    "_parseError".to_string(),
                    serde_json::Value::String(e.to_string()),
                );
                nodes.push(walker::to_node_row(canvas_id, cf, serde_json::Value::Object(err_obj)));
            }
        }
    }

    // 3. Synthetic category nodes (for category frames on the canvas).
    let category_nodes = walker::synthesize_category_nodes(canvas_id, &nodes);
    nodes.extend(category_nodes);

    // 4. Derive edges from frontmatter + containment.
    let edges = edges::derive(canvas_id, &nodes);

    // 5. Read session-registry.yaml → status map.
    let statuses = status::read_registry(root).unwrap_or_default();

    // 6. Apply statuses to PM nodes (matched by name).
    status::apply(&mut nodes, &statuses);

    Ok(ScanResult { nodes, edges })
}
