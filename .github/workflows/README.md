# crewmap GitHub Actions — runbook

**Status (v0.9):** DRY-RUN, validated locally. crewmap is not yet a git repo and has not been pushed to GitHub. The workflow file lives here so that the moment v1.0 happens (`git init` → `gh repo create`), the release pipeline is ready to fire on the first tag push. v0.9 added signing-step scaffolding (gated on missing secrets being empty — no-op until certs purchased).

**v0.9 changes:**
- Signing infrastructure **SCAFFOLDED** — two new conditional steps after the Tauri build:
  - `Sign Windows artifacts (v0.9 scaffold)` — gated on `env.CREWMAP_SIGN_WINDOWS_THUMBPRINT != ''`, fed from `secrets.WINDOWS_CERT_THUMBPRINT`. Calls `scripts/sign-windows.ps1`.
  - `Notarize macOS artifacts (v0.9 scaffold)` — gated on all three of `env.APPLE_ID` / `APPLE_PASSWORD` / `APPLE_TEAM_ID` being non-empty. Calls `scripts/notarize-macos.sh`.
- `tauri-action@v0` env block expanded to forward `APPLE_*` + `WINDOWS_*` secrets natively (tauri-action treats missing values as "skip signing").
- Workflow YAML re-validated via `node yaml@2.x` — clean parse: 15 steps (was 13), 3 matrix entries, 2 triggers, `defaults.run.working-directory: crewmap` preserved.

**v0.8 changes (still in effect):**
- canvas-core sibling-checkout TODO **RESOLVED** — Option A wired (parallel `actions/checkout@v4` into `./crewmap` + `./canvas-core` under the workspace root, with `defaults.run.working-directory: crewmap`). See § canvas-core in CI below for the locked decision.
- `act` and `yamllint` are NOT installed on the dev box and `winget` is unavailable; `node yaml` is the fallback validator. Documented under § Testing the workflow locally below.

This README documents what triggers what, what secrets are needed at each stage, and how to validate the workflow before any public push.

---

## Workflows in this directory

| File | Purpose | Status |
|---|---|---|
| `release.yml` | Cross-platform Tauri build matrix (Windows x64 / macOS universal / Linux x64). Triggered on tag push `v*.*.*` or `workflow_dispatch`. Produces installers + draft GitHub Release. | **Staged (v0.7) — not active until repo exists** |

CI for PR validation (`ci.yml`-style typecheck + test on every push to a branch) is deliberately NOT scaffolded in v0.7. Add it at v1.0 once the repo is public + PR flow is real.

---

## What triggers what

```
git tag v0.8.0
git push origin v0.8.0
        ↓
   release.yml fires on `push.tags: v*.*.*`
        ↓
   3 matrix jobs run in parallel:
        ↓
     ┌─────────────────────┬─────────────────────┬─────────────────────┐
     ▼                     ▼                     ▼
   Windows                macOS                Linux
   x86_64-pc-windows-msvc universal-apple-darwin x86_64-unknown-linux-gnu
   bun install            bun install            apt-get install (gtk deps)
   bun run typecheck      bun run typecheck      bun install
   cargo test --lib       cargo test --lib       bun run typecheck
   tauri-action build     tauri-action build     cargo test --lib
   .exe / .msi            .dmg / .app            tauri-action build
        ↓                     ↓                     .AppImage / .deb
        └─────────────────────┴─────────────────────┘
                              ↓
                  Draft Release "crewmap v0.8.0"
                  with all installers attached
```

Manual fire (no tag): GitHub UI → Actions → Release → Run workflow → enter release notes.

---

## Secrets required at each stage

### v0.7 (this cycle) — NO secrets needed

Workflow is staged on disk. Not active. Nothing to configure.

### v0.8 (next cycle — Releases pipeline dry-run validation)

When you create a sacrificial private GitHub repo to validate the workflow with a real tag push:

| Secret | Source | Notes |
|---|---|---|
| `GITHUB_TOKEN` | auto-provided by Actions | No setup needed. tauri-action uses this to create the draft release. |

That's it for v0.8. The dry-run produces unsigned installers — useful for validating the matrix but not safe to ship to users.

### v0.9 (code-signing budget event — scaffolded, NOT activated)

v0.9 wired the conditional CI steps + local helper scripts (`scripts/sign-windows.ps1` + `scripts/notarize-macos.sh`). NO secrets are populated yet — the steps no-op until the user is ready. After the budget-analyzer-pm has approved the code-signing spend, add these as repo secrets (Settings → Secrets and variables → Actions):

**macOS code signing + notarization** (~$99/yr Apple Developer ID)

