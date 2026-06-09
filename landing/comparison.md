# crewmap vs Emdash — side-by-side

<!--
  Long-form comparison page. Companion to features.md.
  Sourced from C:/Users/eugin/Documents/claude report/research/emdash-deep-dive-2026-05-21.md
  Position: COMPLEMENTARY, not competitive. Crewmap = design + observe.
  Emdash = execute. Use both.
-->

## TL;DR

| | crewmap | Emdash |
|---|---|---|
| **Primary metaphor** | Canvas — spatial graph | Kanban + tabbed terminals |
| **What you do with it** | **Design** an agent system. **Observe** what's live. | **Run** agents in parallel, isolated worktrees. |
| **Agent unit of work** | A persistent named role wired to other roles | A run of work in a git worktree |
| **Edit agent definitions in-app?** | Yes — frontmatter visible, edges drawable, fire / pause / kill writes to `session-registry.yaml` | No — agents are auto-detected; defs are black boxes |
| **Multi-agent topology** | First-class (dispatch / handoff / escalation edges) | None — every run is independent |
| **Live agent monitoring** | Pulse ring per node + activity timeline (metadata only) | Terminal tab per agent + Kanban column |
| **Runtime / execution** | Does not run agents. Fires them in your normal terminal. | Owns the execution surface (worktrees, providers, PRs) |
| **Provider scope** | Claude Code first-class. Framework-agnostic for any file-based agent system. | 27 CLI agents auto-detected (Claude Code, Codex, Gemini, Cursor, Aider, etc.) |
| **Shell** | Tauri 2 (~8 MB installer target) | Electron (~80-150 MB) |
| **Issue tracker integration** | No (out of scope — different axis) | Linear, GitHub Issues, Jira, Asana, GitLab |
| **PR review surface** | No | Yes (Monaco diff inside the app) |
| **SSH remote execution** | No | Yes |
| **Background execution when closed** | n/a (doesn't execute) | No — close app, agents die |
| **License** | TBD at v1.0 (likely MIT or Apache-2.0) | Apache-2.0 |
| **Funding** | Solo OSS, no monetization | YC W26 batch |
| **Distribution** | Pre-launch (v0.7); v1.0 ships via GitHub Releases + crewmap.dev | 4.5k stars, 60k downloads, daily ship cadence |

---

## Use both. Here's how they compose.

```
                    ┌─────────────────────────────────┐
                    │  YOUR AGENT STACK ON DISK       │
                    │  ~/Documents/ClaudeAgent/       │
                    │  ├ builders/                    │
                    │  │  └ marketing-agent-pm/       │
                    │  ├ quality/                     │
                    │  │  └ qa-pm/                    │
                    │  ├ session-registry.yaml        │
                    │  └ .agent-context/              │
                    └────────────┬────────────────────┘
                                 │
                  ┌──────────────┴──────────────┐
                  ▼                             ▼
        ┌─────────────────┐           ┌──────────────────┐
        │    crewmap      │           │     Emdash       │
        │                 │           │                  │
        │ DESIGN — see    │           │ EXECUTE — spawn  │
        │ the topology.   │           │ parallel runs in │
        │ Edit edges.     │           │ git worktrees.   │
        │ Fire a PM into  │           │ Kanban-track     │
        │ a new terminal. │           │ working/done.    │
        │                 │           │                  │
        │ OBSERVE — tail  │           │ Kanban view per  │
        │ ~/.claude/      │           │ task. PR diffs   │
        │ projects/ for   │           │ in Monaco. SSH   │
        │ pulse rings.    │           │ to remote box.   │
        │ Metadata only.  │           │                  │
        └─────────────────┘           └──────────────────┘

  Both read ~/.claude/projects/*.jsonl. Crewmap reads metadata only.
  Emdash owns its task DB at ~/.config/emdash/emdash.db.
  Neither tool steps on the other's storage.
```

---

## Why "kanban vs canvas" is the real frame

Per the emdash-deep-dive research (2026-05-21):

> "Emdash is a **terminal-tab + Kanban-board ADE** (Electron + SQLite) that orchestrates 27–28 CLI coding agents in parallel git worktrees. ... Their UI is **task-centric, not architecture-centric** — agents are *runs of work* (Kanban cards across working/idle/finished), not *named persistent roles you wire together on a canvas*."

The deep-dive's verdict on the architectural absence in Emdash:

> "No canvas / node / graph view. The defining absence. Crewmap is a 2D plane where agents are spatial citizens. Emdash is a linear list of tabs + a Kanban."

> "No design-time agent authoring. Emdash *runs* agents auto-detected from your machine. It does not let you author `.claude/agents/*.md` files, edit skills, or compose a team. Crewmap reads + writes those files — Emdash treats them as black boxes inside the CLI."

> "No multi-agent topology / handoff representation. No edges, no orchestrator→subagent visualization, no 'Master Agent calls website-builder-pm which calls writer.' Emdash treats every agent run as independent."

These are not Emdash bugs. Emdash is *deliberately* task-centric — that's the wedge they shipped. Crewmap is *deliberately* architecture-centric — that's the wedge crewmap shipped. They compose.

---

## What Emdash does that crewmap won't

These are concessions, not gaps:

- **Parallel worktree execution.** Emdash's core IP. ~500-1000ms task startup via pre-cached worktrees. Crewmap should never try to *run* agents — only *visualize* and *author* them.
- **27-provider breadth.** Emdash auto-detects Claude Code, Codex, Gemini, Cursor, Aider, and 22 others. Crewmap is Claude-Code-first and stays so. Don't broaden providers; deepen Claude Code.
- **Issue-tracker → task plumbing.** Linear / Jira / GitHub-Issues / Asana as task sources. Separate axis from canvas.
- **CI/CD + PR view inside the app.** Editor-class polish; takes a year to build right.

---

## What crewmap does that Emdash won't (the wedge)

- **The canvas itself** — 2D plane, edges, frames, topology.
- **Design-time editing of `.claude/agents/` and `skill.md`** — frontmatter visible in DetailPane; edges persist to SQLite; status writes to `session-registry.yaml` (the only write target — read-only contract narrowed in v0.4).
- **Framework-agnostic file reading** — reads `.claude/agents/`, `skills/`, `_meta/`, `_routines/`, `session-registry.yaml`, `concerns.md`. Doesn't require a config file from you.
- **Edges + topology** — Master Agent → subagent → sub-subagent rendered as actual lines. The architecture is the UI.
- **Tauri lightness** — ~8 MB installer target. Real differentiator on a side-quest scale tool that lives in your dock for years.
- **Privacy posture as a feature** — the live monitor never sees prompt or response bodies. Structurally enforced. (Emdash by necessity surfaces full prompt + response inside its terminal tabs — that's *its* job.)

---

## Side-by-side screenshots

> **TODO (user-action):** Render two screenshots in the same browser viewport:
> 1. `landing/img/comparison-crewmap.png` — crewmap canvas with 5+ nodes, ring pulses on 1-2 PMs, DetailPane showing ActivityTimeline.
> 2. `landing/img/comparison-emdash.png` — Emdash Kanban with the same agent system represented as 5+ cards across columns.
>
> Crop to the same aspect ratio so they compose cleanly side-by-side in the landing page CSS grid. Recommended 1200×750 each, exported at 2x for retina.

---

## Future interop: crewmap can read `.emdash.json`

A latent integration play — if crewmap detects an `.emdash.json` in the agents-root, it could surface "this canvas is also runnable in Emdash, here's your worktree" as a TopBar chip. Cheap interop converts a competitor into a substrate.

Not shipped in v0.7. Logged for v1.0+ if user demand surfaces.

---

## Sources

This comparison page is sourced from `C:/Users/eugin/Documents/claude report/research/emdash-deep-dive-2026-05-21.md`, which cites the Emdash GitHub repo, Show HN thread, Y Combinator profile, and 5+ independent reviews. Re-fetch the deep-dive for the full source list and 4-week defense timeline.
