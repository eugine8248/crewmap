# Database Design — crewmap

**Date:** 2026-05-21
**Phase:** Design
**Specialist:** database
**Storage:** SQLite (rusqlite, bundled feature) at Tauri app-data-dir / `crewmap.db`

The file system IS the source of truth. SQLite is a **cache + layout persistence layer**. If the DB is deleted, the next open re-scans and rebuilds it. Only data lost = layout positions + canvas list.

---

## Modular+Portable check on the data model

The Discovery proposal flagged: "ONE polymorphic Node model, NOT separate `pms` / `specialists` / `routines` tables." We comply:

- ONE `nodes` table with `type` discriminator + `frontmatter` JSON column
- ONE `edges` table with `type` discriminator
- Adding a 4th node type next month requires:
  1. Add a value to the Zod / Rust enum
  2. Add a frontend `<XContent>` component
  3. Update scanner classification rules (one match arm)
  Total: 3 files. Passes the heuristic.

---

## Schema

```sql
-- schema.sql — version 1 (2026-05-21)

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- Migration tracking
CREATE TABLE IF NOT EXISTS _migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- A canvas = one agents-root the user has opened.
CREATE TABLE IF NOT EXISTS canvases (
    id TEXT PRIMARY KEY,                      -- sha256(path)[0..16]
    path TEXT NOT NULL UNIQUE,                -- absolute agents-root path
    label TEXT NOT NULL,                      -- display name (default: basename(path))
    last_opened_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_scanned_at TEXT,                     -- null until first scan
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_canvases_last_opened ON canvases(last_opened_at DESC);

-- The polymorphic Node table — the heart of the model.
CREATE TABLE IF NOT EXISTS nodes (
    id TEXT PRIMARY KEY,                      -- sha256(filePath)[0..16]
    canvas_id TEXT NOT NULL,                  -- FK → canvases(id)
    type TEXT NOT NULL CHECK (type IN ('pm','specialist','routine','spec','category')),
    name TEXT NOT NULL,                       -- canonical name (from frontmatter or filename)
    file_path TEXT,                           -- absolute path on disk; NULL for synthetic category nodes
    parent_id TEXT,                           -- FK → nodes(id); NULL for top-level
    category TEXT,                            -- 'builders'|'quality'|'research'|'specialty'|'routines'|'specs'|'other'
    frontmatter TEXT NOT NULL DEFAULT '{}',   -- JSON blob of parsed YAML frontmatter
    status TEXT NOT NULL DEFAULT 'idle'       -- 'idle'|'running'|'paused'|'done'|'failed'
        CHECK (status IN ('idle','running','paused','done','failed')),
    last_run_at TEXT,                         -- null if never
    scanned_at TEXT NOT NULL DEFAULT (datetime('now')),
    -- body NOT stored — re-read on demand to avoid stale cache
    FOREIGN KEY (canvas_id) REFERENCES canvases(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_id) REFERENCES nodes(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_nodes_canvas ON nodes(canvas_id);
CREATE INDEX IF NOT EXISTS idx_nodes_parent ON nodes(parent_id);
CREATE INDEX IF NOT EXISTS idx_nodes_type ON nodes(type);
CREATE INDEX IF NOT EXISTS idx_nodes_category ON nodes(category);
CREATE INDEX IF NOT EXISTS idx_nodes_status ON nodes(status);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_nodes_canvas_filepath ON nodes(canvas_id, file_path)
    WHERE file_path IS NOT NULL;

-- Edges — also polymorphic by type discriminator.
CREATE TABLE IF NOT EXISTS edges (
    id TEXT PRIMARY KEY,                      -- sha256(source_id + target_id + type)[0..16]
    canvas_id TEXT NOT NULL,
    source_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('containment','dispatch','escalation','reference')),
    derived_from TEXT,                        -- which frontmatter field produced it (e.g. 'team', 'dispatch', 'escalates_to', or 'folder')
    metadata TEXT DEFAULT '{}',               -- JSON for type-specific data (e.g. dispatch trigger count, last-fired-at)
    scanned_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (canvas_id) REFERENCES canvases(id) ON DELETE CASCADE,
    FOREIGN KEY (source_id) REFERENCES nodes(id) ON DELETE CASCADE,
    FOREIGN KEY (target_id) REFERENCES nodes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_edges_canvas ON edges(canvas_id);
CREATE INDEX IF NOT EXISTS idx_edges_source ON edges(source_id);
CREATE INDEX IF NOT EXISTS idx_edges_target ON edges(target_id);
CREATE INDEX IF NOT EXISTS idx_edges_type ON edges(type);

-- Layout — separate table so user-positioned nodes survive a re-scan.
CREATE TABLE IF NOT EXISTS layouts (
    canvas_id TEXT NOT NULL,
    node_id TEXT NOT NULL,                    -- references nodes(id) but NOT FK-enforced (survives orphaning if a file is deleted then re-added with same path → same id)
    x REAL NOT NULL,
    y REAL NOT NULL,
    width REAL,                               -- nullable, only set for resizable types (frame)
    height REAL,
    pinned INTEGER NOT NULL DEFAULT 0,        -- 0/1; pinned positions ignored by auto-layout
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (canvas_id, node_id),
    FOREIGN KEY (canvas_id) REFERENCES canvases(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_layouts_canvas ON layouts(canvas_id);

-- Preferences — single-row key/value store for app-wide settings.
CREATE TABLE IF NOT EXISTS preferences (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,                      -- JSON-serialized value
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

---

## Why layouts is NOT FK-enforced

If a user has manually positioned a node and the underlying file is briefly missing (e.g. git checkout to another branch + back), we want the position to survive. The `(canvas_id, node_id)` PK is by stable filePath-hash; deletes are explicit, not cascade.

When a node's file is deleted permanently, the orphaned layout row is harmless and gets garbage-collected by the periodic `layout_gc` query (deferred to v1.0).

---

## Migration strategy

```rust
// db/schema.rs
const SCHEMA_V1: &str = include_str!("schema.sql");

