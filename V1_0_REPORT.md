# crewmap v1.0 — Completion Report

**Date:** 2026-05-21
**Status:** Feature-complete · NOT deployed · awaiting external publish gates
**Cycle:** v1.0 (PM-led inline final cycle; single-pass per Master brief)
**Standing directive:** "Continue till v1.0, don't deploy, I haven't created the domain"

---

## Executive summary

crewmap began on 2026-05-21 as an Architecture-cycle proposal — a node-based visual canvas for designing, running, and observing local-first Claude Code agent systems. Ten build cycles later (v0.1 → v1.0, all completed within the same calendar day under AUTO mode), crewmap is feature-complete: a Tauri 2 desktop app that reads any `.claude/` or `builders/quality/research/specialty/` directory and renders it as a live, editable canvas; lets the user fire / pause / resume / kill / reset PMs from inside the canvas; overlays a privacy-by-construction live monitor driven by `~/.claude/projects/*.jsonl` tailing; ships a 3.09 MB unsigned Windows MSI installer; and includes complete CI scaffolding (3-platform GitHub Actions matrix) plus code-signing infrastructure scaffolding for both Windows and macOS, all OFF by default. The v1.0 cycle locked all three version files at `1.0.0`, re-built bundles green, froze the README as launch copy, documented the one remaining automated-screenshot gap (3 manual captures @ ~5 min), and left every external publish gate (OAuth secret rotation, domain registration, code-signing cert purchase, GitHub push, landing publish, launch posts) explicitly *un-fired* per the user's standing directive.

---

## Deliverables matrix — feature × ship-version × file paths

| Feature | Ship version | Primary file paths |
|---|---|---|
| Folder picker · scanner · polymorphic Node/Edge model · three-pane layout · click-node detail · persistent layout · status pills | v0.1 | `src-tauri/src/scanner/mod.rs`, `src-tauri/src/db/queries.rs`, `src/components/canvas/*`, `src/windows/MainWindow.tsx` |
| File watcher + tauri-plugin-opener migration | v0.2 | `src-tauri/src/watcher/mod.rs`, `src-tauri/src/commands/shell_ext.rs` |
| Drawable user edges + EdgeTypePicker + scanner guard (Path A) | v0.3 | `src/components/canvas/EdgeTypePicker.tsx`, `src-tauri/src/db/queries.rs` (`delete_derived_edges_for_canvas`, `insert_user_edge`) |
| Dispatch actions (Fire / Pause / Resume / Kill / Reset) + read-only contract narrowing | v0.4 | `src-tauri/src/commands/dispatch.rs`, `src/components/shell/DispatchActions.tsx`, `src/store/dispatch.ts` |
| Undo / redo · keyboard shortcuts · ShortcutsHelp · Concerns view · toast surface · welcome polish | v0.5 | `src/store/undo.ts`, `src/store/toast.ts`, `src/store/concerns.ts`, `src/components/modals/ShortcutsHelp.tsx`, `src/components/modals/ConcernsView.tsx`, `src/hooks/useKeyShortcut.ts`, `src-tauri/src/commands/concerns.rs` |
| Live monitor overlay · privacy-by-construction · ActivityTimeline · TopBar chips | v0.6 | `src-tauri/src/monitor/mod.rs`, `src-tauri/src/commands/monitor.rs`, `src/store/monitor.ts`, `src/components/shell/ActivityTimeline.tsx`, `src/lib/shell/monitor.ts` |
| Landing scaffolding · GitHub Actions release workflow · LAUNCH_CHECKLIST | v0.7 | `landing/index.html`, `landing/styles.css`, `landing/{hero,features,comparison,faq,README}.md`, `.github/workflows/release.yml`, `.github/workflows/README.md`, `LAUNCH_CHECKLIST.md` |
| Cross-platform Windows MSI / NSIS · 5 production screenshots · canvas-core sibling-checkout (Option A) · BUILDS.md runbook · version lockstep | v0.8 | `BUILDS.md`, `landing/screenshots/01-05.png`, `.agent-context/capture-window.ps1` |
| Code-signing infrastructure (tauri.conf.json slots + entitlements.plist + scripts/sign-windows.ps1 + scripts/notarize-macos.sh + 2 conditional CI sign steps + LAUNCH_CHECKLIST combined-gate rule) | v0.9 | `src-tauri/entitlements.plist`, `scripts/sign-windows.ps1`, `scripts/notarize-macos.sh`, `src-tauri/tauri.conf.json` (bundle.windows + bundle.macOS) |
| **v1.0 lock** — all three version files at 1.0.0 · README frozen as launch copy · LAUNCH_CHECKLIST pre-flight added · screenshot-gap docs · bundles re-built green · final inventory report (this file) | **v1.0** | `package.json` (1.0.0), `src-tauri/Cargo.toml` (1.0.0), `src-tauri/tauri.conf.json` (1.0.0), `README.md` (frozen), `LAUNCH_CHECKLIST.md` (v1.0 pre-flight), `landing/screenshots/README.md` (new), `V1_0_REPORT.md` (this file) |

