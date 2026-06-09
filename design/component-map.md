# Component Map — crewmap

**Date:** 2026-05-21
**Phase:** Design (structural only — visual props/states get filled in during Build)
**Specialist:** ux-designer

---

## Architectural rule (from PM's Modular+Portable defaults)

**ONE wrapper component (`BaseNode`) for all canvas node types.** Per-type rendering lives in *content children* (`PmContent`, `SpecialistContent`, `RoutineContent`, `SpecContent`, `CategoryFrameContent`). This mirrors the framedeck Card/Frame/Label → BaseNode refactor that shipped 2026-05-20.

If a 4th node type is added next month, only THESE files change:
1. `db/schema.sql` (or zod `NodeSchema` discriminator value)
2. `src/components/canvas/<NewType>Content.tsx`
3. `src/components/canvas/BaseNode.tsx` (one branch added in the type-switch)

No other file touches required. PM verifies this at QA.

---

## App shell

### `<App>`
- **Type:** root
- **Props:** none
- **Children:** Router → `<MainWindow>` | `<AboutModal>` overlay
- **Lives in:** `src/App.tsx`

### `<MainWindow>`
- **Type:** layout
- **Props:** none
- **Children:** `<TopBar>` + (`<Sidebar>` | `<CanvasArea>` | `<DetailPane>`)
- **Notes:** owns the resizable split-pane state in zustand store

### `<TopBar>`
- **Type:** topbar
- **Props:** `agentsRoot?: string` (display only)
- **States:** default | scanning (spinner shown) | error
- **Used in:** MainWindow

### `<Toolbar>` (lives inside TopBar)
- **Type:** toolbar
- **Buttons:** OpenFolder, Refresh, FitToView, Search (input), AboutIcon
- **Right-click menu hooks:** none

### `<Sidebar>`
- **Type:** sidebar
- **Props:** `collapsed: boolean`, `onToggle: () => void`
- **Children:** `<SidebarFilter>` + `<SidebarTree>`
- **States:** collapsed | expanded
- **Desktop interactions:** drag the right edge to resize (240-400px range)
- **Platform variations:** none

### `<SidebarFilter>`
- **Type:** input
- **Props:** `value`, `onChange`, `onCommit`
- **States:** default | focused | has-text (with clear button)
- **Keyboard:** Cmd/Ctrl+F focuses; Esc clears

### `<SidebarTree>`
- **Type:** tree
- **Props:** `nodes: NodeSummary[]`, `selectedId?: string`, `onSelect`, `filter?: string`
- **States:** populated | empty (filter no match) | loading
- **Keyboard:** up/down/left/right/Enter
- **Items:** `<SidebarTreeItem>` — leaf node with status-pill + name + indent for nesting

### `<DetailPane>`
- **Type:** sidebar (right)
- **Props:** `selectedNodeId?: string`, `onClose: () => void`
- **Children:** `<DetailHeader>` + `<DetailTabs>` (Info | Preview | Relations) + `<DetailFooter>`
- **States:** open | closed | loading | error
- **Desktop interactions:** drag the left edge to resize (280-480px range)

### `<DetailHeader>`
- **Type:** header
- **Children:** type badge + name + path-link

### `<DetailTabs>`
- **Type:** tabs
- **Tabs:** Info (frontmatter table) · Preview (markdown body) · Relations (in/out edge list)

### `<DetailFooter>`
- **Type:** button group
- **Buttons:** Open in editor · Reveal in explorer

---

## Canvas layer (consumed from `@crewmap/canvas-core`)

The following components are IMPORTED from the extracted package, NOT redefined in crewmap:

| Import | From | Purpose |
|---|---|---|
| `<Canvas>` | @crewmap/canvas-core | xyflow root, pan/zoom defaults, theme tokens |
| `<BaseNode>` (geometry only) | @crewmap/canvas-core | wrapper providing position, selection ring, drag handles, NodeResizer scaffold, connection-handles slot |
| `<Frame>` | @crewmap/canvas-core | colored group frame (Blender-style) |
| `<EdgeWithLabel>` | @crewmap/canvas-core | arrow with optional hover label |
| `layoutForceDirected()` | @crewmap/canvas-core | helper |
| `layoutByCategory()` | @crewmap/canvas-core | helper |
| `<MiniMap>`, `<Controls>` | @crewmap/canvas-core (re-exports xyflow) | standard xyflow widgets |

Crewmap-OWNED canvas components (live in `src/components/canvas/`):

### `<CrewmapBaseNode>`
- **Type:** wrapper
- **Props:** `props: NodeProps<NodeData>` where `NodeData = { node: Node; runtime: RuntimeState }`
- **Children:** type-switch over `node.type`:
  - `'pm'` → `<PmContent>`
  - `'specialist'` → `<SpecialistContent>`
  - `'routine'` → `<RoutineContent>`
  - `'spec'` → `<SpecContent>`
  - (`'category'` is rendered via `<Frame>` directly, not via BaseNode)
- **States:** unselected | selected | drag-over | escalation-marker
- **Owns the cross-cutting concerns:** selection visual, drag, status-pill positioning, escalation-badge positioning, double-click → open detail
- **Notes:** thin wrapper over `@crewmap/canvas-core <BaseNode>`. Crewmap-specific because its `node` prop is crewmap-typed; canvas-core stays type-agnostic.

### `<PmContent>`
- **Type:** node-content
- **Props:** `node: PmNode` (discriminated)
- **Renders:** title + category-color stripe + status pill + team-count badge ("12 specialists")
- **Layout:** ~220×80px default

