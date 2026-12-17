# BetterT3 — launcher + CLI for Windows (PowerShell 5.1+).  .\better-t3.ps1 run|install|uninstall|status|config|rebuild|new
param([Parameter(ValueFromRemainingArguments=$true)][string[]]$A)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $Node) { Write-Host "[BetterT3] Node.js 22+ is required (https://nodejs.org)" -ForegroundColor Red; exit 1 }
$CfgPath = Join-Path $Root "host\config.json"
function Cfg($k) { (Get-Content $CfgPath -Raw | ConvertFrom-Json).$k }
function Patch($arg) { & $Node (Join-Path $Root "host\patch.mjs") $arg 2>&1 }
$Cmd = if ($A.Count) { $A[0] } else { "help" }; $Rest = @($A | Select-Object -Skip 1)
$LnkName = "BetterT3.lnk"
function Shortcuts([switch]$Remove) {
  $ws = New-Object -ComObject WScript.Shell
  $exe = $null; try { $exe = Patch "--print-exe" | Select-Object -Last 1 } catch {}
  foreach ($d in @([IO.Path]::GetFolderPath("Programs"), [Environment]::GetFolderPath("Desktop"))) {
    if (-not (Test-Path $d)) { continue }
    $p = Join-Path $d $LnkName
    if ($Remove) { Remove-Item $p -ErrorAction SilentlyContinue; continue }
    $l = $ws.CreateShortcut($p)
    $l.TargetPath = $Node; $l.Arguments = "`"$(Join-Path $Root 'host\launch.mjs')`""; $l.WorkingDirectory = $Root
    $l.Description = "T3 Code with BetterT3"; if ($exe) { $l.IconLocation = "$exe,0" }
    $l.Save()
  }
}
switch ($Cmd) {
  "run"        { & $Node (Join-Path $Root "host\launch.mjs") @Rest }
  "install"    { if ((Cfg mainInjection) -ne $false) { Patch | Out-Host }; Shortcuts; Write-Host "[BetterT3] Installed. Start T3 from the BetterT3 shortcut. (undo: .\better-t3.ps1 uninstall)" -ForegroundColor Magenta }
  "uninstall"  { Shortcuts -Remove; Remove-Item (Join-Path $Root "state.json") -ErrorAction SilentlyContinue; Write-Host "[BetterT3] Shortcuts removed." }
  "status"     { Write-Host "root:    $Root"; $m = if ((Cfg mainInjection) -ne $false) { "on" } else { "off (CDP mode)" }; Write-Host "main:    $m"; Write-Host "mods:    $((Get-ChildItem (Join-Path $Root 'mods') -Directory).Name -join ' ')" }
  "config"     { if ($Rest[0] -eq "main" -and $Rest[1]) { $c = Get-Content $CfgPath -Raw | ConvertFrom-Json; $c.mainInjection = ($Rest[1] -in @("on","true")); $c | ConvertTo-Json | Set-Content $CfgPath; Write-Host "main-process injection: $($Rest[1])" } else { Write-Host "usage: config main on|off" } }
  "rebuild"    { Remove-Item (Join-Path $Root "app") -Recurse -Force -ErrorAction SilentlyContinue; Patch | Out-Host }
  "new"        { $id=$Rest[0]; if (-not $id) { Write-Host "usage: new <id>"; break }; $d = Join-Path $Root "mods\$id"; New-Item $d -ItemType Directory -Force | Out-Null; "{`n  `"id`": `"$id`", `"name`": `"$(if($Rest[1]){$Rest[1]}else{$id})`", `"description`": `"$(if($Rest[2]){$Rest[2]}else{''})`"`n}" | Set-Content (Join-Path $d "mod.json"); "BetterT3.register({ id: `"$id`", name: `"$id`", description: `"`", start(ctx) { ctx.log('hello'); return { stop() {} }; } });" | Set-Content (Join-Path $d "renderer.js"); Write-Host "created $d" }
  default      { Write-Host "better-t3: run | install | uninstall | status | config main on|off | rebuild | new <id>" }
}
