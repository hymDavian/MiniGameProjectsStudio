# 233 一键：release 构建 → 整理 dist → 打 zip → bundle-check
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

npm run build:release
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

node ./scripts/prepare-h5-dist.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$Exports = Join-Path $Root "exports"
if (-not (Test-Path $Exports)) { New-Item -ItemType Directory -Path $Exports | Out-Null }
$Stamp = Get-Date -Format "yyyyMMdd-HHmm"
$Zip = Join-Path $Exports "game-$Stamp.zip"
$Cli = Join-Path $Root ".233-agent\233.ps1"

& powershell -NoProfile -ExecutionPolicy Bypass -File $Cli bundle-pack (Join-Path $Root "dist") $Zip
& powershell -NoProfile -ExecutionPolicy Bypass -File $Cli bundle-check $Zip

Write-Host ""
Write-Host "上架包就绪: $Zip"
Write-Host "提交更新: powershell -NoProfile -ExecutionPolicy Bypass -File .233-agent\233.ps1 publish `"$Zip`" --compatibility-reviewed"