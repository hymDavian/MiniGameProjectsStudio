"""把部位图源图集复制进包体并生成索引，供可视化装配工具读取。

用法：
  python scripts/ingest_part_atlases.py [来源目录]

默认来源：项目内 art/incoming/part-atlases（或 Downloads 部位图集 若 incoming 为空）。
输出：
  public/characters/units/part-atlases/*.webp
  public/characters/units/part-atlas-index.json

入库后建议执行 python scripts/build_rig_bindings.py，刷新 rig-bindings.json 预填骨骼。
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INCOMING = ROOT / "art/incoming/part-atlases"
OUT_DIR = ROOT / "public/characters/units/part-atlases"
INDEX = ROOT / "public/characters/units/part-atlas-index.json"
FALLBACK = Path(r"C:\Users\60175\Downloads\部位图集")


def rig_key_and_ref(stem: str):
    name = stem[:-6] if stem.endswith("_atlas") else stem
    if name.startswith("unit_ally_"):
        key = "ally_" + name[len("unit_ally_") :]
        ref = ROOT / "public/images/units" / f"{name}.webp"
        return key, ref
    if name.startswith("hero_"):
        return name, ROOT / "public/images/heroes" / f"{name}.webp"
    return None, None


def pick_source(cli: str | None) -> Path:
    if cli:
        p = Path(cli)
        if p.is_dir():
            return p
        raise SystemExit(f"来源目录不存在: {p}")
    if INCOMING.is_dir() and list(INCOMING.glob("*_atlas.webp")):
        return INCOMING
    if FALLBACK.is_dir():
        return FALLBACK
    raise SystemExit("未找到图集：请放到 art/incoming/part-atlases 或传入目录参数")


def main():
    src = pick_source(sys.argv[1] if len(sys.argv) > 1 else None)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    entries = []
    for atlas_path in sorted(src.glob("*_atlas.webp")):
        stem = atlas_path.stem
        key, ref = rig_key_and_ref(stem)
        if not key:
            print("skip", atlas_path.name, "无法解析 rig 键")
            continue
        dest = OUT_DIR / atlas_path.name
        shutil.copy2(atlas_path, dest)
        entries.append(
            {
                "key": key,
                "stem": stem,
                "atlas": f"public/characters/units/part-atlases/{atlas_path.name}",
                "reference": (
                    ref.relative_to(ROOT).as_posix()
                    if ref.exists()
                    else ""
                ),
            }
        )
        if not ref.exists():
            print("warn", key, "缺参考立绘", ref)
    data = {"version": 1, "space": 256, "entries": entries}
    INDEX.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("ingested", len(entries), "->", OUT_DIR)
    print("index", INDEX)


if __name__ == "__main__":
    main()