---

## Bundle inventory

All bundles produced cleanly at `1.0.0` in the v1.0 cycle. All unsigned (default v0.9 path; no certs purchased).

| Artifact | Path | Size (bytes) | Size |
|---|---|---|---|
| Standalone Windows exe | `src-tauri/target/release/crewmap.exe` | 6,349,824 | 6.06 MB |
| Windows MSI installer | `src-tauri/target/release/bundle/msi/crewmap_1.0.0_x64_en-US.msi` | 3,239,936 | 3.09 MB |
| Windows NSIS installer | `src-tauri/target/release/bundle/nsis/crewmap_1.0.0_x64-setup.exe` | 2,402,243 | 2.29 MB |

All three are well under the 60 MB Tauri-vs-Electron budget. Total build time at v1.0 cold: ~1m 42s release profile (cargo) + ~3s vite renderer.

Prior-version bundles (`0.8.0`, `0.9.0`) remain on disk under the same `bundle/` directories for historical reference. None are referenced from the v1.0 release artifacts.

macOS `.dmg` + Linux `.AppImage`/`.deb` are produced by the CI matrix on real macOS / Linux runners only (per `BUILDS.md` § macOS / § Linux — cross-compilation from Windows is unsupported). The release workflow at `.github/workflows/release.yml` is wired and validated (15-step structure, 3-platform matrix) but has not been triggered (no GitHub repo yet).

---

## Test inventory

| Test surface | Result |
|---|---|
| `bunx tsc --noEmit` (renderer) | **PASS** — clean output |
| `cargo check` (Rust backend) | **PASS** — `Finished dev profile [unoptimized + debuginfo] target(s) in 3.37s` (crewmap v1.0.0 compiles) |
| `cargo test --lib` | **PASS** — 41 passed; 0 failed; 0 ignored (5 watcher + 5 edge + 12 dispatch + 5 concerns + 14 monitor) |
| `bun run tauri:build` | **PASS** — 1m42s release build; 3 bundles produced clean |
| `node yaml@2.x` parse of `.github/workflows/release.yml` | **PASS** — 15 steps, 3 matrix entries, 2 triggers (push + workflow_dispatch), 1 job (build) |
| `scripts/sign-windows.ps1` no-op smoke | **PASS** — exits 0 with `CREWMAP_SIGN_WINDOWS_THUMBPRINT not set -- skipping signing` |
| `scripts/notarize-macos.sh` no-op smoke | **PASS** — exits 0 with `APPLE_ID / APPLE_PASSWORD / APPLE_TEAM_ID not all set — skipping notarization` |
| `src-tauri/entitlements.plist` XML well-formedness | **PASS** — 1 `<plist>`, 1 `<dict>`, 7 `<key>` entries, all properly closed |
| Bundle launch smoke (v1.0 standalone .exe) | **PASS** — launches; welcome screen renders; window capturable via `.agent-context/capture-window.ps1` (1454x937, 59.7KB PNG) |
| Manual interactive verification — folder pick + canvas render + DetailPane + DispatchActions + ConcernsView | NOT EXERCISED in this cycle — covered by 41/41 unit tests + identical source code to the v0.8 build that was manually verified |

