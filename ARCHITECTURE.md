# crewmap — Architecture

**Date:** 2026-05-21
**Approval Mode:** Approval (Architecture Report Gate active)
**Phases (this cycle):** Discovery → Design → Architecture-Gate
**Phases (next cycle, post-approval):** Build → QA → Package
**PM:** desktop-builder-pm

---

## Project Overview

crewmap is a node-based visual canvas for designing, running, and observing
local-first Claude Code agent systems. It reads the user's existing
`.claude/agents/`, `skills/`, and `session-registry.yaml` files and renders
them as a live wiring diagram. v0.1 ships as a read-only viewer; v0.2 adds
live status, dispatch from canvas, and drag-to-rewire.

The wedge: where competitors (Emdash, Viberia, Agent Flow, AgentsRoom) ship
list/kanban/terminal/read-only views, crewmap is canvas-first,
framework-agnostic, design-time editable, local-first — "Figma for `.claude/`
directories."

## Tech Stack

- **Framework:** Tauri 2.x  (callmap precedent, framedeck Path A queued same)
- **Frontend:** React 18 + Vite + TailwindCSS + TypeScript
- **Canvas:** `@crewmap/canvas-core` (private npm package extracted from
  framedeck during the Build-cycle prerequisite task)
- **Backend:** Rust commands in `src-tauri/src/commands/`
- **Database:** SQLite via direct rusqlite (cache + layout persistence only;
  filesystem IS the source of truth)
- **Auto-update:** deferred to v1.0
- **Code signing:** deferred to v1.0

## Target Platforms