### `<SpecialistContent>`
- **Type:** node-content
- **Props:** `node: SpecialistNode`
- **Renders:** title + role chip (debugger / qa / etc.) + last-run timestamp if known
- **Layout:** ~180×60px default

### `<RoutineContent>`
- **Type:** node-content
- **Props:** `node: RoutineNode`
- **Renders:** title + cron schedule chip (if found in frontmatter) + last-run
- **Layout:** ~180×60px default

### `<SpecContent>`
- **Type:** node-content
- **Props:** `node: SpecNode`
- **Renders:** title only (smaller)
- **Layout:** ~140×40px default

### `<CategoryFrame>`
- **Type:** node-content (used INSIDE canvas-core's `<Frame>`)
- **Props:** `category: 'builders' | 'quality' | 'research' | 'specialty' | 'routines' | 'specs'`
- **Renders:** category label + child count
- **Layout:** sized to contain children, computed by layout helper

### `<StatusPill>`
- **Type:** badge
- **Props:** `status: 'idle' | 'running' | 'paused' | 'done' | 'failed'`
- **Colors:** idle=gray · running=green-pulse · paused=amber · done=blue · failed=red
- **Used in:** PmContent · SpecialistContent · SidebarTreeItem

### `<EscalationBadge>`
- **Type:** badge
- **Props:** `kind: 'escalation' | 'breach'`
- **Used in:** PmContent overlay corner when project has `escalation.txt` or `breach-handoff.json`

### `<EdgeTypeIndicator>` (v0.2+)
- **Type:** edge-marker
- **Props:** `edgeType: 'dispatch' | 'escalation' | 'reference'`
- **Notes:** rendered via canvas-core's `<EdgeWithLabel>` slot

---

## Modals

### `<AboutModal>`
- **Type:** modal
- **Props:** `open: boolean`, `onClose: () => void`
- **Content:** version (from `package.json` baked at build), license link, GitHub link, "made by" line
- **Closes:** Esc / backdrop click / X button

### `<FolderPickerEmptyState>`
- **Type:** card (not modal — in-canvas)
- **Props:** `onPick: () => void`
- **Renders:** the cold-start CTA when no agents-root selected

### `<DiffPreviewModal>` (v0.2+, deferred)
- Shows: before/after text diff of the skill file frontmatter that's about to be written. Confirm/Cancel.

---

## Hooks / shared logic

| Hook | Purpose | Lives in |
|---|---|---|
| `useNodes()` | TanStack-Query-style hook returning `Node[]` for the current canvas | `src/hooks/useNodes.ts` |
| `useEdges()` | same for edges | `src/hooks/useEdges.ts` |
| `useSelection()` | zustand-backed: `selectedId`, `setSelection(id)`, multi-select state | `src/store/selection.ts` |
| `useLayout()` | persists xyflow positions to SQLite via shell.layoutSave debounced 500ms | `src/hooks/useLayout.ts` |
| `useShortcut(combo, handler)` | platform-aware kbd shortcut hook (mod = Cmd on mac, Ctrl elsewhere) | `src/hooks/useShortcut.ts` |
| `useTheme()` | OS theme + manual override; subscribes to `shell.platform.onThemeChange()` | `src/hooks/useTheme.ts` |
| `useFolderPicker()` | wraps `shell.dialog.openFolder()` | `src/hooks/useFolderPicker.ts` |
| `useStatusPulse()` (v0.2) | subscribes to `shell.watcher.on('session-registry-changed')` and refreshes status | `src/hooks/useStatusPulse.ts` |

---

## State stores (zustand)

| Store | Owns |
|---|---|
| `useCanvasStore` | currentCanvasId, agentsRoot path, scan status, sidebar collapsed, detail pane open |
| `useSelectionStore` | selectedId, multi-select set, hover-id |
| `useNodesStore` | client-side cache of Nodes (mirrors SQLite), invalidates on refresh |
| `useEdgesStore` | client-side cache of Edges |
| `useLayoutStore` | per-node x/y/w/h, dirty-set for debounced flush |
| `useThemeStore` | current theme + override |

Rule per PM Modular+Portable defaults: **NO yjs adapter wired in v0.1.** Canvas-core's optional Yjs sync is OFF. Local zustand only.

---

## Component count summary

- App shell: 9 components (App, MainWindow, TopBar, Toolbar, Sidebar, SidebarFilter, SidebarTree, SidebarTreeItem, DetailPane subcomponents counted as 1 group)
- Canvas-owned: 7 (CrewmapBaseNode, PmContent, SpecialistContent, RoutineContent, SpecContent, CategoryFrame, StatusPill, EscalationBadge — 8 actually)
- Canvas-imported from @crewmap/canvas-core: 5 (Canvas, BaseNode-geometry, Frame, EdgeWithLabel, layout helpers)
- Modals + states: 2 (About, FolderPickerEmptyState) + DiffPreview deferred

**Approx 19 owned components in v0.1.** Tractable for a 2-3 week Build.

---

## Platform variations

| Component | Mac | Windows | Linux |
|---|---|---|---|
| TopBar window controls | native traffic lights, left | inset min/max/close, right | same as windows |
| Native menu placement | top of screen (system menu bar) | inside window | inside window |
| Keyboard shortcuts | Cmd | Ctrl | Ctrl |
| Native dialog (folder picker) | NSOpenPanel | IFileDialog | GtkFileChooser |
| Notifications | NSUserNotification | toast | libnotify |

All branching lives inside `src/lib/shell/platform.ts` and `src/lib/shell/menu.ts`. Components import `shell.*` only.

---

## HANDOFF-STATE: DONE
