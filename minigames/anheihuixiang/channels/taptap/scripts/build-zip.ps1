# TapTap H5 上传 zip：根目录仅 game/ 一层；条目名用 Python 打正斜杠。
$ErrorActionPreference = 'Stop'
$channelRoot = Split-Path -Parent $PSScriptRoot
$gameProjectRoot = Split-Path -Parent (Split-Path -Parent $channelRoot)
$workspaceRoot = Split-Path -Parent (Split-Path -Parent $gameProjectRoot)
$dist = Join-Path $channelRoot 'dist'
$staging = Join-Path $channelRoot 'dist-zip\staging'
$gameDir = Join-Path $staging 'game'
$metaPath = Join-Path $channelRoot 'channel.meta.json'
$gameId = 'game'
if (Test-Path $metaPath) {
  $meta = Get-Content $metaPath -Raw | ConvertFrom-Json
  if ($meta.gameId) { $gameId = $meta.gameId }
}
$zipPath = Join-Path $channelRoot "dist-zip\$gameId-taptap-h5.zip"
$packer = Join-Path $workspaceRoot 'shared\distribution\scripts\pack-taptap-zip.py'

if (-not (Test-Path $dist)) { throw "Missing build output: $dist (run npm run build first)" }
if (-not (Test-Path $packer)) { throw "Missing packer: $packer" }

# 只留被代码引用的模型，删掉 233 预览缓存；产物从 152 MB 降到 ~135 MB。
$trimScript = Join-Path $gameProjectRoot 'scripts\trim-channel-models.mjs'
if (Test-Path $trimScript) { node $trimScript $dist }

if (Test-Path $staging) { Remove-Item -Recurse -Force $staging }
New-Item -ItemType Directory -Force -Path $gameDir | Out-Null

robocopy $dist $gameDir /E /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE" }
Get-ChildItem -Recurse $gameDir -Filter '*.md' -File | Remove-Item -Force

# 清理 233 / 虎扑渠道专属、TapTap 壳未引用的 inert 文件（public 为联到根目录的 Junction，这里只在暂存区剔除）。
$inertEntries = @(
  'hupu-logo.png',
  'vendor\system.min.js',
  'vendor\mta-apm-aig.esm.js'
)
foreach ($entry in $inertEntries) {
  $p = Join-Path $gameDir $entry
  if (Test-Path $p) { Remove-Item -Force $p }
}
$pmSdk = Join-Path $gameDir 'platform-sdk'
if (Test-Path $pmSdk) { Remove-Item -Recurse -Force $pmSdk }

if (-not (Test-Path (Join-Path $gameDir 'index.html'))) {
  throw 'Pack failed: game/ first level is missing index.html'
}

if (Test-Path $zipPath) { Remove-Item -Force $zipPath }

$pyExe = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $pyExe) { $pyExe = 'python' }
& $pyExe $packer $gameDir $zipPath
if ($LASTEXITCODE -ne 0) { throw "Python packer failed with exit code $LASTEXITCODE" }

$zip = Get-Item $zipPath
"ZIP: $($zip.FullName)"
"Size MB: {0:N2}" -f ($zip.Length / 1MB)
"Files: $((Get-ChildItem -Recurse $gameDir -File).Count)"