pub fn migrate(conn: &Connection) -> Result<(), AppError> {
    // 1. Run schema.sql (idempotent via IF NOT EXISTS).
    conn.execute_batch(SCHEMA_V1)?;

    // 2. Check _migrations table for v1 marker; insert if missing.
    let already: i64 = conn.query_row(
        "SELECT COUNT(*) FROM _migrations WHERE name = ?",
        ["001_initial"],
        |r| r.get(0),
    )?;
    if already == 0 {
        conn.execute("INSERT INTO _migrations (name) VALUES (?)", ["001_initial"])?;
    }

    Ok(())
}
```

For v0.2 / future schema changes: add `db/migrations/002_*.sql` files. The runner applies any with a name not yet in `_migrations`.

---

## Query patterns (in `db/queries.rs`)

All queries return Rust structs — never raw rusqlite Rows. Examples:

```rust
pub fn nodes_for_canvas(conn: &Connection, canvas_id: &str) -> Result<Vec<NodeRow>, AppError> {
    let mut stmt = conn.prepare_cached(
        "SELECT id, canvas_id, type, name, file_path, parent_id, category, frontmatter, status, last_run_at
         FROM nodes WHERE canvas_id = ? ORDER BY type, name"
    )?;
    let rows = stmt.query_map([canvas_id], NodeRow::from_row)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
}

pub fn upsert_node(conn: &Connection, n: &NodeRow) -> Result<(), AppError> {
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
        rusqlite::params![n.id, n.canvas_id, n.type_str, n.name, n.file_path, n.parent_id,
                          n.category, n.frontmatter_json, n.status, n.last_run_at],
    )?;
    Ok(())
}

pub fn delete_nodes_not_in_set(
    conn: &Connection, canvas_id: &str, current_ids: &[String]
) -> Result<usize, AppError> {
    // After a full re-scan, prune nodes that no longer exist on disk.
    let placeholders = current_ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
    let sql = format!(
        "DELETE FROM nodes WHERE canvas_id = ? AND id NOT IN ({})",
        placeholders
    );
    let mut params = vec![canvas_id.to_string()];
    params.extend(current_ids.iter().cloned());
    let n = conn.execute(&sql, rusqlite::params_from_iter(params))?;
    Ok(n)
}

pub fn save_layouts_bulk(
    conn: &mut Connection, canvas_id: &str, layouts: &[LayoutRow]
) -> Result<usize, AppError> {
    let tx = conn.transaction()?;
    {
        let mut stmt = tx.prepare_cached(
            "INSERT INTO layouts (canvas_id, node_id, x, y, width, height, pinned, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
             ON CONFLICT(canvas_id, node_id) DO UPDATE SET
                x = excluded.x, y = excluded.y,
                width = excluded.width, height = excluded.height,
                pinned = excluded.pinned, updated_at = datetime('now')"
        )?;
        for l in layouts {
            stmt.execute(rusqlite::params![
                canvas_id, l.node_id, l.x, l.y, l.width, l.height, l.pinned as i64,
            ])?;
        }
    }
    tx.commit()?;
    Ok(layouts.len())
}
```

All queries go through `prepare_cached` — query plans cached per-connection.

---

## Rust types

```rust
// Mirrored to TypeScript via the IPC payload structs in commands/

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Node {
    pub id: String,
    pub canvas_id: String,
    #[serde(rename = "type")]
    pub kind: NodeKind,
    pub name: String,
    pub file_path: Option<String>,
    pub parent_id: Option<String>,
    pub category: Option<String>,
    pub frontmatter: serde_json::Value,
    pub status: NodeStatus,
    pub last_run_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NodeKind { Pm, Specialist, Routine, Spec, Category }

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NodeStatus { Idle, Running, Paused, Done, Failed }

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Edge {
    pub id: String,
    pub canvas_id: String,
    pub source_id: String,
    pub target_id: String,
    #[serde(rename = "type")]
    pub kind: EdgeKind,
    pub derived_from: Option<String>,
    pub metadata: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EdgeKind { Containment, Dispatch, Escalation, Reference }
```

Matching Zod schema on the frontend lives in `src/lib/schemas.ts` (one file per resource, per PM Modular+Portable rule #6).

---

## Scale estimates (user's actual stack)

- ~13 PMs × ~5 specialists each + ~10 routines + ~20 spec/meta files = **~95 nodes**.
- Avg ~3 frontmatter edges + 1 containment edge per node = **~380 edges**.
- Initial scan time target: **< 1 second** on a warm filesystem, < 3s on a cold one.
- DB size: ~ 200 KB for 95 nodes with average frontmatter. Negligible.

Headroom: schema scales comfortably to 10k nodes without index changes (SQLite + indexes on id/canvas_id/parent_id is well-trodden territory).

---

## HANDOFF-STATE: DONE_WITH_CONCERNS

**Concern:** SQLite cache vs filesystem drift. If user edits a skill file while crewmap is closed, the next open re-scans and reconciles (good). But layout positions are keyed by `sha256(filePath)` — if a file is renamed, the layout is orphaned. Acceptable for v0.1; rename-detection deferred to v0.2. Logged.

**Decisions for PM:**
- Storage engine: **rusqlite directly** (no `tauri-plugin-sql`). Reasoning: we need migration control + prepared-statement caching + transactional `save_layouts_bulk`. Plugin adds an async layer we don't benefit from at this DB size.
- Schema is v1; migration framework in place even though there's only one version.
- Polymorphic single-table Node design — passes the heuristic.