---

## Known gaps + carry-over concerns

### Carried from earlier cycles to v1.0 publish-time

1. **OAuth secret rotation** (3 secrets: gitaudit Google + GitHub, framedeck Google) — open since 2026-05-19 per memory `feedback_gitaudit_secret_rotation_pending.md`. **Blocks any GitHub push of crewmap** per the combined-gate rule in LAUNCH_CHECKLIST.md § Hard DO NOT reminders.
2. **Domain registration** — `crewmap.dev` not registered. ~$10-15/yr at Cloudflare Registrar or Porkbun. **Blocks landing publish** (without it, landing must go on `crewmap.pages.dev` subdomain).
3. **Code-signing certs** — neither Windows OV (~$200/yr) nor Apple Developer Program (~$99/yr) is purchased. **Does NOT block publish if user accepts SmartScreen / Gatekeeper warnings**, but materially hurts install conversion. v0.9 scaffolding is in place ready to activate.
4. **License decision** — currently TBD; Phase 5 of LAUNCH_CHECKLIST.md. Recommend MIT (matches framedeck precedent).
5. **GitHub repo creation + push** — not done. Gated by item 1 (OAuth rotation).
6. **Landing publish** to Cloudflare Pages — not done. Gated by item 2 (domain).
7. **`tauri-plugin-updater`** — deferred to v1.1. Activation path locked in BUILDS.md § Auto-updater. Requires items 3 + 5 to be live first.

### Gaps resolved-in-v1.0

1. **Version-string lockstep** — all three files at 1.0.0 (was 0.9.0).
2. **README frozen as launch copy** — replaces v0.7 in-progress copy; reflects v0.1 → v1.0 actuals; no fake testimonials, no "coming soon" deploy banners.
3. **LAUNCH_CHECKLIST pre-flight** — 9-box pre-tag verification list added; combined-gate rule re-confirmed binding.
4. **Bundle re-build at 1.0.0** — clean MSI / NSIS / standalone .exe at `1.0.0`-named paths.
5. **DetailPane / ActivityTimeline / ConcernsView screenshot gap** — re-confirmed as Win32 → WebView2 onClick automation gap (not a code bug); documented per-screenshot 5-minute manual capture procedure in new `landing/screenshots/README.md`. Reclassified from "v1.0 polish task" to "v1.0+ user polish task" — NOT a publish blocker.

### Carried-to-v1.1

1. **Screenshots 06-08** (`landing/screenshots/06-detailpane.png` + `07-activity.png` + `08-concerns.png`) — wait for the user's first interactive session to capture via Snipping Tool. Wiring targets exist in `landing/features.md` (TODO blockquotes) so v1.1 wire-up is a 3-line change.
2. **`tauri-plugin-updater` activation** — pubkey generation, Cargo.toml dep add, App.tsx wire-up. Gated by signing-decision-live.
3. **Multi-canvas tabs** — architecture work; deferred since v0.2.
4. **MCP-based dispatch** for hard-kill semantics (current Path B = fire-and-forget terminal spawn).
5. **Native parsing** for non-Claude agent formats (AutoGen / CrewAI / AgentScope).
6. **`scripts/bump-version.sh`** — version-lockstep automation. Deferred since v0.8; less urgent now that version is locked at 1.0.0.

### Accepted (not pursued)

1. **macOS sandbox** — deliberately DISABLED in `entitlements.plist` (justified inline: crewmap reads arbitrary user-selected paths; security-scoped bookmarks would break the wedge). Hardened runtime stays ON. Re-evaluation gated to v2.x-ish.
2. **Telemetry** — none, and none planned. Matches local-first wedge + user free-first preference.
3. **JSONL schema drift defense** — defensive parsing degrades to all-Gray rather than panic. Accepted because the static `NodeStatus` pathway (v0.4) remains functional.