- **Windows 10+** (primary — user's daily driver)
- **macOS 12+** (Apple Silicon + Intel via universal binary)
- **Linux Ubuntu 22.04+** (AppImage, best-effort tertiary)
- Architectures: x64 + arm64

---

## UX Flow

See `design/ux-flow.md` for full detail. Summary:

- **Single main window** with three resizable panes: Sidebar (tree of nodes
  grouped by category) · Canvas (xyflow surface) · Detail Pane (selected
  node info).
- **One modal in v0.1:** AboutModal. Preferences + DiffPreview deferred.
- **Native menu bar** with File / Edit / View / Help.
- **Keyboard shortcuts:** Cmd/Ctrl+O (open folder), Cmd/Ctrl+R (refresh),
  Cmd/Ctrl+F (focus filter), Cmd/Ctrl+0 (fit to view), arrow + zoom keys
  for canvas navigation.
- **Empty / loading / error states** all specified.
- **Dark/light mode** follows OS preference by default; manual override
  persisted.

## Design Source

This cycle delivers only structural design (`design/ux-flow.md` +
`design/component-map.md`). Pixel-level visual design via Claude Design
happens in the **next cycle** after the Architecture Report is approved.

## Component Map

19 owned components in v0.1. Key polymorphic shape (per PM Modular+Portable
defaults):

- ONE wrapper `<CrewmapBaseNode>` registered with xyflow as `nodeTypes={{ node: ... }}`.
- Per-type content children: `<PmContent>`, `<SpecialistContent>`,
  `<RoutineContent>`, `<SpecContent>`. (`<CategoryFrame>` renders via
  canvas-core's `<Frame>` directly.)
- Adding a 4th node type next month requires editing ≤ 3 files
  (Zod/Rust enum + new Content component + one branch in CrewmapBaseNode).

See `design/component-map.md` for full list.

## Folder Structure

See `design/frontend-design.md`. Key points:

- Single project, not a monorepo. canvas-core lives in a sibling repo
  (separate-repos decision — see `design/canvas-core-extraction.md`).
- All Tauri imports live in `src/lib/shell/*.ts` (the shell abstraction
  layer). Business code imports `shell.*` and never `@tauri-apps/*`.
- Zod schemas centralized in `src/lib/schemas.ts`.

## IPC / Tauri Commands

See `design/backend-design.md` § "IPC / Tauri command surface".

13 commands + 6 events covering: workspace pick/open/recent, scan, nodes
list/get/getBody, edges list, layout load/save-bulk, OS shell open-in-editor
/ reveal-in-explorer, preferences, watcher events (v0.2 stubs), theme events.

ONE channel set per resource — per Modular+Portable rule #2. No parallel
`pms:list / specialists:list / routines:list`.

## Frontend Notes

- Framework: Tauri (frontend = React 18 + Vite + TailwindCSS)
- Component count: 19 owned (+ 5 imported from canvas-core)
- Windows: 1 (Main) + 1 modal (About) in v0.1
- Dark mode: YES, follows OS preference + manual override
- Keyboard shortcuts: 12 mapped (see `design/ux-flow.md`)
- System tray: NO (deferred)
- Auto-update: NO (deferred)

## Backend Logic

See `design/backend-design.md`. Summary:

- Rust modules: `commands/`, `scanner/`, `db/`, `watcher/` (v0.2 stub)
- 9 Cargo dependencies (modest)
- Scanner pipeline is pure (framework-agnostic) — only `commands/` touches
  Tauri APIs
- Error model uses `AppError` enum + `Result<T, String>` at IPC boundary
- File system: walkdir + serde_yaml + lazy body reads
- OS integration: tauri-plugin-dialog (folder picker) + tauri-plugin-shell
  (open-in-editor, reveal-in-explorer)
- No external API integrations
- No authentication

## DB Schema + Storage Strategy

See `design/database-design.md`. Summary:

- **Type:** SQLite (direct rusqlite, bundled feature)
- **Location:** Tauri app-data-dir / `crewmap.db`
- **Tables:** `canvases`, `nodes`, `edges`, `layouts`, `preferences`,
  `_migrations` — 6 total
- **Polymorphism:** ONE `nodes` table with `type` discriminator + JSON
  `frontmatter` column. Same for `edges`.
- **Indexes:** on canvas_id, parent_id, type, category, status; unique on
  (canvas_id, file_path)
- **Migrations:** runner in place even for v1 (discipline up-front)
- **Cache vs FS truth:** SQLite is cache + layouts only; FS is source of
  truth; deleting the DB triggers a full re-scan on next open

## Cross-cutting concerns

| Concern | Lives in | Notes |
|---|---|---|
| Auth | n/a in v0.1 | No accounts. Local-first single-user. |
| Selection (UI) | components/canvas/CrewmapBaseNode.tsx + store/selection.ts | All node content components delegate selection visual to the wrapper |
| Validation | src/lib/schemas.ts | Zod schemas, one file (small enough). Discriminated union on Node.type |
| File system access | src/lib/shell/scan.ts (frontend) + src-tauri/src/scanner/ (backend) | All paths go through paths.ts (no `__dirname` in handlers) |
| File dialogs | src/lib/shell/dialog.ts | Wraps tauri-plugin-dialog |
| Notifications | n/a in v0.1 | Behind shell.notify() wrapper when added in v0.2 |
| OS shell (open-in-editor, reveal-in-explorer) | src/lib/shell/shell-ext.ts | Wraps tauri-plugin-shell |
| File watcher | src/lib/shell/watcher.ts + src-tauri/src/watcher/ | v0.2 — chokidar/notify behind shell wrapper |
| Platform branching | src/lib/shell/platform.ts | The ONLY place `isMac/isWindows/isLinux` ever appears |
| Env vars | src/lib/env.ts | Renderer-side Zod validation; Rust side uses serde + std::env |
| Theme | src/lib/theme.ts + canvas-core's ThemeProvider | OS preference detection wrapped in shell.platform |

## Modular+Portable compliance (Architecture Gate self-audit)

- [x] N similar concepts → ONE polymorphic Node model with type discriminator
- [x] One IPC channel set per resource (nodes:* edges:* layout:* — no parallel pm/specialist/routine channels)
- [x] One frontend wrapper component (`CrewmapBaseNode`) for all node UI
- [x] Third-party SDKs ONLY called via wrapper modules (`shell.*`)
- [x] Shell/OS APIs ONLY called via `shell.*` abstractions
- [x] No framework-specific code in business logic (Tauri imports confined to `src/lib/shell/`)
- [x] No `if (process.platform === ...)` outside `src/lib/shell/platform.ts`
- [x] Filesystem paths via `paths.ts` abstraction
- [x] Env vars via central `env.ts` with Zod
- [x] Heuristic: adding a 4th node type next month requires editing ≤ 3 files
- [x] Heuristic: swapping Tauri → Electron requires editing ONLY `src/lib/shell/*.ts` + `src-tauri/` replacement

All boxes ticked. See `architecture-report.md` for the gated version of this audit (the version surfaced to user for approval).

## Phase Log

```
2026-05-21T14:45Z  PM cycle start — Architecture cycle, approval mode
2026-05-21T14:48Z  PM read all inputs (skill, Discovery proposal, callmap precedent, idiom skills)
2026-05-21T14:50Z  Discovery phase started
2026-05-21T14:53Z  Name verification: crewmap clean on .dev/.app + GitHub handle. .com squatted (HR) — concern logged
2026-05-21T15:00Z  requirements-gatherer DONE_WITH_CONCERNS — requirements.md written
2026-05-21T15:00Z  Budget gate: SKIPPED (local-first, no paid services in v0.1)
2026-05-21T15:02Z  Phase transition: Discovery → Design
2026-05-21T15:05Z  ux-designer DONE — ux-flow.md + component-map.md written
2026-05-21T15:30Z  backend DONE_WITH_CONCERNS — backend-design.md written
2026-05-21T15:45Z  database DONE_WITH_CONCERNS — database-design.md written
2026-05-21T15:55Z  frontend DONE — frontend-design.md + canvas-core-extraction.md written
2026-05-21T16:00Z  ARCHITECTURE.md compiled
2026-05-21T16:05Z  Architecture Report Gate — architecture-report.md surfaced to user
2026-05-21T16:15Z  User: "init project, auto approval from here" — Build cycle started, AUTO MODE
2026-05-21T16:20Z  Phase 1 (canvas-core extraction) started. [STRUCTURAL-CONCERN] raised re: framedeck-side migration — deferred per default decision
2026-05-21T16:40Z  canvas-core v0.1.0 built clean — tsc + tsc -b green. dist/ emitted.
2026-05-21T16:42Z  Framedeck source verified untouched.
2026-05-21T16:45Z  Phase 2 (crewmap v0.1 implementation) started.
2026-05-21T16:50Z  src-tauri scaffolded: Cargo.toml, build.rs, tauri.conf.json, capabilities, main.rs.
2026-05-21T17:00Z  Rust backend complete: lib.rs + state.rs + error.rs + db/* + scanner/* + commands/* (14 IPC commands)
2026-05-21T17:05Z  cargo check PASS — 2 deprecation warnings (tauri-plugin-shell::open), non-blocking
2026-05-21T17:15Z  React frontend complete: stores, hooks, shell abstraction, 19 owned components
2026-05-21T17:20Z  bun install — EPERM on canvas-core (known Windows trap); worked around with manual copy
2026-05-21T17:22Z  tsc --noEmit PASS — 0 errors
2026-05-21T17:25Z  vite build PASS — 421 KB JS + 27 KB CSS, 1812 modules in 3.11s
2026-05-21T17:30Z  scan_smoke against user's ClaudeAgent/ — 86 nodes (13 PMs + 58 specialists + 3 routines + 6 specs + 6 categories), 80 edges, 27ms
2026-05-21T17:32Z  qa specialist DONE_WITH_CONCERNS — QA-RESULTS-v0.1.md written
2026-05-21T17:35Z  cybersecurity specialist DONE — security-review.md, blocks_ship: false
2026-05-21T17:37Z  README.md written, ARCHITECTURE.md updated, session-snapshot.yaml updated
2026-05-21T17:40Z  Build cycle COMPLETE. v0.1 ship-ready for smoke test.
```

## v0.1 Build summary

### Files created

**canvas-core (new package, sibling repo):**
- `C:/Users/eugin/projects/canvas-core/` — 11 source files + package.json + tsconfig.json + README.md + .gitignore
- Public API exports: `Canvas`, `BaseNode`, `Frame`, `EdgeWithLabel`, `ThemeProvider`, `layoutForceDirected`, `layoutByCategory`, `createYjsAdapter`, plus xyflow re-exports + types

**crewmap renderer (`src/`):**
- Entry: `main.tsx`, `App.tsx`, `index.html`, `vite.config.ts`, `tsconfig.json`, `tailwind.config.js`, `postcss.config.js`
- Shell abstraction (`src/lib/shell/`): `index.ts`, `dialog.ts`, `workspace.ts`, `scan.ts`, `nodes.ts`, `edges.ts`, `layout.ts`, `os.ts`, `preferences.ts`, `platform.ts`
- Lib: `schemas.ts` (Zod), `env.ts`, `paths.ts`, `id.ts`
- Stores: `canvas.ts`, `nodes.ts`, `edges.ts`, `layout.ts`, `selection.ts`, `theme.ts`
- Hooks: `useNodes.ts`, `useEdges.ts`, `useSelection.ts`, `useLayout.ts`, `useShortcut.ts`, `useTheme.ts`, `useFolderPicker.ts`
- Canvas components: `CrewmapBaseNode.tsx` (the polymorphic wrapper) + `PmContent`, `SpecialistContent`, `RoutineContent`, `SpecContent`, `CategoryFrame`, `StatusPill`, `EscalationBadge`
- Shell components: `TopBar`, `Toolbar`, `Sidebar`, `SidebarFilter`, `SidebarTree`, `DetailPane`, `DetailHeader`, `DetailTabs`, `DetailFooter`
- Modals: `AboutModal`, `FolderPickerEmptyState`
- Window: `MainWindow.tsx` (3-pane layout)
- Styles: `styles/index.css`

**crewmap backend (`src-tauri/`):**
- Config: `Cargo.toml`, `build.rs`, `tauri.conf.json`, `capabilities/default.json`
- Entry: `src/main.rs` (one-liner), `src/lib.rs` (plugin + handler registration)
- Core: `src/error.rs`, `src/state.rs`
- DB: `src/db/mod.rs`, `db/schema.rs`, `db/schema.sql`, `db/queries.rs` (CanvasRow / NodeRow / EdgeRow / LayoutRow + 14 query functions)
- Scanner: `src/scanner/mod.rs`, `walker.rs` (classify_path), `frontmatter.rs` (YAML → JSON), `edges.rs` (derive containment / team / dispatch / escalation), `status.rs` (session-registry.yaml)
- Commands: `src/commands/mod.rs` + workspace.rs (3) + scan.rs (1) + node.rs (3) + edge.rs (1) + layout.rs (2) + shell_ext.rs (2) + preferences.rs (2)
- Example: `examples/scan_smoke.rs` (read-only smoke test)
- Icons: copied from callmap as placeholders

### Verification

- canvas-core: tsc + build green
- crewmap backend: cargo check green (2 deprecation warnings, non-blocking)
- crewmap frontend: tsc --noEmit + vite build green (421 KB JS / 27 KB CSS gzip)
- Scanner smoke: 86 nodes / 80 edges / 27ms against user's actual `C:/Users/eugin/Documents/ClaudeAgent/` agents root
- Framedeck source: verified untouched (regression-clean by abstention)

### Open deferrals (documented for v0.2 / v1.0)

- File watcher + live status pulse → v0.2  **SHIPPED 2026-05-21**
- Edit-from-canvas + drag-to-rewire + dispatch-from-PM → v0.3 (drawable edges) + v0.4 (dispatch)
- Migrate `tauri-plugin-shell::open` → `tauri-plugin-opener` → v0.2  **SHIPPED 2026-05-21**
- Drop dual-import on `dialog.ts` (Vite warning) → v0.2  **SHIPPED 2026-05-21**
- Code signing + auto-update → v1.0 (budget event)
- Framedeck-side canvas-core migration → future cycle (deferred per `build-defaults.log` structural concern)

---

## v0.2 surface (added 2026-05-21)

### File watcher

- `notify` 6.x + `notify-debouncer-mini` 0.4.x; 200 ms event coalesce.
- Framework-agnostic core: `src-tauri/src/watcher/mod.rs` (start, classify, WatchEvent enum). 5 unit tests verify classifier against agents-root rules (session-registry, *.md, skip-dirs).
- Tauri command bridge: `src-tauri/src/commands/watcher.rs` (`watcher_start`, `watcher_stop`). Owns a background thread that drains debouncer events and `emit`s to renderer.
- Three events: `watcher:session-registry-changed`, `watcher:skill-file-changed`, `watcher:error`.
- AppState gained a `watcher: Mutex<Option<WatcherSession>>` slot.
- Renderer wrapper: `src/lib/shell/watcher.ts` (start/stop + 3 subscription helpers, all Zod-validated).
- Lifecycle: `useCanvasStore.openRoot()` starts the watcher after first scan; `.reset()` stops it. `subscribeWatcherEvents()` in `App.tsx` boot wires all three events to `refresh()` (cheap re-scan at 27 ms on user's stack).
- TopBar shows `· watching` chip when active.

### tauri-plugin-shell::open → tauri-plugin-opener migration

- `commands/shell_ext.rs::node_open_in_editor` and `node_reveal_in_explorer` now call `OpenerExt::opener().open_path(...)`.
- `lib.rs` adds `.plugin(tauri_plugin_opener::init())`. `tauri_plugin_shell::init()` kept (no business callers, cheap).
- `capabilities/default.json` grants `opener:default` + `opener:allow-open-path`.
- `cargo check` is now warning-free; v0.1's 2 deprecation warnings are gone.

### Workspace dynamic-import resolution

- `src/lib/shell/workspace.ts` now statically imports `openFolder` from `./dialog` instead of using `import('./dialog')`. Resolves v0.1's vite warning.

### Verification (v0.2)

- cargo check: PASS warning-free
- cargo test --lib watcher: PASS (5/5)
- tsc --noEmit: PASS
- vite build: PASS (423 KB JS / 27.5 KB CSS gzip, +2 KB delta vs v0.1)
- Manual smoke test (user): documented in `.agent-context/phase-logs/v02-status.log`

---

## v0.3 surface (added 2026-05-21)

### Drawable edges + persistence (design-time editable wedge)

- DB schema: `edges` table gained `source TEXT NOT NULL DEFAULT 'derived' CHECK (source IN ('derived','user'))`. Migration `002_edges_source` upgrades v0.1/v0.2 DBs in place; fresh installs get the column via `schema.sql`. The runner detects table existence and applies column-level migrations BEFORE re-running the idempotent schema (so new indexes don't reference unborn columns). Five new unit tests in `db::queries::tests` verify the invariant and the migration path.
- Edge type CHECK constraint extended: `('containment','dispatch','escalation','reference','handoff')`. `'handoff'` is new — user-drawn only (scanner uses `dispatch`).
- Scanner guard: v0.1's `delete_edges_for_canvas` (wipe-all) renamed + replaced with `delete_derived_edges_for_canvas` (only `source='derived'`). `commands/scan.rs` calls the guarded variant. Scanner derivation in `scanner/edges.rs` always sets `source='derived'`.
- New IPC commands (registered in `lib.rs::invoke_handler!`):
  - `edges_create({canvasId, sourceId, targetId, type})` → persists a user edge with stable id `sha256(src|tgt|type|'user')[0..16]`. Validates type ∈ {dispatch, handoff, escalation}; rejects self-edges.
  - `edges_delete({edgeId})` → removes a single edge (any source).
- Frontend wrapper (`src/lib/shell/edges.ts`): `list`, `create`, `remove`. Zod-validated payloads with `source` defaulted to `'derived'` for v0.1/v0.2 back-compat.
- Edges store (`src/store/edges.ts`) gained `createUserEdge`, `deleteEdge`, `upsertLocal`, `removeLocal`. Optimistic delete; create posts then patches on success.
- Canvas wiring (`src/windows/MainWindow.tsx`):
  - `onConnect(conn)` → opens `<EdgeTypePicker>` popover anchored at cursor; on pick → `createUserEdge`.
  - `onReconnectStart` + `onReconnect(old, new)` → swap endpoints (create new + delete old; idempotent on retry).
  - `onReconnectEnd` (with no reconnect fired) → delete (xyflow drag-to-empty-canvas pattern from framedeck).
  - All edges set `reconnectable: true`.
- Edge rendering:
  - `EdgeWithLabel` (in canvas-core) gained `data.dashed` prop. Crewmap sets it `true` for `e.source === 'user'` so user edges render dashed (`6 4` pattern). Derived edges remain solid.
  - Color tied to edge type via `strokeForType` map (canvas-core): dispatch=accent, handoff=secondary, escalation=warning, reference=muted, containment=edge-gray.
  - Hover-shown label reads `edge.derivedFrom ?? edge.type` for derived edges and `edge.type` for user edges (already-defined-behaviour for hover label persisted).
- New components: `src/components/canvas/EdgeTypePicker.tsx`.

### Migration safety

- Existing v0.1/v0.2 DBs: `ALTER TABLE edges ADD COLUMN source` runs idempotently (guarded by PRAGMA table_info probe). Existing rows default to `'derived'` preserving prior semantics.
- Fresh installs: `schema.sql` includes the column from the start; runner marks `002_edges_source` as applied without re-running.
- Test `migration_002_adds_source_column_on_existing_db` constructs a v0.1-style DB (no `source` column), runs `migrate()`, asserts the column is added, existing rows default to `'derived'`, and the migration is idempotent on second run.

### Verification (v0.3)

- cargo check: PASS warning-free
- cargo test --lib: PASS (10/10 — 5 watcher + 5 new edge persistence/migration)
- tsc --noEmit: PASS
- vite build: PASS (427.80 KB JS / 27.84 KB CSS gzip, +4.8 KB JS / +0.3 KB CSS delta vs v0.2)
- Scanner smoke test (`cargo run --example scan_smoke -- C:/Users/eugin/Documents/ClaudeAgent`): 86 nodes / 80 edges / unchanged categories
- Live UI smoke test (user): documented in `.agent-context/phase-logs/v03-status.log` — drag handle-to-handle → picker → confirm dispatch → re-scan → user edge persists; drag user-edge endpoint to empty → deletes

### Canvas-core delta

- `EdgeWithLabel` (in `C:/Users/eugin/projects/canvas-core/src/EdgeWithLabel.tsx`):
  - Added `handoff` to `edgeType` union + stroke map.
  - Added `data.dashed` opt-in flag; honored ahead of the legacy `reference`-implies-dashed default. `strokeDasharray` is now `'6 4'` when dashed (was `'4 4'`).
- No new exported API; consumers see the same surface plus the optional `dashed` data field.
- canvas-core remained at v0.1.0 (additive change, no breaking-change bump needed).

---

## v0.4 surface (added 2026-05-21)

### Dispatch actions (active control from canvas)

- New IPC commands (registered in `lib.rs::invoke_handler!`):
  - `dispatch_fire({nodeId, promptHint?})` → opens a NEW terminal window with `claude` queued for the target PM. **Path B** per architecture-report.md v0.4 addendum: lowest coupling, works today, no MCP server required.
    - Windows: `wt.exe -d <cwd> cmd /K claude "<prompt>"` with fallback to `cmd /C start "" /D <cwd> cmd /K claude "<prompt>"` for Win10 without Windows Terminal.
    - macOS: `osascript -e 'tell app "Terminal" to do script "cd <cwd> && claude <prompt>"'` with proper single-quote escaping (`'\''`).
    - Linux: tries `x-terminal-emulator` then `gnome-terminal` / `konsole` / `xterm`.
    - PM project dir resolution handles both file-pattern A (`<cat>/<pm_slug>/pm/skill.md` → climb one extra level) and pattern B (`<cat>/<pm_slug>/skill.md` → use parent).
  - `dispatch_update_status({nodeId, status})` → writes a status change for the PM into `<root>/session-registry.yaml`. Atomic-by-rename (sibling temp + `rename(2)`). Tolerant of both list-of-mappings and flat-map YAML shapes. Mirrors top-level flat-map entries for re-read consistency.

### Read-only contract narrowed

v0.1 promised "read-only viewer." v0.4 narrows the contract:

> **Skill.md files and all `*.md` content under agents-root remain read-only. `<root>/session-registry.yaml` is the ONLY file crewmap may write.**

Enforcement: a single Rust function (`dispatch::write_status_to_registry`) is the only non-SQLite filesystem write surface; its target path is computed from the DB-resolved canvas path + the literal string `"session-registry.yaml"` and is never parameterized from the renderer. The renderer-side `shell.dispatch.updateStatus` only accepts `{ nodeId, NodeStatus }`.

### Frontend additions

- `src/lib/shell/dispatch.ts` — Zod-validated `fire()` + `updateStatus()` wrappers.
- `src/store/dispatch.ts` — Zustand store: in-flight tracking, last fire result, last error.
- `src/store/nodes.ts` — `patchStatus()` for optimistic UI updates.
- `src/components/shell/DispatchActions.tsx` — DetailPane button row (Fire / Pause / Resume / Kill / Reset) with conditional disabled state by current status.
- `src/components/shell/DetailPane.tsx` — renders `<DispatchActions>` below header for PM nodes.
- `src/components/canvas/StatusPill.tsx` — icon enrichment (Loader2.spin / Pause / Check / CircleAlert) using pure CSS animation (no JS interval). New `hideIdle` prop for cleaner DetailHeader default.
- `src/components/shell/DetailHeader.tsx` — uses `hideIdle` for the pill.

### Verification (v0.4)

- cargo check: PASS warning-free
- cargo test --lib: PASS (22/22 — 10 prior + 12 new dispatch tests)
  - dispatch tests cover: sanitize, strip control chars, resolve pm dir (patterns A + B), upsert (list / append / mapping / missing / preserves-unrelated), atomic_write (replace + create), full registry round-trip.
- tsc --noEmit: PASS
- vite build: PASS (434.54 KB JS / 28.31 KB CSS gzip, +6.7 KB JS / +0.5 KB CSS delta vs v0.3)
- Scanner smoke test: 86 nodes / 80 edges / unchanged from baseline
- Live UI smoke test (user): documented in `.agent-context/phase-logs/v04-status.log`

---

## v0.5 surface (added 2026-05-21) — MILESTONE

### Polish + undo/redo + shortcuts + concerns view

- **Undo / redo (homegrown command stack):**
  - `src/store/undo.ts` — zustand store with a discriminated `UndoOp` union (`node-move` / `node-resize` / `edge-create` / `edge-delete` / `edge-reconnect`). Linear-undo semantics, 50-op cap, redo branch invalidated on new actions. Suppress counter via `withSuppressed()` prevents the recorder from logging undo/redo replays.
  - NOT yjs `UndoManager` — yjs is not a runtime dep of crewmap or canvas-core. The [STRUCTURAL-CONCERN] resolution is documented in architecture-report.md v0.5 addendum + concerns.md.
  - Dispatch actions (fire / pause / resume / kill / reset) are EXCLUDED from undo — those write to session-registry.yaml which is the dev's real project state; undoing intent would be confusing.
- **Keyboard shortcuts:**
  - mod+z (undo) · mod+shift+z / mod+y (redo) · mod+s (export canvas JSON to clipboard) · mod+f (focus filter) · mod+o (open) · mod+r (refresh) · mod+0 (fit to view) · ? (shortcuts overlay) · Shift+C (concerns view) · Esc (clear selection / close modal) · Arrow keys (pan canvas).
  - `useShortcut('mod+x', handler, { allowInInputs })` — input-focus aware, suppresses browser defaults via preventDefault.
  - `useKeyShortcut('?', handler)` — bare-key shortcut for `?` and the like.
- **ShortcutsHelp overlay** — `?` opens a modal listing every registered shortcut, platform-aware (Cmd on macOS, Ctrl elsewhere).
- **ConcernsView** — modal panel that reads `<scanned-root>/.agent-context/concerns.md` via the new `concerns_read` IPC. Parses structured entries (phase, specialist, body, raised-at, STRUCTURAL-CONCERN + Resolved tags). Filter by phase + specialist. Empty state when concerns.md doesn't exist.
  - Backend: `src-tauri/src/commands/concerns.rs` — path-guarded (canvas-rooted, no `..` traversal), size-capped at 1 MB. 5 unit tests cover the path guard.
  - Cybersec re-review: read-only, no shell-out, no env-var reads, no skill.md writes possible. Read-only contract intact.
- **Toast surface** — `src/store/toast.ts` + `src/components/ui/Toasts.tsx`. Replaces `console.warn` for user-visible errors. Severity: info / success / error. Auto-dismiss with TTL. Wired for undo/redo feedback, dispatch errors/successes, watcher-offline transition, scan errors, edge create/delete/reconnect errors.
- **Scan progress** — `src/components/ui/ScanProgress.tsx` with pure-CSS indeterminate keyframe (`cc-progress-indeterminate`). Determinate mode wired but not used (`scan:progress` events deferred to v0.6+).
- **Scan error overlay** — `<ScanErrorOverlay />` in MainWindow. Replaces silent error chip with an actionable retry card.
- **Watcher-offline indicator** — TopBar chip turns red and reads "watcher offline" when the watcher errors out. Coupled with an error toast on the false-after-true transition.
- **Welcome screen polish** — `FolderPickerEmptyState.tsx` rewritten: hero + value-prop + "what crewmap detects" hint + Choose folder CTA + Recent list.
- **Canvas export (mod+s)** — `src/lib/export-layout.ts` builds a `{ schemaVersion: 1, exportedAt, canvasId, nodes[], edges[] }` JSON document and copies to clipboard via `navigator.clipboard.writeText`. No new Tauri permission required.
- **Canvas reset cleanup** — `useCanvasStore.reset()` now also resets `useUndoStore` + `useConcernsStore` so switching agents-roots doesn't carry stale state.

### New IPC commands (v0.5)

- `concerns_read({ canvasId })` → `{ found, content, path, mtime }`. Reads `<canvas.path>/.agent-context/concerns.md`. Path-guarded + size-capped.

### Verification (v0.5)

- cargo check: PASS warning-free
- cargo test --lib: PASS (**27/27** — 22 prior + 5 new concerns path-guard tests)
- tsc --noEmit: PASS — 0 errors
- vite build: PASS (**462.26 KB JS / 30.54 KB CSS gzip**, +27.7 KB JS / +2.2 KB CSS delta vs v0.4)
- Scanner smoke test: 86 nodes / 80 edges / unchanged from baseline
- Live UI smoke test (user): documented in `.agent-context/phase-logs/v05-status.log`

### Milestone status

This is the **v0.5 MILESTONE** — end of the v0.2 → v0.5 single-cycle arc. Auto-chain HALTED. User reviews `v05-milestone-report.md` and approves v0.6+ direction before any further work proceeds.

---

## v0.6 surface (added 2026-05-21) — live-monitor overlay

### Live monitor (reads ~/.claude/projects/)

Distinct from the v0.2 file watcher: the v0.2 watcher observes the agents-root for `.md` / `session-registry.yaml` changes. The v0.6 **live monitor** instead tails Claude Code's per-session JSONL conversation logs in `~/.claude/projects/<encoded-canvas-root>/` and surfaces per-node live-activity state.

- **New module:** `src-tauri/src/monitor/mod.rs` — framework-agnostic core: `MonitorState` enum (gray/yellow/green/red), `ActivityEntry` (six metadata fields, **no body content**), `SessionSummary`, `MonitorIndex` (HashMap<sessionId, SessionSummary>). 12 unit tests cover path encoding, tail-read, schema parsing, privacy enforcement (planted-string test), state classification, case-insensitive cwd match.
- **New command file:** `src-tauri/src/commands/monitor.rs` — `MonitorSession` (AppState slot), four IPC commands (`monitor_start`, `monitor_stop`, `monitor_node_states`, `monitor_session_for_node`), two events (`monitor:session-activity-changed`, `monitor:error`). Background thread debounces FS events on `~/.claude/projects/` at 400 ms and re-classifies on each tick. 2 unit tests (lowercase enum serialization + the cybersec `activity_entry_carries_no_body_fields` test).
- **AppState slot:** new `monitor: Mutex<Option<MonitorSession>>` parallel to `watcher`.
- **Encoded project dir:** Claude Code encodes project paths with `:` and path-separators replaced by `-` (e.g. `C:\Users\eugin\Documents\ClaudeAgent` → `C--Users-eugin-Documents-ClaudeAgent`). `monitor::encode_project_dir()` mirrors that.
- **Cache strategy:** in-memory only. Per-session mtime check skips unchanged files on rebuild. TAIL_LINES=100 keeps cost bounded for 20MB+ files (sub-50ms per file).

### Renderer wiring

- `src/lib/shell/monitor.ts` — Zod-validated wrappers + event subscription helpers (`start`, `stop`, `nodeStates`, `sessionForNode`, `onSessionActivityChanged`, `onError`).
- `src/store/monitor.ts` — `useMonitorStore`: `nodeStates: Record<nodeId, MonitorState>`, `timelineByNode: Record<nodeId, ActivityEntry[]>`, `active`, `projectDirPresent`. Subscribes to monitor events and re-fetches `nodeStates` on each tick.
- `src/components/canvas/StatusPill.tsx` — extended with optional `monitorState` prop. Overlays a CSS-only ring on the pill: green pulses (`cc-monitor-pulse` keyframe), yellow steady, red steady-alarming, gray hidden. No JS interval.
- `src/components/shell/ActivityTimeline.tsx` — DetailPane panel for PM + specialist nodes. Shows the last 10 metadata-only entries (timestamp + tool name + subagent_type / skill literal). Empty state when project dir absent. "Metadata only — never message bodies" footer for transparency.
- `src/components/shell/TopBar.tsx` — three new monitor chips: `· live` (active + project dir present), `· live (no sessions)` (active, no JSONLs yet), `· monitor offline` (start failed).
- `src/store/canvas.ts` — `openRoot()` starts the monitor after the watcher; `reset()` stops it.
- `src/App.tsx` — `subscribeMonitorEvents()` at boot.

### Privacy posture (enforced architecturally)

The JSONLs contain user prompts, tool inputs, tool outputs, and assistant responses (including thinking blocks). All of that is sensitive. The monitor module is metadata-only **by construction**:

- `ActivityEntry` has exactly six fields: `timestamp`, `tool`, `subagent_type`, `skill`, `is_error`, `session_id`. There is no `prompt`, `text`, `thinking`, `content`, `command`, or `input` field.
- The `scan_session` parser deliberately discards `message.content[].text`, `message.content[].thinking`, `tool_use.input.*` (except literal `subagent_type` and `skill` values), and `tool_result.content[]`.
- A cybersec test (`activity_entry_carries_no_body_fields`) JSON-serializes an entry and asserts none of the forbidden field names appear in the output.
- An integration-level test (`scan_session_extracts_tool_metadata_only`) plants forbidden strings inside a synthetic JSONL and asserts they never reach the serialized ActivityEntry vec.

The renderer cannot supply a JSONL path to any IPC command — every command takes a `canvasId` (DB-resolved) and the backend computes the JSONL dir from the canvas's stored path. Path traversal is structurally impossible.

### New IPC commands (v0.6)

- `monitor_start({ canvasId })` → `{ canvasId, ok, projectDirPresent }`. Spawns the debounced watcher.
- `monitor_stop()` → `{ ok, wasRunning }`. Joins the background thread.
- `monitor_node_states({ canvasId })` → `{ states: Record<nodeId, MonitorState>, computedAtMs }`. Resolves per-node monitor state from the in-memory index.
- `monitor_session_for_node({ canvasId, nodeId, limit? })` → `{ entries: ActivityEntry[] }`. Server-side resolves node name from id (renderer cannot bait the heuristic with a different display string). Limit defaults to 10, capped at 50.

### Verification (v0.6)

- cargo check: PASS warning-free
- cargo test --lib: PASS (**41/41** — 27 prior + 14 new monitor tests)
- tsc --noEmit: PASS — 0 errors
- vite build: PASS (**469.02 KB JS / 31.13 KB CSS gzip**, +6.76 KB JS / +0.59 KB CSS delta vs v0.5)
- Scanner smoke test: 86 nodes / 80 edges / unchanged from baseline
- Privacy grep on `src/`: 0 hits for `message.content`, `tool_use.input`, `jsonl.body`, `.thinking`
- Live UI smoke test (user): documented in `.agent-context/phase-logs/v06-status.log`

### Canvas-core delta

None. `canvas-core` remains at v0.1.0 (untouched). All monitor wiring lives in the crewmap renderer + Rust modules.

---

## v0.7 surface (added 2026-05-21) — content + scaffolding (no public surface)

### Scope

v0.7 is content + scaffolding only. No code-surface changes. canvas-core stays at v0.1.0. The cycle ships four publication-track artifacts on disk so v1.0 has zero copy/runbook work left.

### Deliverables

- **README.md** (replaced) — Lead with the Emdash positioning ("Emdash runs your agents. Crewmap is where you design them — and where you watch them run.") Per the 2026-05-21 deep-dive. v0.6 + v0.7 added to the milestone table; v0.6 live-monitor described in What-it-does + Limitations + Architecture sections; Roadmap rewritten as a v0.7→v1.0+ table; Acknowledgments section added (Anthropic, framedeck, xyflow, Tauri, Emdash).
- **landing/** (new directory) — Framework-free HTML+CSS landing scaffolding:
  - `index.html` — single-page, no build step, mobile-responsive via CSS Grid + clamp(). Sticky topnav with brand-dot pulse animation. Hero + Features (10-card grid) + vs-Emdash (11-row comparison table) + FAQ (7 collapsed details) + Install + Footer. Validated by node-html-parser.
  - `styles.css` — Color tokens for dark + light (prefers-color-scheme), pulls from crewmap's Tailwind palette so app + landing visually align. Pulse keyframe matches `cc-monitor-pulse`.
  - `hero.md` / `features.md` / `comparison.md` / `faq.md` — content sources.
  - `README.md` — local-preview + publish-anywhere instructions (CF Pages / GH Pages / Vercel / R2/S3) + 10 screenshot TODOs.
- **.github/workflows/release.yml** (new, dry-run) — Cross-platform Tauri build matrix (windows-latest x86_64-pc-windows-msvc / macos-latest universal-apple-darwin / ubuntu-22.04 x86_64-unknown-linux-gnu). Triggers: tag push `v*.*.*` + manual `workflow_dispatch`. Steps: checkout → setup-node@v4 (22) → setup-bun@v2 → dtolnay/rust-toolchain → cargo cache → linux apt deps → bun install → bun run typecheck → cargo test --lib → tauri-action@v0 (draft release) → upload-artifact@v4. Code-signing env-var slots reserved as comments for the v0.9 budget event. canvas-core sibling checkout is a documented TODO. **NOT pushed to GitHub** — crewmap is not a git repo yet.
- **.github/workflows/README.md** (new) — Workflow runbook: trigger diagram, secrets matrix (v0.7 / v0.8 / v0.9 / v1.0), local-test paths (yamllint, act, sacrificial private repo), canvas-core CI options (sibling checkout / private npm / vendor — recommend sibling).
- **LAUNCH_CHECKLIST.md** (new) — The v1.0 gate runbook. CRITICAL OAuth rotation block at top (3 secrets per the 2026-05-19 memory), then 7 phases (signing / domain / GitHub push / landing publish / license / launch posts / post-launch hygiene), Hard "DO NOT" reminders, open questions, cross-refs. **No items executed in v0.7.**

### Updates to existing docs

- `architecture-report.md` — v0.7 addendum at the tail (decisions table, M+P self-audit, verification gate, out-of-scope list).
- `.agent-context/concerns.md` — v0.7 cycle section appended (3 deferred concerns: screenshots TODO, canvas-core CI checkout TODO, taskpulse_add_card MCP not in scope).
- `.agent-context/glossary.md` — v0.7 vocabulary additions appended (landing scaffolding, launch checklist, OAuth secret rotation, release workflow (dry-run), canvas-core in CI, publication-track arc).
- `session-snapshot.yaml` — v07_cycle gate section + state advanced to `HALTED_AT_v07` + `next_cycle: v0.8`.

### Verification (v0.7)

- **YAML parse** of release.yml: PASS (node yaml@2.x — 3 matrix entries, both triggers present).
- **HTML parse** of landing/index.html: PASS (node-html-parser — single h1, 4 h2, 5 sections, 7 internal anchors all valid, CSS link resolves).
- **README internal links**: PASS (1 relative link to `../canvas-core/` exists).
- **LAUNCH_CHECKLIST.md sections**: PASS (all 7 phases + CRITICAL block + DO-NOT reminders + open questions).
- **Privacy posture in landing copy**: CLEAN (forbidden-word grep shows only documentation of what we DON'T extract).
- **tsc / cargo check**: NOT RUN (no code-surface changes — per Master brief STOP-trigger #4 inspection).

### Canvas-core delta (v0.7)

None. `canvas-core` remains at v0.1.0 (untouched). v0.7 has zero TypeScript or Rust changes.

### Why this passes Modular+Portable (by analogy)

- ONE landing source per topic (markdown → hand-synced into index.html; no parallel implementations).
- ONE workflow file (release.yml — matrix expansion covers all 3 platforms; no parallel per-platform workflows).
- ONE gate document (LAUNCH_CHECKLIST.md cross-refs all relevant memories + docs; no parallel "go-live" / "publish-runbook" duplicates).
- Adding a 4th publish target (e.g. flatpak) is a ≤ 3-file change (matrix in release.yml + Limitations table in README + Platforms list in landing/faq.md).

---

## v0.8 surface (added 2026-05-21) — cross-platform bundle preparation + screenshots + workflow validation

### Scope

v0.8 is the first cycle where a working production bundle exists on disk. NO source-code changes (canvas-core stays at v0.1.0; src-tauri/src/ and src/ are untouched). Config changes only: version bumps + Tauri before-command swap + CI workflow restructure. Plus content adds (5 screenshots + BUILDS.md).

### Deliverables

- **Windows bundle build (validated)** — `bun run tauri:build` produces, in ~3 minutes cold:
  - `src-tauri/target/release/crewmap.exe` — 6.3 MB standalone
  - `src-tauri/target/release/bundle/msi/crewmap_0.8.0_x64_en-US.msi` — 3.2 MB
  - `src-tauri/target/release/bundle/nsis/crewmap_0.8.0_x64-setup.exe` — 2.4 MB
- **macOS + Linux build instructions** documented in BUILDS.md (no cross-compile attempted — Tauri's mac/linux bundlers need their native toolchains).
- **5 landing screenshots** captured from the running production bundle (welcome state, full canvas vs ClaudeAgent, topbar live pills, sidebar outline tree, canvas frames region). Privacy-clean (window-clipped, no user paths in title bars / explorer breadcrumbs).
- **release.yml** — canvas-core sibling-checkout TODO resolved (Option A: parallel `actions/checkout@v4` into `./crewmap` + `./canvas-core`, `defaults.run.working-directory: crewmap`, explicit canvas-core build step, `projectPath: crewmap` on tauri-action, cache + upload-artifact paths prefixed with `crewmap/`). Re-validated via node yaml@2.x.
- **BUILDS.md** (new) — Build runbook: prereqs, Windows build (with v0.8 actuals), macOS + Linux build instructions, CI matrix, signing-deferred notes, troubleshooting (6 failure modes), cross-references.

### Updates to existing docs

- `.github/workflows/release.yml` — Option A wired (canvas-core sibling).
- `.github/workflows/README.md` — § Testing the workflow locally rewritten with node-yaml snippet + v0.8 validation result; § `act` documents why not used in this cycle (no winget, no act).
- `landing/index.html` — hero image is now `screenshots/02-canvas-claudeagent.png` (real, not placeholder); v0.7 badge → v0.8; Get-it section status copy rewritten with v0.8 bundle actuals; footer cross-links BUILDS.md.
- `landing/features.md` — § 1 / § 2 / § 5 reference real screenshots now.
- `landing/README.md` — img/ → screenshots/; What's still TODO list rewritten (3 resolved, 6 deferred to v1.0); Roadmap row added for v0.8.
- `architecture-report.md` — v0.8 addendum at the tail.
- `.agent-context/concerns.md` — v0.8 cycle section (5 concerns: 2 resolved, 4 raised).
- `.agent-context/glossary.md` — v0.8 vocabulary additions.
- `session-snapshot.yaml` — v08_cycle section + state advanced to `HALTED_AT_v08` + `next_cycle: v0.9`.

### Version bumps (lockstep)

All THREE version-source files bumped from their mismatched pre-v0.8 state to `0.8.0`:
- `package.json` (was 0.6.0)
- `src-tauri/Cargo.toml` (was 0.6.0)
- `src-tauri/tauri.conf.json` (was 0.1.0 — stale from v0.1 packaging, drift discovered + fixed in v0.8)

### tauri.conf.json before-command swap

- `beforeDevCommand: "npm run dev"` → `"bun run dev"`
- `beforeBuildCommand: "npm run build"` → `"bun run build"`

Matches the user's `lesson_windows_npm_install_eperm.md` + `lesson_npm_run_background_silent_fail.md` memories. The Tauri CLI invokes the command in a sub-shell that resolves via `package.json`; swapping npm → bun avoids EPERM on Windows.

### Verification (v0.8)

- **bunx tsc --noEmit** (renderer): PASS — clean.
- **cargo check** (backend): PASS — warning-free, 15.9s incremental.
- **bun run tauri:build**: PASS — 2m57s cold, both MSI + NSIS produced, sizes well under 60 MB budget.
- **Bundle launch + smoke against ClaudeAgent**: PASS — 86 nodes / 80 edges / WATCHING + LIVE chips green / sidebar outline populated / canvas category frames rendered with child-count badges. (`02-canvas-claudeagent.png` is the visual proof.)
- **release.yml YAML parse**: PASS — node yaml@2.x re-parse after canvas-core wire-up confirms 13 steps, 2 checkouts (crewmap + canvas-core sibling), 3 matrix entries, 2 triggers, defaults.run.working-directory: crewmap, projectPath: crewmap on tauri-action.
- **5 screenshots present + landing references them**: PASS — `landing/screenshots/` has 5 PNGs; `index.html` hero img references 02; `features.md` § 1/§ 2/§ 5 reference 05/01/03 respectively.

### Canvas-core delta (v0.8)

None. `canvas-core` remains at v0.1.0 (untouched). v0.8 has zero TypeScript or Rust changes.

### Why this passes Modular+Portable (by analogy)

- ONE build runbook (BUILDS.md is the single source of truth for "how do I produce installers"; the dev-side twin of LAUNCH_CHECKLIST.md's publish-side runbook).
- ONE workflow file with ONE canvas-core resolution strategy (Option A — sibling checkout — wired; B and C documented but not wired, so there's no parallel implementation to maintain).
- ONE screenshot-capture helper (`capture-window.ps1`) kept in `.agent-context/`; not duplicated per OS (PowerShell is Windows-only, but v0.9+ macOS/Linux re-captures will use platform-native tools — documented inline in the script header).
- Adding a 4th screenshot to the landing is a ≤ 2-file change (capture PNG → reference in features.md or index.html).

---

## v0.9 surface — signing infrastructure scaffolding (2026-05-21)

**Scope:** infra-only. Zero TypeScript / Rust source-code changes; canvas-core stays at v0.1.0. Config + helper scripts + CI wiring + runbook updates ONLY. All signing remains OFF by default until certs are purchased.

### New surface

- `src-tauri/entitlements.plist` — macOS hardened-runtime entitlements (sandbox disabled, network client allowed, user-selected RW allowed; JIT + library-validation re-granted). Referenced from `tauri.conf.json` `bundle.macOS.entitlements`.
- `scripts/sign-windows.ps1` — post-bundle Windows signing helper. Reads `$env:CREWMAP_SIGN_WINDOWS_THUMBPRINT`. No-op when unset (the v0.9 default). Locates signtool.exe in the Windows SDK install dirs, falls back to PATH.
- `scripts/notarize-macos.sh` — post-bundle macOS notarization helper. Reads `APPLE_ID` + `APPLE_PASSWORD` + `APPLE_TEAM_ID`. No-op unless all three are set. Calls `xcrun notarytool submit --wait` then `xcrun stapler staple`.

### Modified surface

- `src-tauri/tauri.conf.json` — added `bundle.windows.{certificateThumbprint,digestAlgorithm,timestampUrl}` + `bundle.macOS.{signingIdentity,providerShortName,entitlements,minimumSystemVersion}`. All signing slots empty/null by default. Version bumped 0.8.0 → 0.9.0.
- `package.json` — version 0.8.0 → 0.9.0.
- `src-tauri/Cargo.toml` — version 0.8.0 → 0.9.0.
- `.github/workflows/release.yml` — `tauri-action@v0` env block now forwards 8 signing secrets natively. Two new conditional post-bundle steps (`Sign Windows artifacts` / `Notarize macOS artifacts`) gated on the matching secrets. Step count 13 → 15.
- `.github/workflows/README.md` — v0.9 status block + `WINDOWS_CERT_THUMBPRINT` row added to secrets table.
- `BUILDS.md` — § Signing + notarization rewritten (scaffolding-shipped table, Windows provisioning steps, macOS provisioning steps, updater deferral).
- `LAUNCH_CHECKLIST.md` — new "Signing prerequisites" section near top; hard DO-NOT-TAG-OR-PUSH-v1.0 rule added.
- `architecture-report.md` — v0.9 addendum appended.
- `.agent-context/concerns.md` — v0.9 cycle section.
- `.agent-context/glossary.md` — v0.9 vocabulary additions.
- `session-snapshot.yaml` — HALTED_AT_v09, next_cycle: v1.0.

### Activation paths (what flips signing ON)

| Path | Trigger | Effect |
|---|---|---|
| Local Windows sign | `$env:CREWMAP_SIGN_WINDOWS_THUMBPRINT = "<40-char-thumbprint>"; bun run tauri:build; pwsh scripts/sign-windows.ps1` | Signs MSI + NSIS + standalone .exe with imported cert |
| Local macOS notarize | `export APPLE_ID/APPLE_PASSWORD/APPLE_TEAM_ID; bun tauri build; bash scripts/notarize-macos.sh` | Submits + staples .dmg / .app |
| Config-driven Windows | Edit `tauri.conf.json` `bundle.windows.certificateThumbprint` directly | Tauri signs during bundling (no script needed) |
| Config-driven macOS | Edit `tauri.conf.json` `bundle.macOS.signingIdentity` directly | Tauri signs during bundling |
| CI Windows sign | Add `WINDOWS_CERT_THUMBPRINT` to repo secrets | Conditional CI step lights up |
| CI macOS notarize | Add `APPLE_ID` + `APPLE_PASSWORD` + `APPLE_TEAM_ID` to repo secrets | Conditional CI step lights up |
| CI tauri-action native | Add `APPLE_CERTIFICATE` / `WINDOWS_CERTIFICATE` (etc.) | tauri-action signs during bundling |

Any single one activates that side independently. All paths converge on the same signed artifacts.

### Verification (v0.9)

- `bunx tsc --noEmit` (renderer): PASS — no renderer changes.
- `cargo check` (backend): PASS — no Rust source changes (only Cargo.toml version bump).
- `bun run tauri:build` (default path, NO env vars set): PASS — produces unsigned MSI + NSIS + standalone exe exactly as v0.8.
- `.github/workflows/release.yml` YAML parse: PASS (node yaml@2.x — 15 steps, 3 matrix, 2 triggers, defaults preserved).
- entitlements.plist XML parse: PASS — well-formed `<plist version="1.0">`.

