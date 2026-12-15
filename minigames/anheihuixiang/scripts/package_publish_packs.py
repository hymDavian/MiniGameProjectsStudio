"""Build upload-ready ZIP packages for the public resource library.

Usage:
    python scripts/package_publish_packs.py
    python scripts/package_publish_packs.py --verify-only
    python scripts/package_publish_packs.py --cleanup

The script reads the confirmed file lists under exports/file-lists/, writes
one ZIP per package into exports/, and records sizes and SHA-256 values in
exports/publish-report.json. It never changes runtime files.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import os
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXPORTS = ROOT / "exports"
LISTS = EXPORTS / "file-lists"

PACKAGES = [
    {
        "id": "01-2d-icons",
        "title": "暗黑回响 · 2D 图标与界面素材包",
        "list": "01-2d-icons.txt",
        "price": 258,
        "tags": ["ui/icon", "character/generic", "realistic", "fantasy"],
    },
    {
        "id": "02-models",
        "title": "暗黑回响 · 四职业与怪物 3D 模型包",
        "list": "02-models.txt",
        "price": 468,
        "tags": ["character/generic", "character/enemy", "realistic", "fantasy"],
    },
    {
        "id": "03-sprites",
        "title": "暗黑回响 · 四职业动作序列帧包",
        "list": "03-sprites.txt",
        "price": 168,
        "tags": ["character/generic", "realistic", "fantasy"],
    },
    {
        "id": "04-audio",
        "title": "暗黑回响 · 暗黑奇幻音频包",
        "list": "04-audio.txt",
        "price": 328,
        "tags": ["audio/music", "audio/sfx", "audio/voice"],
    },
    {
        "id": "05-textures",
        "title": "暗黑地牢环境纹理包",
        "list": "05-textures.txt",
        "price": 48,
        "tags": ["scene/map_terrain", "scene/architecture", "realistic", "fantasy"],
    },
    {
        "id": "06-concept-and-source",
        "title": "暗黑回响 · 设定稿与备用模型包",
        "list": "06-concept-and-source.txt",
        "price": 128,
        "tags": ["character/generic", "realistic", "fantasy"],
    },
]

JUNK = [
    "public/foo.ts",
    "public/images/processed/processed-bbdd8f747a.jpg",
    "public/images/processed/project-icon-2740f7ea6a.png",
    "public/images/generated-assets/gem_ruby-0d2e197a00.webp",
    "public/images/generated-assets/quality_frame_normal-e49deae918.webp",
    "public/images/generated-assets/skill_berserker_frenzy-9df1a8d237.webp",
    "public/images/generated-assets/skill_sorceress_fireball-be9d22bd91.webp",
    "public/images/character/generated_20261121_164048_32d966.webp",
    "public/images/character/generated_20261121_164048_4570b2.webp",
    "public/images/character/generated_20261121_164048_c8efe4.webp",
    "public/images/character/generated_20261121_164139_7007c1.webp",
    "public/images/character/generated_20261121_164154_f6c2fc.webp",
    "public/images/character/generated_20261121_164204_02bc01.webp",
    "public/images/character/generated_20261121_164246_484387.webp",
    "public/images/character/generated_20261121_164304_ee6732.webp",
    "public/images/character/generated_20261121_164309_c1b742.webp",
    "public/images/character/generated_20261121_164342_021ffe.webp",
]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_list(name: str) -> list[str]:
    path = LISTS / name
    if not path.is_file():
        raise SystemExit(f"缺少文件清单：{path}")
    return [
        line.strip()
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]


def expand(entries: list[str]) -> list[Path]:
    files: list[Path] = []
    missing: list[str] = []
    for entry in entries:
        path = ROOT / entry
        if path.is_dir():
            files.extend(sorted(p for p in path.rglob("*") if p.is_file()))
        elif path.is_file():
            files.append(path)
        else:
            missing.append(entry)
    if missing:
        raise SystemExit("以下路径不存在：\n" + "\n".join(missing))
    unique: list[Path] = []
    seen: set[Path] = set()
    for path in files:
        if path in seen:
            continue
        seen.add(path)
        unique.append(path)
    return unique


def build_readme(package: dict, files: list[Path], total_bytes: int) -> str:
    return (
        f"# {package['title']}\n\n"
        "来源：《暗黑回响》项目内的本地 AI 生成素材。\n\n"
        f"- 文件数：{len(files)}\n"
        f"- 原始大小：{total_bytes / 1024 / 1024:.2f} MB\n"
        f"- 建议积分价：{package['price']}\n"
        f"- 标签：{', '.join(package['tags'])}\n\n"
        "manifest.csv 记录每个文件的相对路径、大小和 SHA-256。\n\n"
        "本包不包含《魔兽争霸3》第三方地形贴图、引擎/SDK 文件、项目图标封面或开发文档。\n"
    )


def build_manifest(files: list[Path]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["relative_path", "size_bytes", "sha256"])
    for path in files:
        writer.writerow([path.relative_to(ROOT).as_posix(), path.stat().st_size, sha256(path)])
    return buffer.getvalue()


def build_packages(verify_only: bool) -> dict:
    EXPORTS.mkdir(parents=True, exist_ok=True)
    report = {"game": "暗黑回响", "packages": [], "total_price": 0}
    for package in PACKAGES:
        files = expand(read_list(package["list"]))
        total_bytes = sum(path.stat().st_size for path in files)
        zip_path = EXPORTS / f"{package['id']}.zip"
        if not verify_only:
            prefix = f"dark-echo-{package['id']}/"
            with zipfile.ZipFile(zip_path, "w", allowZip64=True, compression=zipfile.ZIP_DEFLATED) as archive:
                archive.writestr(prefix + "README.md", build_readme(package, files, total_bytes))
                archive.writestr(prefix + "manifest.csv", build_manifest(files))
                for path in files:
                    archive.write(path, prefix + path.relative_to(ROOT).as_posix())
        report["packages"].append(
            {
                "id": package["id"],
                "title": package["title"],
                "price": package["price"],
                "tags": package["tags"],
                "file_count": len(files),
                "source_bytes": total_bytes,
                "zip": zip_path.relative_to(ROOT).as_posix(),
                "zip_bytes": zip_path.stat().st_size if zip_path.is_file() else None,
                "zip_sha256": sha256(zip_path) if zip_path.is_file() else None,
            }
        )
        report["total_price"] += package["price"]
        print(f"[ok] {package['id']}: {len(files)} files, {total_bytes / 1024 / 1024:.2f} MB")
    (EXPORTS / "publish-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return report


def cleanup() -> None:
    removed = 0
    for entry in JUNK:
        path = ROOT / entry
        if path.is_file():
            path.unlink()
            removed += 1
            print(f"[removed] {entry}")
    print(f"[cleanup] removed {removed} files")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify-only", action="store_true", help="只校验清单与路径，不写 ZIP")
    parser.add_argument("--cleanup", action="store_true", help="删除已确认的 17 个无效文件后再打包")
    args = parser.parse_args()
    if args.cleanup:
        cleanup()
    build_packages(args.verify_only)
    return 0


if __name__ == "__main__":
    sys.exit(main())
