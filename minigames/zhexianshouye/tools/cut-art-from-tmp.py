#!/usr/bin/env python3
"""把 .tmp 拼图切成 art/ 目录下的单文件 WebP。只服务城头守夜，不入库公共库。"""

from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
TMP = ROOT / ".tmp"
ART = ROOT / "art"
HERO_IDS = ["knight", "archer", "spear", "assassin", "crossbow", "priest", "warlock", "banner"]
MANIFEST = ART / "manifest.json"


def ensure_dirs() -> None:
    for name in ("brand", "scene", "unit", "build", "ui", "fx", "incoming"):
        (ART / name).mkdir(parents=True, exist_ok=True)


def open_rgb(path: Path) -> Image.Image:
    return Image.open(path).convert("RGB")


def near(c: tuple[int, int, int], bg: tuple[int, int, int], tol: int) -> bool:
    return all(abs(a - b) <= tol for a, b in zip(c, bg))


def chroma(im: Image.Image, bg: tuple[int, int, int], tol: int = 28) -> Image.Image:
    rgba = im.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if near((r, g, b), bg, tol):
                px[x, y] = (r, g, b, 0)
    return rgba


def content_bbox(im: Image.Image, alpha_min: int = 8) -> tuple[int, int, int, int] | None:
    alpha = im.split()[-1]
    return alpha.getbbox()


def trim(im: Image.Image, pad: int = 4) -> Image.Image:
    box = content_bbox(im)
    if not box:
        return im
    l, t, r, b = box
    l = max(0, l - pad)
    t = max(0, t - pad)
    r = min(im.width, r + pad)
    b = min(im.height, b + pad)
    return im.crop((l, t, r, b))


def fit(im: Image.Image, size: tuple[int, int] | None, transparent: bool = True) -> Image.Image:
    if size is None:
        return im
    tw, th = size
    if transparent:
        canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    else:
        canvas = Image.new("RGB", (tw, th), (0, 0, 0))
        im = im.convert("RGB")
    src = im.copy()
    src.thumbnail((tw, th), Image.Resampling.LANCZOS)
    x = (tw - src.width) // 2
    y = (th - src.height) // 2
    if transparent:
        canvas.paste(src, (x, y), src if src.mode == "RGBA" else None)
    else:
        canvas.paste(src, (x, y))
    return canvas


def save(im: Image.Image, rel: str, size: tuple[int, int] | None = None, transparent: bool = True) -> str:
    out = ART / rel
    out.parent.mkdir(parents=True, exist_ok=True)
    final = fit(im, size, transparent=transparent)
    if not transparent and final.mode == "RGBA":
        final = final.convert("RGB")
    final.save(out, "WEBP", quality=92, method=6)
    return rel.replace("\\", "/")


def cell(im: Image.Image, cols: int, rows: int, col: int, row: int, inset: float = 0.04) -> Image.Image:
    cw, ch = im.width / cols, im.height / rows
    x0 = int(col * cw + cw * inset)
    y0 = int(row * ch + ch * inset)
    x1 = int((col + 1) * cw - cw * inset)
    y1 = int((row + 1) * ch - ch * inset)
    return im.crop((x0, y0, x1, y1))


def cut_grid(
    path: Path,
    cols: int,
    rows: int,
    names: list[tuple[str, tuple[int, int] | None]],
    bg: tuple[int, int, int],
    tol: int = 28,
    inset: float = 0.05,
    transparent: bool = True,
) -> list[str]:
    im = open_rgb(path)
    written: list[str] = []
    for index, (rel, size) in enumerate(names):
        if not rel:
            continue
        col = index % cols
        row = index // cols
        piece = cell(im, cols, rows, col, row, inset=inset)
        piece = chroma(piece, bg, tol)
        piece = trim(piece)
        if content_bbox(piece) is None:
            print(f"  skip empty {rel}")
            continue
        written.append(save(piece, rel, size, transparent=transparent))
        print(f"  {rel}")
    return written


