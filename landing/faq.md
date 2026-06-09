# FAQ

<!--
  Pre-launch FAQ. Focused on the questions a Claude Code user would ask
  before downloading. Re-evaluate at v1.0 once we have real user telemetry.
-->

## Is crewmap free?

Yes. v0.x and v1.0 are free + open source. License will be MIT or Apache-2.0 (decided at v1.0 launch). A future Pro tier may add realtime collab via `yjs` (the `createYjsAdapter` facade in canvas-core is already wired); the local-first single-user experience stays free forever.

## Does crewmap run agents itself?

No. Crewmap is design-time + observation-time. To execute a PM, click Fire on a PM node — crewmap opens your normal terminal at that PM's project directory with `claude` queued. The agent runs in the terminal you already use. crewmap does not spawn a child process it owns.

For parallel + isolated execution, use **Emdash** (YC W26) alongside crewmap. They compose. See [comparison.md](comparison.md).

## Can it read my Claude Code chat history?

The v0.6 live-monitor reads `~/.claude/projects/<encoded-canvas-root>/*.jsonl` to drive the pulse rings and activity timeline. **But only metadata crosses the IPC boundary** — timestamps, tool names, subagent_type literals, skill slugs, error flags, session UUIDs. No prompt text, no assistant responses, no tool inputs, no thinking blocks.

Enforced at the type level (`ActivityEntry` struct has zero body-content fields), at parser level (`scan_session` deliberately drops body fields), at unit-test level (cybersec test JSON-serializes an entry and asserts no forbidden words appear), and at integration-test level (plants forbidden strings in synthetic JSONLs, asserts they never leak).

Adding a body-content field would require a code change that surfaces in review and breaks the cybersec test. Defense in depth.

## What folder do I point it at?

Any folder containing one or more of: `builders/`, `quality/`, `research/`, `specialty/`, `_routines/`, `_meta/`, `.claude/agents/`, or `session-registry.yaml`. Crewmap scans the tree, classifies every `skill.md` (and `_routines/routine-*.md`), and draws the canvas.

Common targets:
- `~/Documents/ClaudeAgent/` — the user's main agent stack
- `~/.claude/agents/` — if you use Claude Code's per-project agents convention
- Any sub-project that has its own PM team layout

## What does it cost to host my agent system in crewmap?

Nothing. crewmap is local-first. SQLite at OS app-data-dir. The filesystem is the source of truth. Deleting the SQLite cache is non-destructive (next open re-scans). No telemetry. No cloud. No login.

## Does it work on macOS / Linux / Windows?