| Secret | Source |
|---|---|
| `APPLE_CERTIFICATE` | base64-encoded `.p12` of Developer ID Application cert |
| `APPLE_CERTIFICATE_PASSWORD` | password protecting the .p12 |
| `APPLE_SIGNING_IDENTITY` | e.g. `"Developer ID Application: Your Name (TEAM_ID)"` |
| `APPLE_ID` | Apple ID email used for notarization |
| `APPLE_PASSWORD` | app-specific password (NOT your Apple ID password) |
| `APPLE_TEAM_ID` | 10-character team ID |

**Windows code signing** (~$200-700/yr EV/OV cert)

| Secret | Source |
|---|---|
| `WINDOWS_CERTIFICATE` | base64-encoded `.pfx` (consumed by tauri-action natively) |
| `WINDOWS_CERTIFICATE_PASSWORD` | password protecting the .pfx |
| `WINDOWS_CERT_THUMBPRINT` | 40-char SHA1 thumbprint after importing the cert to the Windows store. Consumed by the v0.9-scaffolded `Sign Windows artifacts` step via `scripts/sign-windows.ps1`. Either path (env-driven script OR tauri-action native) signs the artifacts; using both is belt+suspenders. |

**Tauri auto-updater** (depends on both Apple + Windows being signed first)

| Secret | Source |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | generated via `bun tauri signer generate` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | password set during keygen |

Reference: <https://v2.tauri.app/distribute/sign/macos/> and <https://v2.tauri.app/distribute/sign/windows/>.

### v1.0 (public launch)

Same secrets as v0.9, plus:

| Secret | Source | Why |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | dash.cloudflare.com → My Profile → API Tokens | For publishing `landing/` to Cloudflare Pages alongside the Release (optional — landing can also publish manually). |

---

## Testing the workflow locally before pushing to GitHub

You can validate the YAML + a meaningful subset of the build matrix WITHOUT pushing to GitHub. Three options, in order of fidelity:

### A. YAML syntax validation (fast, free)

```bash
# Python yaml — already installed almost everywhere
python -c "import yaml; yaml.safe_load(open('.github/workflows/release.yml'))"

# Or yamllint for more thorough checks
pipx install yamllint
yamllint .github/workflows/release.yml

# Node `yaml` package — what v0.7 + v0.8 actually used to validate
node -e "const fs=require('fs'); const yaml=require('yaml');
         const d=yaml.parse(fs.readFileSync('.github/workflows/release.yml','utf8'));
         console.log('jobs:', Object.keys(d.jobs).join(','));
         console.log('matrix:', d.jobs.build.strategy.matrix.include.length);
         console.log('steps:', d.jobs.build.steps.length);"
```

A green return means the file parses. Doesn't validate semantic correctness (e.g. action names, secret references).

**v0.8 validation result:** Re-parsed with node `yaml@2.x` after the canvas-core sibling-checkout wire-up — clean parse, 13 steps, 3 matrix entries, 2 triggers (push tags + workflow_dispatch), defaults.run.working-directory = `crewmap`.

### B. `act` — run GitHub Actions locally via Docker

