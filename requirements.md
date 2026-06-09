# Project Requirements — crewmap

**Date:** 2026-05-21
**Mode:** Approval
**Source:** Synthesized by requirements-gatherer from
  - `C:/Users/eugin/Documents/claude report/research/agentboard-discovery-2026-05-21.md`
  - User's existing master-agent stack at `C:/Users/eugin/Documents/ClaudeAgent/`
  - Memory entries (free-first budget pref, Tauri Path A queued for framedeck, Windows-EPERM lesson)

---

## Project Purpose

A **node-based visual canvas** for designing, running, and observing local-first Claude Code agent systems. Reads the user's existing `.claude/agents/`, `skills/`, and `session-registry.yaml` files and renders them as a live wiring diagram: PMs as parent nodes, specialists as nested children, categories as colored frames, dispatch relationships as arrows, session status as animated pills.

**The wedge:** Figma for `.claude/` directories. Where competitors (Emdash, Viberia, Agent Flow, AgentsRoom) are list/kanban/terminal/read-only, crewmap is canvas-first, framework-agnostic, design-time editable, local-first.

**Success at launch:** v0.1 read-only viewer ships in 2-3 weeks, the user replaces "read session-registry.yaml in text" with "open the board" as their default situational-awareness UI for the agent stack. v0.2 adds live status + editing + dispatch in 5-7 weeks total.

---

## Target Users