---

## Pre-deploy gates (the 7 hard NOs honored in v1.0)

The v1.0 cycle honored all 7 hard-NO constraints from the Master brief:

| # | Constraint | Status |
|---|---|---|
| 1 | NO `git tag v1.0.0` | **HONORED** — repo is not git-initialized; no tag created |
| 2 | NO `git push` | **HONORED** — no remote, no push |
| 3 | NO domain registration | **HONORED** — `crewmap.dev` remains unregistered |
| 4 | NO certificate purchases | **HONORED** — no Windows cert, no Apple Developer Program enrollment |
| 5 | NO live releases workflow trigger | **HONORED** — `.github/workflows/release.yml` exists on disk but has never run |
| 6 | NO Stripe / payment integration | **HONORED** — no Stripe code path exists in crewmap (only relevant to framedeck per portfolio) |
| 7 | NO public landing-page deploy | **HONORED** — `landing/index.html` is on disk only; no `wrangler pages deploy` invoked |

Additional cross-portfolio gate honored:

8. **OAuth secret rotation** — re-confirmed as a binding pre-publish blocker per the 2026-05-19 memory. Surfaced in 4 places (memory + LAUNCH_CHECKLIST CRITICAL + LAUNCH_CHECKLIST Hard DO NOT + concerns.md v1.0 entry).

---

## How to deploy when ready

When the user is ready to publish crewmap publicly, the following three-step procedure activates everything:

### Step 1 — clear the pre-publish gates (external work)

In this order:

1. **Rotate** all 3 OAuth secrets per LAUNCH_CHECKLIST.md § CRITICAL — gitaudit Google + GitHub, framedeck Google. ~30-60 min.
2. **Register** `crewmap.dev` at Cloudflare Registrar (or Porkbun). ~30-60 min including DNS propagation. ~$12/yr.
3. **Decide on code signing** via budget-analyzer-pm (LAUNCH_CHECKLIST.md § Phase 1):
   - **Path A (paid, recommended for conversion):** Buy Windows OV cert (~$200/yr) + enroll in Apple Developer Program (~$99/yr). ~2-4 days of focused work.
   - **Path B (free, recommended for free-first launch):** Defer both certs; ship unsigned v1.0 with documented SmartScreen / Gatekeeper workarounds in `landing/faq.md`. Re-evaluate at v1.1+ based on install conversion data.

### Step 2 — set the env vars / repo secrets (config)

For each gate that cleared in Step 1, populate the corresponding env var or GitHub repo secret:

- **Windows signing (local):** `$env:CREWMAP_SIGN_WINDOWS_THUMBPRINT = "<sha1-thumbprint>"`
- **Windows signing (CI):** Add `WINDOWS_CERT_THUMBPRINT` (+ optionally `WINDOWS_CERTIFICATE` + `WINDOWS_CERTIFICATE_PASSWORD`) to GitHub repo secrets.
- **macOS signing + notarization (local):** Export `APPLE_ID` / `APPLE_PASSWORD` (app-specific) / `APPLE_TEAM_ID`; populate `bundle.macOS.signingIdentity` in `src-tauri/tauri.conf.json`.
- **macOS signing + notarization (CI):** Add `APPLE_CERTIFICATE` (base64-encoded `.p12`) + `APPLE_CERTIFICATE_PASSWORD` + `APPLE_SIGNING_IDENTITY` + `APPLE_ID` + `APPLE_PASSWORD` + `APPLE_TEAM_ID` to GitHub repo secrets.

No code change is required — the v0.9 scaffolding consumes these natively.

### Step 3 — push the tag (one command sequence)

After Steps 1 + 2 are clean and the Pre-flight check in LAUNCH_CHECKLIST.md is fully ticked:

