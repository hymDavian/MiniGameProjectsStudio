"""Package reusable project assets into upload-ready ZIP archives.

Usage: python scripts/package_reusable_assets.py <images|models|audio|sprites> [subset]
The script only reads project files and writes into exports/.
"""
import os
import sys
import json
import csv
import hashlib
import zipfile
import io

ROOT = "."
OUT_DIR = "exports"
TOP_BASE = "dark-echo-reusable-assets"

CATEGORY = sys.argv[1] if len(sys.argv) > 1 else "sprites"
SUBSET = sys.argv[2] if len(sys.argv) > 2 else ""

CAT_MAP = {
    "hero_portrait": "hero-portraits",
    "hero_avatar": "hero-avatars",
    "game asset sheet": "asset-sheets",
    "skill_icon": "skill-icons",
    "quality_frame": "quality-frames",
    "rune_icon": "rune-icons",
    "item_base": "item-bases",
    "gem_icon": "gem-icons",
    "affix_badge": "affix-badges",
    "unique_icon": "unique-icons",
    "ui_element": "ui-elements",
    "main_visual": "main-visuals",
    "background": "backgrounds",
    "icon": "icons",
}

SKIP_EXT = (".partymaker-provenance.json",)
SKIP_DIRS = ("processed",)


def walk_files(base):
    out = []
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames.sort()
        for fn in sorted(filenames):
            out.append(os.path.join(dirpath, fn))
    return out


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def slug(text):
    s = "".join(
        ch if (ch.isascii() and (ch.isalnum() or ch in "-_")) else "-"
        for ch in str(text).strip().lower()
    )
    return "-".join(x for x in s.split("-") if x) or "other"


