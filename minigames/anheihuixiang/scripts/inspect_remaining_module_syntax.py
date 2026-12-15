#!/usr/bin/env python3
"""Locate any line-leading import/export tokens in the four vendor module files."""
import re
from pathlib import Path

FILES = {
    "core": Path("public/vendor/three-0.152.2.module.js"),
    "buffer_geometry_utils": Path("public/vendor/three-0.152.2/addons/utils/BufferGeometryUtils.js"),
    "gltf_loader": Path("public/vendor/three-0.152.2/addons/loaders/GLTFLoader.js"),
    "skeleton_utils": Path("public/vendor/three-0.152.2/addons/utils/SkeletonUtils.js"),
}

for label, path in FILES.items():
    text = path.read_text(encoding="utf-8")
    print(f"### {label}")
    for match in re.finditer(r"(?m)^[ \t]*(import|export)\b.*$", text):
        print(f"  line={text.count(chr(10), 0, match.start()) + 1}: {match.group(0)[:160]}")
    tail = text[-220:].replace(chr(10), "\\n")
    print("  tail=" + tail)
