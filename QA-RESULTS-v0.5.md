# crewmap v0.5 — Compiled QA Results

**Date:** 2026-05-21
**Specialist:** qa (PM-orchestrated, single-cycle execution)
**Status:** DONE_WITH_CONCERNS — milestone gate
**Build cycle span:** v0.2 → v0.3 → v0.4 → v0.5 (4 cycles, single arc)

This document compiles QA across all four cycles of the v0.2→v0.5 single-arc build, plus the milestone-specific v0.5 verification.

---

## Test environment (final pass — v0.5)

- Platform: Windows 11 Pro 10.0.26200
- Rust: 1.95.0 (toolchain stable since v0.1)
- Bun: 1.3.14
- Node: v22.14.0
- Test agents-root: `C:/Users/eugin/Documents/ClaudeAgent/` (user's actual stack, 86 nodes / 80 edges)

---

## Quality gate verification matrix — all 4 cycles

### Build verification (final v0.5 pass)

| Layer | Command | v0.5 Result | Delta vs v0.4 |
|---|---|---|---|
| crewmap renderer typecheck | `bunx tsc --noEmit` | PASS — 0 errors | unchanged |
| crewmap renderer build | `bunx vite build` | PASS — **462.26 KB JS / 30.54 KB CSS gzip** / 1826 modules / 2.81s | **+27.7 KB JS / +2.2 KB CSS** (undo + toast + concerns + ScanProgress + ShortcutsHelp + welcome polish) |
| crewmap backend check | `cargo check` | PASS — warning-free | unchanged (no new deps) |
| crewmap backend tests | `cargo test --lib` | PASS — **27/27** | **+5 new** concerns path-guard tests |
| crewmap scanner smoke | `cargo run --example scan_smoke` | PASS — 86 nodes / 80 edges / ~30 ms | unchanged (no scanner changes in v0.5) |

### Per-cycle verification history

| Cycle | tsc | cargo check | cargo test | vite build (gz JS) | scan_smoke (n/e) | Status |
|---|---|---|---|---|---|---|
| v0.1 | PASS | PASS (2 deprec.) | n/a | 421 KB | 86/80/27ms | DONE_WITH_CONCERNS |
| v0.2 | PASS | PASS (warning-free) | 5/5 watcher | 423 KB | 86/80 | DONE_WITH_CONCERNS |
| v0.3 | PASS | PASS | 10/10 (5 wat + 5 edge) | 427.80 KB | 86/80 | DONE_WITH_CONCERNS |
| v0.4 | PASS | PASS | 22/22 (10 prior + 12 dispatch) | 434.54 KB | 86/80 | DONE_WITH_CONCERNS |
| **v0.5** | **PASS** | **PASS** | **27/27 (22 prior + 5 concerns)** | **462.26 KB** | **86/80** | **DONE_WITH_CONCERNS (milestone)** |

JS bundle growth: 421 KB (v0.1) → 462.26 KB (v0.5) = **+41.26 KB across 4 cycles** for: watcher · opener migration · drawable edges · dispatch actions · undo/redo · keyboard shortcuts · concerns view · toast surface · scan progress · welcome polish. Well within architecture-report.md's design budget (< 500 KB JS gzip).

### v0.5 test enumeration (cargo test --lib)

```
running 27 tests
test commands::concerns::tests::within_accepts_root_itself ... ok                  # v0.5 NEW
test commands::concerns::tests::within_accepts_subpath ... ok                       # v0.5 NEW
test commands::concerns::tests::within_rejects_escape_via_parent_dir ... ok         # v0.5 NEW
test commands::concerns::tests::within_rejects_unrelated_path ... ok                # v0.5 NEW
test commands::concerns::tests::within_is_case_insensitive_for_windows_drive_letter ... ok  # v0.5 NEW
test commands::dispatch::tests::sanitize_title_trims_to_alnum_dash ... ok
test commands::dispatch::tests::resolve_pattern_a_climbs_pm_subdir ... ok
test commands::dispatch::tests::resolve_pattern_b_uses_parent ... ok
test commands::dispatch::tests::strip_control_chars_removes_bel_but_keeps_newlines ... ok
test commands::dispatch::tests::upsert_appends_to_existing_pms_list ... ok
test commands::dispatch::tests::upsert_handles_pms_mapping_style ... ok
test commands::dispatch::tests::upsert_updates_existing_entry_in_pms_list ... ok
test commands::dispatch::tests::upsert_creates_pms_when_missing ... ok
test commands::dispatch::tests::upsert_preserves_unrelated_keys ... ok
test commands::dispatch::tests::atomic_write_creates_new_file_if_missing ... ok
test commands::dispatch::tests::atomic_write_replaces_existing_file ... ok
test commands::dispatch::tests::write_status_to_registry_round_trip ... ok
test watcher::tests::md_file_is_skill_change ... ok
test watcher::tests::node_modules_is_ignored ... ok
test watcher::tests::session_registry_at_root_is_classified ... ok
test watcher::tests::vendor_is_ignored ... ok
test watcher::tests::yaml_other_than_session_registry_is_ignored ... ok
test db::queries::tests::user_edge_insert_is_idempotent ... ok
test db::queries::tests::migration_002_adds_source_column_on_existing_db ... ok
test db::queries::tests::delete_edge_by_id_removes_user_edge ... ok
test db::queries::tests::delete_edge_by_id_works_for_derived_too ... ok
test db::queries::tests::scanner_guard_preserves_user_edges ... ok

test result: ok. 27 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out
```

---

## Scanner correctness (constant from v0.1)

Scanner output against `C:/Users/eugin/Documents/ClaudeAgent/` has been **identically 86 nodes / 80 edges** across all 4 cycles (no scanner regression):

| Type | Count |
|---|---|
| PMs | 13 |
| Specialists | 58 |
| Routines | 3 |
| Specs | 6 |
| Category frames | 6 |
| **Total nodes** | **86** |
| **Total edges** | **80** (all containment) |

Scan duration: ~27-30 ms (warm filesystem) on the user's stack.

---

## Recommended live UI smoke test (user) — v0.5 milestone

Each step exercises a feature from a specific cycle so failures are immediately attributable.

### v0.1 baseline (sanity)

1. Launch crewmap → empty welcome screen appears (now with hero + value-prop + "what crewmap detects" hint — v0.5 polish).
2. Click **Choose folder** → pick `C:/Users/eugin/Documents/ClaudeAgent/`.
3. Verify TopBar shows "ClaudeAgent · 86 nodes · 80 edges · ~30ms · watching".
4. Canvas renders 6 colored category frames; click any PM → DetailPane opens on right.

### v0.2 — file watcher

5. With crewmap open, edit any `*.md` file in `ClaudeAgent/` from another editor → canvas re-scans automatically; TopBar reflects updated counts.
6. Edit `ClaudeAgent/session-registry.yaml` to mark a PM as `running` → that PM's StatusPill on canvas turns green within ~200ms.

### v0.3 — drawable edges

7. Drag from one PM's handle to another PM's handle → EdgeTypePicker appears → pick `dispatch` → dashed line connects the two.
8. Ctrl+R re-scan → the user-drawn edge survives (scanner guard).
9. Drag the user-edge endpoint to empty canvas → edge deletes (drop-to-empty pattern).

### v0.4 — dispatch actions

10. Click a PM node → DispatchActions row visible (Fire / Pause / Resume / Kill).
11. Click **Fire** → new Windows Terminal window opens at the PM's project directory with `claude "..."` queued.
12. Manually mark a PM as running via the registry → click **Pause** → status flips to paused in `session-registry.yaml` (atomic-by-rename).

### v0.5 — milestone polish + undo/redo + shortcuts + concerns view

13. **Undo a node move:** drag any node to a new position. Press **Ctrl+Z** → node returns to its prior position; toast appears: "Undid: node move".
14. **Redo:** Press **Ctrl+Shift+Z** → node returns to the new position; toast: "Redid: node move".
15. **Undo edge create:** draw a new dispatch edge between two PMs → Ctrl+Z → edge disappears; toast: "Undid: edge create".
16. **Undo edge delete:** drag an edge endpoint to empty canvas → edge deletes → Ctrl+Z → edge returns; toast: "Undid: edge delete".
17. **Shortcuts overlay:** press **?** → modal appears listing every shortcut. Cmd labels on macOS, Ctrl elsewhere.
18. **Concerns view:** click the toolbar icon (or press **Shift+C**) → modal opens. Against the user's `ClaudeAgent/` root → **EmptyState** shows: "No concerns logged" (the user's agents-root has no `.agent-context/concerns.md` at root — expected behaviour).
19. **Concerns view (positive case):** click "Choose folder" → pick `C:/Users/eugin/projects/crewmap/` (which DOES have `.agent-context/concerns.md`). Open concerns view → entries from v0.1-v0.5 listed with phase / specialist / body / raised-at / STRUCTURAL-CONCERN + Resolved tags. Filter by phase or specialist.
20. **Export canvas JSON:** press **Ctrl+S** → toast: "Copied canvas JSON to clipboard (NN KB)". Paste into a text editor → valid JSON with `schemaVersion: 1`, nodes, edges, layout.
21. **Arrow-key pan:** click canvas to focus → press arrow keys → viewport pans by 60px per key.
22. **Scan error retry:** simulate a scan failure (e.g. delete the scanned folder mid-session, then Ctrl+R) → ScanErrorOverlay appears with Retry button → restore the folder → click Retry → recovers.
23. **Watcher offline toast:** kill the watcher process or unplug a network drive → TopBar chip turns red ("· watcher offline"); error toast appears.