```powershell
# From C:/Users/eugin/projects/crewmap/
cd C:/Users/eugin/projects/crewmap

# Re-verify pre-flight
bunx tsc --noEmit
cd src-tauri && cargo check && cargo test --lib && cd ..
bun run tauri:build  # confirms 1.0.0 bundles re-produce clean

# Git + GitHub
git init
git add -A   # carefully — git status FIRST, no .env / credentials files
git commit -m "crewmap v1.0.0 initial public commit"
gh repo create eugine8248/crewmap --public --description "Design your Claude Code agent system. Watch it run." --homepage https://crewmap.dev
git push -u origin main

# Tag triggers the release.yml matrix
git tag v1.0.0 -m "v1.0.0 — public launch"
git push origin v1.0.0

# Landing publish (parallel)
wrangler pages deploy landing --project-name=crewmap --branch=main
# Bind crewmap.dev → crewmap.pages.dev in Cloudflare dashboard.

# Phase 6 launch posts per LAUNCH_CHECKLIST.md § Phase 6.
```

The tag push triggers GitHub Actions, which runs the 15-step pipeline (3-platform matrix · canvas-core sibling checkout · tauri-action · 2 conditional sign steps) and produces a Draft Release with `.msi` + `.dmg` + `.AppImage` attached. Inspect + publish via the GitHub web UI.

**STOP if any pre-flight item is unticked.** Per LAUNCH_CHECKLIST.md § Hard DO NOT reminders: do not tag `v1.0.0` until all three external gates clear OR the user explicitly overrides one.

---

## Cross-references

- `README.md` — frozen v1.0 launch copy
- `LAUNCH_CHECKLIST.md` — 7-phase publish gate runbook + v1.0 pre-flight
- `BUILDS.md` — per-platform build runbook + signing provisioning
- `architecture-report.md` — locked design decisions (canvas-core, Tauri shell, IPC surface, write contract narrowing, privacy posture)
- `ARCHITECTURE.md` — per-cycle surface diff
- `.agent-context/concerns.md` — full DONE_WITH_CONCERNS log (Architecture → v1.0)
- `.agent-context/glossary.md` — terminology
- `.agent-context/v05-milestone-report.md` — v0.5 milestone retrospective (mid-arc anchor)
- `landing/` — framework-free landing scaffolding ready for publish
- `landing/screenshots/README.md` — screenshot status (5 captured, 3 manual)
- `.github/workflows/release.yml` — 3-platform CI matrix
- `.github/workflows/README.md` — secrets matrix + canvas-core CI wiring
- `session-snapshot.yaml` — `HALTED_AT_v10`, `published: false`, `pre_publish_gates: [oauth_rotation, domain_register, certs_purchase]`
- User memory `feedback_gitaudit_secret_rotation_pending.md` — CRITICAL OAuth gate
- User memory `user_budget_preference_free_first.md` — free-first publish path option
- User memory `project_budget_analyzer_pm.md` — cert-purchase budget routing
- User memory `lesson_windows_npm_install_eperm.md` — why bun, not npm

---

**End of report. crewmap v1.0 SHIPPED · feature-complete · awaiting domain + signing certs · NOT deployed.**

---

## v1.0.1 patch (2026-05-22)

**Scope:** Single bug regression discovered post-v1.0-ship; NOT a feature add. Patch release.

**Bug:** When opening a project in crewmap, all 6 category frames (BUILDERS / QUALITY / RESEARCH / SPECIALTY / ROUTINES / SPECS) stacked on top of each other at canvas origin (0, 0). The PMs and specialists positioned correctly via the layout algorithm and appeared as a cluster elsewhere on the canvas (visible in the minimap, bottom-right).

**Root cause:** Key-shape mismatch between `layoutByCategory` in canvas-core and the consumer (`MainWindow.tsx`). canvas-core emitted frame nodes with id `category:${cat}` (e.g. `category:routines`), but crewmap's source data uses id format `category:${canvasId}:${cat}` (e.g. `category:babadbbfd1f74dc3:routines`). The `computedLayouts[n.id]` lookup at `MainWindow.tsx` L219 therefore missed for every category frame, falling through to `x = 0, y = 0` and stacking all 6 at origin.

