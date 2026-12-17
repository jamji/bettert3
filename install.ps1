# BetterT3 installer for Windows (PowerShell). Run in a terminal:
#   irm https://github.com/jamji/bettert3/releases/latest/download/install.ps1 | iex
# Env: BETTERT3_HOME (default %LOCALAPPDATA%\BetterT3), BETTERT3_NO_LAUNCHER=1
$ErrorActionPreference = "Stop"
$Repo = "jamji/bettert3"
$Home_ = if ($env:BETTERT3_HOME) { $env:BETTERT3_HOME } else { Join-Path $env:LOCALAPPDATA "BetterT3" }
function Say($m) { Write-Host "[BetterT3] " -ForegroundColor Magenta -NoNewline; Write-Host $m }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Say "Node.js 22+ is required (https://nodejs.org)"; exit 1 }
$ver = (Invoke-RestMethod "https://api.github.com/repos/$Repo/releases/latest").tag_name -replace '^v',''
Say "downloading BetterT3 $ver (windows)"
$tmp = Join-Path $env:TEMP "bettert3-$ver"; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue; New-Item $tmp -ItemType Directory | Out-Null
$base = "https://github.com/$Repo/releases/download/v$ver"
Invoke-WebRequest "$base/bettert3-$ver-windows.zip" -OutFile "$tmp\b.zip"
Invoke-WebRequest "$base/SHA256SUMS" -OutFile "$tmp\SHA256SUMS"
$want = ((Get-Content "$tmp\SHA256SUMS") | Where-Object { $_ -match "bettert3-$ver-windows\.zip" }) -split '\s+' | Select-Object -First 1
$got = (Get-FileHash "$tmp\b.zip" -Algorithm SHA256).Hash.ToLower()
if ($want -ne $got) { Say "checksum mismatch — refusing to install"; exit 1 }
Expand-Archive "$tmp\b.zip" -DestinationPath "$tmp\x" -Force
New-Item $Home_ -ItemType Directory -Force | Out-Null
Copy-Item "$tmp\x\*\*" $Home_ -Recurse -Force
Say "installed to $Home_"
if (-not $env:BETTERT3_NO_LAUNCHER) { & (Join-Path $Home_ "bin\better-t3.ps1") install }
$userBin = Join-Path $env:LOCALAPPDATA "Microsoft\WindowsApps"
Say "start T3 from the BetterT3 shortcut, or:  $Home_\bin\better-t3.cmd run"
