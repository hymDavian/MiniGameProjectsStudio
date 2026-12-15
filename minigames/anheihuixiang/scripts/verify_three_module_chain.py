#!/usr/bin/env python3
"""Verify the game no longer references raw Three.js ESM through the legacy loader."""
import re
from pathlib import Path

SRC = Path("src")
INDEX = Path("index.html")
GLOBALS = [
    Path("public/vendor/three-0.152.2.global.js"),
    Path("public/vendor/three-0.152.2/addons/utils/BufferGeometryUtils.global.js"),
    Path("public/vendor/three-0.152.2/addons/loaders/GLTFLoader.global.js"),
    Path("public/vendor/three-0.152.2/addons/utils/SkeletonUtils.global.js"),
]

BARE_THREE = re.compile(
    r"(?:from\s*|import\s*\(\s*|import\s*)['\"]three(?:/addons/[^'\"]*)?['\"]"
)
USER_FILES = [
    SRC / "game/heroModels.js",
    SRC / "game/wolfModels.js",
    SRC / "game/renderer3d.js",
    SRC / "components/controls/Model3D.js",
    SRC / "self-test/projectSelfTestContract.js",
]

errors = []
warnings = []

print("== source bare three specifiers ==")
hits = 0
for path in sorted(SRC.rglob("*.js")):
    text = path.read_text(encoding="utf-8", errors="replace")
    for match in BARE_THREE.finditer(text):
        hits += 1
        line = text.count("\n", 0, match.start()) + 1
        print(f"  {path}:{line}: {match.group(0)}")
if hits:
    errors.append(f"src still has {hits} bare three specifier(s)")
else:
    print("  none")

print("== index import map and script order ==")
index = INDEX.read_text(encoding="utf-8")
importmap = re.search(r'<script type="importmap">(.*?)</script>', index, re.S)
if not importmap:
    warnings.append("no import map found; expected only the APM mapping to remain")
else:
    print("  importmap=" + importmap.group(1).strip())
    if re.search(r'"three(?:/addons/)?"\s*:', importmap.group(1)):
        errors.append("index import map still maps three")
if "three-0.152.2.module.js" in index:
    errors.append("index still references the raw three module build")
positions = []
for path in GLOBALS:
    url = "./" + path.relative_to("public").as_posix()
    pos = index.find('src="' + url + '"')
    if pos < 0:
        errors.append(f"index missing script: {url}")
    else:
        positions.append((url, pos))
boot_pos = index.find('src="./src/boot.js"')
if boot_pos < 0:
    errors.append("index missing boot module script")
for url, pos in positions:
    if boot_pos >= 0 and pos > boot_pos:
        errors.append(f"{url} must load before boot.js")
    print(f"  {url} at {pos} before boot at {boot_pos}")

print("== generated globals ==")
for path in GLOBALS:
    text = path.read_text(encoding="utf-8", errors="replace")
    if not text.strip():
        errors.append(f"empty global file: {path}")
        continue
    if re.search(r"(?m)^\s*import\s", text) or re.search(r"(?m)^\s*export\s", text):
        errors.append(f"module syntax remains in {path}")
    marker = "window.THREE" if "three-0.152.2.global.js" not in path.name else "global.THREE"
    print(f"  {path} chars={len(text)} marker={marker in text}")
    if marker not in text:
        errors.append(f"{path} does not expose THREE")

print("== game files read window.THREE ==")
for path in USER_FILES:
    text = path.read_text(encoding="utf-8", errors="replace")
    ok = "window.THREE" in text and "THREE_NOT_LOADED" in text
    print(f"  {path}: {ok}")
    if not ok:
        errors.append(f"{path} lacks the shared THREE guard")

print("== result ==")
for warning in warnings:
    print("  warning: " + warning)
if errors:
    for error in errors:
        print("  error: " + error)
    raise SystemExit(1)
print("  module chain verified: classic global Three before game modules, no raw ESM specifiers")
