"""把部位图集装配成现有 unit-rigs 骨骼清单。

用法：
  python scripts/build_atlas_rigs.py [图集目录]

图集是拆开的部件，没有原姿态坐标。脚本把每个连通部件对回该角色已有立绘，
再按现有小兵/英雄骨骼（root/hip/torso/head/arm/leg/weapon/shield）写出
public/characters/units/rigs/<key>.webp 与 unit-rigs.json。
对不回立绘的图集不写入清单，绘制端继续用原来的静态单图。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SPACE = 256
OUT_DIR = ROOT / "public/characters/units/rigs"
MANIFEST = ROOT / "public/characters/units/unit-rigs.json"
REPORT = ROOT / "logs/art/atlas-rigs-build.json"
PREVIEW = ROOT / "logs/art/atlas-rigs"
INCOMING = ROOT / "art/incoming/part-atlases"
DEFAULT_SRC = Path(r"C:\Users\60175\Downloads\部位图集")

# 显示高度沿用 unitArt.js / heroArt.js，攻击类型沿用现有骨骼曲线。
HEIGHT = {
    "ally_militia": 36, "ally_scout": 36, "ally_engineer": 36, "ally_warlock": 36,
    "ally_knight": 46, "ally_catapult": 42, "ally_ram": 42,
    "ally_wild-clan_wolf-rider": 46,
    "ally_bone-legion_bone-archer": 36, "ally_bone-legion_bone-golem": 50,
    "ally_wildwood_druid": 36, "ally_wildwood_ancient-guardian": 52,
    "ally_magma-empire_hammer-infantry": 36, "ally_magma-empire_musketeer": 36,
    "ally_magma-empire_mortar": 42, "ally_magma-empire_siege-tank": 46,
    "ally_magma-empire_sapper": 36, "ally_magma-empire_fire-bomber": 36,
    "ally_magma-empire_magma-beast": 50,
    "hero_iron-crown_cleric": 67, "hero_iron-crown_lancer": 71,
    "hero_iron-crown_gunner": 67, "hero_iron-crown_commander": 69,
    "hero_wild-clan_blood-chief": 69, "hero_wild-clan_wolf-mother": 67,
    "hero_wild-clan_prophet-shaman": 67, "hero_wild-clan_beastlord": 75,
    "hero_bone-legion_bone-lord": 69, "hero_bone-legion_lich": 67,
    "hero_bone-legion_banshee-queen": 69, "hero_bone-legion_death-prince": 73,
    "hero_wildwood_wood-warden": 69, "hero_wildwood_wind-runner": 67,
    "hero_wildwood_arch-druid": 67, "hero_wildwood_ancient-one": 76,
    "hero_magma-empire_forge-prince": 69, "hero_magma-empire_musket-captain": 67,
    "hero_magma-empire_flame-priest": 67, "hero_magma-empire_siege-lord": 75,
}

CAST = (
    "cleric", "lich", "banshee", "prophet", "shaman", "druid", "warlock",
    "flame-priest", "arch-druid", "priest",
)
BOW = ("archer", "scout", "musket", "wolf-mother", "gunner", "fire-bomber")
MELEE = ("rider", "knight", "ram", "catapult", "mortar", "siege-tank", "beast", "golem", "lancer", "beastlord", "siege-lord", "ancient")


def attack_style(key: str) -> str:
    low = key.lower()
    if any(token in low for token in CAST):
        return "cast"
    if any(token in low for token in BOW):
        return "bow"
    if any(token in low for token in MELEE):
        return "melee"
    return "swing"


def rig_key_and_ref(stem: str):
    name = stem[:-6] if stem.endswith("_atlas") else stem
    if name.startswith("unit_ally_"):
        key = "ally_" + name[len("unit_ally_"):]
        ref = ROOT / "public/images/units" / f"{name}.webp"
        return key, ref
    if name.startswith("hero_"):
        return name, ROOT / "public/images/heroes" / f"{name}.webp"
    return None, None


def components(mask, min_area=36):
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=np.uint8)
    comps = []
    for y in range(h):
        for x in np.flatnonzero(mask[y]):
            if seen[y, x]:
                continue
            stack = [(y, int(x))]
            seen[y, x] = 1
            minx = maxx = int(x)
            miny = maxy = y
            area = 0
            while stack:
                cy, cx = stack.pop()
                area += 1
                minx = min(minx, cx)
                maxx = max(maxx, cx)
                miny = min(miny, cy)
                maxy = max(maxy, cy)
                for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = 1
                        stack.append((ny, nx))
            if area >= min_area:
                comps.append((minx, miny, maxx + 1, maxy + 1, area))
    comps.sort(key=lambda c: -c[4])
    return comps


def score_at(ref_g, ref_a, part_g, part_m, x, y):
    ph, pw = part_m.shape
    win_g = ref_g[y:y + ph, x:x + pw]
    win_a = ref_a[y:y + ph, x:x + pw]
    mm = part_m & (win_a > 24)
    cover = float(mm.sum()) / max(1, int(part_m.sum()))
    if cover < 0.32 or int(mm.sum()) < 8:
        return -1e9, cover, 0.0
    samp = win_g[mm]
    ps = part_g[mm]
    samp = samp - samp.mean()
    ps = ps - ps.mean()
    corr = float((samp * ps).sum() / ((np.sqrt((samp * samp).sum()) + 1e-6) * (np.sqrt((ps * ps).sum()) + 1e-6)))
    sil = float(mm.sum()) / max(1, int(((win_a > 24) | part_m).sum()))
    return corr * 0.55 + cover * 0.25 + sil * 0.20, cover, corr


def search(ref_rgb, ref_a, part_rgb, part_a, step=2):
    rh, rw = ref_a.shape
    ph, pw = part_a.shape
    if ph > rh or pw > rw or ph < 3 or pw < 3:
        return None
    part_m = part_a > 24
    if int(part_m.sum()) < 10:
        return None
    ref_g = ref_rgb.astype(np.float32).mean(axis=2)
    part_g = part_rgb.astype(np.float32).mean(axis=2)
    best = (-1e9, 0, 0, 0.0, 0.0)
    for y in range(0, rh - ph + 1, step):
        for x in range(0, rw - pw + 1, step):
            score, cover, corr = score_at(ref_g, ref_a, part_g, part_m, x, y)
            if score > best[0]:
                best = (score, x, y, cover, corr)
    if best[0] < -1e8:
        return None
    bx, by = best[1], best[2]
    for y in range(max(0, by - step), min(rh - ph + 1, by + step + 1)):
        for x in range(max(0, bx - step), min(rw - pw + 1, bx + step + 1)):
            score, cover, corr = score_at(ref_g, ref_a, part_g, part_m, x, y)
            if score > best[0]:
                best = (score, x, y, cover, corr)
    return best


def fit_reference(path: Path):
    src = Image.open(path).convert("RGBA")
    arr = np.array(src)
    mask = arr[:, :, 3] > 24
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        raise RuntimeError("empty reference " + str(path))
    crop = src.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    # 留边，方便部件略超出立绘裁切框
    pad = 10
    scale = min((SPACE - pad * 2) / crop.size[0], (SPACE - pad * 2) / crop.size[1])
    nw = max(8, int(round(crop.size[0] * scale)))
    nh = max(8, int(round(crop.size[1] * scale)))
    fitted = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (SPACE, SPACE), (0, 0, 0, 0))
    ox = (SPACE - nw) // 2
    oy = SPACE - pad - nh
    canvas.alpha_composite(fitted, (ox, oy))
    return canvas


def match_silhouette(part_im: Image.Image, residual_mask, scales=None):
    """用立绘剩余轮廓安放颜色对不太上的大部件，例如被身体挡住的披风。"""
    best = None
    scales = scales or [round(0.18 + i * 0.02, 2) for i in range(0, 16)]
    residual_area = max(1, int(residual_mask.sum()))
    for s in scales:
        nw = max(4, int(round(part_im.size[0] * s)))
        nh = max(4, int(round(part_im.size[1] * s)))
        if nw >= SPACE or nh >= SPACE:
            continue
        scaled = part_im.resize((nw, nh), Image.Resampling.LANCZOS)
        part_m = np.array(scaled)[:, :, 3] > 24
        part_area = max(1, int(part_m.sum()))
        for y in range(0, SPACE - nh + 1, 2):
            for x in range(0, SPACE - nw + 1, 2):
                win = residual_mask[y:y + nh, x:x + nw]
                inter = int((part_m & win).sum())
                cover = inter / part_area
                fill = inter / residual_area
                score = cover * 0.40 + fill * 0.60
                if best is None or score > best["score"]:
                    best = {"score": score, "x": x, "y": y, "scale": s, "w": nw, "h": nh, "img": scaled, "cover": cover, "corr": fill}
    if best:
        # 细搜一格
        part_m = np.array(best["img"])[:, :, 3] > 24
        ph, pw = part_m.shape
        for y in range(max(0, best["y"] - 2), min(SPACE - ph + 1, best["y"] + 3)):
            for x in range(max(0, best["x"] - 2), min(SPACE - pw + 1, best["x"] + 3)):
                win = residual_mask[y:y + ph, x:x + pw]
                inter = int((part_m & win).sum())
                cover = inter / max(1, int(part_m.sum()))
                fill = inter / residual_area
                score = cover * 0.40 + fill * 0.60
                if score > best["score"]:
                    best.update({"score": score, "x": x, "y": y, "cover": cover, "corr": fill})
    return best


def match_part(part_im: Image.Image, ref_im: Image.Image, scales=None):
    ref = np.array(ref_im)
    coarse_scale = 0.5
    ref_c = ref_im.resize((max(8, int(SPACE * coarse_scale)), max(8, int(SPACE * coarse_scale))), Image.Resampling.BILINEAR)
    ref_c_arr = np.array(ref_c)
    best = None
    scales = scales or [round(0.12 + i * 0.04, 2) for i in range(0, 20)]
    for s in scales:
        nw = max(4, int(round(part_im.size[0] * s)))
        nh = max(4, int(round(part_im.size[1] * s)))
        if nw >= SPACE or nh >= SPACE:
            continue
        scaled = part_im.resize((nw, nh), Image.Resampling.LANCZOS)
        cnw = max(3, int(round(nw * coarse_scale)))
        cnh = max(3, int(round(nh * coarse_scale)))
        cpart = np.array(scaled.resize((cnw, cnh), Image.Resampling.BILINEAR))
        hit = search(ref_c_arr[:, :, :3], ref_c_arr[:, :, 3], cpart[:, :, :3], cpart[:, :, 3], step=2)
        if not hit:
            continue
        fx = int(round(hit[1] / coarse_scale))
        fy = int(round(hit[2] / coarse_scale))
        scaled_arr = np.array(scaled)
        ref_g = ref[:, :, :3].astype(np.float32).mean(axis=2)
        part_g = scaled_arr[:, :, :3].astype(np.float32).mean(axis=2)
        part_m = scaled_arr[:, :, 3] > 24
        local = (-1e9, fx, fy, 0.0, 0.0)
        for y in range(max(0, fy - 8), min(SPACE - nh + 1, fy + 9)):
            for x in range(max(0, fx - 8), min(SPACE - nw + 1, fx + 9)):
                score, cover, corr = score_at(ref_g, ref[:, :, 3], part_g, part_m, x, y)
                if score > local[0]:
                    local = (score, x, y, cover, corr)
        if best is None or local[0] > best["score"]:
            best = {
                "score": local[0], "x": local[1], "y": local[2], "scale": s,
                "w": nw, "h": nh, "img": scaled, "cover": local[3], "corr": local[4],
            }
    return best


def alpha_bbox(im: Image.Image):
    arr = np.array(im)
    mask = arr[:, :, 3] > 24
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def attach_point(part_mask, box, ref_box, fallback):
    x0, y0, x1, y1 = box
    rx0, ry0, rx1, ry1 = ref_box
    sx = sy = cnt = 0
    for y in range(max(y0, ry0), min(y1, ry1)):
        for x in range(max(x0, rx0), min(x1, rx1)):
            if 0 <= y - y0 < part_mask.shape[0] and 0 <= x - x0 < part_mask.shape[1] and part_mask[y - y0, x - x0]:
                sx += x
                sy += y
                cnt += 1
    if cnt >= 6:
        return [int(round(sx / cnt)), int(round(sy / cnt))]
    return fallback


def classify_parts(parts):
    """按装配后的位置把部件挂到现有骨骼。面朝右：主手/武器在画面左侧。"""
    if not parts:
        return parts
    x0 = min(p["rect"][0] for p in parts)
    y0 = min(p["rect"][1] for p in parts)
    x1 = max(p["rect"][0] + p["rect"][2] for p in parts)
    y1 = max(p["rect"][1] + p["rect"][3] for p in parts)
    bw, bh = max(1, x1 - x0), max(1, y1 - y0)
    cx = (x0 + x1) / 2

    def area(p):
        return p["rect"][2] * p["rect"][3]

    remaining = list(parts)
    weapon = None
    elongated = []
    for p in remaining:
        w, h = p["rect"][2], p["rect"][3]
        aspect = max(w, h) / max(1, min(w, h))
        if aspect >= 2.3 and max(w, h) >= bh * 0.38:
            elongated.append(p)
    if elongated:
        weapon = max(elongated, key=lambda p: max(p["rect"][2], p["rect"][3]))
        weapon["kind"], weapon["bone"] = "accessory", "armFront"
        remaining.remove(weapon)

    # 披风通常贴着轮廓外侧、又高又宽，不能当成躯干，否则会盖住身体。
    for p in list(remaining):
        px, py, pw, ph = p["rect"]
        touches_side = px <= x0 + bw * 0.08 or px + pw >= x1 - bw * 0.08
        if touches_side and ph >= bh * 0.48 and pw >= bw * 0.38 and area(p) >= bw * bh * 0.18:
            p["kind"], p["bone"] = "cloth", "torso"
            remaining.remove(p)

    legs = []
    for p in list(remaining):
        bottom = p["rect"][1] + p["rect"][3]
        midy = p["rect"][1] + p["rect"][3] / 2
        if bottom >= y1 - bh * 0.10 and midy >= y0 + bh * 0.58:
            legs.append(p)
    legs.sort(key=lambda p: p["rect"][0] + p["rect"][2] / 2)
    if legs:
        legs[0]["kind"], legs[0]["bone"] = "legBack", "legBack"
        remaining.remove(legs[0])
        if len(legs) > 1:
            legs[-1]["kind"], legs[-1]["bone"] = "legFront", "legFront"
            remaining.remove(legs[-1])
        for extra in legs[1:-1]:
            extra["kind"], extra["bone"] = "legFront", "legFront"
            remaining.remove(extra)

    head = None
    head_cands = [p for p in remaining if (p["rect"][1] + p["rect"][3] / 2) <= y0 + bh * 0.42]
    if head_cands:
        # 头靠近上沿，且面积不要大到整件披风。
        head = max(head_cands, key=area)
        head["kind"], head["bone"] = "head", "head"
        remaining.remove(head)

    core_x = cx
    core_y = y0 + bh * 0.55
    torso = None
    if remaining:
        def torso_score(p):
            px = p["rect"][0] + p["rect"][2] / 2
            py = p["rect"][1] + p["rect"][3] / 2
            dist = abs(px - core_x) + abs(py - core_y)
            return (dist, -area(p))
        torso = min(remaining, key=torso_score)
        torso["kind"], torso["bone"] = "torso", "torso"
        remaining.remove(torso)

    arms = []
    for p in list(remaining):
        midy = p["rect"][1] + p["rect"][3] / 2
        if y0 + bh * 0.28 <= midy <= y0 + bh * 0.78 and area(p) <= (area(torso) * 0.7 if torso else 10**9):
            arms.append(p)
    arms.sort(key=lambda p: p["rect"][0] + p["rect"][2] / 2)
    if arms:
        arms[0]["kind"], arms[0]["bone"] = "armFront", "armFront"
        remaining.remove(arms[0])
        if len(arms) > 1:
            arms[-1]["kind"], arms[-1]["bone"] = "armBack", "armBack"
            remaining.remove(arms[-1])
        for extra in arms[1:-1]:
            extra["kind"] = "armFront" if extra["rect"][0] + extra["rect"][2] / 2 < cx else "armBack"
            extra["bone"] = extra["kind"]
            remaining.remove(extra)

    for p in remaining:
        # 披风、头发、鞍鞯等挂躯干，跟现有 cloth 部件同一套待机/行走曲线。
        p["kind"], p["bone"] = "cloth", "torso"
    return parts


def build_bones(parts):
    x0 = min(p["rect"][0] for p in parts)
    y0 = min(p["rect"][1] for p in parts)
    x1 = max(p["rect"][0] + p["rect"][2] for p in parts)
    y1 = max(p["rect"][1] + p["rect"][3] for p in parts)
    foot = [int(round((x0 + x1) / 2)), int(y1)]
    content_h = max(1, y1 - y0)

    def find(kind):
        cand = [p for p in parts if p["kind"] == kind]
        return max(cand, key=lambda p: p["rect"][2] * p["rect"][3]) if cand else None

    torso = find("torso")
    if torso is None:
        torso = {"rect": [x0 + (x1 - x0) // 4, y0 + content_h // 3, max(4, (x1 - x0) // 2), max(4, content_h // 3)], "img": None}
    tbox = [torso["rect"][0], torso["rect"][1], torso["rect"][0] + torso["rect"][2], torso["rect"][1] + torso["rect"][3]]
    bones = {}

    def put(bid, parent, pt):
        bones[bid] = {"id": bid, "parent": parent, "x": int(pt[0]), "y": int(pt[1])}

    put("root", None, foot)
    hip = [int(round((tbox[0] + tbox[2]) / 2)), int(tbox[3])]
    put("hip", "root", hip)
    put("torso", "hip", hip)

    head = find("head")
    if head:
        hm = np.array(head["img"])[:, :, 3] > 24
        pt = attach_point(hm, [head["rect"][0], head["rect"][1], head["rect"][0] + head["rect"][2], head["rect"][1] + head["rect"][3]], tbox,
                          [head["rect"][0] + head["rect"][2] // 2, head["rect"][1] + head["rect"][3]])
    else:
        pt = [hip[0], y0 + int(content_h * 0.28)]
    put("head", "torso", pt)

    hands = {}
    for kind, bid, dx in (("armFront", "armFront", -0.22), ("armBack", "armBack", 0.22)):
        arm = find(kind)
        if arm:
            am = np.array(arm["img"])[:, :, 3] > 24
            r = arm["rect"]
            shoulder = attach_point(am, [r[0], r[1], r[0] + r[2], r[1] + r[3]], tbox, [r[0] + r[2] // 2, r[1]])
            hand = [r[0] + r[2] // 2, r[1] + r[3]]
        else:
            shoulder = [hip[0] + int((x1 - x0) * dx), y0 + int(content_h * 0.42)]
            hand = [shoulder[0], y0 + int(content_h * 0.6)]
        put(bid, "torso", shoulder)
        hands[bid] = hand

    for kind, bid in (("legFront", "legFront"), ("legBack", "legBack")):
        leg = find(kind)
        if leg:
            lm = np.array(leg["img"])[:, :, 3] > 24
            r = leg["rect"]
            joint = attach_point(lm, [r[0], r[1], r[0] + r[2], r[1] + r[3]], tbox, [r[0] + r[2] // 2, r[1]])
        else:
            joint = [hip[0], hip[1]]
        put(bid, "root", joint)

    weapon = find("accessory")
    if weapon:
        put("weapon", "armFront", hands["armFront"])
        weapon["bone"] = "armFront"
    else:
        put("weapon", "armFront", hands["armFront"])
    put("shield", "armBack", hands["armBack"])
    bone_list = [bones[b] for b in ("root", "hip", "torso", "head", "armFront", "armBack", "legFront", "legBack", "weapon", "shield")]
    return bone_list, foot, content_h


def make_binding_def(key, atlas_rel, placed, bones, foot, content_h, comp_src, good_scales):
    """输出指向散装 part-atlases 的 rig-bindings 条目（源图 box + 256 锚点 + 统一缩放）。"""
    scales = good_scales[:] if good_scales else [p.get("scale") for p in placed if p.get("scale")]
    scales = [s for s in scales if s and 0.05 <= s <= 1.2]
    if scales:
        scales.sort()
        median_scale = scales[len(scales) // 2]
    elif placed:
        median_scale = float(sum(p.get("scale") or 0.25 for p in placed) / len(placed))
    else:
        median_scale = 0.25

    draw_order = sorted(placed, key=lambda p: (
        0 if p.get("kind") == "cloth" else 1 if p.get("kind") == "torso" else 2 if str(p.get("kind", "")).startswith("leg") else 3 if str(p.get("kind", "")).startswith("arm") else 4 if p.get("kind") == "head" else 5,
        -(p["rect"][2] * p["rect"][3]),
    ))
    part_list = []
    for zi, p in enumerate(draw_order):
        ci = p["z"]
        src = p.get("src_box") or comp_src.get(ci)
        if not src:
            continue
        bone = p.get("bone") or p.get("kind") or "torso"
        if bone in ("accessory", "cloth"):
            bone = "armFront" if bone == "accessory" else "torso"
        part_list.append({
            "id": f"c{ci}",
            "bone": bone,
            "box": [int(src[0]), int(src[1]), int(src[2]), int(src[3])],
            "at": [int(p["rect"][0]), int(p["rect"][1])],
            "z": zi,
        })
    return {
        "atlas": atlas_rel,
        "size": [SPACE, SPACE],
        "foot": [int(foot[0]), int(foot[1])],
        "height": HEIGHT.get(key, 68 if str(key).startswith("hero_") else 36),
        "contentHeight": int(content_h),
        "attackStyle": attack_style(key),
        "bones": bones,
        "atlasPartScale": round(float(median_scale), 4),
        "parts": part_list,
    }


def pack_atlas(parts, key):
    order = sorted(parts, key=lambda p: -p["rect"][3])
    pad = 2
    atlas_w = max(SPACE, max(p["rect"][2] for p in order))
    x = y = pad
    shelf_h = 0
    boxes = {}
    for p in order:
        w, h = p["rect"][2], p["rect"][3]
        if x + w + pad > atlas_w:
            x = pad
            y += shelf_h + pad
            shelf_h = 0
        boxes[id(p)] = (x, y)
        x += w + pad
        shelf_h = max(shelf_h, h)
    atlas_h = y + shelf_h + pad
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    for p in order:
        atlas.paste(p["img"], boxes[id(p)])
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_rel = f"public/characters/units/rigs/{key}.webp"
    atlas.save(ROOT / out_rel, "WEBP", quality=92, method=6)
    return boxes, out_rel, [atlas_w, atlas_h]


def assemble_one(atlas_path: Path, *, require_iou: bool = True):
    key, ref_path = rig_key_and_ref(atlas_path.stem)
    if not key or not ref_path.exists():
        return {"key": key, "ok": False, "reason": "missing reference"}
    atlas = Image.open(atlas_path).convert("RGBA")
    atlas_arr = np.array(atlas)
    comps = components(atlas_arr[:, :, 3] > 24)
    comp_src = {}
    for i, (x0, y0, x1, y1, area) in enumerate(comps):
        comp_src[i] = [x0, y0, x1 - x0, y1 - y0]
    atlas_rel = f"public/characters/units/part-atlases/{atlas_path.name}"
    ref_im = fit_reference(ref_path)
    raw = []
    for i, (x0, y0, x1, y1, area) in enumerate(comps):
        part_im = atlas.crop((x0, y0, x1, y1))
        raw.append((i, area, part_im, match_part(part_im, ref_im)))

    # 小零件对上的比例当作整图尺度，避免披风被缩成一小块蓝布。
    good_scales = [hit["scale"] for _, _, _, hit in raw if hit and hit["corr"] >= 0.72]
    if good_scales:
        good_scales.sort()
        median = good_scales[len(good_scales) // 2]
        locked = [round(median + delta, 2) for delta in (-0.08, -0.04, 0.0, 0.04, 0.08)]
        locked = [s for s in locked if 0.10 <= s <= 0.90]
        fixed = []
        for i, area, part_im, hit in raw:
            if (not hit) or abs(hit["scale"] - median) > 0.07 or hit["corr"] < 0.55:
                retry = match_part(part_im, ref_im, locked)
                if retry and (not hit or retry["corr"] >= hit["corr"] - 0.02):
                    hit = retry
            fixed.append((i, area, part_im, hit))
        raw = fixed

    placed = []
    pending = []
    skipped = []
    for i, area, part_im, hit in raw:
        if hit and hit["score"] >= 0.42 and hit["corr"] >= 0.28:
            placed.append({
                "img": hit["img"],
                "rect": [hit["x"], hit["y"], hit["w"], hit["h"]],
                "score": hit["score"],
                "scale": hit["scale"],
                "z": i,
                "part": part_im,
                "area": area,
                "src_box": comp_src[i],
            })
        else:
            pending.append((i, area, part_im, hit))

    # 大部件如果被缩得明显小于整图尺度，当作没对上，后面用剩余轮廓重放。
    if good_scales:
        kept = []
        for p in placed:
            if p["area"] >= 20000 and p["scale"] < median - 0.08:
                pending.append((p["z"], p["area"], p["part"], None))
            else:
                kept.append(p)
        placed = kept

    # 披风这类大半被身体挡住的部件，先贴已对上的零件，再对剩余轮廓。
    if pending and placed:
        assembled_now = Image.new("RGBA", (SPACE, SPACE), (0, 0, 0, 0))
        for p in placed:
            assembled_now.alpha_composite(p["img"], (p["rect"][0], p["rect"][1]))
        residual = np.array(ref_im).copy()
        covered = np.array(assembled_now)[:, :, 3] > 24
        residual[:, :, 3] = np.where(covered, 0, residual[:, :, 3])
        residual_im = Image.fromarray(residual, "RGBA")
        residual_mask = residual[:, :, 3] > 24
        still = []
        locked_scales = None
        if good_scales:
            locked_scales = [round(median + delta, 2) for delta in (-0.06, -0.04, -0.02, 0.0, 0.02, 0.04, 0.06, 0.08)]
        for i, area, part_im, hit in pending:
            retry = match_part(part_im, residual_im, locked_scales)
            sil = match_silhouette(part_im, residual_mask, locked_scales)
            chosen = hit
            if retry and (not chosen or retry["score"] >= chosen["score"]):
                chosen = retry
            if sil and sil["cover"] >= 0.42 and sil["corr"] >= 0.28 and (not chosen or chosen.get("corr", 0) < 0.55):
                chosen = sil
            if chosen and chosen["score"] >= 0.36 and chosen["cover"] >= 0.40:
                placed.append({
                    "img": chosen["img"],
                    "rect": [chosen["x"], chosen["y"], chosen["w"], chosen["h"]],
                    "score": chosen["score"],
                    "scale": chosen.get("scale"),
                    "z": i,
                    "src_box": comp_src[i],
                    "area": area,
                })
            else:
                still.append({"i": i, "area": area, "score": None if not chosen else round(chosen["score"], 3)})
        skipped = still
    else:
        skipped = [{"i": i, "area": area, "score": None if not hit else round(hit["score"], 3)} for i, area, _, hit in pending]
    if len(placed) < 3:
        return {"key": key, "ok": False, "reason": "too few matched parts", "matched": len(placed), "parts": len(comps)}

    classify_parts(placed)
    bones, foot, content_h = build_bones(placed)
    binding_def = make_binding_def(key, atlas_rel, placed, bones, foot, content_h, comp_src, good_scales)

    if not require_iou:
        return {
            "key": key, "ok": True, "binding": binding_def,
            "matched": len(placed), "parts": len(comps), "skipped": skipped,
        }

    assembled = Image.new("RGBA", (SPACE, SPACE), (0, 0, 0, 0))
    for p in sorted(placed, key=lambda item: -(item["rect"][2] * item["rect"][3])):
        assembled.alpha_composite(p["img"], (p["rect"][0], p["rect"][1]))
    ref_a = np.array(ref_im)[:, :, 3] > 24
    asm_a = np.array(assembled)[:, :, 3] > 24
    iou = float((ref_a & asm_a).sum()) / max(1, int((ref_a | asm_a).sum()))
    PREVIEW.mkdir(parents=True, exist_ok=True)
    preview = Image.new("RGBA", (SPACE * 2 + 8, SPACE), (20, 20, 24, 255))
    preview.alpha_composite(ref_im, (0, 0))
    preview.alpha_composite(assembled, (SPACE + 8, 0))
    preview.convert("RGB").save(PREVIEW / f"{key}.jpg", quality=86)

    if iou < 0.58:
        return {"key": key, "ok": False, "reason": "reconstruction iou too low", "iou": round(iou, 3), "matched": len(placed), "parts": len(comps), "skipped": skipped}

    boxes, out_rel, atlas_size = pack_atlas(placed, key)
    draw_order = sorted(placed, key=lambda p: (
        0 if p["kind"] == "cloth" else 1 if p["kind"] == "torso" else 2 if p["kind"].startswith("leg") else 3 if p["kind"].startswith("arm") else 4 if p["kind"] == "head" else 5,
        -(p["rect"][2] * p["rect"][3]),
    ))
    part_list = []
    for p in draw_order:
        ax, ay = boxes[id(p)]
        pid = "weapon" if p["kind"] == "accessory" else p["kind"]
        part_list.append({"id": pid, "bone": p["bone"], "box": [ax, ay, p["rect"][2], p["rect"][3]], "at": [p["rect"][0], p["rect"][1]]})
    defn = {
        "atlas": out_rel,
        "size": [SPACE, SPACE],
        "foot": foot,
        "height": HEIGHT.get(key, 36),
        "contentHeight": content_h,
        "attackStyle": attack_style(key),
        "bones": bones,
        "parts": part_list,
    }
    return {
        "key": key, "ok": True, "def": defn, "binding": binding_def, "iou": round(iou, 3),
        "matched": len(placed), "parts": len(comps), "skipped": skipped,
        "atlas": atlas_size, "layers": [{"kind": p["kind"], "bone": p["bone"], "rect": p["rect"], "score": round(p["score"], 3)} for p in placed],
    }


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    if not src.exists():
        raise SystemExit("atlas dir missing: " + str(src))
    INCOMING.mkdir(parents=True, exist_ok=True)
    existing = {}
    if MANIFEST.exists():
        existing = json.loads(MANIFEST.read_text(encoding="utf-8")).get("units", {})
    report = {}
    built = []
    failed = []
    for atlas_path in sorted(src.glob("*_atlas.webp")):
        dest = INCOMING / atlas_path.name
        dest.write_bytes(atlas_path.read_bytes())
        result = assemble_one(atlas_path)
        report[atlas_path.name] = {k: v for k, v in result.items() if k != "def"}
        if result.get("ok"):
            existing[result["key"]] = result["def"]
            built.append(result["key"])
            print("built", result["key"], "parts", result["matched"], "/", result["parts"], "iou", result["iou"])
        else:
            failed.append(result.get("key") or atlas_path.name)
            print("skip", atlas_path.name, result.get("reason"), "iou", result.get("iou"), "matched", result.get("matched"))
    MANIFEST.write_text(json.dumps({"version": 1, "units": existing}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("built", len(built), "failed", len(failed), "manifest", len(existing))
    if failed:
        print("failed keys:", failed)


if __name__ == "__main__":
    main()
