# Hero

<!--
  Hero block content. Edit copy here, then sync into `index.html` if you tweak.
  v0.7 scaffolding — no public hosting yet. CTA buttons point to source-build
  instructions until v1.0 ships Releases.
-->

## Headline

**Design your Claude Code agent system. Watch it run.**

## Sub-headline (positioning vs Emdash)

> Emdash *runs* your agents. **Crewmap is where you *design* them — and where you watch them run.** Use both.

## Body paragraph

crewmap is a Tauri 2 desktop canvas that reads any `.claude/` agent directory and renders it as a live wiring diagram. PMs as parent frames, specialists nested inside, dispatch / handoff / escalation as arrows. Fire a PM from the canvas, pause / resume / kill it, and watch each node's pulse ring light up green while its agent is live.

**Privacy by construction:** the live monitor tails `~/.claude/projects/*.jsonl` for metadata only — timestamps, tool names, skill slugs. No prompts, no responses, no tool inputs ever cross the IPC boundary. Enforced at the type level plus a cybersec unit test.

## Call to action (primary)

**v0.7 status:** content + scaffolding cycle. No public binaries yet. Build from source today:

```bash
git clone <repo-url>  # available at v1.0
cd crewmap
bun install
bun run tauri:dev
```

## Call to action (secondary)

[See it compared to Emdash →](comparison.md) · [Full feature list →](features.md) · [FAQ →](faq.md)

## Placeholder: hero screenshot

> **TODO (user-action):** Add a hero screenshot — recommend the user's actual ClaudeAgent canvas at ~1600×900 with at least 4 PM frames visible, one PM with a green pulse ring, and the ActivityTimeline panel open in DetailPane.
> Path: `landing/img/hero-canvas.png`
> Optimization: `pngquant --quality 65-85 hero-canvas.png -o hero-canvas.png` after capture.

## Placeholder: hero animation (optional)

> **TODO (user-action):** Replace the static screenshot with a ~15s screen-capture GIF showing: (a) Folder picker → canvas renders, (b) Click PM → DispatchActions row appears, (c) Click Fire → terminal opens → ring pulses green within 10s. Keep under 4 MB or convert to an mp4 + `<video autoplay muted loop>`.
> Path: `landing/img/hero-demo.gif` or `landing/img/hero-demo.mp4`
