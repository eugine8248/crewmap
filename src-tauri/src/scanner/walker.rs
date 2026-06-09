// crewmap — directory walker + classifier.
//
// Walks the agents-root with walkdir; classifies each .md file by path
// pattern per the glossary's "File patterns crewmap detects" section.

use crate::db::queries::NodeRow;
use crate::error::AppError;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum NodeKind {
    Pm,
    Specialist,
    Routine,
    Spec,
    Category,
}

impl NodeKind {
    pub fn as_str(self) -> &'static str {
        match self {
            NodeKind::Pm => "pm",
            NodeKind::Specialist => "specialist",
            NodeKind::Routine => "routine",
            NodeKind::Spec => "spec",
            NodeKind::Category => "category",
        }
    }
}

#[derive(Debug, Clone)]
pub struct ClassifiedFile {
    pub path: PathBuf,
    pub relative: PathBuf,
    pub kind: NodeKind,
    pub name: String,
    /// e.g. "builders" / "quality" / "research" / "specialty" / "routines" / "specs" / "other"
    pub category: String,
    /// For specialists, the PM name (folder slug above team/<name>).
    pub parent_pm_slug: Option<String>,
}

/// Compute a stable ID from a file path. sha256(path)[0..16].
pub fn stable_id(path: &Path) -> String {
    let s = path.to_string_lossy();
    let mut hasher = Sha256::new();
    hasher.update(s.as_bytes());
    let bytes = hasher.finalize();
    let hex: String = bytes.iter().map(|b| format!("{:02x}", b)).collect();
    hex[..16].to_string()
}

/// Walk a directory and return classified files.
pub fn walk(root: &Path) -> Result<Vec<ClassifiedFile>, AppError> {
    let mut out = Vec::new();
    let allowed_top: [&str; 8] = [
        "builders", "quality", "research", "specialty",
        "_routines", "_meta", ".claude", "agents",
    ];

    for entry in WalkDir::new(root)
        .max_depth(8)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| {
            // Skip very common heavy directories.
            let name = e.file_name().to_string_lossy();
            if e.depth() == 0 {
                return true;
            }
            if name == "node_modules"
                || name == ".git"
                || name == "target"
                || name == "dist"
                || name == "build"
                || name == ".next"
                || name == ".turbo"
                || name == "_vendor"
                || name == "vendor"
            {
                return false;
            }
            true
        })
    {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };
        if !entry.file_type().is_file() {
            continue;
        }
        let path = entry.path();
        let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
        if ext != "md" {
            continue;
        }

        // Compute relative path; if not relative skip (defensive).
        let rel = match path.strip_prefix(root) {
            Ok(r) => r.to_path_buf(),
            Err(_) => continue,
        };

        // Classify by relative path components.
        if let Some(cf) = classify_path(path, &rel) {
            // Only accept if the top-level segment is one we expect OR it's a
            // .md anywhere — but we ONLY keep "agent-shaped" results. Reject
            // .md files that don't fall into one of the recognized buckets.
            let top = rel
                .components()
                .next()
                .and_then(|c| c.as_os_str().to_str())
                .unwrap_or("");
            if allowed_top.contains(&top) || cf.kind == NodeKind::Spec {
                out.push(cf);
            }
        }
    }

    Ok(out)
}

/// Classify a path by pattern. Public so commands::scan and tests can reuse.
///
/// Path patterns (matched against `relative`):
///   builders/*-pm/pm/skill.md       → PM (category=builders)
///   builders/*-pm/team/*/skill.md   → Specialist (parent=that PM)
///   quality/*-pm/pm/skill.md        → PM (category=quality)
///   quality/*-pm/team/*/skill.md    → Specialist
///   research/*-pm/pm/skill.md       → PM (category=research)
///   research/*-pm/team/*/skill.md   → Specialist
///   specialty/*-pm/pm/skill.md      → PM (category=specialty)
///   specialty/*-pm/team/*/skill.md  → Specialist
///   _routines/*/SKILL.md (or *.md)  → Routine (category=routines)
///   _meta/**/SKILL.md               → Spec (category=specs)
///   **/skill.md fallback            → Spec (category=other)
pub fn classify_path(abs: &Path, rel: &Path) -> Option<ClassifiedFile> {
    let parts: Vec<&str> = rel
        .components()
        .filter_map(|c| c.as_os_str().to_str())
        .collect();
    if parts.is_empty() {
        return None;
    }

    let filename = parts[parts.len() - 1].to_lowercase();
    let top_check = parts[0];

    // Routine files don't follow the SKILL.md convention — they're top-level
    // .md files in _routines/ named like `routine-<name>.md`.
    if top_check == "_routines" && filename.ends_with(".md") {
        let stem = filename.trim_end_matches(".md");
        return Some(ClassifiedFile {
            path: abs.to_path_buf(),
            relative: rel.to_path_buf(),
            kind: NodeKind::Routine,
            name: display_name_from_slug(stem.trim_start_matches("routine-")),
            category: "routines".to_string(),
            parent_pm_slug: None,
        });
    }

    if filename != "skill.md" {
        return None;
    }

    let top = parts[0];
    let categories = ["builders", "quality", "research", "specialty"];

    // PM pattern A: <cat>/<name>-pm/pm/skill.md
    if categories.contains(&top) && parts.len() == 4 && parts[2] == "pm" {
        let pm_slug = parts[1];
        if pm_slug.ends_with("-pm") || pm_slug.ends_with("Pm") {
            return Some(ClassifiedFile {
                path: abs.to_path_buf(),
                relative: rel.to_path_buf(),
                kind: NodeKind::Pm,
                name: display_name_from_slug(pm_slug),
                category: top.to_string(),
                parent_pm_slug: None,
            });
        }
    }

    // PM pattern B: <cat>/<name>-pm/skill.md (no inner pm/ subdirectory)
    if categories.contains(&top) && parts.len() == 3 {
        let pm_slug = parts[1];
        if pm_slug.ends_with("-pm") || pm_slug.ends_with("Pm") {
            return Some(ClassifiedFile {
                path: abs.to_path_buf(),
                relative: rel.to_path_buf(),
                kind: NodeKind::Pm,
                name: display_name_from_slug(pm_slug),
                category: top.to_string(),
                parent_pm_slug: None,
            });
        }
    }

    // Specialist pattern: <cat>/<pm-name>/team/<specialist-name>/skill.md
    if categories.contains(&top) && parts.len() == 5 && parts[2] == "team" {
        let pm_slug = parts[1];
        let spec_slug = parts[3];
        return Some(ClassifiedFile {
            path: abs.to_path_buf(),
            relative: rel.to_path_buf(),
            kind: NodeKind::Specialist,
            name: display_name_from_slug(spec_slug),
            category: top.to_string(),
            parent_pm_slug: Some(pm_slug.to_string()),
        });
    }

    // Routine pattern: _routines/<name>/skill.md (or any depth)
    if top == "_routines" {
        let routine_name = if parts.len() >= 2 {
            parts[parts.len() - 2]
        } else {
            "routine"
        };
        return Some(ClassifiedFile {
            path: abs.to_path_buf(),
            relative: rel.to_path_buf(),
            kind: NodeKind::Routine,
            name: display_name_from_slug(routine_name),
            category: "routines".to_string(),
            parent_pm_slug: None,
        });
    }

    // Spec pattern: _meta/**/skill.md
    if top == "_meta" {
        let spec_name = if parts.len() >= 2 {
            parts[parts.len() - 2]
        } else {
            "spec"
        };
        return Some(ClassifiedFile {
            path: abs.to_path_buf(),
            relative: rel.to_path_buf(),
            kind: NodeKind::Spec,
            name: display_name_from_slug(spec_name),
            category: "specs".to_string(),
            parent_pm_slug: None,
        });
    }

    // Fallback — any skill.md elsewhere. Category=other.
    let parent_name = if parts.len() >= 2 {
        parts[parts.len() - 2]
    } else {
        "spec"
    };
    Some(ClassifiedFile {
        path: abs.to_path_buf(),
        relative: rel.to_path_buf(),
        kind: NodeKind::Spec,
        name: display_name_from_slug(parent_name),
        category: "other".to_string(),
        parent_pm_slug: None,
    })
}