All three.
- **Windows 10+** — primary platform (the maintainer's daily driver). Webview2.
- **macOS 12+** — universal binary (arm64 + x86_64). WKWebView.
- **Linux Ubuntu 22.04+** — AppImage best-effort. WebKitGTK.

v0.7 ships from source only (`bun run tauri:build`). v1.0 will ship pre-built `.exe` / `.dmg` / `.AppImage` from GitHub Releases.

## How does crewmap compare to Emdash?

Different axes. crewmap is the canvas / IDE for your agent system. Emdash is the parallel-execution runner.

| | crewmap | Emdash |
|---|---|---|
| Canvas / topology view | yes | no |
| Edits your `.claude/agents/` files | yes | no |
| Parallel worktree execution | no | yes (core IP) |
| Multi-provider (Codex, Gemini, etc.) | Claude Code first | 27 providers |
| Live agent monitor | yes (metadata only) | yes (full terminal) |

Use both. See [comparison.md](comparison.md) for the long-form.

## How does crewmap compare to Claude Code's own agent system?

Crewmap is a *viewer* + *editor* for Claude Code agent systems. It does not replace Claude Code — it complements it. Without Claude Code (and its `~/.claude/projects/` log dir), the live monitor has nothing to tail. With Claude Code, crewmap turns your `builders/` tree into a visual operating room.

## Will it support non-Claude agent formats (AutoGen, CrewAI, AgentScope)?

Maybe at v1.5+. The Claude-Code-first wedge stays focused for v1.0. If the file-pattern detector finds enough commonality with another framework's conventions, native support is a 1-2 cycle add — but per the architecture-report.md, "deepen Claude Code; don't broaden providers" is the current bet.

## Can I edit my `skill.md` files inside crewmap?

You can **open** a skill.md in your default editor from the DetailPane button (read-only contract — crewmap doesn't write to skill.md files). Edits in your editor are picked up by the file watcher and refresh the canvas automatically (200ms debounce).

In-app editing of skill.md is not on the v1.0 roadmap. The read-only contract is load-bearing for the cybersec review — widening it would require a fresh security pass.

## I draw an edge — does it modify my filesystem?

No. User-drawn edges are persisted to crewmap's local SQLite cache (`source='user'` row). They survive re-scans because the scanner only wipes derived edges (`source='derived'`). The agent files themselves are untouched.

The only write surfaces from crewmap to your filesystem are:
- `<root>/session-registry.yaml` — via Fire / Pause / Resume / Kill / Reset (atomic-by-rename)
- `<crewmap-app-data>/crewmap.db` — its own SQLite cache

## What if my agent system is huge — 1000+ files?

Scanner walks the tree with `walkdir` and skips `node_modules/` / `target/` / `_vendor/` / etc. On the maintainer's 86-node / 80-edge real stack, scans complete in ~23 ms. For 10× that size (~860 nodes), scanning is still sub-300 ms. v1.0+ may add an incremental scan path if pathological cases surface (a v0.2-era concern is logged).

The live-monitor cache is in-memory, mtime-incremental. 100+ active sessions could lag — v0.7+ may promote it to SQLite if that becomes common.

## Is there a license?

TBD pending v1.0 launch. Leading candidates: MIT (matches the framedeck precedent) or Apache-2.0 (matches Emdash / the broader OSS-agent-tools convention). Decision logged in `LAUNCH_CHECKLIST.md`.

## Where do I report bugs / request features?

At v1.0, on GitHub Issues at `github.com/eugine8248/crewmap` (handle confirmed available, not yet created — gated by OAuth secret rotation per `LAUNCH_CHECKLIST.md`).

Pre-v1.0: email or DM the maintainer.

## Does crewmap collect telemetry?

No. Zero analytics, zero phone-home, zero login. The app is local-first. The only network call is the eventual auto-update check (deferred to v0.9+, gated by code signing).

## Can I run crewmap on a remote machine via SSH?

No. crewmap is a desktop GUI. Emdash has SSH remote execution; crewmap does not. Run crewmap locally and point it at a mounted remote folder (SSHFS / SMB) if you need that workflow.

## What is canvas-core?

`@crewmap/canvas-core` is a sibling npm package at `../canvas-core/` containing geometry-only `<BaseNode>`, `<Frame>`, `<EdgeWithLabel>` primitives over `@xyflow/react`. Shared with framedeck. Stayed at v0.1.0 across v0.1 → v0.6 of crewmap (no canvas-core changes needed for any of those cycles).

## I'm a video editor / non-developer — is crewmap for me?

Maybe. crewmap is built by a video editor, partly to solve the maintainer's own director→editor handoff pain. The canvas metaphor maps to NLE workflows naturally. But the *content* of the nodes is currently Claude Code agent files — if you're not already running Claude Code with a PM-team agent system, crewmap won't have much to render.

If you're a Claude Code user *and* an editor: yes, this is exactly the IDE you're looking for. Try it.

## Is there a roadmap?

Yes — see the Roadmap section in the [README](../README.md#roadmap) and the [LAUNCH_CHECKLIST.md](../LAUNCH_CHECKLIST.md) for the v1.0 gate.

Short version:
- **v0.7** (this) — content + scaffolding (no public surface yet)
- **v0.8** — Releases pipeline dry-run validation
- **v0.9** — code-signing budget event
- **v1.0** — public launch (GitHub push + domain + PH/HN)
