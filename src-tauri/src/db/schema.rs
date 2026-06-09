// crewmap — schema + migration runner.
//
// Strategy:
//   1. If this is a fresh DB (edges table doesn't exist), run schema.sql
//      which contains the latest schema and is idempotent. Done.
//   2. If edges already exists (v0.1/v0.2 upgrade), apply any outstanding
//      column-level migrations FIRST so subsequent idempotent CREATE INDEX
//      statements in schema.sql don't reference columns that haven't been
//      added yet.
//
// v0.3: added migration 002_edges_source. SQLite can't add a column
// conditionally in pure SQL, so we probe via PRAGMA table_info.

use crate::error::AppError;
use rusqlite::Connection;

const SCHEMA_V1: &str = include_str!("schema.sql");
const MIGRATION_002: &str = include_str!("migrations/002_edges_source.sql");

pub fn migrate(conn: &Connection) -> Result<(), AppError> {
    // Always ensure _migrations exists first.
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS _migrations (
            name TEXT PRIMARY KEY,
            applied_at TEXT NOT NULL DEFAULT (datetime('now'))
        );",
    )?;

    let edges_exists = table_exists(conn, "edges")?;

    if edges_exists {
        // Existing DB — apply column-level migrations BEFORE the idempotent
        // CREATE TABLE / CREATE INDEX pass so the indexes resolve.
        run_migration_002(conn)?;
    }

    // Idempotent latest schema. For fresh DBs this creates everything from
    // scratch (including the source column). For existing DBs this is a
    // no-op except for any net-new tables/indexes.
    conn.execute_batch(SCHEMA_V1)?;

    // Mark v1 as applied if not already.
    let already_v1: i64 = conn.query_row(
        "SELECT COUNT(*) FROM _migrations WHERE name = ?",
        rusqlite::params!["001_initial"],
        |r| r.get(0),
    )?;
    if already_v1 == 0 {
        conn.execute(
            "INSERT INTO _migrations (name) VALUES (?)",
            rusqlite::params!["001_initial"],
        )?;
    }

    if !edges_exists {
        // Fresh install — schema.sql already includes the v0.3 column.
        // Mark 002 as applied so the runner doesn't try again next boot.
        let already_002: i64 = conn.query_row(
            "SELECT COUNT(*) FROM _migrations WHERE name = ?",
            rusqlite::params!["002_edges_source"],
            |r| r.get(0),
        )?;
        if already_002 == 0 {
            conn.execute(
                "INSERT INTO _migrations (name) VALUES (?)",
                rusqlite::params!["002_edges_source"],
            )?;
        }
    }

    Ok(())
}

fn table_exists(conn: &Connection, name: &str) -> Result<bool, AppError> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name = ?",
        rusqlite::params![name],
        |r| r.get(0),
    )?;
    Ok(count > 0)
}

fn run_migration_002(conn: &Connection) -> Result<(), AppError> {
    let already: i64 = conn.query_row(
        "SELECT COUNT(*) FROM _migrations WHERE name = ?",
        rusqlite::params!["002_edges_source"],
        |r| r.get(0),
    )?;
    if already > 0 {
        return Ok(());
    }

    // Probe: does the edges.source column already exist?
    let mut stmt = conn.prepare("PRAGMA table_info(edges)")?;
    let cols: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(1))?
        .filter_map(|r| r.ok())
        .collect();
    let has_source = cols.iter().any(|c| c == "source");

    if !has_source {
        conn.execute_batch(MIGRATION_002)?;
    } else {
        // Column exists but migration not recorded — ensure the index is in
        // place and mark applied.
        conn.execute_batch("CREATE INDEX IF NOT EXISTS idx_edges_source_col ON edges(source);")?;
    }

    conn.execute(
        "INSERT INTO _migrations (name) VALUES (?)",
        rusqlite::params!["002_edges_source"],
    )?;
    Ok(())
}
