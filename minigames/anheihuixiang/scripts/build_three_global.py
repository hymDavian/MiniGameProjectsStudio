#!/usr/bin/env python3
"""
Generate classic-script global builds from the vendored Three.js 0.152.2 ESM files.

Why:
- The official package's legacy loader executes source modules through SystemJS.
- public/vendor raw ESM is not transformed, so `import` at line 1 is a syntax error.
- These generated files keep the exact same Three r152.2 source, exports and single
  instance, but are valid classic scripts for both native ESM and SystemJS entries.

The script only rewrites module boundaries (import/export), never geometry, assets or
game logic. It aborts before writing if the expected module structure changes.
"""
import hashlib
import re
from pathlib import Path

CORE = Path("public/vendor/three-0.152.2.module.js")
BGU = Path("public/vendor/three-0.152.2/addons/utils/BufferGeometryUtils.js")
GLTF = Path("public/vendor/three-0.152.2/addons/loaders/GLTFLoader.js")
SKEL = Path("public/vendor/three-0.152.2/addons/utils/SkeletonUtils.js")

OUT_CORE = Path("public/vendor/three-0.152.2.global.js")
OUT_BGU = Path("public/vendor/three-0.152.2/addons/utils/BufferGeometryUtils.global.js")
OUT_GLTF = Path("public/vendor/three-0.152.2/addons/loaders/GLTFLoader.global.js")
OUT_SKEL = Path("public/vendor/three-0.152.2/addons/utils/SkeletonUtils.global.js")

HEADER = (
    "/* Generated from the project's Three.js r152.2 module build by\n"
    "   scripts/build_three_global.py. Same version and source; classic-script\n"
    "   wrapper so platform legacy/SystemJS and native ESM entries share one instance. */\n"
)

IDENT_RE = re.compile(r"^[A-Za-z_$][\w$]*$")


def read(path):
    if not path.is_file():
        raise SystemExit(f"missing input: {path}")
    return path.read_text(encoding="utf-8")


def split_specs(block, label):
    specs = []
    for raw in block.split(","):
        part = raw.strip()
        if not part:
            continue
        if " as " in part:
            first, second = [item.strip() for item in part.split(" as ", 1)]
        else:
            first = second = part
        if not IDENT_RE.match(first) or not IDENT_RE.match(second):
            raise SystemExit(f"{label}: unsupported specifier {part!r}")
        specs.append((first, second))
    if not specs:
        raise SystemExit(f"{label}: empty specifier list")
    return specs


EXPORT_DECL_RE = re.compile(
    r"(?m)^export\s+(function|class|const|let|var)\s+([A-Za-z_$][\w$]*)"
)


def find_exports(src, label):
    """Collect both `export function x` declarations and the final `export { ... }` block."""
    if "export default" in src:
        raise SystemExit(f"{label}: export default is not supported by this conversion")

    specs = []
    for match in EXPORT_DECL_RE.finditer(src):
        specs.append((match.group(2), match.group(2)))
    body = EXPORT_DECL_RE.sub(r"\1 \2", src)

    matches = list(re.finditer(r"(?m)^export\s*\{", body))
    if len(matches) > 1:
        raise SystemExit(f"{label}: expected at most one export block, got {len(matches)}")
    if matches:
        match = matches[0]
        end = body.find("};", match.end())
        if end < 0:
            raise SystemExit(f"{label}: export block is not terminated")
        # export { local as exported }
        for raw in body[match.end():end].split(","):
            part = raw.strip()
            if not part:
                continue
            if " as " in part:
                local, exported = [item.strip() for item in part.split(" as ", 1)]
            else:
                local = exported = part
            if not IDENT_RE.match(local) or not IDENT_RE.match(exported):
                raise SystemExit(f"{label}: unsupported export specifier {part!r}")
            specs.append((exported, local))
        post = body[end + 2:]
        if post.strip():
            raise SystemExit(f"{label}: unexpected content after the export block")
        body = body[:match.start()]

    if not specs:
        raise SystemExit(f"{label}: empty export list")

    # Keep first occurrence per exported name; detect conflicting local bindings.
    combined = []
    seen = {}
    for exported, local in specs:
        if exported in seen and seen[exported] != local:
            raise SystemExit(f"{label}: conflicting exports for {exported!r}")
        if exported not in seen:
            seen[exported] = local
            combined.append((exported, local))
    return body, combined