---

## Issues fixed during v0.5 QA

| Issue | Found in | Fix |
|---|---|---|
| Brief assumed yjs `UndoManager` is available via canvas-core; verification showed yjs is NOT a runtime dep | v0.5 implementation | Built homegrown command-stack store; documented as [STRUCTURAL-CONCERN] resolved in cycle. Documented in v0.5 addendum + concerns.md. |
| Toast store had self-recursion type errors (info/success/error calling getState() inside the create()) | v0.5 first build | Refactored to use a closure-captured `pushImpl` instead of getState() recursion; passes tsc clean. |
| `useShortcut` was hijacking Ctrl+Z / Ctrl+A while typing in sidebar filter | v0.5 first build | Added input-focus-aware suppression; `allowInInputs:true` opt-in for Ctrl+F filter focus. |
| MainWindow used CommonJS `require()` for dispatch store import (not valid in ESM build) | v0.5 first build | Replaced with proper ES `import { useDispatchStore }` at top of file. |

---

## Limitations / known v0.5 gaps

See `.agent-context/concerns.md` for the full DONE_WITH_CONCERNS log. Highlights:

1. **No determinate scan progress.** scan_run is synchronous; `scan:progress` events deferred to v0.6+. The user's stack scans in ~30ms so nobody actually waits.
2. **Toast surface coverage is partial.** Wired for undo/redo + dispatch + watcher + scan + edge ops. NOT wired for layout-flush, preferences-load, generic shell.* failures. Easy to extend.
3. **Reconnect remains two-step (create + delete).** Idempotent edge id self-heals on retry. `edges_replace` atomic IPC deferred to v0.6+.
4. **session-registry.yaml writes drop YAML comments.** Fine for machine-managed; UX regression for hand-edited registries. `yaml_edit` crate switch deferred.
5. **Kill writes status='failed' but doesn't terminate the claude-code process.** Crewmap doesn't own the terminal; user closes the terminal window to actually stop.
6. **Windows fallback terminal chain may fail on stripped-down Win SKUs.** Surfaces as error toast (improvement over v0.4's console.warn).
7. **Concerns markdown parser is loose.** Handles crewmap's canonical pattern; agents-roots in the wild may have variant markdown that parses imperfectly.
8. **Undo is linear; no branch history.** Standard linear-undo semantics — new actions invalidate redo branch.
9. **Undo does NOT cover dispatch actions.** By design — session-registry.yaml is the dev's actual state.

## Modular+Portable compliance check (v0.5 verification)

All 11 boxes from architecture-report.md remain checked — verified by inspection during v0.5:

- [x] ONE polymorphic Node table — unchanged
- [x] ONE polymorphic Edge table — unchanged
- [x] ONE xyflow node type registered — unchanged
- [x] ONE undo-op recording surface — `useUndoStore.record()` is the singular entry; ALL canvas-op callers funnel through it
- [x] ONE toast surface — `useToastStore` is the singular entry for transient user feedback; replaces ad-hoc console.warn
- [x] Third-party SDKs only via wrappers — verified (no new @tauri-apps/* imports outside `src/lib/shell/`)
- [x] Shell/OS APIs only via shell.* — verified (concerns_read added under `shell.concerns.read`)
- [x] No `process.platform === ...` branching outside platform.ts — verified
- [x] Filesystem paths via paths.ts — verified
- [x] Env vars via env.ts with Zod — verified (no new env vars in v0.5)
- [x] Heuristic: adding a 4th node type requires ≤ 3 files — re-verified
- [x] Heuristic: Tauri→Electron swap = re-implement only shell-abstraction layer — re-verified (no Tauri APIs leaked into v0.5 components)

## Cybersec re-review (v0.5)

- **New file-read surface:** `concerns_read` IPC. Path-guarded (`is_path_within`), size-capped (1 MB), no shell-out, no env-var reads, no skill.md writes possible. 5 unit tests cover the path guard.
- **No new shell-out surfaces.** Dispatch path from v0.4 unchanged.
- **No new write surfaces.** Read-only contract (skill.md read-only, session-registry.yaml writable) intact.
- **Clipboard write (mod+s):** uses standard `navigator.clipboard.writeText`. No Tauri-specific clipboard plugin permission required. Writes JSON document representing canvas state; no sensitive data (frontmatter is already user-owned). User-initiated only.
- **Verdict:** DONE — no Critical or High findings; v0.5 surfaces are low-risk extensions of existing patterns.

## HANDOFF-STATE: DONE_WITH_CONCERNS — MILESTONE

**Next cycle:** HALT for user approval of v0.6+ direction. See `.agent-context/v05-milestone-report.md` (the gate document).
