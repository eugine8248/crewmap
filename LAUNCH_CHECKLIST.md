# crewmap — pre-launch checklist (v1.0 gate)

**Date created:** 2026-05-21 (v0.7 cycle)
**Last updated:** 2026-05-21 (v1.0 cycle — feature-complete, awaiting external publish gates)
**Status:** SCAFFOLDED — not yet executed. The v1.0 codebase is feature-complete and version-locked; the publish gates below remain external-prerequisite work for the user.
**Owner:** desktop-builder-pm (PM-equivalent) → user (executor for budget + identity items).

This is the runbook that gates the v1.0 public launch. **Crewmap v1.0 is feature-complete but not yet published** — the code, bundles, README, and signing infrastructure are all locked at v1.0.0. The v0.6 → v0.9 cycles deliberately deferred all public-surface work to keep the OAuth secret rotation window safe and the budget decision deferred; the v1.0 cycle locked the feature surface without crossing any deploy gate.

Items are grouped by cost (free / paid) and dependency (what blocks what). Order is the recommended execution sequence at publish time.

---

## Pre-flight check (v1.0 — run before tagging)

Walk this list before running `git tag v1.0.0`. If any box is unticked, **stop and resolve before tagging**.

- [ ] All three version files at `1.0.0` — `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`. (Verified shipped in v1.0; re-confirm before tagging in case a hotfix bumped them.)
- [ ] `bunx tsc --noEmit` PASS — no TypeScript errors.
- [ ] `cargo check` PASS — no Rust errors or warnings.
- [ ] `cargo test --lib` PASS — currently 41/41 in v1.0; ensure no regressions.
- [ ] `bun run tauri:build` produces `crewmap_1.0.0_x64_en-US.msi` + `crewmap_1.0.0_x64-setup.exe` cleanly on Windows. Validate the standalone `crewmap.exe` launches and opens a real agents-root without errors.
- [ ] `node yaml@2.x` parse of `.github/workflows/release.yml` PASS — 15 steps, 3 matrix entries, 2 triggers.
- [ ] `scripts/sign-windows.ps1` no-op smoke clean (without `CREWMAP_SIGN_WINDOWS_THUMBPRINT`).
- [ ] `scripts/notarize-macos.sh` no-op smoke clean (without `APPLE_ID`/`APPLE_PASSWORD`/`APPLE_TEAM_ID`).
- [ ] CRITICAL section below (OAuth rotation) is fully complete — three rotations + smoke tests confirmed.

---

## CRITICAL — OAuth secret rotation (must happen FIRST)

Per memory `feedback_gitaudit_secret_rotation_pending.md` (2026-05-19, still open as of 2026-05-21):

Three OAuth client secrets were exposed in chat on 2026-05-19 and are still pending rotation:

- [ ] **gitaudit Google OAuth client secret** — rotate at `console.cloud.google.com` → APIs & Services → Credentials → gitaudit project → reset client secret. Update wherever gitaudit reads it from (env var / secrets manager). Smoke-test the OAuth login flow.
- [ ] **gitaudit GitHub OAuth client secret** — rotate at `github.com/settings/developers` → OAuth Apps → gitaudit → "Generate a new client secret". Update env var. Smoke-test.
- [ ] **framedeck Google OAuth client secret** — same flow as gitaudit Google. Update framedeck env var. Smoke-test framedeck's Google sign-in.

**Blocker scope:** rotation must complete before:
- Any `git push` of crewmap to a public GitHub repo
- Any domain registration (because domain registration touches the same Cloudflare account that hosts framedeck → exposure surface)
- Any framedeck deploy / launch
- Any gitaudit deploy / launch
- Any Stripe live-mode activation across the user's project portfolio

**For crewmap specifically:** the rotation affects framedeck + gitaudit but not crewmap directly. However, the same Google/GitHub identity infrastructure is shared, so deferring crewmap's public push until rotation is done is the safest sequence.

**Effort:** ~30-60 minutes total (3 rotations × ~10 minutes each + smoke tests).
**Cost:** $0.

---

## Signing prerequisites — only when user is ready to publish