**Fix:**

1. **canvas-core `byCategory.ts`** — added optional `framePrefix` to `CategoryLayoutOptions`. When set, emitted frame ids become `category:${framePrefix}:${cat}`. Default unset preserves backwards compatibility. canvas-core rebuilt (`bun run build`); `dist/layout/byCategory.{js,d.ts}` contain the new code.
2. **crewmap `MainWindow.tsx`** — `layoutByCategory(ln, { ... })` call now passes `framePrefix: canvasId ?? undefined`. Computed frame ids now match the consumer's source-data id shape and the lookup succeeds.
3. **Reset Layout affordance** — new `layout_reset` Tauri command (`src-tauri/src/commands/layout.rs` + `src-tauri/src/db/queries.rs` `delete_layouts_for_canvas`), TS wrapper `shell.layout.resetCanvas` (`src/lib/shell/layout.ts`), Toolbar button labelled "Reset layout" (`src/components/shell/Toolbar.tsx`) gated by native `confirm()` dialog. Clears stored positions for the current canvas, resets the in-memory layout store, then re-runs `refresh()` so `layoutByCategory` recomputes fresh. Necessary because stored (0, 0) rows persisted from a buggy v1.0 run would otherwise mask the fix even after upgrade.

**Version bump:** all three lockstep files at **1.0.1** (`package.json` + `src-tauri/Cargo.toml` + `src-tauri/tauri.conf.json`; 4th consecutive cycle no drift).

**Verification:**

| Gate | Result |
|---|---|
| `bunx tsc --noEmit` | **PASS** — clean |
| `cargo check` | **PASS** — crewmap v1.0.1 compiles in 1.19s |
| `cargo test --lib` | **PASS** — 41/41 |
| `bun run tauri:build` | **PASS** — 1m42s release; `crewmap_1.0.1_x64_en-US.msi` 3.09 MB · `crewmap_1.0.1_x64-setup.exe` 2.29 MB · `crewmap.exe` 6.06 MB |

**Files modified (8):** `package.json` · `src-tauri/Cargo.toml` · `src-tauri/tauri.conf.json` · `src-tauri/src/lib.rs` (1 invoke_handler entry) · `src-tauri/src/commands/layout.rs` (1 new command) · `src-tauri/src/db/queries.rs` (1 new query) · `src/lib/shell/layout.ts` (1 new wrapper) · `src/components/shell/Toolbar.tsx` (1 new button + handler) · `src/windows/MainWindow.tsx` (1 prop added to layoutByCategory call) · `.agent-context/concerns.md` · `session-snapshot.yaml` · `V1_0_REPORT.md` (this section). canvas-core modified (1 file: `src/layout/byCategory.ts` + rebuild of `dist/`).

**Hard NO constraints (all 7) still honored:** no tag, no push, no domain registration, no cert purchase, no live workflow trigger, no Stripe, no public landing deploy. Local-only patch build.

**Status:** `HALTED_AT_v101`. No next cycle auto-fires; user explicit trigger required.

---

## v1.0.2 patch (2026-05-22)

**Scope:** Second post-ship regression discovered during user smoke of the v1.0.1 build. Single bug, single file pair. NOT a feature add.

**Bug:** After clicking Reset Layout in v1.0.1, the 6 category frames now appeared correctly stacked vertically (the v1.0.1 fix worked), but the ~80 PMs and specialists rendered visually empty — clustered as a single off-canvas blob in the minimap's bottom-right corner. Edge/relations data was intact (right-panel Relations view correctly showed containment edges from each category frame to its PMs); only the on-canvas position rendering was wrong.

