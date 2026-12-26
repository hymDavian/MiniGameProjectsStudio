"""把自动装配结果写成 rig-bindings.json（指向散装 part-atlases，可直接进游戏与编辑器）。

优先从 unit-rigs.json 里已有的打包骨骼反推源图区域（快）；缺失的再跑完整对图（慢）。

用法：
  python scripts/build_rig_bindings.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "public/characters/units/part-atlas-index.json"
MANIFEST = ROOT / "public/characters/units/unit-rigs.json"
BINDINGS = ROOT / "public/characters/units/rig-bindings.json"
REPORT = ROOT / "logs/art/rig-bindings-build.json"

sys.path.insert(0, str(ROOT / "scripts"))
from build_atlas_rigs import SPACE, assemble_one, components  # noqa: E402

SCALE_CANDIDATES = [round(0.10 + i * 0.04, 2) for i in range(0, 21)]


def binding_from_manifest(key, atlas_rel, manifest_def, atlas_path):
    """用 unit-rigs 里已算好的 256 锚点 + 源图连通块，拼散装 binding。"""
    atlas = Image.open(atlas_path).convert("RGBA")
    comps = components(np.array(atlas)[:, :, 3] > 24)
    comp_src = [[x0, y0, x1 - x0, y1 - y0] for x0, y0, x1, y1, _ in comps]
    if not comp_src or not manifest_def.get("parts"):
        return None

    mparts = manifest_def["parts"]
    used = set()
    mapping = []
    scales = []
    for mp in mparts:
        tw, th = mp["box"][2], mp["box"][3]
        best = None
        for ci, src in enumerate(comp_src):
            if ci in used:
                continue
            sw, sh = src[2], src[3]
            if sw < 2 or sh < 2:
                continue
            for s in SCALE_CANDIDATES:
                err = abs(sw * s - tw) + abs(sh * s - th)
                if best is None or err < best[0]:
                    best = (err, ci, s)
        if best and best[0] < max(tw, th) * 0.85:
            used.add(best[1])
            mapping.append((mp, comp_src[best[1]], best[1], best[2]))
            scales.append(best[2])

    if len(mapping) < 3:
        return None

    scales.sort()
    median_scale = scales[len(scales) // 2]
    draw_order = sorted(mapping, key=lambda row: (row[0].get("z", 0), -(row[1][2] * row[1][3])))
    part_list = []
    for zi, (mp, src, ci, _) in enumerate(draw_order):
        part_list.append({
            "id": f"c{ci}",
            "bone": mp["bone"],
            "box": [int(v) for v in src],
            "at": [int(mp["at"][0]), int(mp["at"][1])],
            "z": zi,
        })

    return {
        "atlas": atlas_rel,
        "size": [SPACE, SPACE],
        "foot": [int(manifest_def["foot"][0]), int(manifest_def["foot"][1])],
        "height": manifest_def.get("height"),
        "contentHeight": manifest_def.get("contentHeight"),
        "attackStyle": manifest_def.get("attackStyle"),
        "bones": manifest_def.get("bones"),
        "atlasPartScale": round(float(median_scale), 4),
        "parts": part_list,
    }


def main():
    if not INDEX.exists():
        raise SystemExit("missing " + str(INDEX))
    index = json.loads(INDEX.read_text(encoding="utf-8"))
    manifest = {}
    if MANIFEST.exists():
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8")).get("units") or {}

    units = {}
    report = {}
    ok = []
    failed = []

    for entry in index.get("entries") or []:
        key = entry.get("key")
        atlas_rel = entry.get("atlas")
        if not key or not atlas_rel:
            continue
        atlas_path = ROOT / atlas_rel
        if not atlas_path.exists():
            failed.append(key)
            report[key] = {"ok": False, "reason": "missing atlas", "source": None}
            print("skip", key, "missing atlas")
            continue

        binding = None
        source = None
        man_def = manifest.get(key)
        if man_def and man_def.get("parts"):
            binding = binding_from_manifest(key, atlas_rel, man_def, atlas_path)
            if binding:
                source = "unit-rigs"

        if not binding:
            source = "assemble"
            print("assemble", key, "...")
            result = assemble_one(atlas_path, require_iou=False)
            if result.get("ok") and result.get("binding"):
                binding = result["binding"]
                report[key] = {k: v for k, v in result.items() if k != "binding"}
            else:
                failed.append(key)
                report[key] = {k: v for k, v in (result or {}).items() if k != "binding"}
                print("fail", key, (result or {}).get("reason"))
                continue
        else:
            report[key] = {"ok": True, "source": source, "parts": len(binding.get("parts") or [])}

        units[key] = binding
        ok.append(key)
        print("binding", key, "via", source, "parts", len(binding.get("parts") or []), "scale", binding.get("atlasPartScale"))

    BINDINGS.write_text(json.dumps({"version": 1, "units": units}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("written", BINDINGS, "ok", len(ok), "failed", len(failed))


if __name__ == "__main__":
    main()