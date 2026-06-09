# UX Flow — crewmap

**Date:** 2026-05-21
**Phase:** Design (structural only — pixel comps deferred to Build cycle)
**Specialist:** ux-designer

This document defines the window/view structure, navigation, and interaction surface. Visual pixel design (color tokens, spacing, typography) is produced via Claude Design IN THE BUILD CYCLE after Architecture is approved.

---

## Window list

| Window | Type | Purpose |
|---|---|---|
| **Main** | primary | The canvas + sidebar + detail pane. The whole product. |
| **About** | modal | Version, license, GitHub link. |
| **Preferences** | modal (v0.2+) | Theme override, file watcher toggle, agents-root list. Deferred. |
| **Diff Preview** | modal (v0.2+) | Shows pending file mutation when user drags an edge or scaffolds a specialist. Deferred. |

v0.1 ships only **Main** + **About**.

---

## Main window layout

Three-pane split, all panes resizable via draggable dividers:

```
┌──────────────────────────────────────────────────────────────┐
│  TopBar (window chrome host: title, folder name, toolbar)    │
├──────────┬────────────────────────────────────────┬──────────┤
│ Sidebar  │                                        │ Detail   │
│  (left)  │           Canvas (center)              │  (right) │
│          │                                        │          │
│          │      pan/zoom xyflow surface           │  shown   │
│ Tree     │      categories as frames              │  when a  │
│ view     │      PMs as parent nodes               │  node is │
│ of Nodes │      specialists nested                │  selected│
│ grouped  │      edges as arrows                   │          │
│ by       │      status pills on PMs               │          │
│ category │                                        │          │
└──────────┴────────────────────────────────────────┴──────────┘
   240px              flex 1                          320px
   (collapsible)                                   (closes when
                                                    no selection)
```

### TopBar
- Left: window controls (native chrome on each OS).
- Center: agents-root display: `<folder-name> · <full-path>` with click-to-open-in-explorer.
- Right toolbar: `Open Folder…` button · `Refresh` button · `Search` input · `Fit to view` button · `?` (About).

### Sidebar (left, 240px, collapsible)
- Tree view of all Nodes grouped by category (builders / quality / research / specialty / routines / specs).
- Each tree item: status pill + name. Click → selects + frames the node on canvas. Double-click → opens detail.
- Filter input at top: filter by name + status + category.

### Canvas (center, flex)
- `<Canvas>` from `@crewmap/canvas-core` (xyflow wrapper).
- Pan: drag empty space.
- Zoom: scroll wheel / Cmd+`+` / Cmd+`-` / pinch on mac.
- Selection: click a Node. Shift-click for multi-select. Click empty space to deselect.
- Right-click empty: context menu (Fit to view / Refresh / Auto-layout).
- Right-click node: context menu (Open file / Reveal in explorer / Copy path / Open detail).
- Drag a Node to reposition → persists to `layouts` table.
- Box-select with shift-drag on empty space (v0.2+, deferred).

### Detail pane (right, 320px, collapses when no selection)
- Header: node type badge + name + file-path link.
- Tabs:
  - **Info** (default): frontmatter fields rendered as key→value table. Status. Last-run timestamp (if known).
  - **Preview**: body text (markdown rendered, scrollable, lazily fetched).
  - **Relations**: outgoing edges (this node → others) + incoming (others → this).
- Footer buttons: `Open in editor` · `Reveal in explorer` (v0.1: both via `shell.openExternal`/`tauri-plugin-shell`).

---

## View transitions

There are no view-swaps inside Main — it is one persistent layout. Modals (About, Preferences, Diff Preview) overlay it.

First-run state of Main window: empty canvas + a centered call-to-action card: "Open a folder to map your agents." Folder picker is the only action.

---

## Navigation map

```
[Cold start]
   ↓
[Main window opens, empty state]
   ↓ click "Open Folder…"
[Native folder picker via tauri-plugin-dialog]
   ↓ user selects an agents-root
[Backend scans → returns Nodes + Edges]
   ↓
[Canvas populates · sidebar tree populates · status pills paint]
   ↓ user clicks a Node
[Detail pane slides in from right with that node's info]
   ↓ user clicks "Open in editor"
[shell.openExternal launches VS Code or default .md handler]
```

Tray menu actions: NONE in v0.1.

---

## Native menu bar (per-OS standard placement)

