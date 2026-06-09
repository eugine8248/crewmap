# Landing screenshots — status

**Last updated:** 2026-05-21 (v1.0 cycle)

## Captured (5)

These were captured automatically in the v0.8 cycle via `.agent-context/capture-window.ps1` (Win32 BitBlt + GDI+) against the production Windows build with `C:/Users/eugin/Documents/ClaudeAgent/` loaded:

| File | What it shows | Captured in |
|---|---|---|
| `01-welcome.png` | Welcome screen — empty state before any folder is picked | v0.8 |
| `02-canvas-claudeagent.png` | Full canvas after loading the ClaudeAgent root (86 nodes / 80 edges) | v0.8 |
| `03-topbar-livestatus.png` | Top-bar live status chips (WATCHING · LIVE) cropped close | v0.8 |
| `04-sidebar-outline.png` | Sidebar outline tree of all PMs | v0.8 |
| `05-canvas-frames.png` | Canvas frames region (ROUTINES + SPECIALTY child counts) | v0.8 |

These five are wired into `landing/index.html` and `landing/features.md` sections 1, 2, and 5.

## Not captured — needs a manual 5-minute pass at publish time (3)

The v0.8 and v1.0 automation attempts confirmed a structural gap: Win32 `SetCursorPos` + `mouse_event(LDOWN/LUP)` at computed maximized-window screen coordinates drives the native Windows folder-picker dialog and `Ctrl+O` shortcuts successfully, but clicks on canvas nodes (rendered inside the WebView2 by xyflow) do NOT reliably trigger React's `onNodeClick → setSelection` pathway. The DetailPane component IS in the JSX tree with `detailPaneOpen=true` by default, so a real user clicking interactively will surface it normally — the gap is specific to Win32-mediated mouse-event injection against WebView2-hosted React components.

| File | What it should show | Status |
|---|---|---|
| `06-detailpane.png` | DetailPane on the right with one PM node selected, frontmatter + body preview + relations visible | **needs manual capture** |
| `07-activity.png` | ActivityTimeline panel inside DetailPane (last 10 metadata-only entries; requires an active Claude Code session for non-empty state) | **needs manual capture** |
| `08-concerns.png` | ConcernsView modal — reads `<canvas-root>/.agent-context/concerns.md` and renders it as structured entries | **needs manual capture** |

### How to capture the remaining three manually (5 minutes)

1. Launch `src-tauri/target/release/crewmap.exe` (or install via `crewmap_1.0.0_x64_en-US.msi`).
2. Open `C:/Users/eugin/Documents/ClaudeAgent/` via **Choose folder**.
3. **For `06-detailpane.png`:** click any PM node (e.g. `desktop-builder-pm`). The DetailPane on the right shows frontmatter + body preview + relations + DispatchActions row. Use Snipping Tool (Win+Shift+S) to capture the right half of the window, save to `landing/screenshots/06-detailpane.png`.
4. **For `07-activity.png`:** while a Claude Code session is active for the same root, click a PM node whose pulse ring is green/yellow. Scroll the DetailPane down to the ActivityTimeline panel. Snip → `07-activity.png`. If no live session, the panel renders the empty state — still a valid capture.
5. **For `08-concerns.png`:** press **Shift+C** (or use the toolbar concerns button) to open the ConcernsView modal. Snip → `08-concerns.png`.
6. Optional: run `pngquant --quality 65-85 0X.png -o 0X.png` on each before commit.

Once `06`/`07`/`08` are captured, wire them into `landing/features.md` § 4 (Dispatch) / § 5 (Live monitor — close-up) / § 9 (Concerns view) by replacing the corresponding "TODO (user-action)" blockquotes with image references.

## Not yet planned

These were listed in v0.8's `landing/README.md` § What's still TODO and remain v1.x polish work, NOT v1.0 publish blockers:

- `screenshots/feature-edge-picker.png` — EdgeTypePicker popover mid-edge-draw.
- `screenshots/feature-shortcuts.png` — ShortcutsHelp `?` overlay.
- `screenshots/comparison-emdash.png` — Emdash Kanban side-by-side (requires installing Emdash temporarily).
- `screenshots/og-card.png` — 1200×630 Open Graph card.

## Cross-references

- `../README.md` (landing/) — landing publish paths
- `../features.md` — feature copy referencing screenshots
- `../../.agent-context/capture-window.ps1` — v0.8 helper that captured 01-05
- `../../.agent-context/concerns.md` v0.8/v1.0 cycle — full automation-gap rationale
- `../../V1_0_REPORT.md` — final inventory + carry-over gaps
