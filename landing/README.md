# crewmap landing page

This directory contains the **static landing page scaffolding** for crewmap, shipped in v0.7. No public hosting yet — these files live on disk for local preview and host-anywhere flexibility when v1.0 ships.

## What's here

```
landing/
├── README.md         (this file)
├── index.html        Single-page landing — open in any browser
├── styles.css        Pure CSS, mobile-responsive, dark + light auto
├── hero.md           Hero copy (headline + sub + CTA)
├── features.md       Feature breakdown — references screenshots/ since v0.8
├── comparison.md     Long-form vs Emdash side-by-side
├── faq.md            FAQ
└── screenshots/      v0.8 captures from the production Tauri build
    ├── 01-welcome.png            (Welcome state before folder picked)
    ├── 02-canvas-claudeagent.png (Full canvas with ClaudeAgent loaded)
    ├── 03-topbar-livestatus.png  (Top-bar live status pills crop)
    ├── 04-sidebar-outline.png    (Sidebar outline tree crop)
    └── 05-canvas-frames.png      (Canvas frames crop)
```

**No build step.** No npm install. No framework. The entire landing is `index.html` + `styles.css` + a few referenced markdown files. Open `index.html` in a browser via `file://` and it renders correctly.

## Preview locally

### Option 1 — file://

```bash
# Windows
start C:/Users/eugin/projects/crewmap/landing/index.html

# macOS
open landing/index.html

# Linux
xdg-open landing/index.html
```

### Option 2 — local server (better for markdown link previews + CORS-safe asset references)

Any static-server will do. Pick one:

```bash
# Python (built-in everywhere)
cd landing
python -m http.server 8080
# → http://localhost:8080

# Bun
bunx serve landing -p 8080

# Node / npx
npx serve landing -p 8080

# Caddy
caddy file-server --root landing --listen :8080
```

## When you're ready to publish

The landing is intentionally framework-free so you can host it anywhere with zero build steps. Pick one path:

### A. Cloudflare Pages (recommended — fastest, free, your existing CF setup)

You already host `rayChem.alien-lee.com` via Cloudflare. Same flow:

```bash
# 1. Install wrangler if not present (~$0)
bun add -g wrangler   # or npm i -g wrangler

# 2. From the crewmap root:
wrangler pages deploy landing --project-name=crewmap --branch=main
```

CF generates a `*.pages.dev` URL immediately. Bind `crewmap.dev` once registered (see `LAUNCH_CHECKLIST.md` § Domain registration).

### B. GitHub Pages (free, ties landing visibility to GitHub repo visibility)

```bash
# After the repo is public on GitHub:
# Settings → Pages → Source: deploy from a branch
# Branch: main · Folder: /landing
```

Custom domain via `landing/CNAME` (file content: `crewmap.dev`).

### C. Vercel (free hobby tier — same as Pages but with edge functions if needed later)

```bash
bunx vercel --cwd landing
```

### D. Plain S3 / R2 / static bucket

```bash
# Cloudflare R2 (free egress)
wrangler r2 object put crewmap-landing/index.html --file landing/index.html
wrangler r2 object put crewmap-landing/styles.css --file landing/styles.css
# ... repeat for all files. Or use rclone for a recursive sync.
```

All four paths support your existing free-first preference per the user memory.

## What's still TODO before publishing

**v0.8 status:** 5 baseline screenshots captured (see `screenshots/`). These cover the welcome state, the full canvas, the live-status pills, the outline tree, and the canvas frames region — enough to convey "the app is real" on the landing page.

**Still TODO for v1.0 launch-quality polish (DEFERRED):**

1. `screenshots/feature-dispatch.png` — DispatchActions row in DetailPane with one PM selected. (v0.8 attempt couldn't reliably automate the click-to-select flow; this needs a manual capture.)
2. `screenshots/feature-edge-picker.png` — EdgeTypePicker popover mid-edge-draw.
3. `screenshots/feature-monitor.png` — close-up of a node with green pulse + ActivityTimeline (requires an active Claude Code session for the pulse to be live).
4. `screenshots/feature-shortcuts.png` — the ShortcutsHelp `?` overlay.
5. `screenshots/comparison-emdash.png` — Emdash Kanban screenshot of the same system (install Emdash temporarily; out of scope for v0.8 to keep the cycle single-app).
6. `screenshots/og-card.png` — 1200×630 Open Graph card. Recommend: dark background + brand-dot pulse + "crewmap — design your Claude Code agent system. Watch it run."

Capture tips:

- Run `bun run tauri:dev` against a real agents-root (`C:/Users/eugin/Documents/ClaudeAgent/` works) for authentic screenshots.
- Use the dark theme for hero / feature shots (matches the landing's dark default).
- Run `pngquant --quality 65-85 in.png -o out.png` on every PNG before committing.
- Don't burn time on icon design — use the existing app icon (already in `src-tauri/icons/`).
- **Privacy:** crop every screenshot so the title bar and file-explorer breadcrumbs don't expose user-identifying paths or email. v0.8's `01-welcome.png` and `02-canvas-claudeagent.png` were captured against the maximized window — they show only the in-app UI, not Windows chrome with path-bar.

## Why no React / Vue / Astro / Eleventy

By design:

- **Zero build step.** No CI complexity, no node_modules drift, no breakage during a Tauri-CLI-update cycle.
- **Host anywhere.** Plain HTML + CSS deploys to every static host on earth with the same files.
- **Future-proof.** A 5-year-old static HTML page still works. A 5-year-old React-with-Webpack landing requires a migration.
- **Faster than any SSG could be.** No JS payload until/unless we choose to add it.

If you ever need interactivity (e.g. a comparison-slider widget, a video embed with custom controls), drop a single inline `<script>` block in `index.html`. Don't reach for a framework unless the page grows past 5 sections.

## Roadmap for the landing

- **v0.7** — content + scaffolding, no images. Shipped 2026-05-21.
- **v0.8** (this cycle) — 5 baseline screenshots captured from the production Windows build. Shipped 2026-05-21. Landing references real screenshots now (not placeholders).
- **v0.9** — copy polish after code-signing budget decision; add or remove "unsigned binary" caveats; signing infrastructure scaffolded.
- **v1.0** — domain registered, CF Pages bound, OG card finalised, remaining 6 polish screenshots captured, launch.

## Cross-references

- `../README.md` — the project's main README (also Emdash-positioned).
- `../LAUNCH_CHECKLIST.md` — the v1.0 gate runbook (domain, signing, OAuth rotation, etc.).
- `../architecture-report.md` — locked design decisions referenced in `features.md`.
- `C:/Users/eugin/Documents/claude report/research/emdash-deep-dive-2026-05-21.md` — source for the comparison framing.