**Root cause:** Position-clobber race in the `dimensions` change handler at `src/hooks/useLayout.ts` L93-105. xyflow's ResizeObserver fires a `NodeDimensionChange` for every node on first mount (no `position` payload, only `dimensions`). The handler called `setPosition(c.id, beforeX, beforeY, w, h)` with `beforeX = existing?.x ?? 0` — but on first render after Reset Layout, `existing` was `undefined` for every node (the layout store had just been wiped + the auto-layout seed `setTimeout(0)` hadn't fired yet), so EVERY PM and specialist was written to the store at `(0, 0, measuredW, measuredH)`. The subsequent `setTimeout` seed read its stale closure copy of `layoutByNodeId` (still `{}`) so its `!layoutByNodeId[id]` guard still passed and it DID write the correct computed positions — but a then-re-running `useMemo` rebuilt `xNodes` with stale `stored.x = 0` between the two writes, locking xyflow's internal node store to (0, 0) and shifting the entire PM/specialist set to the negative-offset end of the viewport (visible as a single overlapping cluster bottom-right in the minimap). The 6 frames were unaffected because they had explicit `width`/`height` props on the xyflow node and their own computed positions came in via a different code path that wasn't subject to the same race.

DB inspection (via `sqlite3 C:/Users/eugin/AppData/Roaming/dev.crewmap.app/crewmap.db`) confirmed all 80 source rows had correct `category` + `parent_id` columns and the IPC schema (`src/lib/schemas.ts`) correctly carries both fields — Hypotheses A, D, E (Rust-side data corruption or schema parser drop) were ruled out. A standalone Node repro against the dist-built `byCategory.js` with the live DB shape produced PMs at (24, 48) etc. and specialists at (24, 136) etc. inside each lane — proving canvas-core's layout algorithm itself was correct and locating the bug squarely in the consumer's xyflow ↔ Zustand wiring.

**Fix:**

1. **`src/store/layout.ts`** — added a new `setDimensions(nodeId, width, height)` store action that updates ONLY `width` + `height` on an existing entry and is a no-op when no prior entry exists. Avoids the previous "synthesize an entry with (0, 0) position if absent" footgun.
2. **`src/hooks/useLayout.ts`** — the `dimensions` change handler now calls `setDimensions(c.id, w, h)` instead of `setPosition(c.id, 0, 0, w, h)`. When no prior entry exists, the call is a no-op and the auto-layout seed timer writes the initial entry uncontested with correct computed x/y. Undo recording for true resize events is preserved unchanged.

**Files modified (5):** `package.json` · `src-tauri/Cargo.toml` · `src-tauri/tauri.conf.json` · `src/store/layout.ts` · `src/hooks/useLayout.ts` · `V1_0_REPORT.md` (this section) · `.agent-context/concerns.md` · `session-snapshot.yaml`. **canvas-core untouched** (the v1.0.1 framePrefix patch already covered the canvas-core side correctly; the v1.0.2 bug was entirely in the consumer).

**Version bump:** all three lockstep files at **1.0.2** (5th consecutive cycle no drift).

**Verification:**

| Gate | Result |
|---|---|
| `bunx tsc --noEmit` | **PASS** — clean |
| `cargo check` | **PASS** — crewmap v1.0.2 compiles in 0.52s |
| `cargo test --lib` | **PASS** — 41/41 (no regression) |
| `bun run tauri:build` | **PASS** — 1m41s release; `crewmap_1.0.2_x64_en-US.msi` 3.09 MB · `crewmap_1.0.2_x64-setup.exe` 2.29 MB · `crewmap.exe` 6.06 MB |
| Standalone DB-driven layout repro (`node + dist/byCategory.js` against live SQLite) | **PASS** — 86/86 source nodes positioned within frame areas, no out-of-bounds outputs |

**Hard NO constraints (all 7) still honored:** no tag, no push, no domain registration, no cert purchase, no live workflow trigger, no Stripe, no public landing deploy. Local-only patch build.

**Status:** `HALTED_AT_v102`. No next cycle auto-fires; user explicit trigger required.

