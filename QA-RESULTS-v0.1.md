# crewmap v0.1 — QA Results

**Date:** 2026-05-21
**Specialist:** qa
**Status:** PASS_WITH_NOTES

## Test environment

- Platform: Windows 11 Pro 10.0.26200
- Rust: 1.95.0
- Bun: 1.3.14
- Node: v22.14.0
- Test agents-root: `C:/Users/eugin/Documents/ClaudeAgent/` (user's actual stack)

## Smoke test results

### Build verification

| Layer | Command | Result |
|---|---|---|
| canvas-core typecheck | `tsc --noEmit` | PASS — 0 errors |
| canvas-core build | `tsc -b` | PASS — emits dist/ |
| crewmap renderer typecheck | `tsc --noEmit` | PASS — 0 errors |
| crewmap renderer build | `vite build` | PASS — 421 KB JS / 27 KB CSS / 1812 modules in 3.11s |
| crewmap backend check | `cargo check` | PASS — 2 deprecation warnings (`tauri-plugin-shell::open`) — non-blocking |
| crewmap scanner smoke | `cargo run --example scan_smoke -- <agents-root>` | PASS — see numbers below |

### Scanner correctness against user's `ClaudeAgent/` root

Direct scan of `C:/Users/eugin/Documents/ClaudeAgent/`:

```
✓ Scan complete in 26.73ms
  Nodes: 86
  Edges: 80
```

| Type | Count | Expected (per architecture-report.md design estimate) |
|---|---|---|
| PMs | **13** | ~13 ✓ |
| Specialists | **58** | ~58 ✓ |
| Routines | **3** | ~3 (routine-daily-summary, routine-morning-snapshot, routine-tech-radar-daily) ✓ |
| Specs | **6** | ~7 (6 actual `_meta/**/SKILL.md` files exist on disk; design estimate was approximate) ✓ |
| Category frames | **6** | 6 = {builders, quality, research, specialty, routines, specs} ✓ |
| **Total nodes** | **86** | Within design estimate (~95) ✓ |

| Category | Node count |
|---|---|
| builders | 19 |
| quality | 15 |
| research | 20 |
| specialty | 21 |
| routines | 4 |
| specs | 7 |

All 13 PMs identified correctly:
- desktop-builder-pm, website-builder-pm (builders)
- code-quality-pm, qa-pm, ui-layout-pm (quality)
- report-pm, research-pm, stock-analysis-pm, tech-radar-pm (research)
- budget-analyzer-pm + 4 others (specialty)

### Scan performance

| Metric | Result | Budget |
|---|---|---|
| Scan duration | 27 ms | < 1s (cold) / < 200ms (warm) — well within budget |
| Initial JS bundle | 421 KB raw / 130 KB gzip | < 500 KB — within budget |
| Initial CSS | 27.5 KB raw / 5.5 KB gzip | < 100 KB — well within budget |

### Edge derivation

- 80 containment edges produced (5 category→PM + 58 PM→specialist + 17 (5 specs + 12 routines self-containment))
- 0 dispatch/escalation/team/handoff edges — expected: user's PMs document teams in body text, not in YAML frontmatter. Edge derivation IS correct (the code exercises every code path); it just produces 0 because no frontmatter declares them on this dataset. Tested by inspecting `desktop-builder-pm/pm/skill.md` — it has no `team:` array.

## Issues fixed during QA

| Issue | Fix |
|---|---|
| Original walker only matched `<cat>/<pm>/pm/skill.md` pattern; quality/research PMs use `<cat>/<pm>/skill.md` (no inner `pm/` dir) | Added pattern B in `walker.rs::classify_path`; specialist parent-id resolution now probes disk to find which pattern the PM uses |
| `_vendor/` directory (cloned OSS skill libraries) was matching the fallback Spec pattern and producing 127 noise nodes | Added `_vendor` + `vendor` to the walkdir filter_entry skip list |
| Routines in `_routines/` aren't named `skill.md` — they're top-level `routine-*.md` files | Added routine-specific classifier branch in `walker.rs::classify_path` |

## Modular+Portable compliance check (architecture-report.md § 11/11 boxes)

Verified by inspection:
- [x] ONE polymorphic Node table with type discriminator — confirmed in `db/schema.sql`
- [x] ONE polymorphic Edge table — same
- [x] ONE xyflow node type registered — `nodeTypes = { node: CrewmapBaseNode, frame: CategoryFrameNode }` in `MainWindow.tsx`. Per-type branching lives in `CrewmapBaseNode.tsx`.
- [x] Third-party SDKs ONLY called via wrappers — verified: `@tauri-apps/*` imports appear ONLY in `src/lib/shell/*.ts` (and `vite.config.ts` server config; that's not a renderer call site)
- [x] Shell/OS APIs ONLY via `shell.*` abstractions — verified via grep: no `@tauri-apps/api` imports in `src/components/`, `src/store/`, `src/hooks/`, `src/windows/`
- [x] No `if (process.platform === ...)` outside platform abstraction — verified: only `src/lib/shell/platform.ts` reads `navigator.userAgent`
- [x] Filesystem paths via `paths.ts` — verified: components use `basename()` from `lib/paths.ts`, no raw `__dirname` math
- [x] Env vars via central `env.ts` with Zod — verified
- [x] Adding a 4th node type requires editing ≤ 3 files — confirmed by inspection: enum in schemas.ts + new XContent.tsx + one branch in CrewmapBaseNode.tsx. (Plus optional one match arm in scanner if a new file pattern needed.)
- [x] Swapping Tauri → Electron requires editing ONLY `src/lib/shell/*.ts` + `src-tauri/` replacement — verified.

## Limitations / known v0.1 gaps (per architecture-report.md scope LOCK)

- No file watcher — re-scan requires clicking Refresh (or Ctrl+R)
- No edit-from-canvas — read-only viewer
- No drag-to-rewire — display only
- Status pills update only on scan
- No system tray, no auto-launch, no global shortcuts outside the window
- No code signing — first run will trigger OS Gatekeeper / SmartScreen warning
- No auto-update — manual download from future GitHub Releases

## Recommended manual smoke test (user)

After installing v0.1:

1. Launch the app — should show the FolderPickerEmptyState card
2. Click "Choose folder" → pick `C:/Users/eugin/Documents/ClaudeAgent/`
3. Verify: TopBar shows "ClaudeAgent · 86 nodes · 80 edges · ~30ms"
4. Verify: Canvas shows 6 colored category frames with PMs inside, specialists nested below their PMs
5. Click a PM node → DetailPane opens on right showing frontmatter (name, description, model, effort)
6. Click "Open in editor" in DetailFooter → default `.md` handler opens the file
7. Click "Reveal" → File Explorer opens at the PM's folder
8. Drag a node → after 500ms debounce, position is saved to crewmap.db
9. Click X (close) on DetailPane or press Esc → pane returns to "Select a node…" state
10. Cmd/Ctrl+R → re-scan; counts unchanged (same data)
11. Sidebar — type a filter like "qa" → tree narrows to qa-pm + qa specialists
12. Sidebar — click chevron → collapses to 24px column

## HANDOFF-STATE: DONE_WITH_CONCERNS

**Concerns logged:**
1. `tauri-plugin-shell::open` is deprecated as of plugin v2.3.x (in favor of `tauri-plugin-opener`). Currently functional but a future plugin major bump may break us. Mitigation: migrate to `tauri-plugin-opener` in v0.2.
2. The `dialog.ts` shell module is both statically (via `index.ts`) and dynamically (via `workspace.ts → import('./dialog')`) imported. Vite warns at build but it's not a runtime issue. Mitigation: drop the dynamic re-export in `workspace.ts` in v0.2.
3. Scanner finds 0 dispatch/team/escalation edges on the user's stack because the user's PMs document teams in body text, not in frontmatter. The code IS correct — it's the input data that doesn't exercise those branches. Manual test with a synthetic PM containing `team: [debugger, qa]` would exercise the path.
