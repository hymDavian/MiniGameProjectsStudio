# 把 public 里除 models / audio / terrain 之外的素材镜像到 public-compact，供 build:compact 使用。
# models、audio 走素材库外链（activity/*-url-map.json），terrain 运行时不请求。
$ErrorActionPreference = 'Stop'
$gameRoot = Split-Path -Parent $PSScriptRoot
$src = Join-Path $gameRoot 'public'
$dst = Join-Path $gameRoot 'public-compact'
$skip = @('models', 'audio', 'terrain')

if (-not (Test-Path $src)) { throw "Missing $src" }
New-Item -ItemType Directory -Force -Path $dst | Out-Null

Get-ChildItem $dst -Force | Where-Object { $_.Name -ne '.gitkeep' } | Remove-Item -Recurse -Force

foreach ($dir in Get-ChildItem $src -Directory) {
  if ($skip -contains $dir.Name) { continue }
  $target = Join-Path $dst $dir.Name
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  robocopy $dir.FullName $target /E /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy failed: $($dir.Name) ($LASTEXITCODE)" }
}
foreach ($file in Get-ChildItem $src -File) {
  Copy-Item $file.FullName -Destination $dst -Force
}

$size = (Get-ChildItem $dst -Recurse -File | Measure-Object Length -Sum).Sum
"public-compact: {0} 个文件 {1:N1} MB" -f (Get-ChildItem $dst -Recurse -File).Count, ($size / 1MB)