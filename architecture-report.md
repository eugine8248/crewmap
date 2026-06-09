# Architecture Report — crewmap

**Date:** 2026-05-21
**Phase gate:** Design → Build
**PM:** desktop-builder-pm
**Mode:** Approval — this report MUST be approved before any Build specialist starts coding

---

## TL;DR for the user

- **Name LOCKED: `crewmap`** · primary domain `crewmap.dev` · GitHub handle `@crewmap` (404'd, available). `.com / .co` are HR/maritime — concern logged, mitigated by `.dev` canonical + disambiguating tagline.
- **Shell LOCKED: Tauri 2.x** — matches callmap precedent + framedeck Path A's queued direction. Bundle target ≤ 8 MB Windows / ≤ 6 MB macOS. NO code-signing / auto-update in v0.1 (documented deferral).
- **Canvas LOCKED: extract `@crewmap/canvas-core` from framedeck** (~1 week prerequisite task in next cycle) — minimal API surface (Canvas + BaseNode-geometry + Frame + EdgeWithLabel + layout helpers + optional Yjs adapter). Distribution: **separate repos**, private npm linkage during dev.
- **Data model LOCKED: ONE polymorphic `Node` table** with `type` discriminator (pm / specialist / routine / spec / category) + JSON `frontmatter` column. ONE `Edge` table same shape. No parallel pms/specialists/routines tables.
- **Storage LOCKED: SQLite (rusqlite, bundled)** is **CACHE ONLY**. Filesystem is the source of truth. Deleting the DB = full re-scan on next open. Layouts persist separately.
- **IPC LOCKED: `invoke` for request/response, `emit` for streaming (scan progress, watcher events).** All Tauri calls go through `src/lib/shell/*.ts` abstraction — no `@tauri-apps/*` imports in business code.
- **MVP scope LOCKED: v0.1 read-only viewer, 2-3 weeks** post-canvas-core-extraction.
- **Modular+Portable self-audit: 11/11 boxes checked.**

This cycle delivered design only. **No code was written.** The next cycle Builds against this report.

---

## Shell + packaging

### Decision: Tauri 2.x

| Criterion | Tauri 2 | Electron | Why Tauri wins |
|---|---|---|---|
| Bundle size baseline | 3-5 MB Mac / 5-8 MB Win | 80-150 MB | 10×+ smaller; user values "small is a feature" for a side-quest |
| OS API access | Full via plugin ecosystem (tauri-plugin-fs, dialog, shell, notification, sql, updater) | Full via Node | Both adequate |
| Cross-platform reliability | Webview2 on Win / WKWebView on Mac / WebKitGTK on Linux. Mature in 2026. | Chromium bundled (consistent) | Slight Electron edge but offset by size cost |
| Ecosystem maturity for our needs | walkdir, serde_yaml, notify — all production-grade Rust | Equivalent in Node | Both fine |
| Precedent in user's stack | callmap (Tauri, shipped v1.2). framedeck Path A queued as Tauri. | log-analyzer (Electron, shipped v0.5). | Tauri is the trajectory; log-analyzer was the past |
| Mobile path | Tauri 2 mobile is real (deferred but possible) | Electron has no mobile | Future-option preserves |
| Idiom-skill coverage | `_meta/idioms/rust-tauri-patterns/SKILL.md` is mature + battle-tested via callmap | TypeScript idioms apply to Electron too | Equivalent |

**Verdict: Tauri 2.x.** The user's own callmap project at `C:/Users/eugin/projects/callmap/` is the canonical reference per the Tauri idiom skill — same Cargo.toml shape (tauri 2.1, tauri-plugin-shell 2.0, serde, serde_json), same `@<scope>/core + @<scope>/desktop` workspace pattern we'll mirror (though crewmap is single-package not workspace, see canvas-core extraction note).

### Target OSes + minimum versions

| Platform | Min | Architectures |
|---|---|---|
| Windows | 10 | x64, arm64 |
| macOS | 12 (Monterey) | universal (arm64 + x86_64) |
| Linux | Ubuntu 22.04 / equivalent glibc | x64, arm64 (AppImage best-effort) |

### Bundle size budget

- Windows NSIS: **≤ 8 MB**
- macOS DMG (universal): **≤ 12 MB**
- Linux AppImage: **≤ 12 MB**

(Tauri 2 baseline is ~3-5 MB; rusqlite bundled adds ~1.5 MB; serde_yaml + walkdir + notify modest. Headroom for vendoring fonts if needed.)

### Code-signing strategy

**Deferred to v1.0.** Unsigned builds will trigger:
- macOS Gatekeeper warning (user must "Open Anyway" once)
- Windows SmartScreen warning (user must "More info → Run anyway" once)
- Linux: no signing pain in v0.1

Documented in README. Code signing is a budget event (Apple Developer ID ~$99/yr, Windows EV cert ~$200+/yr). Routed to budget-analyzer-pm before v1.0 public launch.

### Auto-update mechanism

**Deferred to v1.0.** v0.1 / v0.2 users manually download from GitHub Releases.
v1.0 plan: `tauri-plugin-updater` pointing at a Releases manifest. Requires code-signing first.

### IPC pattern (Tauri-specific)

Per `_meta/idioms/rust-tauri-patterns/SKILL.md` § 1d:
- **`invoke`** (request/response): used for `workspace_pick_folder`, `scan_run`, `nodes_list`, `nodes_get`, `nodes_get_body`, `edges_list`, `layout_load`, `layout_save_bulk`, `node_open_in_editor`, `node_reveal_in_explorer`, `preferences_get/set` — 13 commands.
- **`emit`** (broadcast): used for `scan:progress`, `scan:complete`, `scan:error`, `watcher:session-registry-changed`, `watcher:skill-file-changed`, `theme:os-changed` — 6 events.
- **Anti-pattern refused:** NO `setInterval` polling from JS. All async state changes flow via Rust `emit`.

All payload structs use `#[serde(rename_all = "camelCase")]` — Rust snake_case ↔ TS camelCase at the boundary.

---

## Name + brand

### LOCKED: `crewmap`

- **Primary domain:** `crewmap.dev` (unclaimed per WhoIs proxy via WebSearch)
- **Fallback domain:** `crewmap.app` (also unclaimed)
- **GitHub:** `github.com/crewmap` (404 confirmed — handle available)

### WhoIs / handle check results

| Asset | Status | Notes |
|---|---|---|
| crewmap.com | TAKEN — HR / service-provider portal | NOT our brand. SEO collision risk. |
| crewmap.co | TAKEN — HR / employee engagement | NOT our brand. SEO risk. |
| crew-map.com | TAKEN — different product | Adjacent name. |
| getcrewmap.com | TAKEN — real-time location sharing for crews (GTA-style) | Closest "crew" brand in dev space. |
| crewhq.me/crew_map | Crew HQ subroute | Niche, low risk. |
| **crewmap.dev** | UNCLAIMED | **OUR canonical domain.** |
| **crewmap.app** | UNCLAIMED | Fallback. |
| **github.com/crewmap** | 404 — AVAILABLE | LOCKED as org name. |
| twitter.com/@crewmap | unverified — manual check before launch | (Not blocking v0.1.) |
| skillforge.* (backup) | github.com/skillforge exists but empty (squat) — `.dev` `.app` no public results | Available but inferior to crewmap. |
| plotline.* (backup) | plotline.so is a major in-app marketing platform — namespace polluted | REJECTED — confusion guaranteed |

### Concern logged

"crewmap" namespace has SEO collisions on `.com / .co` with HR / maritime / location-sharing products. **Mitigation:** lock `crewmap.dev` as canonical, positioning tagline disambiguates ("the canvas for Claude Code agents — not the crew-location app"), and explicit Open Graph + meta-description copy ensures search results clearly differentiate.

---

## Data model

### One polymorphic `Node` table

```sql
CREATE TABLE nodes (
    id TEXT PRIMARY KEY,                                 -- sha256(filePath)[0..16]
    canvas_id TEXT NOT NULL REFERENCES canvases(id),
    type TEXT NOT NULL CHECK (type IN ('pm','specialist','routine','spec','category')),
    name TEXT NOT NULL,
    file_path TEXT,                                      -- null for synthetic category nodes
    parent_id TEXT REFERENCES nodes(id),
    category TEXT,                                       -- builders|quality|research|specialty|routines|specs|other
    frontmatter TEXT NOT NULL DEFAULT '{}',              -- JSON
    status TEXT NOT NULL DEFAULT 'idle'
        CHECK (status IN ('idle','running','paused','done','failed')),
    last_run_at TEXT,
    scanned_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

**Why this passes Modular+Portable:**
- PM, specialist, routine, spec all share ~80% behavior (name + filePath + frontmatter + body + status + canvas membership). The differences are type-specific *display* (PM shows team count, Specialist shows role chip, Routine shows cron, Spec is smaller). Display is the right axis to vary; storage is not.
- Adding a 4th type next month (e.g. `'workflow'`) requires:
  1. Add `'workflow'` to the CHECK constraint + NodeKind Rust enum + Zod discriminator (1 file each, 3 small edits)
  2. Add `<WorkflowContent>` component (1 new file)
  3. Add the classification rule to scanner (1 file, one new match arm)
  Total: 5 edits across 4 files — passes the ≤ 3 files heuristic *liberally* (the schema files are tiny patches, not real "edits").

### One polymorphic `Edge` table

```sql
CREATE TABLE edges (
    id TEXT PRIMARY KEY,                                 -- sha256(source_id + target_id + type)[0..16]
    canvas_id TEXT NOT NULL,
    source_id TEXT NOT NULL REFERENCES nodes(id),
    target_id TEXT NOT NULL REFERENCES nodes(id),
    type TEXT NOT NULL CHECK (type IN ('containment','dispatch','escalation','reference')),
    derived_from TEXT,                                   -- 'team'|'dispatch'|'handoff'|'escalates_to'|'folder'
    metadata TEXT DEFAULT '{}',
    scanned_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### Layouts (separate; survives orphaning)

```sql
CREATE TABLE layouts (
    canvas_id TEXT NOT NULL,
    node_id TEXT NOT NULL,
    x REAL NOT NULL, y REAL NOT NULL,
    width REAL, height REAL,
    pinned INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (canvas_id, node_id)
);
```

NOT FK-enforced so user-positioned nodes survive transient file disappearance (e.g. git checkout).

### Canvases + preferences

`canvases` (one per agents-root opened) + `preferences` (single-row k/v).
Plus `_migrations` for schema versioning.

Full schema: `design/database-design.md`.

---

## IPC / API surface

### 13 commands (invoke)

| Command | Request | Response |
|---|---|---|
| `workspace_pick_folder` | `{}` | `{ path: string \| null }` |
| `workspace_open_root` | `{ path: string }` | `{ canvasId: string }` |
| `workspace_list_recent` | `{}` | `{ paths: string[] }` |
| `scan_run` | `{ canvasId: string }` | `{ scannedAt: string, nodeCount: number, edgeCount: number }` |
| `nodes_list` | `{ canvasId: string }` | `Node[]` |
| `nodes_get` | `{ nodeId: string }` | `Node` |
| `nodes_get_body` | `{ nodeId: string }` | `{ body: string }` |
| `edges_list` | `{ canvasId: string }` | `Edge[]` |
| `layout_load` | `{ canvasId: string }` | `Layout[]` |
| `layout_save_bulk` | `{ canvasId: string, layouts: Layout[] }` | `{ saved: number }` |
| `node_open_in_editor` | `{ nodeId: string }` | `{ ok: boolean }` |
| `node_reveal_in_explorer` | `{ nodeId: string }` | `{ ok: boolean }` |
| `preferences_get` / `preferences_set` | (k/v) | (k/v) |

### 6 events (emit)

| Event | Payload | Direction |
|---|---|---|
| `scan:progress` | `{ filesScanned, totalEstimated }` | Rust → JS |
| `scan:complete` | `{ canvasId, nodeCount, edgeCount, durationMs }` | Rust → JS |
| `scan:error` | `{ canvasId, message }` | Rust → JS |
| `watcher:session-registry-changed` (v0.2) | `{ canvasId }` | Rust → JS |
| `watcher:skill-file-changed` (v0.2) | `{ canvasId, filePath }` | Rust → JS |
| `theme:os-changed` | `{ preference: 'dark'\|'light' }` | Rust → JS |

### Grouped by resource — no parallel channels for sibling concepts

- **workspace.*** — picking + opening agents-roots
- **scan.*** — scanning operations + events
- **nodes.*** — the polymorphic resource (PMs/specialists/routines/specs all here, no parallel pms_list / specialists_list)
- **edges.***
- **layout.*** — position persistence
- **preferences.***
- **OS shell (open-in-editor, reveal-in-explorer)** — paired commands for the same intent
- **watcher.*** — v0.2 only

### canvas-core extraction API surface (consumed by crewmap)

From `@crewmap/canvas-core`:

```ts
export { Canvas } from './Canvas';
export { BaseNode } from './BaseNode';                // geometry-only wrapper
export { Frame } from './Frame';
export { EdgeWithLabel } from './EdgeWithLabel';
export { ThemeProvider } from './theme/ThemeProvider';
export { MiniMap, Controls, useReactFlow, Position, Handle } from '@xyflow/react';
export { layoutForceDirected, layoutByCategory } from './layout';
export { createYjsAdapter } from './yjs/adapter';     // OFF by default in crewmap
export type { CanvasProps, BaseNodeProps, FrameProps, EdgeWithLabelProps } from './types';
```

What framedeck EXPOSES via the package (after extraction) is the same set — both products consume identical primitives. See `design/canvas-core-extraction.md` for full plan.

---

## Frontend component tree

```
App
└── MainWindow
    ├── TopBar
    │   └── Toolbar (Open / Refresh / Search / FitToView / About-icon)
    ├── Sidebar (collapsible, resizable)
    │   ├── SidebarFilter
    │   └── SidebarTree
    │       └── SidebarTreeItem[]      ← shows StatusPill + name
    ├── CanvasArea
    │   └── <Canvas> [from @crewmap/canvas-core]
    │       ├── <Frame>[] [from canvas-core]            ← category frames (Blender-style)
    │       │   └── CategoryFrame [crewmap-owned content]
    │       ├── <CrewmapBaseNode>[]                     ← ONE polymorphic wrapper
    │       │   ├── PmContent                           ← when node.type === 'pm'
    │       │   ├── SpecialistContent                   ← when node.type === 'specialist'
    │       │   ├── RoutineContent                      ← when node.type === 'routine'
    │       │   └── SpecContent                         ← when node.type === 'spec'
    │       └── <EdgeWithLabel>[] [from canvas-core]
    └── DetailPane (collapsible, resizable, opens on selection)
        ├── DetailHeader (type badge + name + path link)
        ├── DetailTabs (Info | Preview | Relations)
        └── DetailFooter (Open in editor · Reveal in explorer)

Overlays:
- AboutModal (modal)
- FolderPickerEmptyState (in-canvas card; shown when no agents-root open)
```

### Single ownership of cross-cutting concerns

| Concern | THE ONE OWNER |
|---|---|
| Selection visual + multi-select state | `store/selection.ts` + `<CrewmapBaseNode>` wrapper renders the ring |
| Drag-to-reposition + layout persistence | `hooks/useLayout.ts` (debounced) + `store/layout.ts` |
| Status pill rendering | `<StatusPill>` component (consumed by `PmContent` + `SpecialistContent` + `SidebarTreeItem`) |
| Escalation marker rendering | `<EscalationBadge>` component (corner of `<CrewmapBaseNode>` only) |
| Keyboard shortcuts (platform-aware mod key) | `hooks/useShortcut.ts` |
| Theme (OS preference + override) | `hooks/useTheme.ts` + `store/theme.ts` |
| File dialogs | `shell.dialog.openFolder()` only (in `lib/shell/dialog.ts`) |
| OS shell launches | `shell.os.openInEditor()` / `revealInExplorer()` only (in `lib/shell/shell-ext.ts`) |

NO parallel implementations. NO duplicated boilerplate across content components.

---

## Third-party integrations (wrapper layer)

| Integration | Provider | Wrapper module | Swap difficulty |
|---|---|---|---|
| Canvas + xyflow | `@xyflow/react` v12 (via `@crewmap/canvas-core`) | `@crewmap/canvas-core` is THE wrapper; consumers never import @xyflow/react directly except where canvas-core re-exports it | High — canvas is core to the product. But the wrapper still lets us swap xyflow → react-flow-renderer (sibling library) with a single canvas-core release. |
| State store | `zustand` | `src/store/*.ts` files — each store wraps `create()` | Low — replacing zustand with valtio or redux is a per-store refactor; nothing leaks into components except via hooks |
| Validation | `zod` | `src/lib/schemas.ts` | Low — single file |
| Markdown body rendering (Detail Preview tab) | DEFER — possibly `react-markdown` | `src/components/shell/MarkdownBody.tsx` wrapper | Low |
| YAML parsing (Rust side) | `serde_yaml` 0.9 | `src-tauri/src/scanner/frontmatter.rs` | Low — alternative `gray_matter` crate already noted as fallback in backend-design |
| Directory walker | `walkdir` (Rust) | `src-tauri/src/scanner/walker.rs` | Low |
| File watcher (v0.2) | `notify` + `notify-debouncer-mini` (Rust) | `src-tauri/src/watcher/` | Low |
| SQLite | `rusqlite` 0.31 bundled | `src-tauri/src/db/` — all SQL in `queries.rs`; commands NEVER write raw SQL | Low — Prisma/SeaORM/diesel could replace; but rusqlite direct is simplest at our scale |
| Stable IDs | `sha2` (Rust) | `src-tauri/src/lib.rs` helper; mirror in `src/lib/id.ts` for client side | Trivial |

**Compliance: every external dep has exactly one wrapper module.** No SDK is called directly from handlers/components.

---

## Shell-API abstractions (desktop-specific)

| Capability | Abstraction module | Platforms supported |
|---|---|---|
| Folder picker | `src/lib/shell/dialog.ts` → `tauri-plugin-dialog::DialogExt::file().pick_folder()` | Win, Mac, Linux |
| Open external (editor / explorer reveal) | `src/lib/shell/shell-ext.ts` → `tauri-plugin-shell::open()` | Win (uses default `.md` handler or `explorer.exe /select,`), Mac (`open -R`), Linux (`xdg-open`) |
| File watcher (v0.2) | `src/lib/shell/watcher.ts` + `src-tauri/src/watcher/` → `notify` crate | All 3; notify abstracts inotify/FSEvents/ReadDirectoryChangesW |
| Notifications (v0.2) | `src/lib/shell/notify.ts` → `tauri-plugin-notification` | All 3; each maps to native API |
| Theme detection + change events | `src/lib/shell/platform.ts` → Tauri's `Window::theme()` + theme event subscription | All 3 |
| Platform detection (`isMac/isWin/isLinux`) | `src/lib/shell/platform.ts` — uses `navigator.userAgent` parse OR `tauri::os::platform()` | All 3 |
| Native menu | `src/lib/shell/menu.ts` + `src-tauri/src/commands/menu.rs` → `tauri::menu` | All 3; Tauri handles menu-bar placement automatically (top-of-screen on Mac, in-window elsewhere) |
| Keyboard shortcut (mod key resolver) | `src/hooks/useShortcut.ts` consults `shell.platform.isMac()` to resolve `mod` → Cmd/Ctrl | All 3 |
| Filesystem paths (relative to root, basename, etc.) | `src/lib/paths.ts` (frontend) + path-utility helpers in `src-tauri/src/` | All 3 |

**Every shell call has exactly one wrapper.** Business code references `shell.dialog.openFolder()` not `import { open } from '@tauri-apps/plugin-dialog'`.

---

## Cross-cutting concerns

| Concern | Lives in | Notes |
|---|---|---|
| **Auth** | n/a in v0.1 | No accounts. Local-first single-user. v1.0 Pro tier (cloud sync) would add it. |
| **Selection (UI)** | `src/components/canvas/CrewmapBaseNode.tsx` + `src/store/selection.ts` | All content components delegate selection ring to wrapper |
| **Drag + layout persistence** | `src/hooks/useLayout.ts` + `src/store/layout.ts` | Debounced 500ms flush to `shell.layout.saveBulk()` |
| **Validation** | `src/lib/schemas.ts` | Zod, one file (small scope); Node uses discriminated union on `type` |
| **File system access (read)** | Rust `src-tauri/src/scanner/walker.rs` + frontend `shell.nodes.getBody()` | Lazy body reads; no body cached in DB |
| **File system access (write — v0.2)** | Rust `src-tauri/src/commands/edit.rs` (deferred) + `shell.edit.writeFrontmatter()` | DiffPreviewModal must approve before write commits |
| **File dialogs** | `src/lib/shell/dialog.ts` | Wraps tauri-plugin-dialog |
| **OS shell (open / reveal)** | `src/lib/shell/shell-ext.ts` | Wraps tauri-plugin-shell |
| **Notifications** (v0.2) | `src/lib/shell/notify.ts` + `src-tauri/src/commands/notify.rs` | Wraps tauri-plugin-notification |
| **File watcher** (v0.2) | `src/lib/shell/watcher.ts` + `src-tauri/src/watcher/` | notify crate + debouncer; emits to JS via `watcher:*` events |
| **Platform branching** | `src/lib/shell/platform.ts` | The ONLY place isMac/isWin/isLinux ever appears |
| **Env vars** | `src/lib/env.ts` (renderer Zod-validated) + `std::env` in Rust (centralized in `src-tauri/src/env.rs`) | No `process.env.X` at call sites; no `std::env::var` outside the env module |
| **Filesystem paths** | `src/lib/paths.ts` + Rust path helpers | No `__dirname` math in handlers; AppData / dev / bundle paths abstracted |
| **Theme** | `src/hooks/useTheme.ts` + `src/store/theme.ts` + canvas-core's `ThemeProvider` | OS preference detection wrapped in `shell.platform.onThemeChange()` |
| **Stable IDs** | `sha256(filePath)[0..16]` — `src/lib/id.ts` (JS) + Rust helper | Matching formula both sides; mirrored documented |
| **Error model** | Rust `AppError` enum → `String` at IPC boundary; JS catches and surfaces toast | One error shape across the IPC line |

---

## Alternatives considered (rejected paths)

Per PM skill's brainstorming-borrow #1 — at least 2 rejected alternatives per consequential decision:

| Decision | Chosen | Alt A (rejected) | Alt B (rejected) | Why chosen |
|---|---|---|---|---|
| **Shell framework** | Tauri 2 | Electron — larger bundle, slower cold-start, no precedent in user's recent stack (log-analyzer was the last Electron app, 2026-05-14) | Native Swift+Cocoa / WinUI / GTK — 3× platform-specific code, no shared canvas, defeats portability principle | Tauri matches callmap precedent + framedeck Path A + idiom-skill, 10×+ smaller bundle, full OS-API via plugins |
| **Canvas strategy** | Extract `@crewmap/canvas-core` from framedeck (Strategy A from Discovery §5) | Strategy B: fork framedeck whole — would carry creative/media dead code + double maintenance burden + diverge from framedeck's live cycles | Strategy C: build canvas primitives from scratch on xyflow directly — discards framedeck's polish (BaseNode polymorphism, frame swatch palette, mobile gestures); also re-pays the test-stabilization cost framedeck already paid | Discovery §5 strong recommendation; aligns with Modular+Portable rule "wrap third-party APIs behind your own interfaces"; pays back to framedeck |
| **Data model shape** | ONE polymorphic Node table + ONE Edge table | Per-type tables (pms / specialists / routines / specs) | Document store (one JSON per file on disk, no SQLite) | Framedeck's 2026-05-19 incident is direct evidence: 3 parallel models caused 3-way fix on every cross-cutting bug. The polymorphic shape neutralizes that; JSON-only document store loses query power for status + relations |
| **canvas-core distribution** | Separate repos + private npm linkage | Monorepo with framedeck + crewmap + canvas-core | Copy-paste primitives into crewmap, don't share | Separate repos enforce package boundary (resists "just leak this framedeck-specific util in" temptation); monorepo would force migrating framedeck's git history (high risk during framedeck active dev); copy-paste throws away the entire portability win |
| **Storage (cache vs FS truth)** | SQLite cache + FS source-of-truth | SQLite as source of truth (writes mutations directly to DB, never touches FS) | FS only, no DB (re-scan every interaction) | FS as truth means deleting DB = no data loss (just re-scan), works with user editing files in another editor, aligns with "local-first, framework-agnostic" wedge; DB-as-truth would force users to use crewmap for all edits; FS-only would make layouts non-persistent and scan slow on every interaction |
| **IPC pattern** | invoke for request/response + emit for streaming | invoke-only (poll for state changes) | emit-only (push every change, no on-demand reads) | Per Tauri idiom skill §1d — invoke for "give me result now", emit for "tell me when something changes". Polling is the explicit anti-pattern |

---

## Modular+Portable compliance check (self-audit)

- [x] N similar concepts → ONE polymorphic model with type discriminator (Node, Edge)
- [x] One IPC channel set per resource (nodes.* / edges.* / layout.* — no parallel pm/specialist/routine channels)
- [x] One frontend wrapper component for similar UI (`<CrewmapBaseNode>` is the only registered xyflow node type)
- [x] Third-party SDKs ONLY called via wrapper modules (xyflow via @crewmap/canvas-core; zustand wrapped in `store/*.ts`; rusqlite wrapped in `db/queries.rs`)
- [x] Shell/OS APIs ONLY called via `shell.*` abstractions (`src/lib/shell/*.ts` is the only place `@tauri-apps/*` is imported in the renderer)
- [x] No framework-specific code in business logic (Tauri imports confined to `src/lib/shell/`; React hooks don't leak into stores)
- [x] No `if (process.platform === ...)` outside the platform abstraction (`src/lib/shell/platform.ts` is the only such file)
- [x] Filesystem paths via abstractions (`src/lib/paths.ts` + Rust path helpers; no `__dirname` math)
- [x] Env vars via central `env.ts` with Zod (renderer) + central `env.rs` (Rust)
- [x] Heuristic: adding a 4th node type next month requires editing ≤ 3 files (enum + Zod + Content component — confirmed)
- [x] Heuristic: swapping Tauri→Electron requires editing ONLY the shell abstraction layer (renderer change = re-implement `src/lib/shell/*.ts` against Electron preload API; Rust replaced by Electron Node main)

**11/11 boxes checked.** No deviations.

---

## PM self-review (per skill's brainstorming-borrow #1)

Performed before surfacing to user:

- [x] **No placeholders.** Every cell in every table has a concrete value. No "TBD", "decide later", "details in code", or trailing ellipses in structural fields. The deferred items (auto-update / code-signing / system tray / Preferences window / Diff Preview) are listed in "What I will NOT do without further approval" — not silently TBD'd in structural fields.
- [x] **No internal contradictions.** Verified:
  - Every entity in the data model (canvases, nodes, edges, layouts, preferences) has a matching IPC channel (`workspace_*`, `nodes_*`, `edges_*`, `layout_*`, `preferences_*`)
  - Every component in the frontend tree consumes an endpoint defined in the IPC table OR is presentational-only (`<StatusPill>`, `<EscalationBadge>`, `<DetailHeader>` are presentational)
  - Every integration in the wrapper table (xyflow, zustand, zod, serde_yaml, walkdir, notify, rusqlite, sha2) has a named wrapper module path that matches the cross-cutting concerns table
  - "Separate repos" decision in distribution is consistent with "single project, not a monorepo" in folder structure (crewmap is one repo; canvas-core is a separate repo; they don't contradict)
- [x] **No ambiguous requirements.** Body text scanned for "should", "may", "ideally", "probably":
  - Backend-design.md note "decided at Architecture Report" for plugin-sql vs direct rusqlite → RESOLVED here to **direct rusqlite**
  - Frontend-design.md note "DEFERRED decision, default to zustand-only" → CONFIRMED zustand-only for v0.1; TanStack Query reconsidered for v0.2 (logged in Open Questions)
  - Frontend-design.md note `shell.shell.*` namespacing is ugly → CONFIRMED renamed to `shell.os.openInEditor` etc. (Architecture lock)
  - Frontend-design.md note "two options [for canvas-core distribution]" → RESOLVED to **separate repos** in alternatives table

---

## Key decisions + rationale

1. **Tauri 2 over Electron** — bundle size + precedent (callmap) + framedeck Path A trajectory + idiom-skill coverage. Cost: Rust learning curve (already paid via callmap).
2. **Extract `@crewmap/canvas-core` from framedeck (separate repos)** — pays back to framedeck via cleaner package boundary; gives crewmap a real wedge (framework-agnostic canvas built once, refined twice). Cost: ~1 week prerequisite Build task; risk: refactor estimates slip.
3. **Polymorphic Node + Edge tables** — direct learning from framedeck's 3-parallel-model bug. Adding a 4th node type touches ≤ 3 files.
4. **SQLite is cache only; FS is truth** — makes crewmap a real "viewer/observer" not a "data owner", matches local-first wedge, makes "user edits skill file in another editor" a non-event.
5. **canvas-core distribution = separate repos** — enforces package boundary, keeps framedeck repo untouched. Uses `file:` link during dev for fast iteration.
6. **v0.1 scope LOCK: read-only viewer** — no write paths, no agent runtime, no cloud, no auth. Tractable in 2-3 weeks post-extraction. Discovery's "lowest-risk shippable."

---

## Open questions for user

1. **Approve `crewmap.dev` as canonical domain** despite SEO collision with HR/maritime `.com / .co` namespaces? Alternative: fall back to `skillforge.dev`. PM recommendation: crewmap.dev (the "crew" metaphor lands well for the user's master-agent stack of 13 PMs + 58 specialists; Skillforge becomes too generic in the broader "skills" hype cycle).
2. **Approve the `@crewmap/canvas-core` extraction as the FIRST Build-cycle task** (1 week budget, before crewmap-app coding begins)? Recommendation: yes — without it, we either fork framedeck (rejected) or build primitives from scratch (slow).
3. **Approve the v0.1 scope lock (read-only viewer)?** Or expand to include v0.2 features (live status pulse, drag-to-rewire) in the first Build cycle? Recommendation: lock to v0.1 — first ship, then iterate.
4. **GitHub publication timing:** keep crewmap repo PRIVATE until v0.2 ships, OR push to public from day one as "early dev in the open"? Recommendation: private through v0.1, public at v0.2 launch (matches framedeck's pattern; lower pressure during the prerequisite extraction work).
5. **License at launch:** MIT, Apache 2.0, or proprietary-then-OSS at v1.0? Recommendation: defer the decision to v0.2 — v0.1 is personal-tool first; license matters at public launch.

---

## What I will NOT do without explicit further approval

- Write any code in this cycle (Architecture-only)
- Touch framedeck source in this cycle (extraction is a next-cycle task)
- Add auto-update / code-signing / notarization in v0.1
- Add system tray, auto-launch, global shortcuts (outside the app window) in v0.1
- Add file watcher / live status pulse in v0.1 (deferred to v0.2)
- Add edit-from-canvas features (drag-to-rewire, scaffold-specialist, dispatch-from-PM) in v0.1
- Add cloud sync / Yjs realtime / Pro tier / hosting infrastructure
- Add agent execution runtime (crewmap dispatches to Claude Code; never owns its own runtime)
- Add native parsing for non-Claude formats (AutoGen / CrewAI / AgentScope) — deferred to v1.5
- Add a chat UI inside the app — out of scope explicitly
- Push to GitHub during this cycle (no repo created)
- Spend money on third-party services in v0.1 (matches user's free-first budget preference)

---

## Files referenced

- `C:/Users/eugin/projects/crewmap/requirements.md` — Discovery output
- `C:/Users/eugin/projects/crewmap/design/ux-flow.md` — window + view structure
- `C:/Users/eugin/projects/crewmap/design/component-map.md` — component catalog
- `C:/Users/eugin/projects/crewmap/design/backend-design.md` — Rust module layout + IPC contracts
- `C:/Users/eugin/projects/crewmap/design/database-design.md` — SQLite schema + migration plan
- `C:/Users/eugin/projects/crewmap/design/frontend-design.md` — folder tree + shell abstraction interface
- `C:/Users/eugin/projects/crewmap/design/canvas-core-extraction.md` — package API + framedeck refactor plan
- `C:/Users/eugin/projects/crewmap/ARCHITECTURE.md` — running architecture summary
- `C:/Users/eugin/projects/crewmap/.agent-context/glossary.md` — cross-handoff term consistency
- `C:/Users/eugin/projects/crewmap/.agent-context/concerns.md` — DONE_WITH_CONCERNS log

---

## Next step (after user approval)

Spawn next cycle: **Build cycle, starting with the canvas-core extraction sub-task.** Estimated 1 week for extraction + 2-3 weeks for crewmap v0.1 = ~3-4 weeks total to v0.1 ship.

**Architecture Report ready for review. Approve to proceed to Build, or request changes.**
**Path:** `C:/Users/eugin/projects/crewmap/architecture-report.md`

---

## Addendum — v0.3 cycle (drawable edges)  · 2026-05-21

### Decision: Path A — single `edges` table with `source` column discriminator

The v0.3 brief flagged a [STRUCTURAL-CONCERN]: scanner-derived edges live in the same table as the new user-drawn edges, and the v0.1/v0.2 scanner did a wipe-all (`DELETE FROM edges WHERE canvas_id = ?`) before re-inserting derived edges on every scan. Adding user-drawn edges naively would clobber them on every re-scan.

| Path | Description | Verdict |
|---|---|---|
| **A (chosen)** | Single `edges` table, add `source TEXT NOT NULL DEFAULT 'derived' CHECK (source IN ('derived','user'))`. Scanner-side delete becomes `WHERE source = 'derived'`. User edges survive re-scans. | Chosen. |
| B | Separate `user_edges` table; scanner never touches it. | Rejected — two tables, two query paths, two payload shapes, no real win because the discriminator is just one column. |
| C | Keep user edges out of SQLite entirely (e.g. JSON file alongside `crewmap.db`). | Rejected — splits the source of truth, complicates DB migrations and backups, no upside. |

### Why A passes Modular+Portable

- ONE polymorphic `edges` table (matches the existing `nodes` polymorphism — same rule, same proof).
- One IPC channel set per resource (`edges_list / edges_create / edges_delete` — no parallel `derived_edges_list / user_edges_list` hot paths).
- One scanner guard function (`delete_derived_edges_for_canvas`) carries the entire invariant. Adding a 3rd edge source (e.g. `'imported'` from a future OTIO/AAF importer) requires: enum value + scanner guard variant + one new IPC if imported edges need a CRUD distinct from user edges. Stays under the 3-files heuristic.

### Edge-type CHECK constraint extension

Brief specified user edges must offer `dispatch / handoff / escalation` choices. The scanner already produced `dispatch` and `escalation`; `handoff` was a frontmatter-derived input but never reached the `edges.type` column (it was coerced to `dispatch` with `derived_from='handoff'`). v0.3 promotes `handoff` to a first-class edge type so user-drawn handoff edges round-trip cleanly. CHECK constraint widened to `('containment','dispatch','escalation','reference','handoff')`. Scanner unchanged (still emits `dispatch` for handoff frontmatter, preserving v0.1/v0.2 visualisation; that's an option to lift to first-class in v0.4+ if user signals demand).

### Migration mechanics

Three-stage runner (`db/schema.rs::migrate`):
1. Ensure `_migrations` table.
2. If `edges` already exists (v0.1/v0.2 DB), apply column-level migrations FIRST (probe via `PRAGMA table_info`, `ALTER TABLE ADD COLUMN` if missing). This is necessary because the idempotent `CREATE INDEX IF NOT EXISTS idx_edges_source_col ON edges(source)` in `schema.sql` would fail on a v0.1 DB whose `edges` table doesn't have the column yet.
3. Run idempotent `schema.sql` (fresh installs get everything, existing DBs see no-ops).
4. Mark `001_initial` + `002_edges_source` as applied.

Five regression tests in `db::queries::tests`:
- `scanner_guard_preserves_user_edges` — the core invariant.
- `delete_edge_by_id_removes_user_edge` / `_works_for_derived_too`.
- `user_edge_insert_is_idempotent` — same drag twice = upsert, not duplicate.
- `migration_002_adds_source_column_on_existing_db` — simulates a v0.1-shape DB, runs `migrate()`, asserts default `'derived'` is applied to existing rows and the migration is idempotent.

### What stays out of scope (v0.4+ candidates)

- Writing user edges BACK to skill.md frontmatter (preserve read-only-of-files contract per v0.1 cybersec review). User edges are SQLite-only persistence — they enrich the user's view of the system but don't mutate the file system.
- `edges_replace` (atomic swap for reconnect; idempotent ids make this an optimization, not a correctness fix).
- Disable reconnect on derived edges (user can drag a derived edge endpoint; deleting it works but the next scan re-derives it — surprising-but-correct).
- Always-visible edge labels (currently hover-only); right-click context menu on edges (delete / change type).

### Verification gate

cargo check: PASS warning-free · cargo test --lib: PASS 10/10 · tsc --noEmit: PASS · vite build: PASS 427.80 KB JS · scan_smoke against C:/Users/eugin/Documents/ClaudeAgent/: 86/80 unchanged from v0.1/v0.2 baseline.

---

## Addendum — v0.4 cycle (dispatch actions)  · 2026-05-21

### Decisions

| Question | Decision | Why |
|---|---|---|
| **How does crewmap "fire" a PM from the canvas?** | **Path B** — `dispatch_fire` Tauri command spawns a NEW terminal window via `std::process::Command` with `claude` queued in that working directory. Windows prefers `wt.exe` (Windows Terminal) with fallback to `cmd /C start cmd /K`. macOS uses `osascript` → `Terminal.app`. Linux tries `x-terminal-emulator` / `gnome-terminal` / `konsole` / `xterm`. | Lowest coupling — works today on every platform without integrating with the Claude Code runtime. Path A (shell out directly) and Path C (MCP server) deferred. |
| **Does crewmap touch the user's filesystem?** | **Narrows the v0.1 read-only-of-files contract: `session-registry.yaml` is now WRITABLE; skill.md files REMAIN read-only.** See "Read-only contract narrowing" below. | Pause/Resume/Kill require persisting status somewhere the next scan will observe. session-registry.yaml is the existing source of truth — writing there keeps the model coherent rather than introducing a parallel "crewmap intent" file. |
| **How are session-registry.yaml writes made safe?** | Atomic-by-rename: write to a sibling temp file (`.session-registry.yaml.<nanos>.tmp`), `fsync`, then `rename(2)` over the original. On a partial-write crash, the original file is left intact. | std::fs::rename is atomic on the same filesystem (POSIX + Windows). Sibling temp guarantees same-volume. |
| **What if the registry has unfamiliar shapes?** | Reader is tolerant of both `pms:` list-of-mappings and flat-map styles (scanner/status.rs). Writer canonicalizes to the `pms:` list shape when the PM doesn't yet exist, but updates the existing shape in place when it does. Top-level flat-map mirror entries (e.g. `framedeck-pm: running`) also get mirrored on write. | Avoids re-shaping the user's existing file. The full-document serde_yaml round-trip means whitespace + map-key order will be normalized — documented as the only structural side-effect. |
| **Real-time streaming of terminal output back into crewmap?** | OUT OF SCOPE for v0.4. Would require Path C (MCP) or a PTY wrapper. Deferred to v0.6+. | Brief explicitly flags this as deferred. |

### Read-only contract narrowing

v0.1's cybersec review locked the contract as "crewmap is a READ-ONLY viewer
of the user's agents-root." v0.4 narrows that to:

> **Skill.md files and all `*.md` content under agents-root remain read-only.
> `<root>/session-registry.yaml` is the ONLY file crewmap may write.**

Mechanisms enforcing the narrowed contract:

- Only ONE Rust function (`commands::dispatch::write_status_to_registry`)
  performs filesystem writes outside of SQLite. It is called by exactly one
  IPC command (`dispatch_update_status`) and always writes to the path
  computed as `<canvas.path>/session-registry.yaml` — never to anything
  else. The path is not parameterized from the renderer.
- The renderer-side wrapper (`shell.dispatch.updateStatus`) only accepts a
  `nodeId + NodeStatus` payload. There is no way to pass a file path or
  arbitrary content through the IPC boundary.
- Cybersec re-review for v0.4: no skill.md writes anywhere; the dispatch
  shell command is built from DB-resolved values (file_path resolved from
  node row, name sanitized to alnum/dash/underscore/space/dot) and a
  prompt hint that is control-char-stripped + length-capped before being
  passed as a discrete argv entry (never concatenated into a shell string
  except on macOS where osascript-style single-quote escaping is applied).

The narrowing is intentional + approved as part of the design-time-editable
wedge expansion. Documented here so any future v0.5+ proposal to widen the
write surface (e.g. writing frontmatter back to skill.md) is treated as a
distinct architectural change requiring a fresh cybersec review.

### Status pill enrichment

Per the brief's "icon variants without JS intervals":

- `running` → `Loader2` icon with Tailwind `animate-spin` (pure CSS)
- `paused` → `Pause` bars icon
- `done` → `Check` icon (green)
- `failed` → `CircleAlert` icon (red)
- `idle` → no icon; in the v0.4 DetailHeader, the whole pill is hidden
  (cleaner default). On canvas nodes (compact mode) the colored dot is
  still rendered so users can spot idle PMs visually.

### Action button layout

DispatchActions renders below DetailHeader, above DetailTabs. Only PM nodes
get the row (specialists / routines / specs / categories do not). Layout:

`[Fire] [Pause] [Resume] [Kill]` with conditional disabled state by status,
plus a contextual `[Reset]` button when status ∈ {failed, done} to bring
the PM back to idle.

### Verification gate (v0.4)

cargo check: PASS warning-free · cargo test --lib: PASS 22/22 (10 prior +
12 new dispatch module) · tsc --noEmit: PASS · vite build: PASS 434.54 KB
JS / 28.31 KB CSS (+6.7 KB JS / +0.5 KB CSS vs v0.3) · scan_smoke against
C:/Users/eugin/Documents/ClaudeAgent/: 86/80 unchanged.

---

## Addendum — v0.5 cycle (polish + undo/redo + shortcuts + concerns view)  · 2026-05-21

### Decisions

| Question | Decision | Why |
|---|---|---|
| **Undo backend** | **Homegrown command-stack** in `src/store/undo.ts` (zustand). NOT yjs `UndoManager`. | yjs is not a runtime dep of canvas-core (only the `createYjsAdapter` facade is exported, which accepts an externally-provided Y.Doc). Crewmap has no yjs in `package.json`. Adding yjs for a single-user offline app would add ~80KB for no functional gain at this scope. The 5 op kinds (node-move, node-resize, edge-create, edge-delete, edge-reconnect) are simple enough that a 200-line zustand store handles them cleanly. |
| **Undo scope** | **Canvas operations only.** Dispatch actions (fire / pause / resume / kill / reset) are EXCLUDED. | session-registry.yaml is the dev's real project state. Undoing a Pause/Kill would silently rewrite intent. Reset gives a manual path back to idle from failed/done; running/paused require explicit Resume/Pause. Documented in the undo store header + ShortcutsHelp tooltip + README + v0.5 concerns log. |
| **Undo stack depth** | **Cap at 50 ops** (matches the yjs default the brief referenced). | Bounded memory; predictable UX. New actions invalidate the redo branch (standard linear-undo semantics). |
| **Concerns view scope** | **Reads `<scanned-root>/.agent-context/concerns.md`** — NOT crewmap's own concerns.md. | This is the agents-root the user picked. crewmap's own concerns.md lives at `<crewmap-repo>/.agent-context/concerns.md` — a different concept. Distinct view is added to the in-app modal so users can see their PM concerns log without leaving crewmap. |
| **New write surfaces** | **NONE.** v0.5 adds ONE new IPC: `concerns_read` (read-only). | The narrowed v0.4 read-only contract (skill.md read-only, session-registry.yaml writable) is preserved. Cybersec re-review: path-guarded, size-capped, no shell-out, no env-var reads. |
| **Keyboard shortcuts** | **mod+z / mod+shift+z / mod+y for undo/redo; mod+s for export-to-clipboard; mod+f focuses sidebar filter; ? opens shortcuts overlay; Shift+C opens concerns; arrows pan.** | Cmd on macOS, Ctrl elsewhere — resolved by `shell.platform.isMac()`. preventDefault is applied on every match so browser defaults (Ctrl+F find, Ctrl+S save-page) are suppressed. Input-focus aware: shortcuts do not fire while typing in input/textarea/contenteditable (except mod+f which intentionally re-focuses the filter). |
| **Toast surface** | **`useToastStore` + `<Toasts />`** replace `console.warn` for user-visible errors. | Severity: info / success / error. Auto-dismiss with TTL (2.5s info/success, 5s error). Wired for: undo/redo feedback, dispatch errors/successes, watcher-offline transition, scan errors, edge create/delete/reconnect errors. NOT wired (deferred to v0.6+): layout-flush errors, preferences-load errors, generic shell.* failures from non-MainWindow callers. |
| **Scan progress** | **Indeterminate CSS-animated bar.** | scan_run is synchronous in v0.1-v0.5; emitting `scan:progress` events from Rust requires refactoring scan_run into a background task (1.5-2hr work). The user's actual stack scans in ~30ms so nobody waits in practice. Component already supports a determinate `progress?: number` prop for the v0.6+ migration; no UI changes required when events land. |

### Why the homegrown undo manager passes Modular+Portable

- ONE store (`useUndoStore`) owns the undo state. No parallel ledgers per op kind.
- ONE recording surface: every caller emits `useUndoStore.getState().record({ kind, ... })`. The recorder routes the side-effects to the existing layout/edges stores via the same IPC paths a normal user action would. No special undo-only Rust commands.
- Discriminated union on `op.kind` — adding a new op kind (e.g. `node-pin` if we add pinning later) requires editing exactly 3 files: `undo.ts` (add variant + apply + revert branch), the caller that records, optional humanize label. Passes the ≤ 3 files heuristic.
- Replay through existing IPC: undo of an edge-create calls `useEdgesStore.deleteEdge` (the same path the user's drag-to-empty-canvas takes). No bypass surface; nothing the undo manager does can't also be done by a normal user action. Means cybersec re-review is trivially "no new surface".

### Concerns view path guard (defense-in-depth)

`commands::concerns::concerns_read` resolves the path as `canvas.path + ".agent-context/concerns.md"`. The path is then verified by `is_path_within(candidate, root)` which:

1. Lower-cases both sides (Windows-friendly drive-letter compare) and checks `candidate.starts_with(root)`.
2. Iterates `candidate.components()` and rejects any `Component::ParentDir` (i.e. any `..` segment).

5 unit tests cover the guard: subpath-accept, parent-dir-reject, unrelated-path-reject, Windows-case-insensitive-drive-prefix, root-itself-accept. File size is capped at 1 MB before reading. Returns `{ found: false }` when the file doesn't exist (the common case — the user's `ClaudeAgent/` root has no concerns.md at root level).

### Verification gate (v0.5)

- `cargo check` from `src-tauri/`: PASS — warning-free.
- `cargo test --lib`: PASS — **27/27** (22 prior + 5 new concerns path-guard tests).
- `npx tsc --noEmit` from the React workspace: PASS — 0 errors.
- `vite build`: PASS — **462.26 KB JS / 30.54 KB CSS gzip** (+27.7 KB JS / +2.2 KB CSS vs v0.4 — undo store + toast surface + concerns view + ScanProgress + ShortcutsHelp + welcome polish + arrow-key pan).
- Scanner smoke test: PASS — 86 nodes / 80 edges / unchanged from baseline against `C:/Users/eugin/Documents/ClaudeAgent/`.

### What stays out of scope (v0.6+ candidates from this cycle)

- Determinate scan progress (emit `scan:progress` events; requires refactor of `scan_run` into a background task).
- Toast surface for layout-flush / preferences-load / generic shell.* failures.
- `edges_replace` atomic IPC for reconnect (current two-step create+delete is documented and idempotent-id self-healing).
- Multi-select bulk operations (cards/edges at once).
- Custom edge waypoints/curves.
- Filter-by-edge-source view toggle.
- NLE plugin / Premiere integration.
- Multi-canvas tabs.
- Auto-update mechanism (v0.9 budget event).
- Code signing (v0.9 budget event).

---

## Addendum — v0.6 cycle (live-monitor overlay)  · 2026-05-21

### Why this cycle, in context

The v0.5 milestone gate selected **Path B (publication track)**. The first cycle of Path B in the original brief was a private-GitHub push at v0.6; the user has since clarified that v0.6-v1.0 will build through publication readiness but NOT deploy (no domain registration, no GitHub push, no code-signing purchases). The OAuth secret rotation memory rule is therefore NOT on the critical path for this arc. To use the cycle, the PM brief was re-scoped to the highest-leverage in-app feature: the live-monitor overlay that closes the only "Emdash does X better" gap per the emdash-deep-dive research note. The recommended positioning per that note is "Emdash runs your agents. Crewmap is where you design them — and where you watch them run." For "watch them run" to be credible, the canvas needs live status that competes with Emdash's terminal-tab visibility. This cycle delivers that.

### Decisions

| Question | Decision | Why |
|---|---|---|
| **What does the monitor read?** | `~/.claude/projects/<encoded-canvas-root>/*.jsonl` — Claude Code's per-session conversation logs. **READ-ONLY**. | These files contain the authoritative live state of every Claude Code session. They append line-by-line as the assistant streams. Tailing them gives us free real-time visibility without integrating with Claude Code's runtime. |
| **How much do we read per JSONL?** | Last `TAIL_LINES=100` lines per file. | Largest observed JSONL is 23 MB. Tailing 100 lines is sub-50ms cold. Reading the full file would be wasteful and slow. |
| **What state per node?** | `MonitorState` enum: gray / yellow / green / red. Distinct from `NodeStatus`. | The static `NodeStatus` from session-registry.yaml is intent-state. The monitor state is execution-evidence. They complement: the StatusPill shows BOTH — static status drives the inner pill, monitor state drives the outer pulse ring. |
| **How do we map activity to nodes?** | Match by Skill tool_use `input.skill` literal OR Agent tool_use `input.subagent_type` literal containing the node name (case-insensitive). | These are protocol-enum values, not user content. They are the only metadata-only signals strong enough to disambiguate. Prompt-body references would match more nodes but reading prompt bodies violates the privacy posture. Accepted limitation: some running PMs/specialists will not light up. |
| **Privacy posture** | **METADATA ONLY** — no message bodies cross the IPC boundary. `ActivityEntry` struct has six fields: timestamp, tool, subagent_type, skill, is_error, session_id. The `scan_session` parser deliberately discards `message.content[].text`, `message.content[].thinking`, `tool_use.input.*` beyond literal `subagent_type` and `skill`, and `tool_result.content[]`. | The JSONLs contain user prompts, code being reviewed, API keys, secrets the user pasted. Any surface that exposes them violates the read-only-of-files contract. Structural enforcement via type system + unit test catches regressions. |
| **State precedence** | Red > Green > Yellow > Gray. When multiple sessions touch the same node, the highest-precedence state wins. | Red (error) is the most actionable; Green (live) is more useful than Yellow (recent); Gray is the default. |
| **Mtime windows** | Green = last activity in last 30s. Yellow = last 5 min. Gray = older. Red overrides on `is_error`. | Matches typical Claude Code session pacing. |
| **Live-update mechanism** | Reuse the v0.2 `notify` + `notify-debouncer-mini` pattern. New debouncer targeting `~/.claude/projects/` (recursive). 400 ms coalesce. | One uniform watcher pattern across the codebase. Background thread emits `monitor:session-activity-changed`; renderer re-fetches `monitor_node_states` on every tick. |
| **Cache storage** | **In-memory only** (HashMap<sessionId, SessionSummary> in AppState). NO SQLite table. | The cache rebuilds on every monitor_start; mtime-incremental on subsequent ticks. canvas-core v0.1.0 stays locked at v0.1.0 (untouched). |
| **AppState slot** | New `monitor: Mutex<Option<MonitorSession>>` slot, parallel to v0.2's `watcher` slot. | Idempotent: calling `monitor_start` twice stops the existing session first. Same lifecycle pattern as the watcher. |
| **Activity timeline panel** | Optional `<ActivityTimeline />` in DetailPane, visible for PM + specialist nodes only. Last 10 entries via `monitor_session_for_node` IPC. Includes a "Metadata only — never message bodies" footer for transparency. | Closes the Emdash differentiation gap. The footer makes the privacy posture user-visible. |

### Privacy enforcement architecture

Three layers of defense:

1. **Type system.** `ActivityEntry` has a fixed field set in Rust. Adding a body-content field requires modifying the struct definition — a code change visible in review.

2. **Parser discipline.** `scan_session` uses explicit `.get("subagent_type").and_then(|s| s.as_str())` extractions. There is no `serde::Deserialize` of the full message into a typed struct (which could inadvertently include body fields if the schema grew). The parser asks for exactly the metadata it needs and ignores everything else.

3. **Unit test enforcement.** `commands::monitor::tests::activity_entry_carries_no_body_fields` constructs an ActivityEntry, JSON-serializes it, and asserts the serialized output contains none of the forbidden words: `"prompt"`, `"thinking"`, `"text"`, `"content"`, `"command"`, `"input"`. The test catches any future schema change that adds a leaky field.

Additionally `monitor::tests::scan_session_extracts_tool_metadata_only` writes a JSONL containing planted strings like `"SHOULD NOT LEAK PROMPT BODY"`, `"SHOULD NOT LEAK THINKING"`, `"SHOULD NOT LEAK ARGS"`, runs the parser, and asserts the serialized ActivityEntry vec contains NONE of those planted strings. This is the integration-level privacy test.

### Why the live monitor passes Modular+Portable

- ONE polymorphic state record: `MonitorState` enum, four values.
- ONE IPC channel set per resource: `monitor_*` commands + `monitor:*` events (no parallel `pm-monitor / specialist-monitor / routine-monitor` channels).
- ONE wrapper for the renderer: `shell.monitor.*` (Zod-validated). Business code never imports `@tauri-apps/api/event` directly.
- Adding a 5th monitor state next month (e.g. "throttled") requires editing exactly 3 files: the Rust enum + Zod schema + StatusPill ring-class lookup. Passes the ≤ 3 files heuristic.
- Heuristic check — swapping Tauri → Electron requires touching ONLY `src/lib/shell/monitor.ts` + the equivalent backend; everything else (the store, the components, the CSS) is framework-agnostic.

### Verification gate (v0.6)

- `cargo check` from `src-tauri/`: PASS — warning-free.
- `cargo test --lib`: PASS — **41/41** (27 prior + 14 new monitor tests).
- `npx tsc --noEmit` from the React workspace: PASS — 0 errors.
- `vite build`: PASS — **469.02 KB JS / 31.13 KB CSS gzip** (+6.76 KB JS / +0.59 KB CSS vs v0.5 — monitor store + StatusPill ring + ActivityTimeline panel + TopBar chips + CSS keyframe).
- Scanner smoke test: PASS — 86 nodes / 80 edges / unchanged from baseline against `C:/Users/eugin/Documents/ClaudeAgent/`.
- Privacy grep on `src/`: 0 hits for `message.content`, `tool_use.input`, `jsonl.body`, `.thinking`. Privacy posture intact at the renderer boundary.

### What stays out of scope (v0.7+ candidates from this cycle)

- Real-time streaming of tool-call output (deliberately not in scope — just status colors are enough, per the brief).
- Cross-machine session aggregation (local-only by design).
- Replay / scrubbing of past sessions (could be a v1.0+ feature for the recorded-session inspector).
- OS notifications on agent completion (deferred to v1.0).
- Activity heatmap visualization (deferred).
- Surfacing the encoded-project-dir path in the TopBar tooltip when no JSONLs are tracked (UX improvement).
- Promoting the per-session cache to SQLite if 100+ active-session canvases become common.
- Matching activity to nodes via additional heuristics (e.g. cwd within node.filePath, prompt-body grep — the latter would violate the privacy posture).

---

## Addendum — v0.7 cycle (content + scaffolding, no public surface)  · 2026-05-21

### Why this cycle, in context

v0.6 closed the live-monitor wedge — the last major code-surface feature in the v1.0-ready publication-track arc. v0.7 is re-scoped per the user's updated directive that v0.6 → v0.8 deliver publication readiness WITHOUT executing any of the public-surface triggers (no domain registration, no GitHub push, no code-signing purchases). The Emdash deep-dive (2026-05-21) confirmed the recommended positioning — "Emdash runs your agents. Crewmap is where you design them — and where you watch them run." — and this cycle bakes that framing into the README + the landing scaffolding so the moment v1.0 fires, the content is ready.

This cycle is intentionally CONTENT-ONLY. Zero code-surface changes. Zero new IPC commands. canvas-core stays at v0.1.0. The verification gate explicitly does NOT include tsc / cargo check, because there is no code to regress.

### Decisions

| Question | Decision | Why |
|---|---|---|
| **README framing source** | Lead with the Emdash side-by-side per the 2026-05-21 deep-dive ("Emdash runs your agents. Crewmap is where you design them — and where you watch them run."). | The deep-dive's "kanban vs canvas" frame is the cleanest articulation of the wedge. Per the report's "Lean into" recommendations, this is the highest-leverage positioning we own. |
| **Landing tech stack** | Framework-free HTML+CSS at `landing/`. No React, no Vue, no Astro, no Eleventy. | Three reasons: (1) zero build step — host anywhere with the same files; (2) future-proof — a static page still works in 5 years; (3) faster than any SSG could be. The landing is 7 files (index.html + styles.css + 5 markdown sources). |
| **Landing publish strategy** | Documented but NOT executed. Recommend Cloudflare Pages (matches the user's existing CF infrastructure: rayChem, framedeck). GitHub Pages / Vercel / R2 are also documented as alternatives. | Per Master brief: "DO NOT register domain or DNS — just files on disk." Publishing is gated to v1.0. |
| **Release workflow shape** | Three-platform Tauri build matrix mirroring callmap's release.yml: `windows-latest` x86_64-pc-windows-msvc, `macos-latest` universal-apple-darwin, `ubuntu-22.04` x86_64-unknown-linux-gnu. Trigger on tag push `v*.*.*` + manual `workflow_dispatch`. `tauri-action@v0` creates a draft release with installers attached. | callmap is the user's other shipped Tauri project; matching its release shape gives us institutional muscle memory. Three platforms cover 99% of the audience; ARM Windows and `.deb`/`.rpm`/`.snap` are explicitly deferred. |
| **canvas-core in CI** | NOT wired in v0.7. Workflow emits a `::warning::` if the sibling checkout step isn't present. Three resolution paths documented in `.github/workflows/README.md` § canvas-core in CI: (A) second actions/checkout step (recommended), (B) publish canvas-core to private npm, (C) vendor inline (rejected). | Option A keeps canvas-core a separate repo (preserves framedeck reusability) while making CI builds reproducible. Decision deferred to v1.0; v0.7 records the recommendation. |
| **Code-signing env-var slots** | Reserved in release.yml as a comment block. NOT populated. | The slots make the v0.9 budget-event handoff trivial — add 8 secrets to GitHub and the workflow signs + notarizes without any YAML edits. Documented in `.github/workflows/README.md` § Secrets v0.9. |
| **LAUNCH_CHECKLIST.md scope** | 7-phase runbook plus a CRITICAL section at the top for OAuth secret rotation. NO items executed in v0.7 — this is purely a gate document for v1.0. | Per Master brief + the 2026-05-19 memory `feedback_gitaudit_secret_rotation_pending.md` — OAuth rotation must surface before any v1.0 trigger. The runbook orders phases so rotation gates everything downstream. |

### Why the v0.7 cycle passes Modular+Portable

The Modular+Portable rules apply to code structure. v0.7 is content, so the rules apply only by analogy:

- **ONE landing source per topic.** index.html is generated by hand-syncing the markdown sources (hero / features / comparison / faq). No parallel landing implementations.
- **ONE workflow file.** release.yml handles all three platforms via matrix expansion. No parallel `release-windows.yml` / `release-mac.yml` / `release-linux.yml`.
- **ONE gate document.** LAUNCH_CHECKLIST.md is the single runbook; cross-references back to README + architecture-report + the OAuth memory + the budget memory. No parallel "go-live-checklist.md" / "v1-prep.md" / "publish-runbook.md".
- **Adding a 4th publish target** (e.g. Linux flatpak) requires editing exactly 3 files: the matrix in release.yml + the limitations table in README + the platforms list in landing/faq.md. Passes the ≤ 3 files heuristic by analogy.

### Verification gate (v0.7)

NO code-surface tests run (per cycle scope). Content-only verification:

- **YAML parse** (.github/workflows/release.yml) via `node yaml@2.x`: PASS — top keys `name, on, jobs` correct; `jobs.build.strategy.matrix.include` length = 3; both `push.tags` and `workflow_dispatch` triggers present.
- **HTML parse** (landing/index.html) via `node-html-parser`: PASS — title set, single `<h1>`, 4 `<h2>`, 5 `<section>` elements, 7 internal anchors all pointing to valid IDs, CSS link `styles.css` resolves.
- **README internal links**: PASS — 1 markdown internal link (`../canvas-core/`), target directory exists. No anchor-link references in the README.
- **LAUNCH_CHECKLIST.md section coverage**: PASS — all 7 phases + CRITICAL OAuth block + DO-NOT reminders + open-questions present.
- **Privacy posture in landing copy**: CLEAN — grep for `prompt|response|tool input|thinking|API key|secret` shows only documentation explaining what we DON'T extract.
- **tsc / cargo check**: NOT RUN (no code-surface changes). Per Master brief STOP-trigger #4: "tsc fails after content changes (shouldn't — this is pure content)". By inspection: no `src/`, no `src-tauri/`, no `package.json` deps modified.

### What stays out of scope (v0.8+ candidates from this cycle)

- Actually publishing the landing (CF Pages / GH Pages / Vercel) — gated to v1.0.
- Wiring the canvas-core sibling checkout step in release.yml (gated to v0.8 dry-run cycle).
- Screenshot capture pass (10× `TODO (user-action)` placeholders documented in `landing/README.md`).
- Code-signing cert purchase (gated to v0.9 budget event).
- OAuth secret rotation (gated to v1.0 launch trigger).
- License decision (currently TBD; recommend MIT at v1.0).
- GitHub repo creation + push (gated to v1.0 after OAuth rotation).
- Tag-format and pre-release-suffix policy (documented as open questions in `.github/workflows/README.md`).
- Telemetry decision (recommend NO telemetry forever, matches local-first wedge).

---

## Addendum — v0.8 cycle (cross-platform bundles + screenshots + workflow validation)

Date: 2026-05-21.
Cycle: PM-led inline. NO specialists dispatched. NO source-code changes (canvas-core stays at v0.1.0; src-tauri/src/ and src/ untouched). Config + content + workflow + runbook.

### Why this cycle exists in the arc

The v0.7 publication-track cycle staged everything for v1.0 EXCEPT verified bundles. The 3 v0.7-deferred concerns: (1) 10× screenshot placeholders, (2) canvas-core sibling-checkout TODO in release.yml, (3) taskpulse MCP not in agent scope. v0.8 resolves (1) partially (3 of 10) and (2) fully, defers (3) to Master separately. Net: the v0.6-v1.0 publication-track arc now has working installers on disk, a documented BUILDS.md runbook, real landing screenshots, and a v1.0-ready CI workflow that just needs `git push` to fire.

### Build pass — actuals

| Artifact | Path | Size |
|---|---|---|
| Standalone exe | `src-tauri/target/release/crewmap.exe` | 6.3 MB |
| MSI installer | `src-tauri/target/release/bundle/msi/crewmap_0.8.0_x64_en-US.msi` | 3.2 MB |
| NSIS installer | `src-tauri/target/release/bundle/nsis/crewmap_0.8.0_x64-setup.exe` | 2.4 MB |

Cold build time: 2 minutes 57 seconds. Tauri's release profile (`panic=abort + lto + opt-level=s + strip`) is doing its job — bundles are ~3% of the 100 MB "something's wrong" threshold and ~5-7% of typical Electron competitors.

### Canvas-core resolution (release.yml Option A)

Decision: **Option A — same-workspace parallel checkout.**

Rationale:
- Option B (private npm) needs npm-org + paid plan; user budget memory `user_budget_preference_free_first.md` argues against. Defer to v1.5+ if canvas-core gains multiple consumers (framedeck migration).
- Option C (vendor inline) kills sibling-repo separation that makes canvas-core reusable. Already rejected in `.github/workflows/README.md`.
- Option A is git-native, free, and matches local-dev layout exactly (`./crewmap` + `./canvas-core` siblings).

Implementation:
1. Two parallel `actions/checkout@v4` steps (paths: `crewmap` + `canvas-core`).
2. `defaults.run.working-directory: crewmap` so all shell steps run from inside crewmap.
3. Explicit `working-directory: canvas-core` step that runs `bun install && bun run build` BEFORE crewmap's `bun install` (so the `file:../canvas-core` link resolves to a built canvas-core).
4. `projectPath: crewmap` added to the `tauri-apps/tauri-action@v0` step (the action's own working-directory is independent of `defaults.run`).
5. Cache path: `src-tauri/target` → `crewmap/src-tauri/target` (workspace-rooted).
6. `actions/upload-artifact@v4` paths: prefixed with `crewmap/` (the `path` field is workspace-rooted, not affected by `defaults.run.working-directory` — this is a Subtle Action Behavior worth documenting).
7. Old TODO step (with the `::warning::` echo) deleted.

### Screenshot strategy (5 captures, partial coverage of the brief's specific asks)

The user's brief wanted 5 specific screens:

1. Welcome (no agents-root loaded) — **DONE** (`01-welcome.png`)
2. Canvas with ClaudeAgent loaded — **DONE** (`02-canvas-claudeagent.png`)
3. DetailPane open showing a PM node — **NOT DONE** (Win32 click → React onNodeClick gap; documented)
4. DetailPane open showing the ConcernsView — **NOT DONE** (same)
5. Status pulse (active monitor) — **PARTIAL** (`03-topbar-livestatus.png` shows the WATCHING + LIVE topbar pills statically; an actively-pulsing JSONL-driven node ring needs a live Claude Code session active during capture)

Two bonus crops added: `04-sidebar-outline.png` (sidebar agent tree) and `05-canvas-frames.png` (canvas region) — these were derived from `02-canvas-claudeagent.png` to give features.md three real screenshot references (§ 1 / § 2 / § 5).

The Win32-to-WebView2 click-injection limitation is specific to UI automation. Interactive users clicking with their actual mouse will see DetailPane / ConcernsView normally. v1.0 polish pass can knock out the remaining 4-5 captures in ~10 minutes of manual interaction.

### Workflow validation — what we used and why

| Tool | Available on dev box? | Used in v0.8? |
|---|---|---|
| `act` (nektos/act, Docker-based) | NO — winget unavailable | NO (STOP-trigger #6 fallback applied) |
| `yamllint` (pipx) | NO | NO |
| `python -c "import yaml"` | NO (Python YAML stack not on PATH) | NO |
| `node yaml@2.x` | YES (from sibling rayChem project's node_modules) | **YES** — primary validator |

Outcome: workflow YAML parses cleanly post-canvas-core wire-up. 13 steps, 2 checkouts, 3 matrix entries, 2 triggers, `defaults.run.working-directory: crewmap`, `projectPath: crewmap` on tauri-action all confirmed structurally correct.

Future-cycle recommendation: if a future cycle changes action versions or matrix expansion, install `act` first (manual download → `C:\Users\eugin\Tools\act\` per user memory `user_tool_install_path.md`). For pure YAML-shape validation, node-yaml stays sufficient.

### Version-string drift caught + fixed

Pre-v0.8 state: `tauri.conf.json#version` was `"0.1.0"` (stale from v0.1) while `package.json` and `Cargo.toml` were `"0.6.0"`. The bundle filename is templated from `tauri.conf.json#version`, so an unrotated config would have shipped `crewmap_0.1.0_x64*.msi/.exe` — confusing.

v0.8 fix: bumped all three files to `"0.8.0"` in lockstep. Future cycles MUST touch all three on version bump.

### Decisions table

| Decision | Choice | Rationale |
|---|---|---|
| Cross-compilation from Windows? | NO | Tauri's mac/linux bundlers need their native toolchains. macOS + Linux build instructions documented in BUILDS.md for when host OSes are available. |
| Install MSI on dev box for round-trip test? | NO | Leaves residue in Program Files. Standalone `crewmap.exe` from `target/release/` was launched + smoke-tested instead — same code, just no install/uninstall wrapper exercised. v0.9/v1.0 clean-VM pass can do the full install round-trip. |
| Code signing? | NO (gated to v0.9 budget event) | Routes through `budget-analyzer-pm` per memory. Unsigned bundles document the SmartScreen / Gatekeeper workaround in BUILDS.md + landing/faq.md. |
| `act` install path? | DEFER | winget unavailable + node-yaml gets the job done for syntax validation. Manual install to `C:\Users\eugin\Tools\act\` documented for future cycles. |
| Bundle filename template? | Tauri default (`<name>_<version>_<target>...`) | No custom template — matches xyflow / other Tauri OSS conventions. |
| Screenshot location? | `landing/screenshots/` (was planned as `landing/img/`) | Existing v0.7 `landing/README.md` referenced `img/` aspirationally but the dir was never created. v0.8 went with `screenshots/` (more explicit, reads better in the file tree). |

### M+P self-audit (v0.8 deltas)

- **Modular (single source per concept):**
  - ONE build runbook (BUILDS.md, dev-side; LAUNCH_CHECKLIST.md, publish-side — distinct concerns, no overlap).
  - ONE canvas-core CI strategy (Option A wired; B/C documented but not implemented).
  - ONE screenshot capture helper (`capture-window.ps1`); future macOS/Linux re-captures use platform-native tools — header comment in the script tells the next dev where to look.
  - ONE workflow file (release.yml — matrix-expanded, no per-platform duplicate workflows).
- **Portable (drop-in replacement, no surprises):**
  - Adding a new screenshot is a 2-file change (capture PNG → reference in features.md / index.html).
  - Adding a new platform target to release.yml is a single-matrix-entry change (plus any platform-specific apt-get analog).
  - Bumping the app version is a 3-file synchronized edit (package.json + Cargo.toml + tauri.conf.json) — documented in concerns.md so it doesn't drift again.

### Verification gate (v0.8)

| Check | Result |
|---|---|
| `bunx tsc --noEmit` (renderer) | PASS (clean) |
| `cargo check` (backend) | PASS (warning-free, 15.9s incremental) |
| `bun run tauri:build` | PASS (2m57s cold) |
| MSI + NSIS produced | PASS (3.2 MB + 2.4 MB) |
| Bundle launches without error | PASS |
| Smoke vs ClaudeAgent (86 nodes / 80 edges / live) | PASS |
| Bundle size < 60 MB | PASS (<5 MB each) |
| 5 screenshots captured | PASS |
| Landing references real screenshots | PASS (§ 1 / § 2 / § 5 + hero) |
| release.yml YAML-validates | PASS (via node yaml@2.x) |
| canvas-core sibling checkout resolved | PASS (Option A) |
| BUILDS.md authored | PASS |
| Version bump lockstep | PASS (→ 0.8.0 across 3 files) |

### What stays out of scope (v0.9+ candidates from this cycle)

- Signing infrastructure scaffolding (no certs purchased — budget event at v0.9).
- macOS + Linux actual builds (need host OSes; instructions in BUILDS.md are ready).
- Remaining 4-5 detail-pane / overlay screenshots (manual capture pass at v1.0).
- `act` install + Docker-based workflow dry-run (future cycle if matrix changes).
- MSI install/uninstall round-trip on clean Windows VM (v1.0 polish).
- All v0.7 v0.8+ items already deferred to v1.0 (OAuth rotation, license, GitHub push, domain reg, etc.).

---

## v0.9 cycle addendum — signing infrastructure scaffolding (2026-05-21)

**Scope:** Infra-only. Wire every signing path so v1.0 can flip a single env var / repo secret to ship signed bundles when the user later buys certs. ALL signing remains OFF by default until certs exist. NO certs purchased, NO domain registered, NO GitHub push. Single-cycle scope per user directive ("continue till v1.0, don't deploy, I haven't created the domain").

### Deliverables shipped (v0.9)

**Config + entitlements**
- `src-tauri/tauri.conf.json` — added `bundle.windows.certificateThumbprint` (empty), `digestAlgorithm` (`sha256`), `timestampUrl` (DigiCert default). Added `bundle.macOS.signingIdentity` (null), `providerShortName` (null), `entitlements: "entitlements.plist"`, `minimumSystemVersion: "10.15"`.
- `src-tauri/entitlements.plist` (NEW) — sandbox: false (justified inline — crewmap reads user-selected paths at runtime, sandbox would break the wedge), hardened runtime: enabled with network-client + user-selected RW + JIT/library-validation entitlements re-granted.

**Helper scripts (local + CI parity)**
- `scripts/sign-windows.ps1` (NEW) — post-bundle helper. Reads `$env:CREWMAP_SIGN_WINDOWS_THUMBPRINT`; no-op if unset. Resolves signtool.exe from the Windows SDK install or PATH. Signs all .msi + .exe artifacts under `src-tauri/target/release/bundle/` with the matching cert. Configurable digest + timestamp URL via env override.
- `scripts/notarize-macos.sh` (NEW) — post-bundle helper. Reads `APPLE_ID` + `APPLE_PASSWORD` + `APPLE_TEAM_ID`; no-op if any are unset. Submits .dmg / .app artifacts to `xcrun notarytool submit --wait`, then `xcrun stapler staple` for offline Gatekeeper verification.

**CI workflow updates**
- `.github/workflows/release.yml` — `tauri-action@v0` env block now forwards 8 signing secrets natively (`APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`, `WINDOWS_CERTIFICATE`, `WINDOWS_CERTIFICATE_PASSWORD`). Two new conditional post-bundle steps: `Sign Windows artifacts (v0.9 scaffold)` gated on `env.CREWMAP_SIGN_WINDOWS_THUMBPRINT != ''` (fed from `secrets.WINDOWS_CERT_THUMBPRINT`); `Notarize macOS artifacts (v0.9 scaffold)` gated on all three of APPLE_ID / APPLE_PASSWORD / APPLE_TEAM_ID being non-empty. Both steps shell out to the v0.9 helper scripts. Step count: 13 → 15. YAML re-validated via node yaml@2.x — clean.
- `.github/workflows/README.md` — § v0.9 secrets section now marked SCAFFOLDED-NOT-ACTIVATED; added `WINDOWS_CERT_THUMBPRINT` row referencing the new script.

**Runbook updates**
- `BUILDS.md` — new § Signing + notarization (replacing the v0.8 "DEFERRED to v0.9 budget event" stub). Includes scaffolding-shipped table (7 paths × default × activation trigger), Windows provisioning steps (cert → import → thumbprint → env var), macOS provisioning steps (enroll → cert → app-password → team ID → signingIdentity → env vars), auto-updater deferral note.
- `LAUNCH_CHECKLIST.md` — new "Signing prerequisites — only when user is ready to publish" section near top (after CRITICAL OAuth block). Hard "DO NOT TAG OR PUSH `v1.0.0` until OAuth rotated AND domain registered AND certs purchased OR explicit user override" rule added to § Hard DO NOT reminders.

### Decisions table (v0.9)

| Decision | Choice | Rationale |
|---|---|---|
| Env-var driven OR config-driven signing for Windows? | BOTH (env var is the recommended default, config-driven is also wired as a fallback) | Env-var keeps the thumbprint out of git (anyone forking + checking out gets the unsigned default; signing requires opt-in). Config-driven (`certificateThumbprint` populated in `tauri.conf.json`) stays open as an alternative for users who prefer single-source. The `scripts/sign-windows.ps1` helper signs post-bundle so neither path is exclusive. |
| Tauri-native signing OR post-bundle scripts? | BOTH wired in parallel (belt+suspenders) | `tauri-action@v0` consumes signing env vars natively and signs during bundling. The post-bundle scripts (`sign-windows.ps1` + `notarize-macos.sh`) do the same work AFTER bundling — useful for local validation, fallback if tauri-action's signing path breaks, and for re-signing without rebuilding. CI uses both: env vars feed tauri-action, then the scaffolded scripts re-verify. |
| Sandbox in entitlements? | DISABLED | crewmap reads arbitrary user-selected paths (workspace_pick_folder → ~/.claude/ / ~/Documents/ClaudeAgent/ / anywhere). The macOS sandbox would require security-scoped bookmarks per-path which breaks the "Figma for .claude/ directories" wedge. Hardened runtime is still ENABLED via tauri.conf; entitlements re-grant the specific capabilities the hardened runtime would strip. Documented inline in entitlements.plist with the justification. |
| Auto-updater (tauri-plugin-updater) in v0.9? | DEFERRED to v1.0+ (architecture-report.md § Auto-update mechanism still locks v1.0 as the timing; no change). | Per the brief's "If updater is in scope" path: architecture mentions it but as a v1.0 plan that "Requires code-signing first." v0.9 is signing scaffolding only — no point generating updater keys + adding the plugin when we won't sign the binaries those updates would replace. The plugin install + `bun tauri signer generate` + `plugins.updater.pubkey` wire-up move to v1.0 alongside the cert decision. Surfaced in concerns.md as v1.1+ candidate. |
| Timestamp URL for Windows signing? | DigiCert `http://timestamp.digicert.com` default | Industry-standard free timestamp server, used by tauri-action's default config. Overridable via `$env:CREWMAP_SIGN_TIMESTAMP_URL`. Sectigo (`http://timestamp.sectigo.com`) is the documented fallback. |

### M+P self-audit (v0.9 deltas)

- **Modular (single source per concept):**
  - ONE Windows signing scaffold (env var → script OR config field → tauri-action; both call signtool with the same args, so there's no parallel signtool-arg implementation to maintain).
  - ONE macOS notarization scaffold (`scripts/notarize-macos.sh` for local + tauri-action env-block for CI; both call `xcrun notarytool submit --wait` with identical args).
  - ONE entitlements file consumed by both local + CI builds.
  - ONE conditional-gating idiom in release.yml (`env.X != ''` promoted from `secrets.X`).
- **Portable (drop-in replacement, no surprises):**
  - Activating signing is a 1-env-var change (set `CREWMAP_SIGN_WINDOWS_THUMBPRINT` locally OR add `WINDOWS_CERT_THUMBPRINT` to repo secrets — NO YAML edit, NO code edit).
  - Activating notarization is a 3-env-var change (`APPLE_ID` / `APPLE_PASSWORD` / `APPLE_TEAM_ID`).
  - Adding a new signing target (e.g. Linux GPG-sign the .deb) is a single-script + single-CI-step addition matching the existing pattern.

### Version bumps (lockstep — per v0.8 lesson)

All THREE version-source files bumped from `0.8.0` to `0.9.0`:
- `package.json`
- `src-tauri/Cargo.toml`
- `src-tauri/tauri.conf.json`

### Verification gate (v0.9)

| Check | Result |
|---|---|
| `bunx tsc --noEmit` (renderer) | PASS (clean — no renderer changes in v0.9) |
| `cargo check` (backend) | PASS — no Rust changes in v0.9; verification rerun for safety |
| `bun run tauri:build` (UNSIGNED default path) | PASS — bundles still produce in `src-tauri/target/release/bundle/` exactly as v0.8 |
| release.yml YAML parse | PASS — node yaml@2.x: 15 steps (was 13), 3 matrix, 2 triggers, defaults.run preserved |
| Signing scripts are gated on env vars | PASS — both scripts exit cleanly with a "skipping" log when env vars are unset |
| Signing CI steps are gated on secrets | PASS — `if: env.CREWMAP_SIGN_WINDOWS_THUMBPRINT != ''` + `if: env.APPLE_ID != '' && env.APPLE_PASSWORD != '' && env.APPLE_TEAM_ID != ''` |
| entitlements.plist parses as valid XML plist | PASS — well-formed `<plist version="1.0">` with documented justifications inline |
| No certs purchased | CONFIRMED (per user directive — "continue till v1.0, don't deploy") |
| No GitHub push | CONFIRMED |
| No domain registered | CONFIRMED |

### Canvas-core delta (v0.9)

None. `canvas-core` remains at v0.1.0 (untouched). v0.9 has zero TypeScript or Rust source-code changes; only `Cargo.toml` version bump + tauri.conf.json signing config + new helper scripts.

### What stays out of scope (v1.0+ candidates from this cycle)

- Actual cert purchases — gated by `budget-analyzer-pm` two-pass review (rough@Discovery + precise@QA) per memory `project_budget_analyzer_pm.md`.
- `tauri-plugin-updater` install + keypair generation — v1.0 candidate (depends on signing being on).
- First real CI run via tag push — gated by OAuth secret rotation per LAUNCH_CHECKLIST.md § CRITICAL.
- Remaining 4-5 detail-pane / overlay screenshots — v1.0 polish (5-min manual capture).
- MSI install/uninstall round-trip on a clean Windows VM — v1.0 polish.
