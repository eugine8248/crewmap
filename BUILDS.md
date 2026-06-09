# crewmap — build runbook

**Last validated:** 2026-05-21 (v0.9 cycle — signing infra scaffolded, no certs purchased)
**Audience:** the maintainer (you, when you come back to ship v1.0).

This document is the canonical "how do I produce installers from source" reference for crewmap. It covers Windows, macOS, Linux, and the GitHub Actions matrix.

---

## Prerequisites (all platforms)

- **Rust 1.77+** — `rustup show` to verify. Stable toolchain is fine.
- **Bun 1.3+** — Windows users in particular: avoid `npm install` (see user memory `lesson_windows_npm_install_eperm.md`).
- **Node 22+** — only needed for the Tauri CLI's runtime helpers; bun doesn't replace this dependency.
- **canvas-core sibling checkout** — `C:/Users/eugin/projects/canvas-core/` (or wherever `crewmap/` lives + `../canvas-core/`). `package.json` references it via `file:../canvas-core`.

Platform-specific extras are listed under each section below.

---

## Windows build (validated 2026-05-21)

**Toolchain extras:**
- MSVC build tools (already present on the dev box — comes with Visual Studio Build Tools 2022, or the standalone "Build Tools" installer)
- WebView2 runtime (pre-installed on Windows 11; on older Windows 10 it's auto-installed by recent updates)

**Build command:**

```powershell
# From C:/Users/eugin/projects/crewmap/
bun install
bun run tauri:build
```

This runs `tsc --noEmit && vite build` first (Tauri's `beforeBuildCommand`), then `cargo build --release`, then bundles into `.msi` + `.exe`.

**Output paths (v0.8 actuals — these are the EXACT paths from the 2026-05-21 v0.8 build. v0.9 produces the same paths with `0.9.0` substituted for `0.8.0`):**

| Artifact | Path | Size |
|---|---|---|
| Standalone exe | `src-tauri/target/release/crewmap.exe` | 6.3 MB |
| MSI installer | `src-tauri/target/release/bundle/msi/crewmap_0.8.0_x64_en-US.msi` | 3.2 MB |
| NSIS installer | `src-tauri/target/release/bundle/nsis/crewmap_0.8.0_x64-setup.exe` | 2.4 MB |

Total build time: ~3 minutes cold (with cargo target cached, ~30 seconds for renderer + bundle pass).

**Install + launch:**

```powershell
# Double-click the MSI, OR:
start src-tauri/target/release/bundle/msi/crewmap_0.8.0_x64_en-US.msi
```

**SmartScreen warning (expected — v0.9 builds are still UNSIGNED by default):**

Windows will show a SmartScreen popup on first launch ("Windows protected your PC… Don't run"). The dev workaround: click "More info" → "Run anyway". This is documented in `landing/faq.md` and will go away once we purchase an EV cert and set the thumbprint (see § Signing + notarization below for the v0.9 scaffolding and the v1.0+ activation path).

**Smoke test against ClaudeAgent (v0.8 manual verification):**

1. Launch the installed app.
2. Click "Choose folder" → pick `C:/Users/eugin/Documents/ClaudeAgent/`.
3. Verify topbar shows `ClaudeAgent · 86 NODES · 80 EDGES · <ms> · WATCHING · LIVE`.
4. Sidebar outline tree should list all PMs: `desktop-builder-pm`, `website-builder-pm`, `code quality`, `qa`, etc.
5. Canvas should render category frames: BUILDERS, QUALITY, ROUTINES, RESEARCH, SPECIALTY, SPECS.

If any of these fail, see Troubleshooting below.

---

## macOS build (deferred — needs a Mac to run on)

**Toolchain extras (run ON macOS):**

```bash
# Xcode Command Line Tools
xcode-select --install

# Add Rust universal targets
rustup target add aarch64-apple-darwin x86_64-apple-darwin
```

**Build command:**

```bash
# From the crewmap repo on macOS:
bun install
bun tauri build --target universal-apple-darwin --bundles dmg,app
```

**Expected outputs:**

| Artifact | Path |
|---|---|
| .app bundle | `src-tauri/target/universal-apple-darwin/release/bundle/macos/crewmap.app` |
| .dmg installer | `src-tauri/target/universal-apple-darwin/release/bundle/dmg/crewmap_0.8.0_universal.dmg` |

**Gatekeeper warning (expected — v0.9 builds are still UNSIGNED by default):**

On first launch, macOS will refuse to open the app with "crewmap.app can't be opened because Apple cannot check it for malicious software." Workaround: System Settings → Privacy & Security → scroll down → "Open anyway" next to the crewmap warning. Or `xattr -d com.apple.quarantine /Applications/crewmap.app` from Terminal.

**Cross-compilation from Windows: NOT SUPPORTED.** Tauri's macOS build needs the actual Xcode toolchain. Don't try to cross-compile from Windows — every attempt the maintainer made was brittle and shipped broken bundles. Run on real macOS (or an Apple-silicon Mac mini in a CI runner).

---

## Linux build (deferred — needs Linux to run on)

**Toolchain extras (run ON Linux — Ubuntu 22.04 example):**

```bash
sudo apt-get update
sudo apt-get install -y \
  libwebkit2gtk-4.1-dev \
  libappindicator3-dev \
  librsvg2-dev \
  patchelf \
  build-essential \
  curl wget file \
  libxdo-dev \
  libssl-dev
```

**Build command:**

```bash
bun install
bun tauri build --bundles appimage,deb,rpm
```

**Expected outputs:**

| Artifact | Path |
|---|---|
| AppImage | `src-tauri/target/release/bundle/appimage/crewmap_0.8.0_amd64.AppImage` |
| .deb | `src-tauri/target/release/bundle/deb/crewmap_0.8.0_amd64.deb` |
| .rpm | `src-tauri/target/release/bundle/rpm/crewmap-0.8.0-1.x86_64.rpm` |

**Cross-compilation from Windows: NOT SUPPORTED.** Same reasoning as macOS — Tauri's Linux pipeline depends on real GTK + WebKitGTK at build time. Run on real Linux.

---

## CI build via tag push (GitHub Actions matrix)

The release pipeline lives at `.github/workflows/release.yml`. v0.8 wired the canvas-core sibling-checkout step (Option A from `.github/workflows/README.md` § canvas-core in CI).

**Triggers:**
- Tag push matching `v*.*.*` (e.g. `v1.0.0`, `v0.9.0-beta.1`)
- Manual via `workflow_dispatch` (with optional release-notes input)

**Matrix:**

| Platform | Runner | Targets |
|---|---|---|
| Windows | `windows-latest` | `x86_64-pc-windows-msvc` → `.exe`, `.msi` |
| macOS | `macos-latest` | `universal-apple-darwin` → `.dmg`, `.app` |
| Linux | `ubuntu-22.04` | `x86_64-unknown-linux-gnu` → `.AppImage`, `.deb` |

**Output:** Draft GitHub Release (the workflow uses `releaseDraft: true`) with all installers attached. Maintainer then manually inspects + publishes via the GitHub web UI.

**Local validation (v0.8 result):** YAML parse via `node yaml@2.x` — clean (13 steps, 3 matrix entries, 2 triggers). `act` not installed locally; deferred to a future cycle that actually changes action versions or matrix expansion. See `.github/workflows/README.md` § Testing the workflow locally.

**Pre-requisite for first real run:** push crewmap to GitHub (gated by OAuth secret rotation per `LAUNCH_CHECKLIST.md` § CRITICAL).

---

## Signing + notarization (INFRA SCAFFOLDED in v0.9 · NO CERTS PURCHASED)

**Status as of v0.9:** All signing PATHS are wired and OFF by default. Flipping any single env var / repo secret turns the corresponding sign step on at the next build — no YAML edit required. No certs purchased; bundles ship unsigned and trigger the documented SmartScreen / Gatekeeper warnings.

Both Apple Developer ID (~$99/yr) and Windows EV code-signing (~$200-700/yr) are documented in `LAUNCH_CHECKLIST.md` § Phase 1 and route through `budget-analyzer-pm` per the user's memory `project_budget_analyzer_pm.md`.

### Scaffolding shipped in v0.9

| Path | File | Default | Activates when |
|---|---|---|---|
| Tauri config — Windows | `src-tauri/tauri.conf.json` `bundle.windows.certificateThumbprint` | empty `""` | populated with a 40-char SHA1 thumbprint |
| Tauri config — macOS | `src-tauri/tauri.conf.json` `bundle.macOS.signingIdentity` | `null` | populated with `"Developer ID Application: <Name> (<TeamID>)"` |
| macOS entitlements | `src-tauri/entitlements.plist` | sandbox: false, network client, user-selected RW | referenced by tauri.conf.json (always loaded) |
| Local sign script (Windows) | `scripts/sign-windows.ps1` | no-op without env | `$env:CREWMAP_SIGN_WINDOWS_THUMBPRINT` is set |
| Local notarize script (macOS) | `scripts/notarize-macos.sh` | no-op without env | `APPLE_ID` + `APPLE_PASSWORD` + `APPLE_TEAM_ID` are all set |
| CI sign step (Windows) | `.github/workflows/release.yml` — Sign Windows artifacts | skipped on missing secret | `secrets.WINDOWS_CERT_THUMBPRINT` is set |
| CI notarize step (macOS) | `.github/workflows/release.yml` — Notarize macOS artifacts | skipped on missing secret | `secrets.APPLE_ID`/`APPLE_PASSWORD`/`APPLE_TEAM_ID` all set |
| CI env-driven sign (both) | `.github/workflows/release.yml` — tauri-action env block | tauri-action treats missing as skip | `secrets.APPLE_CERTIFICATE` / `secrets.WINDOWS_CERTIFICATE` (etc.) set |

Verify the v0.9 default (no signing) still works:

```powershell
# From C:/Users/eugin/projects/crewmap/ with NO env vars set:
bun run tauri:build
# Bundles still produce in src-tauri/target/release/bundle/ — unsigned, same as v0.8.
```

### Provisioning Windows code-signing (when the budget event fires)

1. **Buy** an EV or OV cert from DigiCert / Sectigo / SSL.com ($200-$700/yr).
   - EV cert ships on a hardware token (USB) — required for instant SmartScreen reputation.
   - OV cert ships as a downloadable `.pfx` — 1-2 weeks of SmartScreen warnings before reputation accumulates.
2. **Import** to the Windows cert store:
   ```powershell
   Import-PfxCertificate -FilePath cert.pfx -CertStoreLocation Cert:\CurrentUser\My
   ```
3. **Discover the thumbprint:**
   ```powershell
   Get-ChildItem Cert:\CurrentUser\My | Select-Object Subject, Thumbprint
   ```
4. **Set the env var BEFORE building (local sign):**
   ```powershell
   $env:CREWMAP_SIGN_WINDOWS_THUMBPRINT = "<40-char-thumbprint>"
   bun run tauri:build
   pwsh scripts/sign-windows.ps1   # signs the produced MSI + NSIS artifacts
   ```
   Alternative — populate `bundle.windows.certificateThumbprint` directly in `tauri.conf.json` and Tauri signs during bundling. Either path works; the env var is preferred so the config file stays clean and the thumbprint isn't committed to git.
5. **CI (GitHub Actions):** add `WINDOWS_CERT_THUMBPRINT` (and `WINDOWS_CERTIFICATE` + `WINDOWS_CERTIFICATE_PASSWORD` if you also want tauri-action's native path) as repo secrets. The workflow step lights up automatically.

### Provisioning macOS code-signing + notarization (when the budget event fires)

1. **Enroll** in the Apple Developer Program ($99/yr) at developer.apple.com.
2. **Generate** a "Developer ID Application" cert in developer.apple.com → Certificates → Add → Developer ID Application. Download + import to your Mac keychain.
3. **Export** the cert as a password-protected `.p12` for CI (Keychain Access → right-click cert → Export → .p12).
4. **Create** an app-specific password at appleid.apple.com → Sign-In and Security → App-Specific Passwords → Generate Password. This is what `APPLE_PASSWORD` holds — NOT your Apple ID password.
5. **Find** your 10-character Team ID in developer.apple.com → Membership.
6. **Set** the signing identity in `tauri.conf.json`:
   ```json
   "bundle": { "macOS": { "signingIdentity": "Developer ID Application: Your Name (ABCDEFGHIJ)" } }
   ```
   …or pass `APPLE_SIGNING_IDENTITY` as an env var that the build wrapper substitutes.
7. **Local sign + notarize:**
   ```bash
   export APPLE_ID="you@example.com"
   export APPLE_PASSWORD="app-specific-password"
   export APPLE_TEAM_ID="ABCDEFGHIJ"
   bun tauri build --target universal-apple-darwin
   bash scripts/notarize-macos.sh   # submits to Apple, polls, then staples the ticket
   ```
8. **CI:** add `APPLE_CERTIFICATE` (base64-encoded .p12), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` as repo secrets. The workflow step lights up automatically.

### Auto-updater (v1.0+ deferred)

`tauri-plugin-updater` is mentioned in `architecture-report.md` § Auto-update mechanism as a v1.0 plan that requires code-signing first. v0.9 deliberately does NOT add the plugin or generate the signing keypair — the work is gated on the signing decision (no point generating updater keys if we won't sign the binaries those updates would replace). When the user is ready: `bun tauri signer generate`, store the public key in `tauri.conf.json` `plugins.updater.pubkey`, set `TAURI_SIGNING_PRIVATE_KEY` as a repo secret. See concerns.md v0.9 entry for the full deferral note.

### Why scaffolding-only in v0.9?

Per the user directive ("continue till v1.0, don't deploy, I haven't created the domain") + the free-first budget preference memory: scaffolding lets the v1.0 cycle flip a single env var (or set a single repo secret) and ship signed bundles without any code change. No purchase commitment is made by v0.9 — the budget-analyzer-pm two-pass gate stays the canonical purchase decision flow.

---

## Troubleshooting

### "MSVC build tools not found" (Windows)

```powershell
# Verify cl.exe is on PATH or installed
where cl
# If missing, install Build Tools:
#   https://visualstudio.microsoft.com/visual-cpp-build-tools/
# Select "Desktop development with C++" workload.
```

### "WebView2 runtime not detected" (Windows 10)

```powershell
# Force-install the WebView2 evergreen runtime
winget install Microsoft.EdgeWebView2Runtime
# Or download from:
#   https://developer.microsoft.com/microsoft-edge/webview2/
```

### Prisma-like EPERM on `bun install` (Windows)

We've seen this exact failure pattern with Prisma DLLs (per memory `lesson_windows_prisma_dll_lock.md` + `lesson_windows_npm_install_eperm.md`). For crewmap specifically: kill any running `crewmap.exe` + the dev `tauri:dev` process before `bun install` retries. Windows holds file locks longer than Unix.

### "linker error / link.exe not found" (Windows in CI)

The workflow assumes `windows-latest` has MSVC pre-installed (true as of 2026). If a future runner image drops it, prepend the `ilammy/msvc-dev-cmd@v1` action — documented in `.github/workflows/README.md` § Failure modes.

### Renderer build hangs (any platform)

```powershell
# Likely Vite + a hot-reload conflict from a still-running tauri:dev. Kill all:
Stop-Process -Name node, vite, tauri -Force -ErrorAction SilentlyContinue
bun run tauri:build
```

### Bundle is bigger than expected (>20 MB Windows)

The release profile in `src-tauri/Cargo.toml` already enables `panic=abort`, `lto=true`, `opt-level="s"`, `strip=true`. v0.8 actuals: 6.3 MB exe / 3.2 MB MSI / 2.4 MB NSIS. If a future cycle balloons this, check for stray bin-included assets in `src-tauri/icons/` or large dependencies added to `Cargo.toml`.

---

## Cross-references

- `.github/workflows/release.yml` — the CI matrix
- `.github/workflows/README.md` — secrets + canvas-core in CI
- `LAUNCH_CHECKLIST.md` — gates (signing, OAuth rotation, domain)
- `landing/faq.md` — user-facing SmartScreen / Gatekeeper workaround docs
- `landing/screenshots/` — v0.8 captures
- Memory `lesson_windows_npm_install_eperm.md` — why bun, not npm
- Memory `lesson_windows_prisma_dll_lock.md` — same Windows file-locking family
- Memory `project_budget_analyzer_pm.md` — code-signing budget event routing
- Memory `feedback_gitaudit_secret_rotation_pending.md` — CRITICAL OAuth gate before any public push
