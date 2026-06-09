// crewmap — all SQL queries.
//
// One file per resource group is overkill at v0.1 scale; everything lives
// here. Promoted to sub-modules when the function count gets too large.
//
// All queries use prepare_cached so query plans are reused per-connection.
// Bulk-write paths use a transaction.

use crate::error::AppError;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

// ============================================================================
// Row types — mirrored to the IPC payload shapes in commands/*
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CanvasRow {
    pub id: String,
    pub path: String,
    pub label: String,
    pub last_opened_at: String,
    pub last_scanned_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NodeRow {
    pub id: String,
    pub canvas_id: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub name: String,
    pub file_path: Option<String>,
    pub parent_id: Option<String>,
    pub category: Option<String>,
    /// Parsed JSON value — sent as-is over IPC.
    pub frontmatter: serde_json::Value,
    pub status: String,
    pub last_run_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgeRow {
    pub id: String,
    pub canvas_id: String,
    pub source_id: String,
    pub target_id: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub derived_from: Option<String>,
    pub metadata: serde_json::Value,
    /// 'derived' (scanner produced) or 'user' (drawn on canvas).
    /// Scanner only wipes/reinserts rows with source='derived'.
    #[serde(default = "default_edge_source")]
    pub source: String,
}

fn default_edge_source() -> String {
    "derived".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutRow {
    pub canvas_id: String,
    pub node_id: String,
    pub x: f64,
    pub y: f64,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub pinned: bool,
}

// ============================================================================
// Canvas queries
// ============================================================================

pub fn upsert_canvas(conn: &Connection, id: &str, path: &str, label: &str) -> Result<(), AppError> {
    conn.execute(
        "INSERT INTO canvases (id, path, label, last_opened_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
            last_opened_at = datetime('now'),
            label = excluded.label",
        params![id, path, label],
    )?;
    Ok(())
}

pub fn get_canvas(conn: &Connection, id: &str) -> Result<Option<CanvasRow>, AppError> {
    let mut stmt = conn.prepare_cached(
        "SELECT id, path, label, last_opened_at, last_scanned_at FROM canvases WHERE id = ?",
    )?;
    let row = stmt
        .query_row(params![id], |r| {
            Ok(CanvasRow {
                id: r.get(0)?,
                path: r.get(1)?,
                label: r.get(2)?,
                last_opened_at: r.get(3)?,
                last_scanned_at: r.get(4)?,
            })
        })
        .ok();
    Ok(row)
}

pub fn list_recent_canvases(conn: &Connection, limit: i64) -> Result<Vec<CanvasRow>, AppError> {
    let mut stmt = conn.prepare_cached(
        "SELECT id, path, label, last_opened_at, last_scanned_at FROM canvases
         ORDER BY last_opened_at DESC LIMIT ?",
    )?;
    let rows = stmt
        .query_map(params![limit], |r| {
            Ok(CanvasRow {
                id: r.get(0)?,
                path: r.get(1)?,
                label: r.get(2)?,
                last_opened_at: r.get(3)?,
                last_scanned_at: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn touch_canvas_scanned(conn: &Connection, id: &str) -> Result<(), AppError> {
    conn.execute(
        "UPDATE canvases SET last_scanned_at = datetime('now') WHERE id = ?",
        params![id],
    )?;
    Ok(())
}

// ============================================================================
// Node queries
// ============================================================================

pub fn upsert_node(conn: &Connection, n: &NodeRow) -> Result<(), AppError> {
    let fm_json = serde_json::to_string(&n.frontmatter)?;
    conn.execute(
        "INSERT INTO nodes (id, canvas_id, type, name, file_path, parent_id, category, frontmatter, status, last_run_at, scanned_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
            type = excluded.type,
            name = excluded.name,
            file_path = excluded.file_path,
            parent_id = excluded.parent_id,
            category = excluded.category,
            frontmatter = excluded.frontmatter,
            status = excluded.status,
            last_run_at = excluded.last_run_at,
            scanned_at = datetime('now')",
        params![
            n.id,
            n.canvas_id,
            n.kind,
            n.name,
            n.file_path,
            n.parent_id,
            n.category,
            fm_json,
            n.status,
            n.last_run_at
        ],
    )?;
    Ok(())
}

pub fn upsert_nodes_bulk(conn: &mut Connection, rows: &[NodeRow]) -> Result<usize, AppError> {
    let tx = conn.transaction()?;
    {
        let mut stmt = tx.prepare_cached(
            "INSERT INTO nodes (id, canvas_id, type, name, file_path, parent_id, category, frontmatter, status, last_run_at, scanned_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
             ON CONFLICT(id) DO UPDATE SET
                type = excluded.type,
                name = excluded.name,
                file_path = excluded.file_path,
                parent_id = excluded.parent_id,
                category = excluded.category,
                frontmatter = excluded.frontmatter,
                status = excluded.status,
                last_run_at = excluded.last_run_at,
                scanned_at = datetime('now')",
        )?;
        for n in rows {
            let fm_json = serde_json::to_string(&n.frontmatter)?;
            stmt.execute(params![
                n.id,
                n.canvas_id,
                n.kind,
                n.name,
                n.file_path,
                n.parent_id,
                n.category,
                fm_json,
                n.status,
                n.last_run_at
            ])?;
        }
    }
    tx.commit()?;
    Ok(rows.len())
}

pub fn nodes_for_canvas(conn: &Connection, canvas_id: &str) -> Result<Vec<NodeRow>, AppError> {
    let mut stmt = conn.prepare_cached(
        "SELECT id, canvas_id, type, name, file_path, parent_id, category, frontmatter, status, last_run_at
         FROM nodes WHERE canvas_id = ? ORDER BY category, type, name",
    )?;
    let rows = stmt
        .query_map(params![canvas_id], |r| {
            let fm_str: String = r.get(7)?;
            let fm: serde_json::Value = serde_json::from_str(&fm_str).unwrap_or(serde_json::Value::Null);
            Ok(NodeRow {
                id: r.get(0)?,
                canvas_id: r.get(1)?,
                kind: r.get(2)?,
                name: r.get(3)?,
                file_path: r.get(4)?,
                parent_id: r.get(5)?,
                category: r.get(6)?,
                frontmatter: fm,
                status: r.get(8)?,
                last_run_at: r.get(9)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn get_node(conn: &Connection, node_id: &str) -> Result<Option<NodeRow>, AppError> {
    let mut stmt = conn.prepare_cached(
        "SELECT id, canvas_id, type, name, file_path, parent_id, category, frontmatter, status, last_run_at
         FROM nodes WHERE id = ?",
    )?;
    let row = stmt
        .query_row(params![node_id], |r| {
            let fm_str: String = r.get(7)?;
            let fm: serde_json::Value = serde_json::from_str(&fm_str).unwrap_or(serde_json::Value::Null);
            Ok(NodeRow {
                id: r.get(0)?,
                canvas_id: r.get(1)?,
                kind: r.get(2)?,
                name: r.get(3)?,
                file_path: r.get(4)?,
                parent_id: r.get(5)?,
                category: r.get(6)?,
                frontmatter: fm,
                status: r.get(8)?,
                last_run_at: r.get(9)?,
            })
        })
        .ok();
    Ok(row)
}

pub fn delete_nodes_not_in_set(
    conn: &Connection,
    canvas_id: &str,
    current_ids: &[String],
) -> Result<usize, AppError> {
    if current_ids.is_empty() {
        let n = conn.execute(
            "DELETE FROM nodes WHERE canvas_id = ?",
            params![canvas_id],
        )?;
        return Ok(n);
    }
    let placeholders = current_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
    let sql = format!(
        "DELETE FROM nodes WHERE canvas_id = ? AND id NOT IN ({})",
        placeholders
    );
    let mut params_vec: Vec<String> = Vec::with_capacity(current_ids.len() + 1);
    params_vec.push(canvas_id.to_string());
    params_vec.extend(current_ids.iter().cloned());
    let n = conn.execute(&sql, rusqlite::params_from_iter(params_vec))?;
    Ok(n)
}

// ============================================================================
// Edge queries
// ============================================================================

pub fn upsert_edges_bulk(conn: &mut Connection, rows: &[EdgeRow]) -> Result<usize, AppError> {
    let tx = conn.transaction()?;
    {
        let mut stmt = tx.prepare_cached(
            "INSERT INTO edges (id, canvas_id, source_id, target_id, type, derived_from, metadata, source, scanned_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
             ON CONFLICT(id) DO UPDATE SET
                source_id = excluded.source_id,
                target_id = excluded.target_id,
                type = excluded.type,
                derived_from = excluded.derived_from,
                metadata = excluded.metadata,
                source = excluded.source,
                scanned_at = datetime('now')",
        )?;
        for e in rows {
            let meta_json = serde_json::to_string(&e.metadata)?;
            stmt.execute(params![
                e.id,
                e.canvas_id,
                e.source_id,
                e.target_id,
                e.kind,
                e.derived_from,
                meta_json,
                e.source
            ])?;
        }
    }
    tx.commit()?;
    Ok(rows.len())
}

pub fn edges_for_canvas(conn: &Connection, canvas_id: &str) -> Result<Vec<EdgeRow>, AppError> {
    let mut stmt = conn.prepare_cached(
        "SELECT id, canvas_id, source_id, target_id, type, derived_from, metadata, source
         FROM edges WHERE canvas_id = ?",
    )?;
    let rows = stmt
        .query_map(params![canvas_id], |r| {
            let meta_str: String = r.get::<_, Option<String>>(6)?.unwrap_or_else(|| "{}".to_string());
            let meta: serde_json::Value =
                serde_json::from_str(&meta_str).unwrap_or(serde_json::Value::Null);
            Ok(EdgeRow {
                id: r.get(0)?,
                canvas_id: r.get(1)?,
                source_id: r.get(2)?,
                target_id: r.get(3)?,
                kind: r.get(4)?,
                derived_from: r.get(5)?,
                metadata: meta,
                source: r.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

/// Scanner-guard delete: ONLY wipes scanner-derived edges. User-drawn edges
/// (source='user') are preserved across re-scans. Replaces the v0.1/v0.2
/// `delete_edges_for_canvas` which clobbered everything.
pub fn delete_derived_edges_for_canvas(conn: &Connection, canvas_id: &str) -> Result<usize, AppError> {
    let n = conn.execute(
        "DELETE FROM edges WHERE canvas_id = ? AND source = 'derived'",
        params![canvas_id],
    )?;
    Ok(n)
}

/// Insert a user-drawn edge. `id` is generated by the caller (sha256 of
/// source_id|target_id|kind|salt) so the same drag-out-and-back-in operation
/// produces a stable row.
pub fn insert_user_edge(conn: &Connection, row: &EdgeRow) -> Result<(), AppError> {
    let meta_json = serde_json::to_string(&row.metadata)?;
    conn.execute(
        "INSERT INTO edges (id, canvas_id, source_id, target_id, type, derived_from, metadata, source, scanned_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'user', datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
            source_id = excluded.source_id,
            target_id = excluded.target_id,
            type = excluded.type,
            derived_from = excluded.derived_from,
            metadata = excluded.metadata,
            source = 'user',
            scanned_at = datetime('now')",
        params![
            row.id,
            row.canvas_id,
            row.source_id,
            row.target_id,
            row.kind,
            row.derived_from,
            meta_json,
        ],
    )?;
    Ok(())
}

/// Delete a single edge by id. Used for user-driven deletion (drag endpoint
/// to empty canvas → delete). Returns the number of rows removed (0 or 1).
pub fn delete_edge_by_id(conn: &Connection, edge_id: &str) -> Result<usize, AppError> {
    let n = conn.execute(
        "DELETE FROM edges WHERE id = ?",
        params![edge_id],
    )?;
    Ok(n)
}

// ============================================================================
// Layout queries
// ============================================================================

pub fn layouts_for_canvas(conn: &Connection, canvas_id: &str) -> Result<Vec<LayoutRow>, AppError> {
    let mut stmt = conn.prepare_cached(
        "SELECT canvas_id, node_id, x, y, width, height, pinned
         FROM layouts WHERE canvas_id = ?",
    )?;
    let rows = stmt
        .query_map(params![canvas_id], |r| {
            Ok(LayoutRow {
                canvas_id: r.get(0)?,
                node_id: r.get(1)?,
                x: r.get(2)?,
                y: r.get(3)?,
                width: r.get(4)?,
                height: r.get(5)?,
                pinned: r.get::<_, i64>(6)? != 0,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

/// v1.0.1 — wipe all stored layout rows for a canvas. Backs the
/// "Reset layout" UI affordance: after a buggy v1.0 run persisted the
/// (0, 0) category-frame positions, the user needs a way to clear the
/// cache so the freshly-built layout takes effect on next render.
/// Returns the number of rows removed.
pub fn delete_layouts_for_canvas(conn: &Connection, canvas_id: &str) -> Result<usize, AppError> {
    let n = conn.execute(
        "DELETE FROM layouts WHERE canvas_id = ?",
        params![canvas_id],
    )?;
    Ok(n)
}

pub fn save_layouts_bulk(
    conn: &mut Connection,
    canvas_id: &str,
    layouts: &[LayoutRow],
) -> Result<usize, AppError> {
    let tx = conn.transaction()?;
    {
        let mut stmt = tx.prepare_cached(
            "INSERT INTO layouts (canvas_id, node_id, x, y, width, height, pinned, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
             ON CONFLICT(canvas_id, node_id) DO UPDATE SET
                x = excluded.x,
                y = excluded.y,
                width = excluded.width,
                height = excluded.height,
                pinned = excluded.pinned,
                updated_at = datetime('now')",
        )?;
        for l in layouts {
            stmt.execute(params![
                canvas_id,
                l.node_id,
                l.x,
                l.y,
                l.width,
                l.height,
                l.pinned as i64
            ])?;
        }
    }
    tx.commit()?;
    Ok(layouts.len())
}

// ============================================================================
// Preferences queries
// ============================================================================

pub fn pref_get(conn: &Connection, key: &str) -> Result<Option<String>, AppError> {
    let mut stmt = conn.prepare_cached("SELECT value FROM preferences WHERE key = ?")?;
    let v: Option<String> = stmt
        .query_row(params![key], |r| r.get::<_, String>(0))
        .ok();
    Ok(v)
}

pub fn pref_set(conn: &Connection, key: &str, value: &str) -> Result<(), AppError> {
    conn.execute(
        "INSERT INTO preferences (key, value, updated_at) VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
        params![key, value],
    )?;
    Ok(())
}

// ============================================================================
// v0.3 — edge persistence regression tests.
//
// Exercises the [STRUCTURAL-CONCERN] guard: scanner re-runs MUST NOT clobber
// user-drawn edges. The scan flow is:
//   delete_derived_edges_for_canvas → upsert_nodes_bulk → upsert_edges_bulk
// User edges (source='user') must survive that sequence.
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::schema;
    use rusqlite::Connection;

    fn make_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        schema::migrate(&conn).unwrap();
        // Insert a canvas + two nodes for the edges to reference.
        conn.execute(
            "INSERT INTO canvases (id, path, label) VALUES (?, ?, ?)",
            params!["c1", "/tmp/agents", "agents"],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO nodes (id, canvas_id, type, name) VALUES (?, ?, ?, ?)",
            params!["n_pm", "c1", "pm", "pm-1"],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO nodes (id, canvas_id, type, name) VALUES (?, ?, ?, ?)",
            params!["n_sp", "c1", "specialist", "sp-1"],
        )
        .unwrap();
        conn
    }

    fn derived_edge(id: &str) -> EdgeRow {
        EdgeRow {
            id: id.to_string(),
            canvas_id: "c1".to_string(),
            source_id: "n_pm".to_string(),
            target_id: "n_sp".to_string(),
            kind: "containment".to_string(),
            derived_from: Some("folder".to_string()),
            metadata: serde_json::Value::Object(serde_json::Map::new()),
            source: "derived".to_string(),
        }
    }

    fn user_edge(id: &str) -> EdgeRow {
        EdgeRow {
            id: id.to_string(),
            canvas_id: "c1".to_string(),
            source_id: "n_pm".to_string(),
            target_id: "n_sp".to_string(),
            kind: "handoff".to_string(),
            derived_from: Some("user".to_string()),
            metadata: serde_json::Value::Object(serde_json::Map::new()),
            source: "user".to_string(),
        }
    }

    #[test]
    fn scanner_guard_preserves_user_edges() {
        let mut conn = make_db();
        // Seed: 1 derived edge from a previous scan + 1 user edge.
        upsert_edges_bulk(&mut conn, &[derived_edge("e_derived_1")]).unwrap();
        insert_user_edge(&conn, &user_edge("e_user_1")).unwrap();
        assert_eq!(edges_for_canvas(&conn, "c1").unwrap().len(), 2);

        // Simulate a re-scan: wipe derived only, re-insert derived edges.
        let n_wiped = delete_derived_edges_for_canvas(&conn, "c1").unwrap();
        assert_eq!(n_wiped, 1);

        // After wipe: user edge remains.
        let after_wipe = edges_for_canvas(&conn, "c1").unwrap();
        assert_eq!(after_wipe.len(), 1);
        assert_eq!(after_wipe[0].source, "user");

        // Re-insert the same derived edge (idempotent upsert).
        upsert_edges_bulk(&mut conn, &[derived_edge("e_derived_1")]).unwrap();
        let all = edges_for_canvas(&conn, "c1").unwrap();
        assert_eq!(all.len(), 2);
        let user_count = all.iter().filter(|e| e.source == "user").count();
        let derived_count = all.iter().filter(|e| e.source == "derived").count();
        assert_eq!(user_count, 1);
        assert_eq!(derived_count, 1);
    }

    #[test]
    fn delete_edge_by_id_removes_user_edge() {
        let conn = make_db();
        insert_user_edge(&conn, &user_edge("e_user_1")).unwrap();
        let removed = delete_edge_by_id(&conn, "e_user_1").unwrap();
        assert_eq!(removed, 1);
        assert_eq!(edges_for_canvas(&conn, "c1").unwrap().len(), 0);
    }

    #[test]
    fn delete_edge_by_id_works_for_derived_too() {
        let mut conn = make_db();
        upsert_edges_bulk(&mut conn, &[derived_edge("e_derived_1")]).unwrap();
        let removed = delete_edge_by_id(&conn, "e_derived_1").unwrap();
        assert_eq!(removed, 1);
        assert_eq!(edges_for_canvas(&conn, "c1").unwrap().len(), 0);
    }

    #[test]
    fn user_edge_insert_is_idempotent() {
        let conn = make_db();
        insert_user_edge(&conn, &user_edge("e_user_1")).unwrap();
        // Re-insert the same row — ON CONFLICT should upsert, not duplicate.
        insert_user_edge(&conn, &user_edge("e_user_1")).unwrap();
        assert_eq!(edges_for_canvas(&conn, "c1").unwrap().len(), 1);
    }

    #[test]
    fn migration_002_adds_source_column_on_existing_db() {
        // Simulate a v0.1/v0.2 database that doesn't have the `source` column.
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE _migrations (name TEXT PRIMARY KEY, applied_at TEXT);
             CREATE TABLE canvases (id TEXT PRIMARY KEY, path TEXT, label TEXT, last_opened_at TEXT, last_scanned_at TEXT, created_at TEXT);
             CREATE TABLE nodes (id TEXT PRIMARY KEY, canvas_id TEXT, type TEXT, name TEXT, file_path TEXT, parent_id TEXT, category TEXT, frontmatter TEXT DEFAULT '{}', status TEXT DEFAULT 'idle', last_run_at TEXT, scanned_at TEXT);
             CREATE TABLE edges (id TEXT PRIMARY KEY, canvas_id TEXT, source_id TEXT, target_id TEXT, type TEXT, derived_from TEXT, metadata TEXT DEFAULT '{}', scanned_at TEXT);
             CREATE TABLE layouts (canvas_id TEXT, node_id TEXT, x REAL, y REAL, width REAL, height REAL, pinned INTEGER DEFAULT 0, updated_at TEXT, PRIMARY KEY (canvas_id, node_id));
             CREATE TABLE preferences (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT);
             INSERT INTO _migrations (name) VALUES ('001_initial');",
        )
        .unwrap();
        // Insert a v0.1-style edge (no source column).
        conn.execute(
            "INSERT INTO canvases (id, path, label) VALUES ('c1', '/x', 'x')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO nodes (id, canvas_id, type, name) VALUES ('n1', 'c1', 'pm', 'a'), ('n2', 'c1', 'specialist', 'b')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO edges (id, canvas_id, source_id, target_id, type) VALUES ('e1', 'c1', 'n1', 'n2', 'containment')",
            [],
        )
        .unwrap();

        // Now run migrate. The schema runner should detect the missing column
        // and apply 002.
        schema::migrate(&conn).unwrap();

        // Verify: existing edge defaulted to 'derived'.
        let rows = edges_for_canvas(&conn, "c1").unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].source, "derived");

        // Migration is idempotent.
        schema::migrate(&conn).unwrap();
        assert_eq!(edges_for_canvas(&conn, "c1").unwrap().len(), 1);
    }
}