fn display_name_from_slug(slug: &str) -> String {
    // Strip "-pm" suffix for display purposes (PMs render with the trailing "-pm" implied).
    let trimmed = slug.strip_suffix("-pm").unwrap_or(slug);
    // Replace dashes/underscores with spaces.
    trimmed.replace(['-', '_'], " ")
}

/// Convert a ClassifiedFile + parsed frontmatter into a NodeRow.
/// `parent_id` is set later by edge derivation; here we set None for non-specialists
/// and the PM stable_id for specialists (computed from the PM's expected path).
pub fn to_node_row(canvas_id: &str, cf: &ClassifiedFile, frontmatter: serde_json::Value) -> NodeRow {
    let id = stable_id(&cf.path);

    // For specialists, the parent_id is the PM's stable_id. The PM's path can
    // be EITHER <root>/<cat>/<pm_slug>/pm/skill.md (pattern A) OR
    // <root>/<cat>/<pm_slug>/skill.md (pattern B). We probe disk to find the
    // actual one and hash that.
    let parent_id = cf.parent_pm_slug.as_ref().and_then(|_pm_slug| {
        // The specialist path: <root>/<cat>/<pm_slug>/team/<spec>/skill.md
        // Strip back to <root>/<cat>/<pm_slug>/.
        let mut pm_dir = cf.path.clone();
        pm_dir.pop(); // skill.md
        pm_dir.pop(); // <spec>
        pm_dir.pop(); // team
        // Try pattern A first.
        let pattern_a = pm_dir.join("pm").join("skill.md");
        if pattern_a.exists() {
            return Some(stable_id(&pattern_a));
        }
        // Fall back to pattern B.
        let pattern_b = pm_dir.join("skill.md");
        if pattern_b.exists() {
            return Some(stable_id(&pattern_b));
        }
        // Neither exists — no parent.
        None
    });

    // Pull `name` from frontmatter if set, else use derived display name.
    let name_from_fm = frontmatter
        .get("name")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    NodeRow {
        id,
        canvas_id: canvas_id.to_string(),
        kind: cf.kind.as_str().to_string(),
        name: name_from_fm.unwrap_or_else(|| cf.name.clone()),
        file_path: Some(cf.path.to_string_lossy().to_string()),
        parent_id,
        category: Some(cf.category.clone()),
        frontmatter,
        status: "idle".to_string(),
        last_run_at: None,
    }
}

/// Synthesize category nodes (one per category present in the scan).
pub fn synthesize_category_nodes(canvas_id: &str, nodes: &[NodeRow]) -> Vec<NodeRow> {
    use std::collections::BTreeSet;
    let mut cats: BTreeSet<String> = BTreeSet::new();
    for n in nodes {
        if let Some(c) = &n.category {
            cats.insert(c.clone());
        }
    }
    cats.into_iter()
        .map(|cat| {
            let id = format!("category:{}:{}", canvas_id, cat);
            NodeRow {
                id,
                canvas_id: canvas_id.to_string(),
                kind: "category".to_string(),
                name: cat.clone(),
                file_path: None,
                parent_id: None,
                category: Some(cat),
                frontmatter: serde_json::Value::Object(serde_json::Map::new()),
                status: "idle".to_string(),
                last_run_at: None,
            }
        })
        .collect()
}