`act` (<https://github.com/nektos/act>) runs Actions workflows in a Docker container locally. Limitations:

- Docker for Windows / Mac with WSL2 backend needed.
- Some actions (especially the macOS toolchain ones) won't run on Linux Docker.
- The `windows-latest` and `macos-latest` runners can't actually be simulated — `act` runs everything as Linux.

But it does let you catch most action-version errors, secret mis-references, and matrix expansion issues.

**Not used in v0.8:** `act` was not installed on the dev box at v0.8 time. `winget` is not on the user's machine (per v0.8 STOP-trigger #6 fallback), and we did not pull in a 2 GB Docker image just to validate a known-clean YAML file. Future cycles that touch the action versions or matrix expansion logic should install `act` first (manual download from <https://github.com/nektos/act/releases> into `C:\Users\eugin\Tools\act\` per user memory `user_tool_install_path.md`).

```bash
# Install via scoop on Windows
scoop install act

# Or chocolatey
choco install act-cli

# Dry-run (parses + shows what would execute, doesn't actually run jobs)
act -l                                    # list jobs
act --dryrun push -e .github/test-event.json  # simulate a tag push

# Actually run the Linux job locally (Windows + macOS will be skipped)
act push -j build \
    --matrix platform:ubuntu-22.04 \
    -e .github/test-event.json
```

Sample `.github/test-event.json` for a tag-push simulation:

```json
{
  "ref": "refs/tags/v0.8.0-test",
  "ref_name": "v0.8.0-test",
  "ref_type": "tag",
  "before": "0000000000000000000000000000000000000000",
  "after": "abc1234567890",
  "created": true,
  "deleted": false,
  "forced": false
}
```

### C. Sacrificial private GitHub repo (v0.8 plan)

The dry-run validation cycle (v0.8 per `LAUNCH_CHECKLIST.md`):

1. `gh repo create crewmap-release-test --private --confirm` (your existing `gh` at `C:/Users/eugin/gh/bin/gh.exe` — see user memory).
2. From the crewmap dir: `git init && git add . && git commit -m "v0.7 snapshot"`.
3. `git remote add origin <repo-url> && git push -u origin main`.
4. `git tag v0.8.0-rc1 && git push origin v0.8.0-rc1`.
5. Watch the Actions tab — release.yml should fire and produce 3 installers + a draft release.
6. Download the installers, smoke-test each.
7. After validation: `gh repo delete crewmap-release-test --yes` (delete the sacrificial repo).

**Do NOT push to a public repo until OAuth secret rotation is done** (per `LAUNCH_CHECKLIST.md` § OAuth secret rotation). Private repos are fine for dry-run testing — no exposure of source until the rotation is complete.

---

## canvas-core in CI

**Currently:** `package.json` references `@crewmap/canvas-core` via `"file:../canvas-core"`. This works for local dev (sibling directory) but fails on CI runners that only check out the crewmap repo.

**Resolution path** — pick ONE before v1.0:

### Option A — Same-workspace checkout (simpler, v1.0 default)

Wire a second `actions/checkout@v4` for canvas-core:

```yaml
- name: Checkout crewmap
  uses: actions/checkout@v4

- name: Checkout canvas-core (sibling)
  uses: actions/checkout@v4
  with:
    repository: eugine8248/canvas-core
    path: ../canvas-core
    ref: v0.1.0   # or main, depending on whether you tag canvas-core releases
```

Then in the workflow, `cd ../canvas-core && bun install && bun run build` before `bun install` in crewmap.

### Option B — Publish canvas-core to private npm (more decoupled)

```bash
# In canvas-core repo:
npm publish --access restricted   # requires npm org + paid plan for private packages

# In crewmap package.json:
"@crewmap/canvas-core": "^0.1.0"   # remove the file: path
```

More portable but introduces a private-registry dependency. Defer to v1.5+ when canvas-core has multiple consumers (framedeck migration).

### Option C — Vendor canvas-core into crewmap

Inline `canvas-core/src/*` into `crewmap/vendor/canvas-core/` and import from there. **Don't do this** — kills the sibling-repo separation that makes canvas-core reusable for framedeck.

**Recommendation:** Option A for v1.0. The workflow currently emits a warning if canvas-core isn't checked out — add the second checkout step before tagging v1.0.

---

## Failure modes + debugging

### "ERR_PNPM_NO_LOCKFILE / bun.lock not found"

Sanity-check the workflow checked out crewmap, not canvas-core or some other repo. The crewmap repo's root should have `bun.lock`.

### "linker `link.exe` not found" (Windows job)

Add a `windows-latest` runner setup step explicitly requesting MSVC:

```yaml
- name: Setup MSVC
  uses: ilammy/msvc-dev-cmd@v1
```

The current workflow relies on `windows-latest` having MSVC pre-installed (which it does as of 2026), but if Microsoft changes their image, the explicit setup is the safe fallback.

### "WebKit / WebKit2GTK not found" (Linux job)

The `Install Linux dependencies` step should have installed `libwebkit2gtk-4.1-dev`. If a Tauri 2.x update changes the required version, bump the apt-get line.

### "Code signing failed" (after v0.9)

99% of the time it's an expired / wrong .p12 password or a missing entitlement plist. Double-check:

```bash
# Test the cert locally before pushing
base64 -d < apple-cert.p12.b64 > apple-cert.p12
security import apple-cert.p12 -k ~/Library/Keychains/login.keychain -P "$APPLE_CERTIFICATE_PASSWORD"
security find-identity -p codesigning -v
```

If `find-identity` doesn't list your Developer ID, the cert is wrong.

---

## Open questions for v1.0

1. **Tag format.** `v1.0.0` (current) vs `crewmap-v1.0.0` (for monorepo-future-proofing) vs `release-2026.05`. Recommend `v1.0.0` — matches everyone else's convention.
2. **Pre-release suffix policy.** `v1.0.0-beta.1` triggers the same workflow but should we set `prerelease: true` in tauri-action? Per `LAUNCH_CHECKLIST.md` § Releases, decide before first beta tag.
3. **Linux distros beyond AppImage.** `.deb`, `.rpm`, `.snap`, AUR (Arch User Repository) — out of scope for v1.0. Re-evaluate at v1.1 if Linux usage signals demand.
4. **ARM Windows.** Tauri 2 supports it; not in the v1.0 matrix because Windows ARM SKUs are rare. Re-evaluate at v1.2.

---

## Cross-references

- `LAUNCH_CHECKLIST.md` — the v1.0 gate document. Code signing, OAuth rotation, domain registration are checklist items there.
- `architecture-report.md` — Tauri / canvas-core / IPC decisions referenced by the workflow.
- User memory `lesson_windows_npm_install_eperm.md` — why we use `bun install` not `npm install` in CI.