**This section is the cost summary of what it takes to ship a "no scary warnings on first launch" v1.0.** Each item below is independent — you can ship v1.0 with any subset signed (e.g. Windows signed, macOS unsigned-with-workaround) and document the gaps in `landing/faq.md`. The v0.9 scaffolding (per `BUILDS.md` § Signing + notarization) means flipping any single one of these on is a 1-env-var change, not a code change.

- [ ] **Windows code-signing cert** — EV or OV cert from DigiCert / Sectigo / SSL.com (~$200-$700/yr). EV ships on a hardware token + grants instant SmartScreen reputation; OV is downloadable .pfx + 1-2 weeks of reputation warm-up. **Recommendation:** OV first ($200/yr) to validate the install-conversion lift; upgrade to EV ($500/yr) if data justifies. Skipping this is fine if user volume is low — document the "More info → Run anyway" SmartScreen workaround in landing/faq.md and accept the conversion drop.
- [ ] **Apple Developer Program enrollment** — $99/yr at developer.apple.com. Required for the Developer ID Application cert + notarization. Without this, macOS users get a hard "can't be opened because Apple cannot check it for malicious software" block (not just a warning). Skipping this materially hurts macOS install conversion — recommend paying if any macOS launch traction is expected.
- [ ] **Domain registration** — `crewmap.dev` at Cloudflare Registrar or Porkbun (~$10-15/yr for .dev). See Phase 2 below for the full registration flow.

**Total minimum spend for a "no warnings, no excuses" v1.0:**

| Item | Per-year cost | Skip impact |
|---|---|---|
| Windows OV cert | $200/yr | SmartScreen warnings for 1-2 weeks per release |
| Apple Developer Program | $99/yr | macOS install blocked unless user runs `xattr -d com.apple.quarantine` |
| Domain (crewmap.dev) | $12/yr | Landing must publish on `crewmap.pages.dev` subdomain |
| **Total** | **~$311/yr** | (or $0 with all documented workarounds) |

**Free-first path** per user memory `user_budget_preference_free_first.md`: defer all three. Ship unsigned v1.0 on `crewmap.pages.dev` with workarounds documented. Re-evaluate at v1.1+ once real install conversion data exists. The v0.9 scaffolding stays in place ready to flip on whenever the budget event fires.

**Effort:** 2-4 days of focused budget research + cert purchase + signing-flow validation (per Apple/Windows side).
**Cost:** $0 (defer with workarounds) or ~$311/yr (full signing + domain).

---

## Phase 1 — Code signing budget decision (route to budget-analyzer-pm)

Route to `budget-analyzer-pm` per memory `project_budget_analyzer_pm.md`. Two-pass gate (rough@Discovery + precise@QA).

### Apple Developer ID (macOS)

- [ ] **Decide:** sign macOS builds? (~$99/yr)
- [ ] If yes:
  - [ ] Enroll in Apple Developer Program
  - [ ] Generate Developer ID Application + Developer ID Installer certificates
  - [ ] Export as `.p12`, base64-encode, add to GitHub Secrets per `.github/workflows/README.md` § Secrets v0.9
  - [ ] App-specific password for notarization
- [ ] If no:
  - [ ] Document the "right-click → Open" Gatekeeper workaround in README + landing/faq.md
  - [ ] Accept the ~50% drop in macOS install conversion as the cost of $0 spend

### Windows EV / OV code signing

- [ ] **Decide:** sign Windows builds? (~$200-500/yr depending on EV vs OV)
- [ ] If yes:
  - [ ] Purchase EV cert from DigiCert / Sectigo / SSL.com (DigiCert preferred — fastest SmartScreen reputation)
  - [ ] Receive hardware token (EV) or download .pfx (OV)
  - [ ] Base64-encode, add to GitHub Secrets
- [ ] If no:
  - [ ] Document "More info → Run anyway" workaround in README + landing/faq.md
  - [ ] Expect 1-2 weeks of SmartScreen warnings before reputation accumulates

### Auto-update (depends on code signing)