def copy_plain(src: Path, rel: str, size: tuple[int, int] | None = None, transparent: bool = False) -> str:
    im = Image.open(src)
    if transparent and im.mode != "RGBA":
        # solid brand/scene stay opaque
        pass
    if not transparent:
        im = im.convert("RGB")
    else:
        im = im.convert("RGBA")
    path = save(im, rel, size, transparent=transparent)
    print(f"  {path}")
    return path


def main() -> None:
    ensure_dirs()
    copied: list[dict] = []

    def note(rel: str, source: str, kind: str) -> None:
        copied.append({"path": rel, "source": source, "kind": kind})

    print("== brand / scene ==")
    for src, rel, size, kind in [
        ("A-01 风格样张.webp", "scene/style_key.webp", (780, 1520), "scene"),
        ("应用图标.webp", "brand/icon_600.webp", (600, 600), "brand"),
        ("A-03 首页宣传图 16：9.webp", "brand/cover_16x9.webp", (1280, 720), "brand"),
        ("标题图.webp", "brand/title.webp", (780, 1520), "brand"),
        ("白天上半屏背景.webp", "scene/town_dawn.webp", (780, 760), "scene"),
        ("夜里战场背景.webp", "scene/field_night.webp", (780, 1520), "scene"),
        ("招募牌背.webp", "ui/recruit_back.webp", (256, 360), "ui"),
    ]:
        note(copy_plain(TMP / src, rel, size, transparent=False), src, kind)

    gray = (150, 160, 150)
    print("== heroes battlefield ==")
    names = [(f"unit/hero_{hid}.webp", (256, 256)) for hid in HERO_IDS]
    for rel in cut_grid(TMP / "八名英雄战场立绘.png", 4, 2, names, gray):
        note(rel, "八名英雄战场立绘.png", "unit")

    print("== hero faces ==")
    names = [(f"unit/face_{hid}.webp", (192, 192)) for hid in HERO_IDS]
    for rel in cut_grid(TMP / "八名英雄头像.png", 4, 2, names, gray):
        note(rel, "八名英雄头像.png", "unit")

    print("== hero down ==")
    names = [(f"unit/down_{hid}.webp", (256, 256)) for hid in HERO_IDS]
    for rel in cut_grid(TMP / "八名英雄倒地姿态.png", 4, 2, names, gray):
        note(rel, "八名英雄倒地姿态.png", "unit")

    print("== enemies + medic ==")
    enemy_names = [
        ("unit/enemy_beast.webp", (256, 256)),
        ("unit/enemy_fast.webp", (256, 256)),
        ("unit/enemy_giant.webp", (320, 320)),
        ("unit/enemy_king.webp", (384, 384)),
        ("unit/medic.webp", (256, 256)),
    ]
    for rel in cut_grid(TMP / "四只兽与城卫.png", 5, 1, enemy_names, gray, inset=0.03):
        note(rel, "四只兽与城卫.png", "unit")

    print("== gate works lv1 ==")
    build_lv1 = [
        ("build/gate.webp", (384, 256)),
        ("build/work_barricade.webp", (192, 192)),
        ("build/work_arrow.webp", (192, 192)),
        ("build/work_oil.webp", (192, 192)),
        ("build/work_slot.webp", (96, 96)),
        ("ui/slot_empty.webp", (96, 96)),
        ("ui/icon_hammer.webp", (96, 96)),
        ("", None),
    ]
    for rel in cut_grid(TMP / "城门，三座工事，空位与锤子.png", 4, 2, build_lv1, gray):
        note(rel, "城门，三座工事，空位与锤子.png", "build" if rel.startswith("build/") else "ui")

    print("== gate hurt / medic carry / works upgrade ==")
    build_up = [
        ("build/gate_hurt.webp", (384, 256)),
        ("unit/medic_carry.webp", (256, 256)),
        ("build/work_barricade_lv2.webp", (192, 192)),
        ("build/work_barricade_lv3.webp", (192, 192)),
        ("build/work_arrow_lv2.webp", (192, 192)),
        ("build/work_arrow_lv3.webp", (192, 192)),
        ("build/work_oil_lv2.webp", (192, 192)),
        ("build/work_oil_lv3.webp", (192, 192)),
        ("build/work_barricade_broken.webp", (192, 192)),
    ]
    for rel in cut_grid(TMP / "城门，城卫扶人，工事二三级与拒马残骸.png", 3, 3, build_up, gray, inset=0.04):
        kind = "unit" if "medic" in rel else "build"
        note(rel, "城门，城卫扶人，工事二三级与拒马残骸.png", kind)

    print("== camp entries ==")
    entries = [
        ("ui/entry_sign.webp", (64, 64)),
        ("ui/entry_notice.webp", (64, 64)),
        ("ui/entry_codex.webp", (64, 64)),
        ("ui/entry_patrol.webp", (64, 64)),
        ("ui/entry_daily.webp", (64, 64)),
        ("ui/entry_stall.webp", (64, 64)),
        ("ui/entry_challenge.webp", (64, 64)),
        ("ui/entry_endless.webp", (64, 64)),
        ("ui/entry_achieve.webp", (64, 64)),
        ("ui/entry_rank.webp", (64, 64)),
    ]
    for rel in cut_grid(TMP / "营地入口十个图标.png", 5, 2, entries, gray, inset=0.06):
        note(rel, "营地入口十个图标.png", "ui")

    print("== icons sheet ==")
    # 4 rows x 6 cols from earlier visual pass
    icon_sheet = [
        ("ui/chest_closed.webp", (128, 128)),
        ("ui/chest_open.webp", (128, 128)),
        ("ui/node_lock.webp", (64, 64)),
        ("ui/res_coin.webp", (64, 64)),
        ("ui/node_clear.webp", (64, 64)),
        ("ui/star_on.webp", (64, 64)),
        ("ui/star_off.webp", (64, 64)),
        ("ui/talent_edge.webp", (64, 64)),
        ("ui/talent_gate.webp", (64, 64)),
        ("ui/res_food.webp", (64, 64)),
        ("ui/gear_blade.webp", (96, 96)),
        ("ui/gear_armor.webp", (96, 96)),
        ("ui/gear_trinket.webp", (96, 96)),
        ("ui/frame_white.webp", (96, 96)),
        ("ui/frame_green.webp", (96, 96)),
        ("ui/frame_blue.webp", (96, 96)),
        ("ui/shard.webp", (64, 64)),
        ("ui/tech_repair.webp", (96, 96)),
        ("ui/tech_reinforce.webp", (96, 96)),
        ("ui/tech_barricade.webp", (96, 96)),
        ("ui/tech_arrow.webp", (96, 96)),
        ("ui/tech_oil.webp", (96, 96)),
        ("ui/node_open.webp", (64, 64)),  # leftover small marker if any; may be empty-ish
        ("ui/res_gold.webp", (64, 64)),  # if present in last cells; may skip
    ]
    # Actual sheet is 4x6 = 24 cells; map carefully to known layout:
    # R1: chest_closed, chest_open, node_lock(dot), res_coin, node_clear(flag), star_on
    # R2: star_off, talent_edge(dagger), talent_gate(castle), res_food, gear_blade, gear_armor
    # R3: gear_trinket, frame_white, frame_green, frame_blue, shard, tech_repair
    # R4: tech_reinforce, tech_barricade, tech_arrow, tech_oil, (empty?), (empty?)
    icon_map = [
        ("ui/chest_closed.webp", (128, 128)),
        ("ui/chest_open.webp", (128, 128)),
        ("ui/node_lock.webp", (64, 64)),
        ("ui/res_coin.webp", (64, 64)),
        ("ui/node_clear.webp", (64, 64)),
        ("ui/star_on.webp", (64, 64)),
        ("ui/star_off.webp", (64, 64)),
        ("ui/talent_edge.webp", (64, 64)),
        ("ui/talent_gate.webp", (64, 64)),
        ("ui/res_food.webp", (64, 64)),
        ("ui/gear_blade.webp", (96, 96)),
        ("ui/gear_armor.webp", (96, 96)),
        ("ui/gear_trinket.webp", (96, 96)),
        ("ui/frame_white.webp", (96, 96)),
        ("ui/frame_green.webp", (96, 96)),
        ("ui/frame_blue.webp", (96, 96)),
        ("ui/shard.webp", (64, 64)),
        ("ui/tech_repair.webp", (96, 96)),
        ("ui/tech_reinforce.webp", (96, 96)),
        ("ui/tech_barricade.webp", (96, 96)),
        ("ui/tech_arrow.webp", (96, 96)),
        ("ui/tech_oil.webp", (96, 96)),
        ("", None),
        ("", None),
    ]
    # talent_food missing from sheet - grain is res_food. Add node_open from coin-sized clear flag duplicate later if needed.
    for rel in cut_grid(TMP / "箱子，关卡点，星，天赋，装备，品质框，碎片与科技图标.png", 6, 4, icon_map, gray, inset=0.06):
        note(rel, "箱子，关卡点，星，天赋，装备，品质框，碎片与科技图标.png", "ui")

    # 拼图未单出的派生：粮袋兼天赋粮、旗点兼可打点、金币兼金
    food = ART / "ui/res_food.webp"
    if food.exists():
        im = Image.open(food).convert("RGBA")
        note(save(im, "ui/talent_food.webp", (64, 64)), "derived from res_food", "ui")
        print("  ui/talent_food.webp (from res_food)")

    if not (ART / "ui/node_open.webp").exists() and (ART / "ui/node_clear.webp").exists():
        im = Image.open(ART / "ui/node_clear.webp").convert("RGBA")
        note(save(im, "ui/node_open.webp", (64, 64)), "derived from node_clear", "ui")
        print("  ui/node_open.webp (from node_clear)")

    coin = ART / "ui/res_coin.webp"
    if coin.exists() and not (ART / "ui/res_gold.webp").exists():
        im = Image.open(coin).convert("RGBA")
        note(save(im, "ui/res_gold.webp", (64, 64)), "derived from res_coin", "ui")
        print("  ui/res_gold.webp (from res_coin)")

    print("== tabs / lamps / wood / tooth ==")
    tab_map = [
        ("ui/tab_march.webp", (64, 64)),
        ("ui/tab_hero.webp", (64, 64)),
        ("ui/tab_wall.webp", (64, 64)),
        ("ui/tab_recruit.webp", (64, 64)),
        ("ui/tab_defense.webp", (64, 64)),
        ("ui/lamp_on.webp", (64, 64)),
        ("ui/lamp_off.webp", (64, 64)),
        ("ui/res_wood.webp", (64, 64)),
        ("ui/res_tooth.webp", (64, 64)),
    ]
    green = (150, 176, 132)
    for rel in cut_grid(
        TMP / "小旗+城门，头盔，墙垛，卡牌背，拒马，灯亮，灯灭，木材，兽牙.png",
        3,
        3,
        tab_map,
        green,
        tol=32,
        inset=0.07,
    ):
        note(rel, "小旗+城门，头盔，墙垛，卡牌背，拒马，灯亮，灯灭，木材，兽牙.png", "ui")

    print("== fx ==")
    dark = (16, 26, 42)
    fx_map = [
        ("fx/slash.webp", (128, 128)),
        ("fx/splash.webp", (128, 128)),
        ("fx/heal.webp", (96, 96)),
        ("fx/hit.webp", (96, 96)),
        ("fx/oil.webp", (160, 160)),
        ("fx/arrow.webp", (64, 64)),
        ("fx/bolt.webp", (64, 64)),
        ("", None),
    ]
    for rel in cut_grid(TMP / "战斗特效：挥砍，溅射，治疗，受击闪，火油，箭，弩矢.png", 4, 2, fx_map, dark, tol=24, inset=0.05):
        note(rel, "战斗特效：挥砍，溅射，治疗，受击闪，火油，箭，弩矢.png", "fx")

    print("== buttons / panel ==")
    # 固定行带：金按钮、金拉伸、蓝按钮、蓝拉伸、底排两块面板
    btn_src = "主次按钮皮与浮层底：每块按钮下方那条是横向拉宽后的效果.png"
    btn_bg = (126, 138, 132)
    btn_im = open_rgb(TMP / btn_src)
    button_cuts = [
        ("ui/btn_primary.webp", (0, 20, 660, 212), (192, 64)),
        ("ui/btn_primary_stretch.webp", (0, 220, 660, 412), (384, 64)),
        ("ui/btn_ghost.webp", (0, 440, 660, 632), (192, 64)),
        ("ui/btn_ghost_stretch.webp", (0, 640, 660, 832), (384, 64)),
    ]
    for rel, box, size in button_cuts:
        piece = trim(chroma(btn_im.crop(box), btn_bg, 26))
        note(save(piece, rel, size, transparent=True), btn_src, "ui")
        print(f"  {rel}")

    bottom = chroma(btn_im.crop((0, 874, 660, 980)), btn_bg, 26)
    cols_on = []
    for x in range(bottom.width):
        hits = sum(1 for y in range(bottom.height) if bottom.getpixel((x, y))[3] > 8)
        cols_on.append(hits > 2)
    segs: list[tuple[int, int]] = []
    x = 0
    while x < bottom.width:
        while x < bottom.width and not cols_on[x]:
            x += 1
        if x >= bottom.width:
            break
        x0 = x
        while x < bottom.width and cols_on[x]:
            x += 1
        segs.append((x0, x))
    panel_names = ["ui/panel_pop.webp", "ui/panel_sheet.webp"]
    for i, rel in enumerate(panel_names):
        if i >= len(segs):
            print(f"  miss {rel}")
            continue
        a, b = segs[i]
        piece = trim(bottom.crop((a, 0, b, bottom.height)))
        note(save(piece, rel, (256, 256), transparent=True), btn_src, "ui")
        print(f"  {rel}")

    print("== chapter moods ==")
    mood = open_rgb(TMP / "三张章节气氛叠在夜景上（左兽潮，中夜雾，右厚皮）.png")
    # three panels side by side
    mood_names = ["scene/mood_tide.webp", "scene/mood_fog.webp", "scene/mood_hide.webp"]
    pw = mood.width // 3
    for i, rel in enumerate(mood_names):
        piece = mood.crop((i * pw, 0, (i + 1) * pw if i < 2 else mood.width, mood.height))
        # 铺满 780x1520，多出来的边裁掉，不留黑边
        tw, th = 780, 1520
        scale = max(tw / piece.width, th / piece.height)
        piece = piece.resize((round(piece.width * scale), round(piece.height * scale)), Image.Resampling.LANCZOS)
        left = (piece.width - tw) // 2
        top = (piece.height - th) // 2
        canvas = piece.crop((left, top, left + tw, top + th))
        note(save(canvas, rel, None, transparent=False), "三张章节气氛叠在夜景上（左兽潮，中夜雾，右厚皮）.png", "scene")
        print(f"  {rel}")

    # res_gold: if missing, derive from coin with hue shift note — skip if absent
    if not (ART / "ui/res_gold.webp").exists() and (ART / "ui/res_coin.webp").exists():
        # leave missing; game can temporarily reuse coin
        pass

    manifest = {
        "version": 1,
        "copied": copied,
        "source": ".tmp",
        "note": "由 tools/cut-art-from-tmp.py 从拼图切出。角色/场景只留本游戏。",
    }
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nmanifest entries: {len(copied)}")
    print(f"wrote {MANIFEST}")


if __name__ == "__main__":
    main()
