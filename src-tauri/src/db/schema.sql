-- crewmap schema v1 (2026-05-21)
-- See design/database-design.md

CREATE TABLE IF NOT EXISTS _migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One canvas per agents-root the user has opened.
CREATE TABLE IF NOT EXISTS canvases (
    id TEXT PRIMARY KEY,
    path TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    last_opened_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_scanned_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_canvases_last_opened ON canvases(last_opened_at DESC);

-- Polymorphic Node table — the heart of the model.
CREATE TABLE IF NOT EXISTS nodes (
    id TEXT PRIMARY KEY,
    canvas_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('pm','specialist','routine','spec','category')),
    name TEXT NOT NULL,
    file_path TEXT,
    parent_id TEXT,
    category TEXT,
    frontmatter TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'idle'
        CHECK (status IN ('idle','running','paused','done','failed')),
    last_run_at TEXT,
    scanned_at TEXT NOT NULL DEFAULT (datetime('now')),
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

-- Polymorphic Edge table.
-- The `source` column (added v0.3) distinguishes scanner-derived edges from
-- user-drawn edges on the canvas. Scanner ONLY touches rows where
-- source='derived' (see `delete_derived_edges_for_canvas`). User edges survive
-- re-scan.
CREATE TABLE IF NOT EXISTS edges (
    id TEXT PRIMARY KEY,
    canvas_id TEXT NOT NULL,
    source_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('containment','dispatch','escalation','reference','handoff')),
    derived_from TEXT,
    metadata TEXT DEFAULT '{}',
    source TEXT NOT NULL DEFAULT 'derived'
        CHECK (source IN ('derived','user')),
    scanned_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (canvas_id) REFERENCES canvases(id) ON DELETE CASCADE,
    FOREIGN KEY (source_id) REFERENCES nodes(id) ON DELETE CASCADE,
    FOREIGN KEY (target_id) REFERENCES nodes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_edges_canvas ON edges(canvas_id);
CREATE INDEX IF NOT EXISTS idx_edges_source ON edges(source_id);
CREATE INDEX IF NOT EXISTS idx_edges_target ON edges(target_id);
CREATE INDEX IF NOT EXISTS idx_edges_type ON edges(type);
CREATE INDEX IF NOT EXISTS idx_edges_source_col ON edges(source);

-- Layouts — NOT FK-enforced on node_id so positions survive transient
-- file disappearance (e.g. git checkout to another branch + back).
CREATE TABLE IF NOT EXISTS layouts (
    canvas_id TEXT NOT NULL,
    node_id TEXT NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    width REAL,
    height REAL,
    pinned INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (canvas_id, node_id),
    FOREIGN KEY (canvas_id) REFERENCES canvases(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_layouts_canvas ON layouts(canvas_id);

-- Preferences — single-row k/v store.
CREATE TABLE IF NOT EXISTS preferences (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
