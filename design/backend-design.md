# Backend Design — crewmap

**Date:** 2026-05-21
**Phase:** Design
**Specialist:** backend (Rust / Tauri commands)
**Framework:** Tauri 2.x

This is the design pass — no code yet. Build cycle implements against these contracts.

---

## Module layout (src-tauri/src/)

```
src-tauri/
├── Cargo.toml                ← deps below
└── src/
    ├── main.rs               ← one-liner: app_lib::run()
    ├── lib.rs                ← thin: registers plugins + handlers (Tauri v2 mobile-ready)
    ├── state.rs              ← AppState struct (managed via app.manage())
    ├── error.rs              ← AppError enum + IpcError serializer
    ├── commands/
    │   ├── mod.rs
    │   ├── workspace.rs      ← agents-root pick / open / list-recent
    │   ├── scan.rs           ← scan an agents-root → Nodes + Edges
    │   ├── node.rs           ← get node body, get node frontmatter (lazy reads)
    │   ├── layout.rs         ← save/load layout positions
    │   ├── shell_ext.rs      ← reveal-in-explorer, open-in-editor
    │   └── watcher.rs        ← start/stop file watcher (v0.2)
    ├── scanner/
    │   ├── mod.rs            ← orchestrates a full scan
    │   ├── walker.rs         ← walks the directory tree, classifies files
    │   ├── frontmatter.rs    ← parses YAML frontmatter
    │   ├── edges.rs          ← derives edges from frontmatter + containment
    │   └── status.rs         ← reads session-registry.yaml → status map
    ├── db/
    │   ├── mod.rs            ← rusqlite connection (managed in AppState)
    │   ├── schema.rs         ← embedded schema.sql + migrations
    │   └── queries.rs        ← all SELECT/INSERT/UPDATE/DELETE for crewmap
    └── watcher/
        ├── mod.rs            ← notify crate setup (v0.2)
        └── debounce.rs       ← coalesce file events to ≤ 1 emit per 200ms
```

**Modular+Portable compliance:**
- All Tauri-specific imports (`tauri::*`, `tauri-plugin-*`) stay inside `commands/` and `state.rs`.
- Scanner / db / watcher are framework-agnostic Rust modules — they take `&Path` / `&Connection`, not tauri handles. Swapping Tauri→Electron would re-implement only `commands/` (calling into the same scanner/db/watcher).

---

## Cargo dependencies

```toml
[dependencies]
tauri = { version = "2.1", features = [] }
tauri-plugin-dialog = "2.0"          # folder picker
tauri-plugin-shell = "2.0"           # open in editor, reveal in explorer
tauri-plugin-fs = "2.0"              # if direct file IO from JS becomes useful (kept locked-down)
tauri-plugin-sql = { version = "2.0", features = ["sqlite"] }  # OR direct rusqlite — see Architecture Report decision
serde = { version = "1", features = ["derive"] }
serde_json = "1"
serde_yaml = "0.9"                   # YAML frontmatter + session-registry
gray_matter = "0.2"                  # optional helper if serde_yaml split-frontmatter handling is awkward
walkdir = "2"                        # directory walker
notify = "6"                         # file watcher (v0.2)
notify-debouncer-mini = "0.4"        # event coalescing
parking_lot = "0.12"                 # Mutex (faster than std)
sha2 = "0.10"                        # file-path hash for stable IDs
thiserror = "1"                      # AppError boilerplate
rusqlite = { version = "0.31", features = ["bundled"], optional = true }  # if direct path chosen over tauri-plugin-sql

[profile.release]
panic = "abort"
codegen-units = 1
lto = true
opt-level = "s"
strip = true
```

Total dep count is modest. Bundle size target: ≤ 8 MB on Windows.

---

## IPC / Tauri command surface

ONE channel set per resource — per the PM's Modular+Portable defaults. NO parallel `pm:list / specialist:list / routine:list`. Everything goes through `nodes:*` with the polymorphic Node model.

### Commands (invoke — request/response)