def find_single_import(src, module, label):
    pattern = re.compile(
        r"import\s*\{([^}]*)\}\s*from\s*['\"]" + re.escape(module) + r"['\"];"
    )
    matches = list(pattern.finditer(src))
    if len(matches) != 1:
        raise SystemExit(f"{label}: expected exactly one import from {module!r}, got {len(matches)}")
    match = matches[0]
    # import { exported as local }
    specs = []
    for raw in match.group(1).split(","):
        part = raw.strip()
        if not part:
            continue
        if " as " in part:
            exported, local = [item.strip() for item in part.split(" as ", 1)]
        else:
            exported = local = part
        if not IDENT_RE.match(exported) or not IDENT_RE.match(local):
            raise SystemExit(f"{label}: unsupported import specifier {part!r}")
        specs.append((exported, local))
    if not specs:
        raise SystemExit(f"{label}: empty import list")
    return match, specs


def destructure_from(specs, source):
    parts = []
    for exported, local in specs:
        if exported == local:
            parts.append(local)
        else:
            parts.append(f"{exported}: {local}")
    return f"const {{ {', '.join(parts)} }} = {source};"


def ensure_no_module_syntax(src, label):
    if re.search(r"(?m)^\s*import\s", src):
        raise SystemExit(f"{label}: import statement remains after conversion")
    if re.search(r"(?m)^\s*export\s", src):
        raise SystemExit(f"{label}: export statement remains after conversion")
    if "import.meta" in src:
        raise SystemExit(f"{label}: import.meta is not valid in a classic script")
    if "export default" in src:
        raise SystemExit(f"{label}: export default is not supported by this conversion")


def build_core():
    src = read(CORE)
    body, specs = find_exports(src, "three core")
    ensure_no_module_syntax(body, "three core")
    entries = ",\n".join(f'    "{exported}": {local}' for exported, local in specs)
    output = (
        HEADER
        + "(function (global) {\n"
        + "'use strict';\n\n"
        + body
        + "\n"
        + "global.THREE = {\n"
        + entries
        + "\n};\n\n"
        + "}(typeof window !== 'undefined' ? window : this));\n"
    )
    return output, {exported for exported, _ in specs}


def build_addon(path, label, core_exports, attach_lines, extra_imports=()):
    src = read(path)
    body, exports = find_exports(src, label)
    three_match, three_specs = find_single_import(body, "three", label)
    missing = [name for name, _ in three_specs if name not in core_exports]
    if missing:
        raise SystemExit(f"{label}: imports names missing from core: {missing}")

    body = (
        body[:three_match.start()]
        + destructure_from(three_specs, "window.THREE")
        + body[three_match.end():]
    )

    for module, target in extra_imports:
        match, specs = find_single_import(body, module, label)
        body = (
            body[:match.start()]
            + destructure_from(specs, target)
            + body[match.end():]
        )

    ensure_no_module_syntax(body, label)
    for exported, local in exports:
        if not IDENT_RE.match(local):
            raise SystemExit(f"{label}: invalid local export {local}")
    output = (
        HEADER
        + "(function () {\n"
        + "'use strict';\n"
        + "if (!window.THREE || window.THREE.REVISION !== '152') {\n"
        + "    throw new Error('Three.js r152 core must load before " + label + "');\n"
        + "}\n\n"
        + body
        + "\n\n"
        + "\n".join(attach_lines)
        + "\n\n}());\n"
    )
    return output, exports


def object_export(target, specs):
    entries = ", ".join(f'"{exported}": {local}' for exported, local in specs)
    return f"window.THREE.{target} = {{ {entries} }};"


def write_output(path, content):
    path.write_text(content, encoding="utf-8")
    digest = hashlib.sha256(content.encode("utf-8")).hexdigest()
    print(f"wrote {path} chars={len(content)} sha256={digest}")


def main():
    core_output, core_exports = build_core()

    _, bgu_specs = find_exports(read(BGU), "BufferGeometryUtils")
    _, skel_specs = find_exports(read(SKEL), "SkeletonUtils")

    bgu_output, bgu_exports = build_addon(
        BGU,
        "BufferGeometryUtils",
        core_exports,
        [object_export("BufferGeometryUtils", bgu_specs)],
    )
    gltf_output, _ = build_addon(
        GLTF,
        "GLTFLoader",
        core_exports,
        ["window.THREE.GLTFLoader = GLTFLoader;"],
        extra_imports=[("../utils/BufferGeometryUtils.js", "window.THREE.BufferGeometryUtils")],
    )
    skel_output, _ = build_addon(
        SKEL,
        "SkeletonUtils",
        core_exports,
        [object_export("SkeletonUtils", skel_specs)],
    )

    write_output(OUT_CORE, core_output)
    write_output(OUT_BGU, bgu_output)
    write_output(OUT_GLTF, gltf_output)
    write_output(OUT_SKEL, skel_output)

    print(f"core_exports={len(core_exports)} bgu_exports={len(bgu_exports)} skel_exports={len(skel_specs)}")
    print("order=core -> BufferGeometryUtils -> GLTFLoader -> SkeletonUtils")


if __name__ == "__main__":
    main()