- **Primary (N=1 validation):** the user themself, running 13 PMs + 58 specialists + escalation/breach flows + session-registry across 6+ projects (framedeck, taskpulse, rayChem, gitaudit, marketing-agent-pm, budget-analyzer-pm).
- **Secondary:** solo developers and small teams running Claude Code subagent systems. Anthropic's Agent View shipped 2026-05-11 — the audience is real and growing.
- **Profile:** technical, comfortable with YAML and CLI, want a spatial view of their agent topology that they can edit by hand.
- **Not the target:** non-technical PMs (Runtime's lane), enterprise compliance (Langfuse's lane), or in-app chat users (Emdash's lane).

---

## Target Platforms

- **Windows** — primary, the user's daily driver
- **macOS** — secondary, must work on Apple Silicon (M-series)
- **Linux** — tertiary, AppImage best-effort

Min versions: Windows 10+, macOS 12+, Ubuntu 22.04+
Architectures: x64 + arm64

---

## Core Features

### Must-Have (v0.1 — read-only viewer)
1. **Folder picker** — point crewmap at any directory; auto-detect `.claude/`, `builders/`, `quality/`, `research/`, `specialty/`, `session-registry.yaml`.
2. **Recursive scan** of the agents-root producing Nodes + Edges (polymorphic Node model — see Architecture Report data-model section).
3. **Auto-rendered canvas** with:
   - Category frames (4 colors for builders/quality/research/specialty)
   - PM nodes (large, named, with team-count badge)
   - Specialist child nodes nested inside PM frames
   - Routine nodes (distinct shape)
   - Spec/meta nodes (smaller)
   - Edges derived from frontmatter (`team:`, `dispatch:`, `handoff:`, `escalates_to:`) + folder containment
4. **Status pills** on each PM node — `idle / running / paused / done / failed` — read from `session-registry.yaml` once at scan time.
5. **Escalation markers** — visual badge on any node whose project has a non-empty `escalation.txt` or `breach-handoff.json`.
6. **Pan / zoom / drag-to-reposition** — using extracted canvas-core primitives.
7. **Layout persistence** — drag a node, position is saved to local SQLite cache keyed by file-path hash.
8. **Detail pane** — click a node → right-side panel shows: file path, frontmatter (formatted), body preview, last-session info.
9. **Refresh button** — re-scan + re-derive without restart.
10. **Read-only.** No file mutations in v0.1.

### Nice-to-Have (v0.2 — 5-7 weeks)
11. **Live status pulse** — chokidar/notify watch on `session-registry.yaml` → status pills update without manual refresh.
12. **Edge highlight** when a dispatch fires in the last N seconds (parsed from session log timestamps).
13. **Drag-to-rewire** — drag an edge from PM-A to specialist-X → on drop, write the change to the source skill's frontmatter, with a git-diff preview modal BEFORE write commits.
14. **Right-click "Open in editor"** — launches VS Code (or system default for `.md`) at the node's file path via `shell.openExternal`.
15. **Right-click "Add specialist"** — generates a SKILL.md scaffold from a template, inside the PM's `team/` directory.
16. **"Dispatch task" action** — click a PM node → input box → spawns a Claude Code session via the local CLI (mirrors Emdash's pattern; we hand off, we don't run our own runtime).
17. **Timeline drawer** — bottom panel with daily summary entries; click to jump-zoom to the relevant node.

### Out of Scope (v0.1 and v0.2)
- Multi-user real-time collab / Yjs sync (the canvas-core package includes the Yjs adapter but it is **off** in crewmap; reactivated only for paid tier in v1.0+)
- Cloud sync of layouts across machines (Pro tier, deferred)
- Hosted SaaS — pure local-first
- Agent execution runtime — crewmap dispatches to Claude Code; it does not own its own runtime
- Diff viewer / PR creation (Emdash's lane)
- Worktree management (Emdash's lane)
- Prompt versioning / eval harness (Langfuse's lane)
- Memory / RAG / vector DB (Letta's lane)
- Mobile companion app (deferred past v1.0)
- Native parsing of AutoGen / CrewAI / AgentScope formats (deferred to v1.5; `.claude/` is the de-facto standard the user lives in)
- Built-in chat UI — open the agent in the user's terminal of choice
- n8n-style workflow builder for arbitrary tools (CraftGen/AgentPilot lane)
- Auto-update server in v0.1 (manual install; auto-update added in v1.0 via tauri-plugin-updater)
- Code signing in v0.1 (will surface OS warnings; documented in README; deferred to v1.0 budget event)

---

## Framework

- **Choice: Tauri 2.x** (locked at Architecture)
- **Frontend stack:** React 18 + Vite + TailwindCSS + `@xyflow/react` v12 (via `@crewmap/canvas-core`)
- **Backend stack:** Rust (Tauri commands in `src-tauri/src/commands/`)
- **Why Tauri over Electron:**
  1. **Bundle size:** Tauri baseline ~3-5MB Mac / 5-8MB Win vs Electron's 80-150MB. Crewmap is a side-quest to framedeck — small is a feature.
  2. **Precedent:** callmap (the user's existing Tauri app at `C:/Users/eugin/projects/callmap/`) is the canonical reference. Same `src-tauri/Cargo.toml` shape, same `@callmap/core` + `@callmap/desktop` package split pattern.
  3. **Framedeck Path A:** queued as Tauri (per memory). Building crewmap in Tauri shares the wrapper learning across both products.
  4. **OS-API access:** Tauri 2's plugin ecosystem covers everything we need — `tauri-plugin-fs`, `tauri-plugin-dialog`, `tauri-plugin-shell` for VS Code launch, `tauri-plugin-notification`, `notify` crate for file watching.
  5. **Mobile path future:** Tauri 2 mobile is a real upgrade path (deferred past v1.0 but the door stays open).
- **Risk acknowledged:** Rust ecosystem for YAML parsing is less mature than Node; we use `serde_yaml` which is solid. Front-matter parsing uses `gray-matter` in JS (renderer side, after Rust ships the raw file text).

---

## Phases

This cycle: **Discovery → Design → Architecture-Gate**.
Next cycle (post-approval): Build → QA → Package.

---

## Design Preferences

- **Visual style:** dark canvas (default), light mode supported, follow OS theme by default.
- **Color palette:** steal from framedeck (warm dark grays + accent + category-frame swatches). Category frames use the 4 framedeck-style swatch colors (one per category: builders / quality / research / specialty).
- **Reference apps:** Figma (canvas behavior), framedeck itself (frame/swatch language), callmap (Tauri shell pattern + sidebar/main split), Blender (category-as-frame metaphor).
- **No splash screen, no onboarding wizard in v0.1** — first-run UX is "click folder picker → see canvas". Trust the user.

---

## Connectivity

- **Fully offline-capable.** No network calls in v0.1 / v0.2.
- No telemetry, no crash reporter, no analytics in v0.1.
- v1.0 may add opt-in error reporting (sentry-style); deferred.

---

## File System Access

- **Read:** recursive read of the agents-root for `*.md` (skill files) + `*.yaml` (registries) + `*.txt` (escalation markers) + `*.json` (breach handoffs).
- **Write (v0.1):** SQLite database in app-data-dir ONLY. NO writes to user files in v0.1.
- **Write (v0.2):** with explicit git-diff preview modal: rewrite frontmatter of a skill file when an edge is dragged + dropped. Scaffold a new SKILL.md when "Add specialist" is invoked.
- **Watch:** `session-registry.yaml` (live status pulse, v0.2 onwards).
  Also watch `<root>/**/*.md` if v0.2 enables auto-refresh on external edit.
- **Drag-drop:** drop a folder onto the window → treat as agents-root.

File-system path safety: all path operations go through `paths.ts` helper. NO `__dirname` math in handlers. NO bare absolute paths in business code.

---

## OS Integration

- **System tray:** NOT in v0.1. Add in v1.0 if user requests.
- **Native application menu:** YES (File → Open Folder, View → Refresh, Help → About).
- **Native notifications:** YES — on escalation marker appearance, on status transition (running → failed). Behind `shell.notify()` wrapper.
- **Auto-launch on startup:** NOT in v0.1.
- **Global keyboard shortcuts:** local only (within window) in v0.1. Cmd/Ctrl+O for Open Folder, Cmd/Ctrl+R for Refresh, Cmd/Ctrl+F for Search.
- **Deep links:** NOT in v0.1. (Future: `crewmap://open?path=...`.)

---

## Auto-Update

- **NOT in v0.1.** User manually downloads new releases from GitHub Releases.
- v1.0 plans: tauri-plugin-updater pointing at GitHub Releases manifest. Requires code-signing (budget event).

---

## Local Database

- **SQLite** (rusqlite via `tauri-plugin-sql` OR direct rusqlite — decided at Architecture Report)
- **Role:** CACHE + LAYOUT STORAGE ONLY. The file system IS the source of truth.
- **Stored:** Node records (one per skill file, indexed by filePath hash), Edge records (derived from scan), Layout records (x/y/w/h per nodeId), Canvas records (one per agents-root the user has opened).
- **Location:** Tauri app-data-dir, `crewmap.db`.
- **NOT stored:** body text of skill files (re-read on demand to avoid stale cache). Frontmatter is cached (small, used for filtering).

---

## External APIs

- **None in v0.1.**
- v0.2 dispatches to Claude Code via `tauri-plugin-shell` spawn — that is a *child process*, not an API.

---

## Authentication

- **None in v0.1 / v0.2.** Local-first single-user app.
- v1.0 Pro tier (cloud sync) would add auth — deferred entirely.

---

## Packaging & Distribution

- **Direct download from GitHub Releases.** No app stores in v0.1.
- **Code signing:** deferred. The unsigned installer will trigger OS Gatekeeper / SmartScreen warnings on first install — documented in README.
- **Notarization (macOS):** deferred — same as signing.
- **Auto-update:** deferred (see above).
- **Bundle targets:**
  - Windows: NSIS installer + portable `.exe`
  - macOS: `.dmg` (universal binary — both arm64 + x86_64)
  - Linux: `.AppImage`

---

## Timeline & Constraints

- **Architecture phase budget:** 3-5 days (this cycle).
- **v0.1 Build budget:** 2-3 weeks (assumes canvas-core extraction completes in 1 week up front).
- **canvas-core extraction:** a *prerequisite* Build-phase task. ~1 week, paid back to framedeck (improves framedeck testability).
- **Bundle size budget:** ≤ 20 MB on Windows, ≤ 15 MB on macOS (Tauri baselines + chosen plugins).
- **Cold-start budget:** ≤ 2s window-visible, ≤ 4s canvas-populated for the user's actual 13-PM/58-specialist stack.
- **No hard external deadlines.** PH/HN launch is v1.0, deferred 10-12 weeks out.

---

## Constraints inherited from memory

- Use `bun install`, not `npm install` (Windows EPERM trap)
- Do NOT use `npm run X` background tasks (silent-fail trap); call `npx tsx watch` / `npx vite` directly
- READ-ONLY on framedeck source in this cycle — canvas-core extraction is a NEXT-cycle Build task
- DO NOT push to GitHub in this cycle — local Architecture only
- OAuth secret rotation interrupt does NOT apply to crewmap directly (no OAuth in v0.1) — flagged only if v1.0 adds GitHub OAuth for Pro tier

---

## HANDOFF-STATE: DONE_WITH_CONCERNS

**Concerns** (logged to `.agent-context/concerns.md`):
- Name `crewmap` has SEO collision risk on `.com / .co` with HR/maritime tools. Mitigation: `crewmap.dev` canonical + disambiguating tagline.
- Scanner walks full tree on every open — fine for v0.1, will need incrementalization at 1000+ file scale (v1.0 work).

**Decisions for downstream specialists:**
- framework: tauri
- frontend: react + vite + tailwindcss + @xyflow/react via @crewmap/canvas-core
- backend: rust
- database: sqlite (cache only; FS is source of truth)
- target_platforms: windows (primary), macos, linux (best-effort AppImage)
- dark_mode: true (system preference)
- system_tray: false (deferred)
- auto_update: false (deferred)
- auth: none

**Next specialist (ux-designer)** must:
- Read this file in full + the Discovery proposal
- Spec the windows + view structure (likely one main window + preferences modal)
- Spec the component map: BaseNode wrapper + PmContent / SpecialistContent / CategoryFrame / RoutineContent / SpecContent + DetailPane + Sidebar + Toolbar + FolderPickerModal + AboutDialog
- NOT generate the Claude Design pixel comps in this cycle — only the structural ux-flow.md + component-map.md, since this cycle ends at the Architecture Gate (visual design comes in the Build cycle)