| Command | Args (camelCase JSON) | Returns | Notes |
|---|---|---|---|
| `workspace_pick_folder` | none | `{ path: string \| null }` | Tauri dialog plugin |
| `workspace_open_root` | `{ path: string }` | `{ canvasId: string }` | registers/loads canvas record in DB |
| `workspace_list_recent` | none | `{ paths: string[] }` | up to 5 |
| `scan_run` | `{ canvasId: string }` | `{ scannedAt: string, nodeCount: number, edgeCount: number }` | full re-scan; writes Nodes + Edges to DB; emits progress via event |
| `nodes_list` | `{ canvasId: string }` | `Node[]` | returns from cache (post-scan) |
| `nodes_get` | `{ nodeId: string }` | `Node` | full record including frontmatter; body NOT included |
| `nodes_get_body` | `{ nodeId: string }` | `{ body: string }` | lazy read from disk |
| `edges_list` | `{ canvasId: string }` | `Edge[]` | |
| `layout_load` | `{ canvasId: string }` | `Layout[]` | per-node x/y/w/h |
| `layout_save_bulk` | `{ canvasId: string, layouts: Layout[] }` | `{ saved: number }` | debounced from frontend |
| `node_open_in_editor` | `{ nodeId: string }` | `{ ok: boolean }` | shell.open via tauri-plugin-shell |
| `node_reveal_in_explorer` | `{ nodeId: string }` | `{ ok: boolean }` | shell.open on the parent dir |
| `preferences_get` | none | `{ theme: 'system' \| 'dark' \| 'light', sidebarCollapsed: boolean, ... }` | |
| `preferences_set` | `{ key, value }` | `{ ok: boolean }` | |

### Events (emit — Rust → JS broadcast, per Tauri idiom skill §1d)

| Event | Payload | When |
|---|---|---|
| `scan:progress` | `{ filesScanned: number, totalEstimated: number }` | every 50 files during scan |
| `scan:complete` | `{ canvasId, nodeCount, edgeCount, durationMs }` | after scan finishes |
| `scan:error` | `{ canvasId, message }` | scan fails |
| `watcher:session-registry-changed` (v0.2) | `{ canvasId }` | session-registry.yaml mtime change |
| `watcher:skill-file-changed` (v0.2) | `{ canvasId, filePath }` | any watched `*.md` changes |
| `theme:os-changed` | `{ preference: 'dark' \| 'light' }` | OS theme switch |

**Anti-pattern explicitly refused** (per Tauri skill §1d): NO `setInterval` from JS polling Rust state. All state changes flow via emit.

### Camel-case discipline

Per Tauri skill §2: every payload struct in Rust uses `#[serde(rename_all = "camelCase")]`. JS sees `camelCase` everywhere.

### Error model

```rust
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("Filesystem: {0}")] Fs(#[from] std::io::Error),
    #[error("YAML parse at {path}: {message}")] Yaml { path: String, message: String },
    #[error("Database: {0}")] Db(#[from] rusqlite::Error),
    #[error("Path not found: {0}")] PathNotFound(String),
    #[error("Permission denied: {0}")] PermissionDenied(String),
    #[error("Not an agents-root (no .claude/, builders/, etc.): {0}")] NotAnAgentsRoot(String),
}

// At the IPC boundary:
fn ipc_err(e: AppError) -> String {
    serde_json::to_string(&serde_json::json!({
        "kind": e.kind_tag(),     // e.g. "fs" | "yaml" | "db" | ...
        "message": e.to_string(),
    })).unwrap_or_else(|_| e.to_string())
}
```

Per Tauri skill §4: never `unwrap()` in a command — always `Result<T, String>` returned.

---

## Scanner pipeline (`scanner::run`)

Pure function, framework-agnostic:

```rust
pub fn run(root: &Path) -> Result<ScanResult, AppError> {
    // 1. Walk the tree with walkdir, filter by depth + extension
    let files = walker::walk(root)?;

    // 2. Classify each file → NodeKind enum
    //    Patterns from glossary.md "File patterns crewmap detects"
    let classified = files.into_iter().map(walker::classify).collect();

    // 3. Parse frontmatter + body for each .md file (lazy: body NOT loaded here)
    let nodes = classified.into_iter()
        .map(|f| frontmatter::parse(&f))
        .collect::<Result<Vec<_>, _>>()?;

    // 4. Derive edges from frontmatter fields + folder containment
    let edges = edges::derive(&nodes);

    // 5. Read session-registry.yaml → status map
    let statuses = status::read_registry(root).unwrap_or_default();

    // 6. Apply statuses to PM nodes
    let nodes_with_status = status::apply(nodes, &statuses);

    Ok(ScanResult { nodes: nodes_with_status, edges })
}
```

Key choice: scanner returns plain Rust structs. Commands layer turns them into IPC payloads + writes them to DB.

### Classification rules (from glossary.md, mirrored here for backend reference)

