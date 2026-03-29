param(
  [string]$NsSource = "C:\Users\felip\Downloads\NOVA NS Versao 5",
  [string]$PalantirLocalSource = "C:\Users\felip\Downloads\CONSTRUDATA---PALANTIR-main\CONSTRUDATA---PALANTIR-main",
  [string]$PalantirGit = "https://github.com/Joaodesouzanery/CONSTRUDATA---PALANTIR.git"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$upstreams = Join-Path $root ".upstreams"

if (-not (Test-Path $upstreams)) {
  New-Item -ItemType Directory -Path $upstreams | Out-Null
}

$nsLink = Join-Path $upstreams "ns_v5_full"
if (-not (Test-Path $nsLink)) {
  New-Item -ItemType Junction -Path $nsLink -Target $NsSource | Out-Null
}

$palLocalLink = Join-Path $upstreams "palantir_local"
if (-not (Test-Path $palLocalLink)) {
  New-Item -ItemType Junction -Path $palLocalLink -Target $PalantirLocalSource | Out-Null
}

$palGit = Join-Path $upstreams "palantir_git"
if (-not (Test-Path $palGit)) {
  git clone --depth 1 $PalantirGit $palGit
} else {
  Push-Location $palGit
  git fetch --depth 1 origin
  git reset --hard origin/HEAD
  Pop-Location
}

Write-Host "Upstreams prontos:"
Write-Host "  NS brain:      $nsLink"
Write-Host "  Palantir local: $palLocalLink"
Write-Host "  Palantir git:   $palGit"