```
File
├── Open Folder…             Cmd/Ctrl+O
├── Recent Folders ▸         (lists last 5 from app-state)
├── ─────────
├── Refresh                  Cmd/Ctrl+R
├── ─────────
└── Quit                     Cmd+Q / Alt+F4

Edit
├── Search                   Cmd/Ctrl+F  (focuses sidebar search)
└── Select All               Cmd/Ctrl+A  (selects all nodes on canvas)

View
├── Fit to View              Cmd/Ctrl+0
├── Zoom In                  Cmd/Ctrl+=
├── Zoom Out                 Cmd/Ctrl+-
├── ─────────
├── Toggle Sidebar           Cmd/Ctrl+\
├── Toggle Detail Pane       Cmd/Ctrl+]
└── Toggle Dark Mode         Cmd/Ctrl+Shift+D  (or follow OS)

Help
├── About crewmap
└── Open GitHub Repo
```

Implementation: built via `tauri-plugin-menu` (or equivalent native menu plugin). The menu is *defined once* and emits events back into the renderer via the standard Tauri menu-event channel — `shell.menu.on(event, handler)` wrapper.

---

## Keyboard shortcuts map

| macOS | Win/Linux | Action | Scope |
|---|---|---|---|
| Cmd+O | Ctrl+O | Open Folder | global window |
| Cmd+R | Ctrl+R | Refresh / re-scan | global window |
| Cmd+F | Ctrl+F | Focus sidebar filter | global window |
| Cmd+0 | Ctrl+0 | Fit to view | canvas |
| Cmd+= | Ctrl+= | Zoom in | canvas |
| Cmd+- | Ctrl+- | Zoom out | canvas |
| Cmd+\ | Ctrl+\ | Toggle sidebar | main |
| Cmd+] | Ctrl+] | Toggle detail pane | main |
| Cmd+Shift+D | Ctrl+Shift+D | Toggle dark mode | main |
| Esc | Esc | Deselect / close modal | global |
| Cmd+Q | Alt+F4 | Quit | global |

Platform abstraction: `useShortcut('mod+O', handler)` hook reads `mod` as `Cmd` on macOS / `Ctrl` elsewhere via `shell.platform.isMac()`.

---

## Drag-drop interactions

| Source | Target | Action |
|---|---|---|
| OS folder | Main window | Treat as agents-root (same as Open Folder picker) |
| Node | Canvas empty | Reposition (writes to `layouts`) |
| Node (v0.2+) | Different parent frame | Re-parent — NOT in v0.1 (write-side, deferred) |
| Edge handle (v0.2+) | Different node | Rewire dispatch — NOT in v0.1 |

---

## Right-click context menus

### On empty canvas
- Fit to view
- Refresh
- Auto-layout (force-directed / category-grouped)
- Toggle sidebar
- Toggle detail pane

### On a Node (any type)
- Open in editor
- Reveal in explorer
- Copy file path
- Open detail pane
- ───
- Pin position (v0.1: yes — sets `layouts.pinned = true`)
- Center on this node

### On a Node (PM only, v0.2+)
- Dispatch task… (opens prompt input → spawns Claude Code session)
- Add specialist… (scaffolds SKILL.md)

---

## Empty / loading / error states

| State | Visual |
|---|---|
| Cold start, no folder opened | Centered card with `Open Folder…` button and a one-line product positioning ("the canvas for your Claude Code agents") |
| Folder opened, scan in progress | Skeleton frames per category + spinner badge ("Scanning 142 files…") |
| Folder opened, scan complete, 0 nodes found | Empty canvas + warning card: "No agent files detected in this folder. Expected `.claude/agents/`, `builders/`, etc. [Pick a different folder]" |
| Scan error (permission denied, etc.) | Toast notification + error card in canvas center with the specific error |
| Detail pane, no selection | Hidden (collapsed) |
| Detail pane, body fetch failed | Tab content shows "Couldn't read file (permission denied / file deleted since scan). [Retry]" |

---

## Dark / light mode

- Follows OS preference by default (`shell.platform.themePreference()` wrapper subscribes to OS theme changes).
- User can override via `View → Toggle Dark Mode` menu item, persisted in app-data preferences.
- Canvas-core ships theme-aware tokens; both modes are first-class.

---

## Accessibility

v0.1 baseline (not full WCAG, but no regressions):
- All buttons keyboard-reachable + focus-ring visible.
- Sidebar tree fully keyboard-navigable (arrow keys + Enter to select).
- Canvas keyboard pan/zoom (arrow keys + +/-).
- Status pills include text label + color (not color-only).
- Detail pane uses semantic headings.

Full screen-reader support deferred to v1.0.

---

## HANDOFF-STATE: DONE

Component map written separately in `design/component-map.md`. All inputs for the Frontend specialist's Build-cycle pass are in place.
