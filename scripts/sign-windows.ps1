# crewmap -- Windows post-bundle signing helper (v0.9 scaffold).
#
# Wraps signtool.exe so signing is OFF by default and only fires when the
# CREWMAP_SIGN_WINDOWS_THUMBPRINT env var is set. This keeps unsigned builds
# (the v0.8 default) working unchanged.
#
# Usage (manual local sign -- after a `bun run tauri:build`):
#
#   $env:CREWMAP_SIGN_WINDOWS_THUMBPRINT = "<sha1-thumbprint-of-cert>"
#   pwsh scripts/sign-windows.ps1
#
# Usage (CI -- release.yml passes the secret as an env var; the script
# becomes a no-op if the secret is missing, which is the safe v0.9
# default):
#
#   - name: Sign Windows artifacts (v0.9 scaffold -- no-op without thumbprint)
#     if: matrix.platform == 'windows-latest'
#     env:
#       CREWMAP_SIGN_WINDOWS_THUMBPRINT: ${{ secrets.WINDOWS_CERT_THUMBPRINT }}
#     run: pwsh scripts/sign-windows.ps1
#
# Provisioning the thumbprint (one-time, when the user is ready to ship):
#   1. Purchase EV or OV cert from DigiCert / Sectigo / SSL.com ($200–$700/yr).
#   2. Import the .pfx into the Windows cert store:
#        Import-PfxCertificate -FilePath cert.pfx -CertStoreLocation Cert:\CurrentUser\My
#   3. Discover the thumbprint:
#        Get-ChildItem Cert:\CurrentUser\My | Select Subject, Thumbprint
#   4. Set the env var BEFORE building:
#        $env:CREWMAP_SIGN_WINDOWS_THUMBPRINT = "<40-char-thumbprint>"
#   5. Build, then run this script.
#
# Why a post-bundle script instead of relying on tauri.conf.json's
# certificateThumbprint field?
#
#   - Tauri DOES sign during bundling if certificateThumbprint is populated
#     in tauri.conf.json. We KEEP that path open (the field is present in
#     tauri.conf.json with an empty string default -- set it directly if you
#     prefer config-driven signing).
#   - This script is the ENV-VAR-DRIVEN alternative: no config edit needed,
#     works the same locally + in CI, signs the produced MSI + NSIS
#     artifacts after the fact, and is a clean no-op when the env var is
#     missing.
#   - Belt + suspenders: even if config-driven signing is wired later, this
#     script can validate / re-sign / add timestamping in CI.

$ErrorActionPreference = "Stop"

$thumbprint = $env:CREWMAP_SIGN_WINDOWS_THUMBPRINT

if ([string]::IsNullOrWhiteSpace($thumbprint)) {
    Write-Host "[sign-windows] CREWMAP_SIGN_WINDOWS_THUMBPRINT not set -- skipping signing (this is the v0.9 default; unsigned bundles will produce). To enable signing, see scripts/sign-windows.ps1 header." -ForegroundColor Yellow
    exit 0
}

# Resolve signtool -- prefer the Windows SDK location used by tauri-action.
$signtool = $null
$candidates = @(
    "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.0.22621.0\x64\signtool.exe",
    "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.0.22000.0\x64\signtool.exe",
    "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.0.19041.0\x64\signtool.exe",
    "${env:ProgramFiles(x86)}\Windows Kits\10\bin\x64\signtool.exe"
)
foreach ($candidate in $candidates) {
    if (Test-Path $candidate) {
        $signtool = $candidate
        break
    }
}
if (-not $signtool) {
    $cmd = Get-Command signtool.exe -ErrorAction SilentlyContinue
    if ($cmd) { $signtool = $cmd.Source }
}
if (-not $signtool) {
    Write-Error "[sign-windows] signtool.exe not found. Install Windows SDK (https://developer.microsoft.com/windows/downloads/windows-sdk/) or add signtool to PATH."
    exit 1
}

$digest = if ($env:CREWMAP_SIGN_DIGEST_ALGORITHM) { $env:CREWMAP_SIGN_DIGEST_ALGORITHM } else { "sha256" }
$tsUrl = if ($env:CREWMAP_SIGN_TIMESTAMP_URL) { $env:CREWMAP_SIGN_TIMESTAMP_URL } else { "http://timestamp.digicert.com" }

$repoRoot = Split-Path $PSScriptRoot -Parent
$bundleDir = Join-Path $repoRoot "src-tauri\target\release\bundle"

if (-not (Test-Path $bundleDir)) {
    Write-Error "[sign-windows] Bundle dir not found: $bundleDir. Did you run 'bun run tauri:build' first?"
    exit 1
}

$artifacts = @()
$artifacts += Get-ChildItem -Path $bundleDir -Recurse -Include "*.msi", "*.exe" -ErrorAction SilentlyContinue

if ($artifacts.Count -eq 0) {
    Write-Warning "[sign-windows] No .msi or .exe artifacts found under $bundleDir -- nothing to sign."
    exit 0
}

Write-Host "[sign-windows] Signing $($artifacts.Count) artifact(s) with thumbprint $thumbprint" -ForegroundColor Cyan

foreach ($artifact in $artifacts) {
    Write-Host "  -> $($artifact.FullName)" -ForegroundColor Gray
    & $signtool sign `
        /sha1 $thumbprint `
        /fd $digest `
        /td $digest `
        /tr $tsUrl `
        /d "crewmap" `
        $artifact.FullName
    if ($LASTEXITCODE -ne 0) {
        Write-Error "[sign-windows] signtool failed for $($artifact.FullName) (exit $LASTEXITCODE)"
        exit $LASTEXITCODE
    }
}

Write-Host "[sign-windows] Signed $($artifacts.Count) artifact(s) successfully." -ForegroundColor Green
