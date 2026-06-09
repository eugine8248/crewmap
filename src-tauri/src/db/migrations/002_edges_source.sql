-- crewmap migration 002 — edges.source column (v0.3 drawable edges).
--
-- Adds the `source` column to edges so we can distinguish scanner-derived
-- edges from user-drawn edges on the canvas. Existing rows default to
-- 'derived' which preserves v0.1/v0.2 behaviour.
--
-- SQLite ADD COLUMN is idempotent only if guarded — we check via
-- PRAGMA table_info in schema.rs and skip if the column already exists.
-- Also adds 'handoff' to the type CHECK constraint by recreating the
-- table (SQLite cannot alter CHECK in-place). Done in schema.rs with a
-- table rebuild guarded by the column-existence probe.

ALTER TABLE edges ADD COLUMN source TEXT NOT NULL DEFAULT 'derived'
    CHECK (source IN ('derived','user'));
CREATE INDEX IF NOT EXISTS idx_edges_source_col ON edges(source);