def load_image_categories():
    mapping = {}
    path = "public/data/asset_manifest.json"
    if os.path.isfile(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                man = json.load(f)
            for slot in man.get("slots", []):
                p = slot.get("path", "")
                c = slot.get("category", "")
                if p and c:
                    mapping[p] = c
        except Exception as exc:  # noqa: BLE001
            print("manifest load failed:", exc)
    return mapping


def add(entries, src, arc, category, note=""):
    entries.append(
        {
            "arc": arc,
            "src": src,
            "size": os.path.getsize(src),
            "category": category,
            "note": note,
        }
    )


def build_images(entries, skipped):
    img_cat = load_image_categories()
    files = [p for p in walk_files("public/images") if os.path.isfile(p)]
    files = [
        p
        for p in files
        if not p.endswith(SKIP_EXT)
        and not any(("/" + d + "/") in p.replace(os.sep, "/") for d in SKIP_DIRS)
    ]
    files.sort(key=lambda p: ("(" in os.path.basename(p), len(os.path.basename(p)), p))
    seen = {}
    for p in files:
        try:
            h = sha256(p)
        except Exception as exc:  # noqa: BLE001
            skipped.append(["read_failed", p, str(exc)])
            continue
        if h in seen:
            skipped.append(["duplicate", p, seen[h]])
            continue
        seen[h] = p
        rel = os.path.relpath(p, "public/images").replace(os.sep, "/")
        cat = img_cat.get(p) or img_cat.get("public/images/" + rel) or ""
        if cat:
            folder = CAT_MAP.get(cat, slug(cat))
        else:
            top = rel.split("/")[0]
            folder = {
                "character": "character-images",
                "bg": "backgrounds",
                "icon": "icons",
                "generated-assets": "item-icons",
            }.get(top, "other")
        add(
            entries,
            p,
            TOP_BASE + "-images/images/" + folder + "/" + os.path.basename(p),
            "图片/" + (cat or folder),
        )


def build_models(entries, skipped):
    files = [p for p in walk_files("public/models") if p.lower().endswith(".glb")]
    if SUBSET:
        files = [p for p in files if SUBSET in os.path.basename(p) or SUBSET + "/" in p]
    for p in files:
        name = os.path.basename(p)
        if name.startswith("base-"):
            sub, cat = "base", "模型/基础模型"
        elif name.startswith("unit-") or name.startswith("monster-"):
            sub, cat = "units", "模型/敌人与单位"
        else:
            sub, cat = "characters", "模型/角色与生物"
        add(
            entries,
            p,
            TOP_BASE + "-models/models/" + sub + "/" + name,
            cat,
        )


def build_audio(entries, skipped):
    files = [p for p in walk_files("public/audio") if os.path.isfile(p)]
    files = [
        p
        for p in files
        if not p.endswith(SKIP_EXT) and not p.lower().endswith(".md")
    ]
    files.sort(key=lambda p: ("(" in os.path.basename(p), len(os.path.basename(p)), p))
    seen = {}
    for p in files:
        try:
            h = sha256(p)
        except Exception as exc:  # noqa: BLE001
            skipped.append(["read_failed", p, str(exc)])
            continue
        if h in seen:
            skipped.append(["duplicate", p, seen[h]])
            continue
        seen[h] = p
        rel = os.path.relpath(p, "public/audio").replace(os.sep, "/")
        top = rel.split("/")[0] if "/" in rel else "other"
        sub = {"bgm": "bgm", "sfx": "sfx", "voice": "voice"}.get(top, "other")
        cat = {
            "bgm": "音频/背景音乐",
            "sfx": "音频/音效",
            "voice": "音频/语音",
        }.get(top, "音频/其他")
        add(
            entries,
            p,
            TOP_BASE + "-audio/audio/" + sub + "/" + os.path.basename(p),
            cat,
        )


def build_sprites(entries, skipped):
    for p in walk_files("public/sprite"):
        if not os.path.isfile(p):
            continue
        rel = os.path.relpath(p, "public/sprite").replace(os.sep, "/")
        add(
            entries,
            p,
            TOP_BASE + "-sprites/sprites/" + rel,
            "序列帧/" + rel.split("/")[0],
        )
    for src, arc in [
        ("docs/resource-plan.md", "metadata/resource-plan.md"),
        ("docs/resource_plan.md", "metadata/resource_plan.md"),
    ]:
        if os.path.isfile(src):
            add(entries, src, TOP_BASE + "-sprites/" + arc, "元数据")


BUILDERS = {
    "images": build_images,
    "models": build_models,
    "audio": build_audio,
    "sprites": build_sprites,
}
ZIP_NAMES = {
    "images": "02-images.zip",
    "models": "01-models.zip",
    "audio": "03-audio.zip",
    "sprites": "04-sprites-and-metadata.zip",
}

entries = []
skipped = []
builders = BUILDERS[CATEGORY](entries, skipped)

counts = {}
for e in entries:
    key = e["category"].split("/")[0]
    counts[key] = counts.get(key, 0) + 1
total_bytes = sum(e["size"] for e in entries)
zip_path = os.path.join(OUT_DIR, ZIP_NAMES[CATEGORY])
os.makedirs(OUT_DIR, exist_ok=True)

readme = """# 暗黑回响 · 可复用资源包（{cat}）

本压缩包用于导入 233工坊个人资源库，内容取自当前游戏项目。原项目文件未做删除或移动。

## 说明

- 本卷只包含 {cat} 类资源，完整资源共分 4 个压缩包，便于个人资源库按类型上传。
- manifest.csv 记录每个文件的类别、大小和原项目路径。
- duplicates.csv 记录因内容完全相同而跳过的重复文件。
- 未包含 public/vendor（引擎与 SDK）、public/terrain/wc3grass（第三方《魔兽争霸3》地形贴图，版权原因）、public/platform-sdk（平台运行配置）、项目封面/图标和 provenance 溯源文件。

资源文件数：{count}
原始总大小：{size:.1f} MB
生成时间：2026-11-21
""".format(cat=CATEGORY, count=len(entries), size=total_bytes / 1024.0 / 1024.0)

with zipfile.ZipFile(zip_path, "w", allowZip64=True) as zf:
    top = os.path.dirname(entries[0]["arc"]) if entries else TOP_BASE + "-" + CATEGORY
    # derive archive root from first entry (two levels up from file)
    if entries:
        root = entries[0]["arc"].split("/")[0]
    else:
        root = TOP_BASE + "-" + CATEGORY
    zf.writestr(root + "/README.md", readme.encode("utf-8"))

    sio = io.StringIO()
    writer = csv.writer(sio)
    writer.writerow(["类别", "文件名", "大小MB", "原项目路径"])
    for e in entries:
        writer.writerow(
            [
                e["category"],
                os.path.basename(e["src"]),
                "%.2f" % (e["size"] / 1024.0 / 1024.0),
                e["src"],
            ]
        )
    zf.writestr(root + "/manifest.csv", sio.getvalue().encode("utf-8-sig"))

    sio2 = io.StringIO()
    writer2 = csv.writer(sio2)
    writer2.writerow(["原因", "被跳过文件", "保留文件/说明"])
    for row in skipped:
        writer2.writerow(row)
    zf.writestr(root + "/duplicates.csv", sio2.getvalue().encode("utf-8-sig"))

    stored_ext = (".webp", ".png", ".jpg", ".jpeg", ".glb", ".mp3")
    for e in entries:
        is_stored = e["src"].lower().endswith(stored_ext)
        zf.write(
            e["src"],
            e["arc"],
            compress_type=zipfile.ZIP_STORED if is_stored else zipfile.ZIP_DEFLATED,
            compresslevel=None if is_stored else 6,
        )

print(
    json.dumps(
        {
            "zip": zip_path,
            "zip_mb": round(os.path.getsize(zip_path) / 1024.0 / 1024.0, 1),
            "raw_mb": round(total_bytes / 1024.0 / 1024.0, 1),
            "files": len(entries),
            "counts": counts,
            "duplicates": sum(1 for s in skipped if s[0] == "duplicate"),
            "skipped": len(skipped),
        },
        ensure_ascii=False,
        indent=2,
    )
)
