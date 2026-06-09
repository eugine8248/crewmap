// crewmap — SQLite layer.
//
// rusqlite direct (no tauri-plugin-sql) — gives us migration control,
// prepare_cached for query-plan reuse, and transactional bulk inserts.
//
// The file system IS the source of truth. SQLite is a CACHE + layout
// persistence layer. Deleting crewmap.db is non-destructive (next open
// re-scans and rebuilds Nodes + Edges; only layouts are lost).

pub mod queries;
pub mod schema;

use crate::error::AppError;
use rusqlite::Connection;
use std::path::Path;

pub use queries::*;
pub use schema::migrate;

/// Open a connection to the crewmap database at the given path. Creates the
/// file if missing.
pub fn open(path: &Path) -> Result<Connection, AppError> {
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "PRAGMA foreign_keys = ON;
         PRAGMA journal_mode = WAL;
         PRAGMA synchronous = NORMAL;",
    )?;
    Ok(conn)
}
