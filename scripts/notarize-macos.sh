#!/usr/bin/env bash
# crewmap — macOS post-bundle notarization helper (v0.9 scaffold).
#
# Wraps `xcrun notarytool submit` + `xcrun stapler staple` so notarization
# is OFF by default and only fires when APPLE_ID + APPLE_PASSWORD +
# APPLE_TEAM_ID are all set. Signing must already be wired via
# tauri.conf.json's bundle.macOS.signingIdentity (or via the
# APPLE_SIGNING_IDENTITY env var if you populate signingIdentity at build
# time through a wrapper script).
#
# Usage (manual local notarize — after a `bun tauri build` produces a
# SIGNED .dmg / .app):
#
#   export APPLE_ID="you@example.com"
#   export APPLE_PASSWORD="app-specific-password"      # NOT your Apple ID password
#   export APPLE_TEAM_ID="ABCDEFGHIJ"                  # 10-char team ID
#   bash scripts/notarize-macos.sh
#
# Usage (CI — release.yml passes the secrets as env vars; this script is a
# clean no-op when any secret is missing, matching the v0.9 default):
#
#   - name: Notarize macOS artifacts (v0.9 scaffold — no-op without creds)
#     if: matrix.platform == 'macos-latest'
#     env:
#       APPLE_ID: ${{ secrets.APPLE_ID }}
#       APPLE_PASSWORD: ${{ secrets.APPLE_PASSWORD }}
#       APPLE_TEAM_ID: ${{ secrets.APPLE_TEAM_ID }}
#     run: bash scripts/notarize-macos.sh
#
# Provisioning (one-time, when the user is ready to ship):
#   1. Enroll in Apple Developer Program ($99/yr).
#   2. Generate a "Developer ID Application" cert in developer.apple.com →
#      Certificates → Add → Developer ID Application. Download + import.
#   3. Set bundle.macOS.signingIdentity in tauri.conf.json to:
#        "Developer ID Application: <Your Name> (<TeamID>)"
#      OR leave it null and pass APPLE_SIGNING_IDENTITY at build time.
#   4. Create an app-specific password at appleid.apple.com → Sign-In and
#      Security → App-Specific Passwords → Generate Password.
#   5. Set the three env vars above before running the build + this script.
#
# Note: Tauri's tauri-action@v0 has built-in notarization support when
# these env vars are set (it calls notarytool internally). This script is
# the LOCAL equivalent — useful for dev-box validation before the first CI
# push and as a fallback if tauri-action's notarization path breaks.

set -euo pipefail

if [[ -z "${APPLE_ID:-}" ]] || [[ -z "${APPLE_PASSWORD:-}" ]] || [[ -z "${APPLE_TEAM_ID:-}" ]]; then
    echo "[notarize-macos] APPLE_ID / APPLE_PASSWORD / APPLE_TEAM_ID not all set — skipping notarization (this is the v0.9 default; bundles will produce but trigger Gatekeeper warnings on first launch). To enable, see scripts/notarize-macos.sh header." >&2
    exit 0
fi

if ! command -v xcrun >/dev/null 2>&1; then
    echo "[notarize-macos] xcrun not found — this script must run on macOS with Xcode Command Line Tools installed (xcode-select --install)." >&2
    exit 1
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Prefer the universal-apple-darwin bundle dir (matches release.yml matrix
# args "--target universal-apple-darwin"); fall back to the default release
# dir for native-arch builds.
BUNDLE_DIRS=(
    "${REPO_ROOT}/src-tauri/target/universal-apple-darwin/release/bundle"
    "${REPO_ROOT}/src-tauri/target/release/bundle"
)

ARTIFACTS=()
for DIR in "${BUNDLE_DIRS[@]}"; do
    if [[ -d "$DIR" ]]; then
        while IFS= read -r -d '' f; do
            ARTIFACTS+=("$f")
        done < <(find "$DIR" -type f \( -name "*.dmg" -o -name "*.app" \) -print0)
    fi
done

if [[ ${#ARTIFACTS[@]} -eq 0 ]]; then
    echo "[notarize-macos] No .dmg or .app artifacts found under target/.../bundle — nothing to notarize. Did you run 'bun tauri build' first?" >&2
    exit 0
fi

echo "[notarize-macos] Notarizing ${#ARTIFACTS[@]} artifact(s) for team $APPLE_TEAM_ID"

for ARTIFACT in "${ARTIFACTS[@]}"; do
    echo "  -> $ARTIFACT"

    # notarytool expects a zip or dmg or pkg. For raw .app, wrap in a zip
    # first (DMG is preferred — dmg files notarize directly).
    SUBMIT_PATH="$ARTIFACT"
    CLEANUP_ZIP=""
    if [[ "$ARTIFACT" == *.app ]]; then
        SUBMIT_PATH="${ARTIFACT}.zip"
        CLEANUP_ZIP="$SUBMIT_PATH"
        echo "     wrapping .app in zip for submission..."
        ditto -c -k --keepParent "$ARTIFACT" "$SUBMIT_PATH"
    fi

    xcrun notarytool submit "$SUBMIT_PATH" \
        --apple-id "$APPLE_ID" \
        --password "$APPLE_PASSWORD" \
        --team-id "$APPLE_TEAM_ID" \
        --wait

    if [[ -n "$CLEANUP_ZIP" ]]; then
        rm -f "$CLEANUP_ZIP"
    fi

    # Staple the notarization ticket so Gatekeeper can verify offline.
    # Stapling .dmg + .app is supported; .pkg too. Skip if it's the zip we
    # already cleaned up.
    if [[ "$ARTIFACT" == *.dmg ]] || [[ "$ARTIFACT" == *.app ]]; then
        echo "     stapling notarization ticket..."
        xcrun stapler staple "$ARTIFACT"
    fi
done

echo "[notarize-macos] Notarized ${#ARTIFACTS[@]} artifact(s) successfully."