| Path pattern (from agents-root) | NodeKind | parent |
|---|---|---|
| `builders/*-pm/pm/skill.md` | `Pm` | category=`builders` |
| `builders/*-pm/team/*/skill.md` | `Specialist` | parent PM's node |
| `quality/*-pm/pm/skill.md` | `Pm` | category=`quality` |
| `quality/*-pm/team/*/skill.md` | `Specialist` | parent PM |
| `research/*-pm/pm/skill.md` | `Pm` | category=`research` |
| `research/*-pm/team/*/skill.md` | `Specialist` | parent PM |
| `specialty/*-pm/pm/skill.md` | `Pm` | category=`specialty` |
| `specialty/*-pm/team/*/skill.md` | `Specialist` | parent PM |
| `_routines/**/SKILL.md` (or `*.md`) | `Routine` | category=`routines` |
| `_meta/**/SKILL.md` | `Spec` | category=`specs` |
| `**/skill.md` (uncategorized fallback) | `Spec` | category=`other` |

Files NOT matching any pattern are skipped (not errors).

### Edge derivation rules

For every Node N, scan its frontmatter and folder context for edges:

1. **Containment edges** — N has parent P if N.filePath starts with P.parentDir. Auto-generated; type `containment`.
2. **Team edges** — if N is a PM and frontmatter has `team: [name1, name2, ...]`, draw `dispatch` edges to each specialist matching name in N's `team/` subfolder.
3. **Dispatch edges** — if N's frontmatter has `dispatch: [...]` or `handoff: [...]`, lookup target names across all Nodes (within agents-root) and draw `dispatch` edges.
4. **Escalation edges** — if N's frontmatter has `escalates_to: [...]`, draw `escalation` edges.
5. **Reference edges** — body-text references to other skill names → `reference` edge (v0.2+; in v0.1 we skip body-scan and only use frontmatter).

Edges are deduplicated by `(sourceId, targetId, type)` triple.

### Stable ID generation

Every Node has a stable `id = sha256(filePath)[0..16]`. Surviving cache invalidation, surviving file renames? No — rename = new id + old becomes orphaned. v0.2 may add a rename-detection step.

---

## File watcher (v0.2)

```rust
// watcher/mod.rs
pub fn start(root: PathBuf, tx: tauri::AppHandle) -> Result<WatcherHandle, AppError> {
    let mut debouncer = notify_debouncer_mini::new_debouncer(
        Duration::from_millis(200),
        move |events: notify_debouncer_mini::DebounceEventResult| {
            // Filter: only emit if event path is session-registry.yaml OR *.md within root
            // Emit appropriate Tauri event to renderer
        }
    )?;
    debouncer.watcher().watch(&root, RecursiveMode::Recursive)?;
    Ok(WatcherHandle { _debouncer: debouncer })
}
```

NOT enabled in v0.1. The handler is stubbed in `commands/watcher.rs` to no-op.

---

## State

```rust
// state.rs
use parking_lot::Mutex;
use rusqlite::Connection;

pub struct AppState {
    pub db: Mutex<Connection>,
    pub watcher_handle: Mutex<Option<WatcherHandle>>,
}
```

Per Tauri skill §1e — Mutex wrapping is OUR responsibility, Tauri does not lock.

Per skill §4 (borrowing across .await): commands grab `db.lock()` → run query → drop guard before any `.await`. No locks held across await.

---

## ARCHITECTURE.md update (Backend section, deferred to actual append)

```markdown
## Backend Logic
**Framework:** Tauri 2.x — Rust commands

### Command implementations
[The 13 commands listed in IPC table above]

### File system operations
- walkdir recursive scan (filtered by extension + depth)
- serde_yaml frontmatter parse
- lazy body read on demand
- notify+debouncer for v0.2 watcher

### OS integration
- tauri-plugin-dialog: folder picker
- tauri-plugin-shell: open-in-editor + reveal-in-explorer
- (notifications: deferred to v0.2)

### External API integrations
- None

### Authentication
- None
```

---

## HANDOFF-STATE: DONE_WITH_CONCERNS

**Concern:** scanner is fully synchronous + walks entire tree on every open. Acceptable at the user's 100-300 file scale; will need incremental scan + caching at 1000+ files. Logged to concerns.md.

**Decisions for downstream:**
- `tauri-plugin-sql` vs direct rusqlite → defer to Architecture Report decision (recommendation: direct rusqlite — gives schema migration control without an extra plugin dep). PM picks at gate.
- Scanner returns are framework-agnostic Rust structs; DB layer + IPC payload conversion live in `commands/`.

**Next specialist (database)** must:
- Define schema for: `canvases`, `nodes`, `edges`, `layouts`, `preferences` tables.
- Polymorphic single-table Node design with `type` discriminator + JSON `frontmatter` column.
- Indexes on hot-path queries (lookup by canvasId, by parentNodeId, by status).
- Migration mechanism (even if v0.1 has only one schema version, we need the discipline up-front per Prisma-helper idiom skill spirit).