- [ ] If both Apple + Windows are signed:
  - [ ] Generate Tauri updater signing keys (`bun tauri signer generate`)
  - [ ] Add to GitHub Secrets
  - [ ] Wire `tauri-plugin-updater` in `src-tauri/tauri.conf.json`
  - [ ] Stand up an updater JSON endpoint (GitHub Releases works as a free hosting backend)
- [ ] If unsigned:
  - [ ] Manual download from GitHub Releases is the v1.0 update path
  - [ ] Re-evaluate at v1.1+ if user volume justifies the spend

**Effort:** 1-2 days of focused budget research + 2-4 hours per cert purchase + 2-4 hours per OS signing wire-up.
**Cost:** $0 (defer) or $99-$600/yr (sign).
**Recommendation per user memory `user_budget_preference_free_first.md`:** defer initially. Ship unsigned v1.0 with documented workarounds. Re-evaluate at v1.1+ based on real install conversion data.

---

## Phase 2 — Domain registration

- [ ] **Confirm domain choice.** `crewmap.dev` is locked in architecture-report.md (`.com / .co` collisions are HR / maritime products — see concerns.md 2026-05-21).
- [ ] **Check availability** at the registrar of choice. As of 2026-05-21 architecture cycle, `crewmap.dev` was clean.
- [ ] **Register `crewmap.dev`** at Cloudflare Registrar (free transfer, at-cost renewals — ~$10-15/yr for .dev). Match the user's existing CF infrastructure (rayChem, framedeck).
  - Alternative: Porkbun (~$11/yr .dev, no Cloudflare lock-in)
- [ ] **Bind DNS to Cloudflare Pages** (assumes you choose CF Pages for landing):
  - [ ] Add `crewmap.dev` to Cloudflare DNS
  - [ ] Add CNAME for the apex (CF flattens it) → `crewmap.pages.dev`
  - [ ] Verify HTTPS auto-provisions (CF universal SSL — free)
- [ ] **Set up email forwarding** (free via Cloudflare Email Routing):
  - [ ] `hello@crewmap.dev` → user's primary email
  - [ ] `security@crewmap.dev` → user's primary email (for vuln disclosure)

**Effort:** 30-60 minutes (most of it waiting for DNS propagation).
**Cost:** ~$10-15/yr.
**Defer trigger:** if launch is delayed indefinitely, holding the domain is still cheap insurance.

---

## Phase 3 — GitHub repo creation + push

After OAuth rotation (CRITICAL § above) is complete.

