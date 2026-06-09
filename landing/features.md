# Features

<!--
  Feature breakdown. Each item has: title · 1-line value prop · screenshot
  placeholder · "since vX.Y" tag.
-->

## 1. Spatial canvas, not a list

**The wedge.** Your agent system is a graph — Master Agent dispatches PMs, PMs dispatch specialists, specialists escalate to PMs. Crewmap renders this as a 2D plane. Emdash gives you 8 terminal tabs. Crewmap gives you one brain.

- PMs render as large parent frames (Blender-style colored bands by category: builders / quality / research / specialty).
- Specialists nest inside their PM's frame.
- Edges show the relationships: dispatch (solid), handoff (dashed), escalation (red), containment (derived).

*Since v0.1.*

![Canvas with ROUTINES + SPECIALTY frames showing child counts](screenshots/05-canvas-frames.png)

*Canvas view (captured v0.8) — ROUTINES and SPECIALTY category frames from a real `ClaudeAgent/` root with 86 nodes / 80 edges.*

---

## 2. Reads the filesystem — doesn't fork your config

Crewmap reads YAML frontmatter from `skill.md` files and `session-registry.yaml` directly. It does not require any database, schema migration, or "import your config" step. Point it at any folder with a `builders/` or `.claude/` subdirectory and it scans + renders in milliseconds.

- Scanner: `walkdir` + `serde_yaml`, skips `node_modules/` / `target/` / `_vendor/` / etc.
- Cache: SQLite at OS app-data-dir, but the filesystem is the source of truth. Delete the cache, next open re-scans.
- Watcher: `notify` + 200ms debounce. Edit a skill.md in your normal editor and the canvas refreshes automatically.

*Since v0.1 (scanner), v0.2 (watcher).*

![Welcome screen — empty state, before any folder is picked](screenshots/01-welcome.png)

*Welcome state (captured v0.8) — first launch with no folders picked yet. Choose-folder CTA opens a native folder picker.*

---

## 3. Edges you can draw, and that survive re-scans

Drag from one node's handle to another → EdgeTypePicker pops up → choose dispatch / handoff / escalation → persisted to SQLite. User-drawn edges (`source='user'`) survive every re-scan; scanner-derived edges (`source='derived'`) refresh on every scan. Reconnect by dragging an endpoint to a new handle.

- Polymorphic edge table with `source` column discriminator (Path A in architecture-report.md v0.3 addendum).
- 5 regression tests guard the invariant.
- Idempotent edge id (sha256 of `src|tgt|type|'user'`) self-heals duplicate-insert races.

*Since v0.3.*

> **TODO (user-action):** Screenshot of the EdgeTypePicker popover (mid-edge-draw). Path: `landing/img/feature-edge-picker.png`.

---

## 4. Fire a PM from the canvas (Path B dispatch)

Click a PM node → DispatchActions row shows **Fire** / **Pause** / **Resume** / **Kill** / **Reset**. Fire opens a new terminal window (`wt.exe` → `cmd /C start` fallback on Windows, `osascript`→Terminal.app on macOS, `x-terminal-emulator` chain on Linux) with `claude` queued at that PM's project directory.

Pause / Resume / Kill / Reset write to `session-registry.yaml` (atomic-by-rename). The static `NodeStatus` pill on each node reflects the registry within the next watcher tick.

- The write surface is a **single gated Rust function** — the renderer cannot supply a path. Read-only contract narrowed in v0.4 architecture addendum.
- Kill writes `status='failed'` but does NOT terminate the child process. Path B is fire-and-forget; close the terminal window to fully stop.

*Since v0.4.*

> **TODO (user-action):** Screenshot of DispatchActions row in DetailPane with one PM selected. Path: `landing/img/feature-dispatch.png`.

---

## 5. Live monitor — see which agents are running RIGHT NOW

