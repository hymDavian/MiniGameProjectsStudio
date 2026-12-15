# 虎扑 Shaper：zip 根即 Web 根（index.html 第一层）；compact 包需先 build:compact
$ErrorActionPreference = 'Stop'
$channelRoot = Split-Path -Parent $PSScriptRoot
$hupuRoot = Split-Path -Parent $channelRoot
$gameProjectRoot = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $channelRoot))
$workspaceRoot = Split-Path -Parent (Split-Path -Parent $gameProjectRoot)
$dist = Join-Path $channelRoot 'h5'
$staging = Join-Path $channelRoot 'dist-zip\staging'
$packageDir = Join-Path $staging 'package'
$metaPath = Join-Path $channelRoot 'channel.meta.json'
$gameId = 'game'
if (Test-Path $metaPath) {
  $meta = Get-Content $metaPath -Raw | ConvertFrom-Json
  if ($meta.gameId) { $gameId = $meta.gameId }
}
$zipPath = Join-Path $channelRoot "dist-zip\$gameId-hupu.zip"
$packer = Join-Path $workspaceRoot 'shared\distribution\scripts\pack-hupu-zip.py'

if (-not (Test-Path $dist)) { throw "Missing build output: $dist (run npm run build:compact first)" }
if (-not (Test-Path $packer)) { throw "Missing packer: $packer" }

# 只留被代码引用的模型，删掉 233 预览缓存；产物从 152 MB 降到 ~135 MB。
$trimScript = Join-Path $gameProjectRoot 'scripts\trim-channel-models.mjs'
if (Test-Path $trimScript) { node $trimScript $dist }

if (Test-Path $staging) { Remove-Item -Recurse -Force $staging }
New-Item -ItemType Directory -Force -Path $packageDir | Out-Null

Copy-Item -Path (Join-Path $dist '*') -Destination $packageDir -Recurse -Force
Get-ChildItem -Recurse $packageDir -Filter '*.md' -File | Remove-Item -Force

$applyUrls = Join-Path $workspaceRoot 'shared\distribution\scripts\apply-material-urls.mjs'
$materialMaps = @()
foreach ($name in @('material-url-map.json', 'audio-url-map.json', 'battle-fx-url-map.json')) {
  $candidate = Join-Path $hupuRoot ("activity\" + $name)
  if (Test-Path $candidate) { $materialMaps += $candidate }
}
if ($materialMaps.Count -gt 0 -and (Test-Path $applyUrls)) {
  & node $applyUrls $packageDir @materialMaps
  if ($LASTEXITCODE -ne 0) { throw "Material URL rewrite failed" }
}

if (-not (Test-Path (Join-Path $packageDir 'index.html'))) {
  throw 'Pack failed: package root is missing index.html'
}

# 虎扑发布门禁不允许 cdn.233xyx.com / github.com 等外部域名；在副本上清理，不改动 h5 构建产物。
$sanitize = Join-Path $workspaceRoot 'shared\distribution\scripts\sanitize-remote-domains.mjs'
if (Test-Path $sanitize) { node $sanitize $packageDir }

if (Test-Path $zipPath) { Remove-Item -Force $zipPath }

$pyExe = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $pyExe) { $pyExe = 'python' }
& $pyExe $packer $packageDir $zipPath
if ($LASTEXITCODE -ne 0) { throw "Python packer failed" }

$fileCount = (Get-ChildItem -Recurse $packageDir -File).Count
$zip = Get-Item $zipPath
"ZIP: $($zip.FullName)"
"Size MB: {0:N2}" -f ($zip.Length / 1MB)
"Files: $fileCount"
if ($fileCount -gt 500) {
  Write-Warning "虎扑单包建议不超过 500 个文件；请使用 build:compact 与 public-compact 裁剪素材。"
}