- [ ] **Verify `gh` CLI is authenticated** (user memory: `gh` is installed at `C:\Users\eugin\gh\bin\gh.exe`, not auth'd by default).
  - [ ] `gh auth login` → GitHub.com → HTTPS → use Windows Credential Manager (already cached)
- [ ] **Initialize the repo** locally:
  - [ ] `cd C:/Users/eugin/projects/crewmap`
  - [ ] `git init`
  - [ ] Verify `.gitignore` is comprehensive (review entries — should already cover `node_modules/`, `dist/`, `target/`, `src-tauri/target/`, `.DS_Store`, `*.log`, secrets files)
  - [ ] `git add -A` (carefully — review with `git status` first; no `.env` or credentials files)
  - [ ] `git commit -m "crewmap v1.0.0 initial public commit"`
- [ ] **Create the GitHub repo:**
  - [ ] `gh repo create eugine8248/crewmap --public --description "Design your Claude Code agent system. Watch it run. Tauri 2 canvas for .claude/ directories." --homepage https://crewmap.dev`
  - [ ] `git push -u origin main`
- [ ] **Tag v1.0.0:**
  - [ ] `git tag v1.0.0 -m "v1.0.0 — public launch"`
  - [ ] `git push origin v1.0.0`
  - [ ] **Watch Actions tab** — `release.yml` should fire automatically and produce a Draft Release with 3 installers attached
- [ ] **Polish the draft release:**
  - [ ] Edit release body to be launch-quality copy (cross-link landing, README, comparison.md)
  - [ ] Verify all 3 installers (`.exe`, `.dmg`, `.AppImage`) downloaded + smoke-tested before publishing
  - [ ] Click "Publish release"

**Effort:** 1-2 hours (most of it waiting for the Actions build matrix and smoke-testing the installers).
**Cost:** $0.
**Reference:** `.github/workflows/README.md` § C — Sacrificial private GitHub repo.

---

## Phase 4 — Landing page publish

After domain is registered + bound.

- [ ] **Publish `landing/` to Cloudflare Pages** (recommended path per `landing/README.md`):
  - [ ] `wrangler pages deploy landing --project-name=crewmap --branch=main`
  - [ ] Custom domain in CF dashboard → `crewmap.dev`
  - [ ] Verify HTTPS, mobile rendering, dark/light mode, all anchor links
- [ ] **Replace screenshot placeholders.** Search `landing/` for `TODO (user-action)` — capture + commit the 10 screenshots listed in `landing/README.md`.
- [ ] **Generate the OG card.** 1200×630 PNG, brand-dot pulse + tagline. Add as `landing/img/og-card.png` and update the commented `<meta property="og:image">` in `index.html`.
- [ ] **Verify Open Graph preview** via Twitter Card Validator / Facebook OG Debugger.

**Effort:** 2-4 hours (most of it screenshot capture).
**Cost:** $0 (free CF Pages tier handles plenty of traffic).

---

## Phase 5 — License decision

Currently `package.json` does not set `license` and the README says "TBD pending v1.0".

- [ ] **Decide license.** Top candidates:
  - **MIT** (matches framedeck precedent; minimum-friction OSS)
  - **Apache-2.0** (matches Emdash + general OSS-agent-tools convention; explicit patent grant)
  - **Other** (BSL / commercial / dual-license — only if monetization story is concrete)
- [ ] **Add `LICENSE` file** to the repo root.
- [ ] **Update `package.json`** with `"license": "MIT"` (or Apache-2.0).
- [ ] **Update README** Acknowledgments / License section accordingly.

**Effort:** 1 hour of research + 10 minutes of file edits.
**Cost:** $0.
**Recommendation:** MIT — matches framedeck, minimal friction, lowest cognitive load for adopters.

---

## Phase 6 — Launch posts

- [ ] **Product Hunt submission:**
  - [ ] Schedule for a Tuesday or Wednesday launch (PH's peak voting window)
  - [ ] Maker comment drafted in advance (2-3 paragraph "why I built this" + the Emdash side-by-side framing)
  - [ ] Hero GIF / video ready (per `landing/hero.md` § Placeholder)
  - [ ] At least 5 friends/colleagues pre-warned to upvote in the first hour
- [ ] **Hacker News Show HN submission:**
  - [ ] Submit ~24 hours AFTER the PH launch (so PH traffic doesn't drown HN)
  - [ ] Title: `Show HN: crewmap – a canvas for designing Claude Code agent systems`
  - [ ] First comment: paragraph explaining the wedge (Emdash runs / crewmap designs), the privacy posture (metadata-only monitor), and the source-build instructions
- [ ] **X / Bluesky / Mastodon thread:**
  - [ ] 5-7 tweet thread with the hero screenshot, the comparison table, and the GitHub repo link
  - [ ] Schedule for the same hour as the PH launch
- [ ] **Reddit (if appropriate):**
  - [ ] `r/ClaudeAI`, `r/LocalLLaMA`, `r/programming` — but ONLY if active in those subs already (drive-by posts get deleted by mods)
- [ ] **Personal blog post / DEV / Hashnode** (optional, evergreen SEO):
  - [ ] "I built a canvas for my agents — here's why I needed to" — 1500-2000 words

**Effort:** 1 full day to draft all the copy + 1 hour day-of-launch to fire the posts.
**Cost:** $0 (organic only — paid promotion deferred per `user_budget_preference_free_first.md`).

---

## Phase 7 — Post-launch hygiene

- [ ] **Monitor first 24 hours.** PH comments, HN comments, GitHub issues. Reply to everything.
- [ ] **Patch any P0 bugs** that surface immediately (use the release workflow to ship v1.0.1 hotfixes).
- [ ] **Capture telemetry-free signal** — count GitHub stars, Releases downloads, landing-page views (CF Pages analytics is free + privacy-respecting).
- [ ] **Triage feature requests** into the v1.1 roadmap. Don't say yes to everything — defer to the architecture-report.md scope discipline.

**Effort:** ongoing, ~1-2 hours/day for the first week.
**Cost:** $0.

---

## Hard "DO NOT" reminders

- **DO NOT TAG OR PUSH `v1.0.0` until ALL THREE of (OAuth secrets rotated · domain `crewmap.dev` registered · code-signing certs purchased) are done, OR the user explicitly overrides any of the three.** This is the v0.9-locked combined gate, **re-confirmed as binding in v1.0**. The v0.9 signing scaffolding (`BUILDS.md` § Signing + notarization) makes the certs trivial to wire once purchased — but tagging v1.0.0 with `crewmap_1.0.0_x64*.msi` artifacts that are unsigned + hosted on a `*.pages.dev` subdomain creates a permanently-archived bad first impression on the GitHub Releases page. Wait until at least one of the workarounds (OV cert with FAQ link · `crewmap.pages.dev` with redirect docs) is sound enough to stand behind. The v1.0 cycle locked the feature surface and the bundles, NOT the publish action — every artifact is on disk at `src-tauri/target/release/bundle/` ready to upload when the gate clears.
- **DO NOT push to GitHub before OAuth secret rotation is complete.** Re-read the CRITICAL section above.
- **DO NOT register the domain before deciding the registrar.** Cloudflare lock-in is fine but acknowledge it. Porkbun is the free-out option.
- **DO NOT purchase code-signing certs without routing through budget-analyzer-pm.** Two-pass gate (rough@Discovery + precise@QA) per memory `project_budget_analyzer_pm.md`.
- **DO NOT submit to PH before landing screenshots are real (not placeholders).** PH visitors bounce in <5 seconds without a screenshot.
- **DO NOT push the workflow `.github/workflows/release.yml` to GitHub as-is in v0.7.** The canvas-core checkout step is a TODO; tagging v1.0.0 before wiring it will produce a broken build. See `.github/workflows/README.md` § canvas-core in CI.
- **DO NOT use `npm install` on Windows** (user memory `lesson_windows_npm_install_eperm.md`). The workflow uses `bun install`; keep it that way.

---

## When to re-read this checklist

- Before any `git push origin main` to a public repo
- Before any `gh repo create` on the crewmap name
- Before any `wrangler pages deploy` to a `crewmap.dev` domain
- Before any social-media announcement that names crewmap.dev as a live URL

If you're touching any of those triggers and you haven't ticked the items above, **stop**.

---

## Open questions for v1.0

These are not blockers — surface them for explicit user decision at the v1.0 gate:

1. **License — MIT or Apache-2.0?** Recommend MIT.
2. **Code signing — pay or defer?** Recommend defer; ship unsigned v1.0 with documented workarounds; reconsider at v1.1+.
3. **Landing host — Cloudflare Pages / GH Pages / Vercel?** Recommend Cloudflare Pages (matches existing user setup).
4. **Pre-release suffix policy** — `v1.0.0-beta.1` vs `v1.0.0-rc.1` vs just `v1.0.0`. Recommend `-rc` for QA / `-beta` for public testers / clean tag for release.
5. **Telemetry** — recommend NO telemetry forever, even opt-in (matches local-first wedge). Per user memory, this is also the cheapest path (no analytics infra to maintain).
6. **Repo visibility before public launch** — private during dry-run validation (v0.8), public at v1.0. Don't toggle public before OAuth rotation.

---

## Cross-references

- `feedback_gitaudit_secret_rotation_pending.md` — the OAuth rotation memory (READ FIRST before any push)
- `.github/workflows/README.md` — release pipeline secrets + canvas-core CI wiring
- `landing/README.md` — landing publish paths + screenshot capture list
- `architecture-report.md` — locked decisions (canvas-core, Tauri shell, IPC surface)
- `architecture-report.md` § "What I will NOT do without explicit further approval" — the original gate document
- User memory `user_budget_preference_free_first.md` — bias toward free / self-hosted tooling; pair every paid recommendation with a free alternative