The v0.6 monitor tails `~/.claude/projects/<encoded-canvas-root>/*.jsonl` (Claude Code's per-session conversation logs) and drives a pulse ring on each canvas node:

- **Green pulse** — activity in last 30 seconds (live).
- **Yellow steady** — activity in last 5 minutes (recent).
- **Red steady** — last activity was an error.
- **Gray hidden** — no matching activity.

The pulse ring overlays the existing static-status pill — both pieces of information render side-by-side. The pill's inner icon shows registry intent (`Loader2` for running, `Pause`, `Check`, etc.); the outer ring shows execution evidence from the JSONL tail.

DetailPane gets an **ActivityTimeline panel** for PM + specialist nodes — the last 10 activity entries, each showing timestamp + tool name + subagent_type / skill literal. Empty state when no JSONLs exist for the canvas root.

*Since v0.6.*

![Topbar live indicators — WATCHING · LIVE chips](screenshots/03-topbar-livestatus.png)

*Live monitor (captured v0.8) — topbar shows scan stats (86 nodes / 80 edges / 28ms scan), the green WATCHING chip (file watcher active), and the green LIVE chip (live-monitor tailing `~/.claude/projects/`).*

---

## 6. Privacy by construction (not by policy)

The live monitor reads files containing your prompts, code being reviewed, secrets you pasted into chats, and assistant thinking blocks. **None of that crosses the crewmap IPC boundary.** Enforced architecturally:

- `ActivityEntry` struct in `monitor/mod.rs` has exactly six fields: `timestamp`, `tool`, `subagent_type`, `skill`, `is_error`, `session_id`. There is no `prompt`, `text`, `thinking`, `content`, `command`, or `input` field.
- The `scan_session` parser deliberately discards `message.content[].text`, `message.content[].thinking`, `tool_use.input.*` beyond literal `subagent_type` and `skill`, and `tool_result.content[]`.
- A cybersec unit test (`activity_entry_carries_no_body_fields`) JSON-serializes an entry and asserts none of the forbidden words appear.
- An integration test plants forbidden strings in synthetic JSONLs and asserts they never reach the serialized vec.

Adding a body-content field would require modifying the struct definition — a change visible in code review that breaks the cybersec test. Defense in depth.

*Since v0.6.*

---

## 7. Undo / redo for canvas operations

50-op linear undo stack covering node-move, node-resize, edge-create, edge-delete, edge-reconnect. `mod+z` / `mod+shift+z` / `mod+y`. Suppress counter prevents re-recording during replay.

**Deliberately excludes dispatch actions** — those write to `session-registry.yaml`, your actual project state. Undoing "Pause framedeck-pm" would silently rewrite intent. Use the Reset button to manually return to `idle`.

*Since v0.5.*

---

## 8. Keyboard-first

Every action has a shortcut. Cmd/Ctrl + O / R / Z / Shift+Z / Y / S / F / 0 for the essentials. Bare keys `?` (shortcuts help), Shift+C (concerns view), Esc (clear selection), Arrow keys (pan canvas). Input-focus aware — typing in the sidebar filter doesn't trigger shortcuts.

Press `?` anytime to see the platform-aware list.

*Since v0.5.*

> **TODO (user-action):** Screenshot of the ShortcutsHelp overlay. Path: `landing/img/feature-shortcuts.png`.

---

## 9. Concerns view — see your agent stack's DONE_WITH_CONCERNS log inside the app

Reads `<canvas-root>/.agent-context/concerns.md` and renders structured entries (phase, specialist, body, raised-at, tags). Filter by phase or specialist. Useful for any PM-pattern agent system that uses the standard concerns.md convention.

Path-guarded (`is_path_within` enforces containment under canvas root) and size-capped at 1 MB. No write surface added.

*Since v0.5.*

---

## 10. Tauri 2 — small, native, fast

~8 MB Windows installer target. Webview2 / WKWebView / WebKitGTK. 25 IPC commands. Cargo + bun build. No Node runtime bundled. Cold start under a second on the user's stack.

Compare with Electron-based competitors at 80-150 MB.

*Since v0.1.*

---

## Coming in v1.0+

- Multi-canvas tabs (open multiple agents-roots at once)
- Auto-update via `tauri-plugin-updater` (gated by code signing)
- MCP-based dispatch (hard-kill semantics — currently fire-and-forget terminal spawn)
- OS notifications on agent completion
- Native parsing for non-Claude agent formats (AutoGen / CrewAI / AgentScope)
- Pro tier: realtime collab via yjs (the `createYjsAdapter` facade in canvas-core is ready)
