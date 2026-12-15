#!/usr/bin/env python3
"""Read-only analysis of the vendored Three.js module graph before generating globals."""
import re
from pathlib import Path

FILES = {
    "core": Path("public/vendor/three-0.152.2.module.js"),
    "buffer_geometry_utils": Path("public/vendor/three-0.152.2/addons/utils/BufferGeometryUtils.js"),
    "gltf_loader": Path("public/vendor/three-0.152.2/addons/loaders/GLTFLoader.js"),
    "skeleton_utils": Path("public/vendor/three-0.152.2/addons/utils/SkeletonUtils.js"),
}

FEATURES = {
    "optional_chaining": re.compile(r"\?\.[A-Za-z_$\[(]"),
    "nullish_coalescing": re.compile(r"\?\?"),
    "logical_assignment": re.compile(r"(?:&&|\|\||\?\?)=(?!=)"),
    "optional_catch_binding": re.compile(r"catch\s*\{"),
    "private_field": re.compile(r"(?<![\w$])#[A-Za-z_$][\w$]*\s*[=(;]"),
    "bigint_literal": re.compile(r"(?<![\w$])\d+n(?![\w$])"),
    "dynamic_import": re.compile(r"(?<![\w$.])import\s*\("),
    "named_capture_group": re.compile(r"\(\?<[A-Za-z_$][\w$]*>"),
    "lookbehind": re.compile(r"\(\?<[=!]"),
    "regex_unicode_property": re.compile(r"\\p\{[A-Za-z_]+\}"),
    "static_class_field": re.compile(r"(?m)^\s*static\s+(?:#[A-Za-z_$][\w$]*|[A-Za-z_$][\w$]*)\s*="),
}

IMPORT_RE = re.compile(
    r"import\s*(?:\{[^}]*\}|\*\s+as\s+[A-Za-z_$][\w$]*|[A-Za-z_$][\w$]*)\s*from\s*['\"]([^'\"]+)['\"]"
)
EXPORT_BLOCK_RE = re.compile(r"(?m)^export\s*\{")


def line_of(text, index):
    return text.count("\n", 0, index) + 1


def summarize(text, label):
    print(f"== {label} ==")
    print(f"chars={len(text)} lines={text.count(chr(10)) + 1}")
    imports = IMPORT_RE.findall(text)
    print(f"static_imports={len(imports)} modules={sorted(set(imports))}")
    export_blocks = list(EXPORT_BLOCK_RE.finditer(text))
    print(f"top_level_export_blocks={len(export_blocks)}")
    for match in export_blocks:
        end = text.find("};", match.start())
        body = text[match.start() + len("export {"):end]
        names = [part.strip() for part in body.split(",") if part.strip()]
        aliases = [name for name in names if " as " in name]
        print(
            f"  line={line_of(text, match.start())} names={len(names)} "
            f"aliases={aliases[:8]}{'...' if len(aliases) > 8 else ''}"
        )
    for name, pattern in FEATURES.items():
        hits = list(pattern.finditer(text))
        if hits:
            preview = [line_of(text, hit.start()) for hit in hits[:6]]
            print(f"  syntax:{name} count={len(hits)} first_lines={preview}")
    if re.search(r"(?m)^\s*import\s", text):
        print("  WARNING: line-leading import remains outside the matched import statements")


for label, path in FILES.items():
    summarize(path.read_text(encoding="utf-8"), label)
