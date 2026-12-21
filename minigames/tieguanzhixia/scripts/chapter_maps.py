# -*- coding: utf-8 -*-
"""九关章节地图生成器。

为本项目九个正式游玩章节写出各自的锚点布局、地形区、散布资源与战术路线，
并做静态可达性校验；基础演练地图节点保持原样。

用法：python scripts/chapter_maps.py [--dry]
"""
import json
import math
import random
import re
import sys
from collections import deque

SCENE_PATH = "src/partymaker-scenes/borderlands.scene.json"
MAP_W = 3840
MAP_H = 2400
GRID = 16

ZONE_COLORS = {
    "high": "#b3a67a", "cliff": "#3b4648", "ramp": "#c6b48b",
    "water": "#346e8a", "ford": "#9cc4ba", "rush": "#1d5670", "mud": "#7b6a4a",
}
ZONE_NAMES = {
    "high": "高地", "cliff": "悬崖", "ramp": "斜坡", "water": "深水",
    "ford": "浅滩", "rush": "急流", "mud": "泥沼",
}

# 每关布局。坐标都是中心点；矩形地形写作 (x, y, w, h)。
SPEC = {
    1: {
        "anchors": {
            "home": (520, 1620), "player": (880, 1800), "home-mine": (860, 1440),
            "mine": (1640, 1150), "outpost": (2200, 1160), "enemy-keep": (3300, 760),
            "ruins": (1440, 1880), "lumber-camp": (2040, 2010), "pass": (2760, 1220),
        },
        "objective": (1200, 1750),
        "plateaus": [(1340, 1300, 320, 260, [("s", 1340, 130)])],
        "water": [(2430, 1930, 400, 260)],
        "ford": [(2430, 1930, 130, 260)],
        "rush": [(2790, 1900, 140, 240)],
        "mud": [(1780, 1500, 240, 120), (2600, 1130, 200, 120)],
        "bridge": None,
        "trees": 14, "rocks": 4,
        "tree_zones": [(140, 980, 1120, 2320), (1500, 1620, 2180, 2320),
                       (2680, 1280, 3680, 2200), (1880, 260, 3180, 900)],
        "rock_zones": [(140, 980, 1120, 2320), (1500, 1620, 2180, 2320),
                       (2680, 1280, 3680, 2200), (1880, 260, 3180, 900)],
        "rubble": [],
        "routes": {},
    },
    2: {
        "anchors": {
            "home": (560, 720), "player": (930, 880), "home-mine": (860, 520),
            "mine": (1760, 1500), "outpost": (2560, 1100), "enemy-keep": (3320, 760),
            "ruins": (1300, 1920), "lumber-camp": (1960, 2060), "pass": (2980, 1800),
        },
        "objective": (1960, 1600),
        "plateaus": [(2120, 820, 380, 280, [("s", 2080, 140)])],
        "water": [(1180, 1260, 200, 400)],
        "ford": [(1180, 1370, 200, 150)],
        "rush": [(1180, 880, 200, 360)],
        "mud": [(1500, 1700, 240, 120), (2420, 1440, 220, 110)],
        "bridge": None,
        "trees": 16, "rocks": 5,
        "tree_zones": [(160, 1180, 1000, 2260), (1340, 1700, 2160, 2280),
                       (2380, 1320, 3660, 2200), (1880, 300, 3160, 640)],
        "rock_zones": [(160, 1180, 1000, 2260), (1340, 1700, 2160, 2280),
                       (2380, 1320, 3660, 2200), (1880, 300, 3160, 640)],
        "rubble": [],
        "routes": {},
    },
    3: {
        "anchors": {
            "home": (600, 1960), "player": (950, 1830), "home-mine": (900, 1720),
            "mine": (1600, 1200), "outpost": (2330, 700), "enemy-keep": (3280, 420),
            "ruins": (1360, 2120), "lumber-camp": (2760, 1960), "pass": (2620, 1180),
        },
        "objective": (2350, 1480),
        "plateaus": [(2620, 1420, 320, 260, [("s", 2700, 130)])],
        "water": [(1800, 700, 360, 280)],
        "rush": [(1800, 480, 360, 160)],
        "mud": [(1980, 1000, 220, 120), (1350, 1380, 240, 120)],
        "bridge": None,
        "trees": 26, "rocks": 5,
        "tree_zones": [(160, 1120, 1150, 2260), (1180, 1680, 2050, 2260),
                       (2150, 1750, 3050, 2280), (2950, 1000, 3660, 2100),
                       (1180, 300, 1620, 620)],
        "rock_zones": [(160, 1120, 1150, 2260), (1180, 1680, 2050, 2260),
                       (2150, 1750, 3050, 2280), (2950, 1000, 3660, 2100)],
        "rubble": [(1780, 1620), (2230, 1130)],
        "routes": {
            "north": [(2650, 560), (2150, 450), (1600, 540), (1100, 880), (760, 1350), (800, 1600)],
            "south": [(3000, 1000), (2760, 1220), (2400, 1720), (1900, 2080), (1350, 2100), (950, 2060)],
        },
    },
    4: {
        "anchors": {
            "home": (1500, 1900), "player": (1860, 1990), "home-mine": (1080, 1820),
            "mine": (1900, 1260), "outpost": (2760, 1020), "enemy-keep": (3380, 800),
            "ruins": (700, 2050), "lumber-camp": (2500, 1620), "pass": (2380, 900),
        },
        "objective": (1900, 1760),
        "plateaus": [(1160, 1420, 300, 220, [("s", 1210, 120)])],
        "water": [(880, 1450, 180, 520), (2180, 1150, 180, 660)],
        "ford": [(880, 1640, 180, 130), (2180, 960, 180, 150), (2180, 1350, 180, 150)],
        "rush": [(2180, 660, 180, 320)],
        "mud": [(1680, 1380, 240, 120), (2780, 1430, 220, 120), (1600, 1080, 220, 110)],
        "bridge": None,
        "trees": 18, "rocks": 5,
        "tree_zones": [(150, 1050, 760, 2260), (1750, 1900, 2700, 2320),
                       (2450, 1000, 3660, 1450), (1600, 250, 3600, 780)],
        "rock_zones": [(150, 1050, 760, 2260), (1750, 1900, 2700, 2320),
                       (2450, 1000, 3660, 1450), (1600, 250, 3600, 780)],
        "rubble": [],
        "routes": {
            "north": [(3100, 780), (2650, 880), (2180, 960), (1800, 1180), (1620, 1560)],
            "south": [(3350, 1150), (2950, 1250), (2450, 1350), (2180, 1350), (1900, 1520), (1650, 1720)],
        },
    },
    5: {
        "anchors": {
            "home": (620, 1650), "player": (960, 1790), "home-mine": (900, 1430),
            "mine": (1500, 1130), "outpost": (2660, 1420), "enemy-keep": (3330, 720),
            "ruins": (1300, 1960), "lumber-camp": (2440, 2010), "pass": (2920, 1120),
        },
        "objective": (2300, 1900),
        "plateaus": [(2740, 860, 320, 260, [("s", 2700, 130)])],
        "water": [(2000, 1500, 200, 1000)],
        "ford": [(2000, 1890, 200, 200)],
        "rush": [(2000, 780, 200, 440)],
        "mud": [(2380, 1520, 240, 120), (1450, 1660, 220, 130)],
        "bridge": {"x": 2000, "y": 1380, "w": 380, "h": 160, "hp": 600, "breakAt": 70, "enemyDemolition": True},
        "trees": 16, "rocks": 5,
        "tree_zones": [(160, 1050, 1150, 2260), (1180, 1550, 1750, 2260),
                       (2250, 1550, 2700, 2200), (2950, 1250, 3680, 2200),
                       (1500, 250, 3600, 900)],
        "rock_zones": [(160, 1050, 1150, 2260), (1180, 1550, 1750, 2260),
                       (2250, 1550, 2700, 2200), (2950, 1250, 3680, 2200)],
        "rubble": [],
        "routes": {
            "bridge": [(3050, 900), (2560, 1120), (2200, 1340), (1780, 1380), (1500, 1480), (1000, 1600)],
            "ford": [(3060, 1500), (2700, 1760), (2420, 1890), (2200, 1890), (1750, 1890), (1450, 1750), (1050, 1690)],
        },
    },
    6: {
        "anchors": {
            "home": (600, 1300), "player": (950, 1420), "home-mine": (880, 1080),
            "mine": (1720, 700), "outpost": (2600, 1420), "enemy-keep": (3320, 760),
            "ruins": (1380, 1700), "lumber-camp": (1900, 1980), "pass": (2860, 1240),
        },
        "objective": (2800, 1520),
        "plateaus": [(2760, 820, 340, 260, [("s", 2800, 130)])],
        "water": [(2160, 1400, 400, 620)],
        "ford": [(2160, 1630, 400, 150)],
        "rush": [(2840, 1700, 200, 320)],
        "mud": [(1500, 1150, 240, 120), (2520, 1560, 220, 120)],
        "bridge": {"x": 2160, "y": 1180, "w": 420, "h": 120, "hp": 600, "breakAt": 85, "enemyDemolition": True},
        "trees": 16, "rocks": 5,
        "tree_zones": [(160, 900, 1150, 2300), (1200, 1780, 1920, 2300),
                       (2950, 950, 3680, 2200), (1350, 250, 1900, 700),
                       (3050, 1150, 3660, 1600)],
        "rock_zones": [(160, 900, 1150, 2300), (1200, 1780, 1920, 2300),
                       (2950, 950, 3680, 2200), (3050, 1150, 3660, 1600)],
        "rubble": [],
        "routes": {
            "center": [(3050, 1350), (2700, 1420), (2380, 1180), (1950, 1180), (1600, 1280), (1150, 1320)],
            "north": [(3100, 1020), (2900, 1000), (2450, 1010), (2100, 1010), (1720, 900)],
            "south": [(3250, 1600), (3000, 1800), (2650, 1920), (2250, 1990)],
        },
    },
    7: {
        "anchors": {
            "home": (600, 1800), "player": (950, 1920), "home-mine": (880, 1560),
            "mine": (1480, 1200), "outpost": (2340, 1040), "enemy-keep": (3180, 520),
            "ruins": (1300, 2080), "lumber-camp": (1900, 2010), "pass": (2560, 1320),
        },
        "objective": (3520, 640),
        "plateaus": [(3140, 470, 1280, 760, [("s", 2860, 240)])],
        "water": [(2920, 1060, 900, 160)],
        "ford": [(2880, 1060, 220, 160)],
        "rush": [(3230, 1060, 320, 160)],
        "mud": [(1960, 1400, 240, 120), (2620, 1460, 220, 120)],
        "bridge": None,
        "trees": 16, "rocks": 5,
        "tree_zones": [(160, 1050, 1150, 2300), (1200, 300, 2400, 900),
                       (1150, 1750, 2350, 2300), (2450, 1250, 3700, 2100)],
        "rock_zones": [(160, 1050, 1150, 2300), (1200, 300, 2400, 900),
                       (1150, 1750, 2350, 2300), (2450, 1250, 3700, 2100)],
        "rubble": [],
        "routes": {
            "high": [(3120, 760), (2880, 900), (2880, 1060), (2560, 1200), (2050, 1250), (1350, 1560)],
        },
    },
    8: {
        "anchors": {
            "home": (600, 1700), "player": (950, 1820), "home-mine": (880, 1460),
            "mine": (1500, 1120), "outpost": (2520, 1420), "enemy-keep": (3330, 760),
            "ruins": (1330, 1930), "lumber-camp": (2060, 1970), "pass": (3060, 1660),
        },
        "objective": (2000, 1260),
        "plateaus": [(1900, 860, 320, 240, [("s", 1900, 130)])],
        "water": [(2880, 900, 220, 900)],
        "ford": [(2880, 1230, 220, 180)],
        "rush": [(2880, 620, 220, 340)],
        "mud": [(1680, 1420, 240, 120), (2320, 1700, 220, 120)],
        "bridge": {"x": 2880, "y": 1000, "w": 300, "h": 140, "hp": 650, "breakAt": 85, "enemyDemolition": True},
        "trees": 18, "rocks": 5,
        "tree_zones": [(160, 900, 1150, 2300), (1200, 1550, 1850, 2300),
                       (2100, 250, 3600, 700), (1150, 250, 1650, 800),
                       (2550, 1500, 3680, 2200)],
        "rock_zones": [(160, 900, 1150, 2300), (1200, 1550, 1850, 2300),
                       (2100, 250, 3600, 700), (2550, 1500, 3680, 2200)],
        "rubble": [],
        "routes": {
            "center": [(3230, 900), (2880, 1000), (2650, 1200), (2350, 1400), (1900, 1550), (1450, 1650)],
            "north": [(3260, 860), (2880, 1000), (2400, 1010), (1900, 1060), (1560, 980)],
            "south": [(3300, 1160), (2950, 1400), (2800, 1700), (2500, 1900), (2100, 1900)],
        },
    },
    9: {
        "anchors": {
            "home": (600, 1700), "player": (950, 1820), "home-mine": (880, 1460),
            "mine": (1720, 1040), "outpost": (2660, 1400), "enemy-keep": (3300, 560),
            "ruins": (1330, 1900), "lumber-camp": (2050, 1980), "pass": (2900, 1150),
        },
        "objective": (2820, 980),
        "plateaus": [(3200, 470, 1200, 780, [("s", 2980, 200), ("w", 470, 200)])],
        "water": [(2310, 1435, 200, 870)],
        "ford": [(2310, 1740, 200, 190)],
        "rush": [(2310, 925, 200, 150)],
        "mud": [(1700, 1360, 240, 120), (2660, 1600, 220, 120)],
        "bridge": {"x": 2310, "y": 1130, "w": 300, "h": 140, "hp": 700, "breakAt": 90, "enemyDemolition": True},
        "trees": 20, "rocks": 6,
        "tree_zones": [(160, 950, 1150, 2300), (1150, 1550, 1900, 2300),
                       (1150, 250, 2200, 800), (2550, 1550, 3680, 2200)],
        "rock_zones": [(160, 950, 1150, 2300), (1150, 1550, 1900, 2300),
                       (1150, 250, 2200, 800), (2550, 1550, 3680, 2200)],
        "rubble": [],
        "routes": {
            "center": [(3000, 940), (2600, 1100), (2310, 1130), (1900, 1350), (1400, 1560), (950, 1700)],
            "high": [(2750, 520), (2565, 470), (2320, 740), (2120, 1000), (2310, 1130), (1900, 1350), (1400, 1560)],
            "north": [(3000, 1050), (2700, 1100), (2310, 1130), (2000, 1000), (1720, 1000)],
            "south": [(3050, 1500), (2800, 1700), (2550, 1880), (2310, 1740), (2100, 1900)],
        },
    },
}

ANCHOR_NAMES = {
    "home": ("home", "王城"), "home-mine": ("home-mine", "王城金矿"),
    "mine": ("mine", "银脉矿点"), "outpost": ("outpost", "敌军前哨"),
    "enemy-keep": ("enemy-keep", "敌方主寨"), "ruins": ("ruins", "商路遗迹"),
    "lumber-camp": ("lumber-camp", "河湾林场"), "pass": ("pass", "商路关隘"),
    "player": ("player", "铁卫出生点"),
}

GOAL_TYPES = {1: "visit", 2: "mine-hold", 3: "scout", 4: "rescue", 5: "ford",
              6: "two-posts", 7: "high", 8: "mine-hold", 9: "commander"}


def deep(value):
    return json.loads(json.dumps(value))


def load_doc():
    with open(SCENE_PATH, encoding="utf-8") as handle:
        return json.load(handle)


def scene_node_active(node, level):
    tags = (node.get("gameplay") or {}).get("tags") or []
    levels = [t for t in tags if re.match(r"^level-\d+$", t)]
    return (not levels) or (("level-%d" % level) in levels)


def cut_segments(start, end, openings):
    pieces = [(start, end)]
    for center, width in openings:
        a, b = center - width / 2.0, center + width / 2.0
        nxt = []
        for s, e in pieces:
            if b <= s or a >= e:
                nxt.append((s, e))
                continue
            if a > s:
                nxt.append((s, a))
            if b < e:
                nxt.append((b, e))
        pieces = nxt
    return pieces


def plateau_zones(cx, cy, w, h, openings, thickness=24, ramp_len=120):
    x0, x1 = cx - w / 2.0, cx + w / 2.0
    y0, y1 = cy - h / 2.0, cy + h / 2.0
    out = []
    for side in ("n", "s", "w", "e"):
        ops = sorted([(c, wd) for (sd, c, wd) in openings if sd == side])
        if side in ("n", "s"):
            fixed = y0 if side == "n" else y1
            for s0, s1 in cut_segments(x0, x1, ops):
                if s1 - s0 < thickness:
                    continue
                out.append(("cliff", (s0 + s1) / 2.0, fixed, s1 - s0, thickness))
        else:
            fixed = x0 if side == "w" else x1
            for s0, s1 in cut_segments(y0, y1, ops):
                if s1 - s0 < thickness:
                    continue
                out.append(("cliff", fixed, (s0 + s1) / 2.0, thickness, s1 - s0))
    for side, center, width in openings:
        span = max(110, width)
        if side == "s":
            out.append(("ramp", center, y1 + 35, span, ramp_len))
        elif side == "n":
            out.append(("ramp", center, y0 - 35, span, ramp_len))
        elif side == "w":
            out.append(("ramp", x0 - 35, center, ramp_len, span))
        else:
            out.append(("ramp", x1 + 35, center, ramp_len, span))
    return out


def round_half(value):
    return round(value * 2) / 2.0


def build_nodes(doc, level, spec, templates):
    out = []
    anchors = spec["anchors"]
    for key in ("home", "home-mine", "mine", "outpost", "enemy-keep", "ruins", "lumber-camp", "pass", "player"):
        base_id, label = ANCHOR_NAMES[key]
        node = deep(templates[base_id])
        node["id"] = "c%d-anchor-%s" % (level, key)
        node["name"] = ("第%d关 · " % level) + label
        node["order"] = 1
        x, y = anchors[key]
        node["transform"]["x"] = x
        node["transform"]["y"] = y
        node["gameplay"]["logicKey"] = "c%d_anchor_%s" % (level, key.replace("-", "_"))
        tags = [t for t in (node["gameplay"].get("tags") or []) if t not in ("logic-only", "nonvisual")]
        tags += ["campaign-layout", "anchor-" + key, "level-%d" % level]
        if key == "player":
            # 场景文档只允许一个可控制角色；分关出生点做成纯逻辑标记，位置由 anchor-player 提供。
            # 平台构建拒绝第二个玩家分组碰撞体，因此标记只保留坐标；身体碰撞盒继续取基础图唯一的玩家节点。
            node["gameplay"]["role"] = "decoration"
            node["gameplay"].pop("moveSpeed", None)
            node.pop("collider", None)
            node.pop("extraColliders", None)
            node.pop("editorPreview", None)
            node["appearance"]["opacity"] = 0
            tags = ["logic-only", "nonvisual", "campaign-layout", "anchor-player", "level-%d" % level]
        node["gameplay"]["tags"] = tags
        if node.get("editorPreview") and key != "player":
            node["editorPreview"]["label"] = ("第%d关·" % level) + label
        out.append(node)
    # 商路与山道：按本关真实王城、前哨、主寨位置铺同一条装饰道路。
    for (road_key, a, b, width) in (
        ("road-main", anchors["home"], anchors["outpost"], 150),
        ("road-keep", anchors["outpost"], anchors["enemy-keep"], 120),
    ):
        node = deep(templates[road_key])
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = max(160.0, math.hypot(dx, dy))
        node["id"] = "c%d-anchor-%s" % (level, road_key)
        node["name"] = ("第%d关 · " % level) + ("王城商路" if road_key == "road-main" else "前寨山道")
        node["transform"]["x"] = round_half((a[0] + b[0]) / 2.0)
        node["transform"]["y"] = round_half((a[1] + b[1]) / 2.0)
        node["transform"]["width"] = round(length + 60, 1)
        node["transform"]["height"] = width
        node["transform"]["rotation"] = round(math.degrees(math.atan2(dy, dx)), 1)
        node["gameplay"]["logicKey"] = "c%d_anchor_%s" % (level, road_key.replace("-", "_"))
        node["gameplay"]["tags"] = ["campaign-layout", "anchor-" + road_key, "level-%d" % level]
        out.append(node)
    zones = []
    for kind in ("high", "water", "ford", "rush", "mud"):
        for index, (x, y, w, h) in enumerate(spec.get(kind, [])):
            zones.append((kind, x, y, w, h))
    for (cx, cy, w, h, openings) in spec.get("plateaus", []):
        zones.append(("high", cx, cy, w, h))
        zones.extend(plateau_zones(cx, cy, w, h, openings))
    counters = {}
    for (kind, x, y, w, h) in zones:
        counters[kind] = counters.get(kind, 0) + 1
        index = counters[kind]
        name = "第%d关 · %s%d" % (level, ZONE_NAMES[kind], index)
        out.append({
            "id": "c%d-terrain-%s-%d" % (level, kind, index),
            "type": "shape", "name": name, "layerId": "ground", "parentId": None,
            "order": 300 + index * 2, "visible": True, "locked": False,
            "sortGroupId": "fixed", "sortAnchorY": 0, "sortOffset": 0,
            "transform": {"x": round_half(x), "y": round_half(y), "width": round_half(w), "height": round_half(h),
                          "rotation": 0, "anchorX": 0.5, "anchorY": 0.5},
            "appearance": {"opacity": 0.6, "flipX": False, "flipY": False},
            "resource": {"assetId": ""},
            "editorPreview": {"mode": "procedural", "presetId": "ground", "label": name,
                              "params": {"color": ZONE_COLORS[kind]}},
            "gameplay": {"role": "decoration", "logicKey": "c%d_terrain_%s_%d" % (level, kind, index),
                         "tags": ["logic-only", "campaign-terrain", "level-%d" % level, "terrain-" + kind]},
        })
    for index, (x, y) in enumerate(spec.get("rubble", [])):
        node = deep(templates["rubble-road"])
        node["id"] = "c%d-rubble-%d" % (level, index + 1)
        node["name"] = "第%d关 · 落石堆%d" % (level, index + 1)
        node["order"] = 17
        node["transform"]["x"] = x
        node["transform"]["y"] = y
        node["gameplay"]["logicKey"] = "c%d_rubble_%d" % (level, index + 1)
        node["gameplay"]["tags"] = ["rock", "destructible", "level-%d" % level]
        node["editorPreview"]["label"] = node["name"]
        out.append(node)
    for lane, points in spec.get("routes", {}).items():
        for index, (x, y) in enumerate(points):
            out.append({
                "id": "c%d-route-%s-%d" % (level, lane, index),
                "type": "shape", "name": "第%d关 · %s路线%d" % (level, {"north": "北路", "south": "南路", "center": "正面",
                                                                       "high": "高地", "bridge": "桥头", "ford": "浅滩"}.get(lane, lane), index + 1),
                "layerId": "ground", "parentId": None, "order": 30, "visible": True, "locked": False,
                "sortGroupId": "fixed", "sortAnchorY": 0, "sortOffset": 0,
                "transform": {"x": x, "y": y, "width": 24, "height": 24, "rotation": 0, "anchorX": 0.5, "anchorY": 0.5},
                "appearance": {"opacity": 0, "flipX": False, "flipY": False},
                "resource": {"assetId": ""},
                "gameplay": {"role": "decoration", "logicKey": "c%d_route_%s_%d" % (level, lane, index),
                             "tags": ["logic-only", "nonvisual", "tactics-route", "level-%d" % level,
                                      "route-" + lane, "waypoint-%d" % index]},
            })
    return out


# ---------------------------------------------------------------------------
# 静态校验：按运行时规则复算通行、锚点、地形与散布资源


def build_level_model(doc, level, spec):
    active = [n for n in doc["nodes"] if n.get("visible") is not False and scene_node_active(n, level)]
    replacement = set()
    for node in active:
        tags = (node.get("gameplay") or {}).get("tags") or []
        if "campaign-layout" in tags:
            for tag in tags:
                if tag.startswith("anchor-"):
                    replacement.add(tag[7:])
    nodes = [n for n in active if n["id"] not in replacement]

    def landmark(key):
        for node in nodes:
            tags = (node.get("gameplay") or {}).get("tags") or []
            if ("anchor-" + key) in tags:
                return node
        for node in nodes:
            if node["id"] == key:
                return node
        return None

    terrain = {"water": [], "ford": [], "rush": [], "cliff": [], "ramp": [], "high": [], "mud": []}
    for node in nodes:
        tags = (node.get("gameplay") or {}).get("tags") or []
        if "campaign-terrain" not in tags or ("level-%d" % level) not in tags:
            continue
        kind = None
        for key in terrain:
            if ("terrain-" + key) in tags:
                kind = key
                break
        if not kind:
            continue
        t = node["transform"]
        terrain[kind].append({"x": t["x"], "y": t["y"], "w": t["width"], "h": t["height"], "id": node["id"]})
    bridge = spec.get("bridge")
    terrain["bridge"] = deep(bridge) if bridge else None

    trees, rocks, obstacles = [], [], []
    for node in nodes:
        preset = (node.get("editorPreview") or {}).get("presetId")
        tags = (node.get("gameplay") or {}).get("tags") or []
        role = (node.get("gameplay") or {}).get("role")
        if preset == "tree":
            width = node["transform"]["width"]
            trees.append({"id": node["id"], "x": node["transform"]["x"], "y": node["transform"]["y"],
                          "trunk": max(10.0, round(width * 0.1))})
        elif preset == "rock" and role != "obstacle":
            rocks.append({"id": node["id"], "x": node["transform"]["x"], "y": node["transform"]["y"]})
        elif "rock" in tags and role == "obstacle":
            obstacles.append({"id": node["id"], "x": node["transform"]["x"], "y": node["transform"]["y"]})

    colliders = []
    for node in nodes:
        c = node.get("collider") or {}
        if not c.get("enabled") or c.get("isTrigger") or c.get("bodyType") != "static":
            continue
        t = node["transform"]
        colliders.append({"tx": t["x"], "ty": t["y"], "rot": t.get("rotation", 0) or 0,
                          "shape": c.get("shape"), "ox": c.get("offsetX", 0) or 0, "oy": c.get("offsetY", 0) or 0,
                          "crot": c.get("rotation", 0) or 0, "width": c.get("width"), "height": c.get("height"),
                          "radius": c.get("radius"), "mask": c.get("mask") or [], "id": node["id"]})
    trunk_colliders = []
    for tree in trees:
        r = tree["trunk"]
        trunk_colliders.append({"tx": tree["x"], "ty": tree["y"], "rot": 0, "shape": "circle",
                                "ox": 0, "oy": -r, "crot": 0, "radius": r, "mask": ["player"], "id": tree["id"]})
    objective = None
    for node in nodes:
        tags = (node.get("gameplay") or {}).get("tags") or []
        if "chapter-objective" in tags:
            objective = node
            break
    return {
        "nodes": nodes, "landmark": landmark, "terrain": terrain, "trees": trees, "rocks": rocks,
        "obstacles": obstacles, "colliders": colliders, "trunks": trunk_colliders, "objective": objective,
    }


PC = {"width": 28.0, "height": 24.0, "ox": 0.0, "oy": -10.0}


def can_stand(colliders, x, y):
    px = x + PC["ox"]
    py = y + PC["oy"]
    hw = PC["width"] / 2.0
    hh = PC["height"] / 2.0
    if px - hw < 0 or px + hw > MAP_W or py - hh < 0 or py + hh > MAP_H:
        return False
    for c in colliders:
        if "player" not in c["mask"]:
            continue
        ang = math.radians(c["rot"])
        co, si = math.cos(ang), math.sin(ang)
        ox = c["ox"] * co - c["oy"] * si
        oy = c["ox"] * si + c["oy"] * co
        dx = px - c["tx"] - ox
        dy = py - c["ty"] - oy
        if c["shape"] == "circle":
            ex = max(abs(dx) - hw, 0.0)
            ey = max(abs(dy) - hh, 0.0)
            if ex * ex + ey * ey < c["radius"] * c["radius"]:
                return False
        else:
            a = math.radians(c["rot"] + c["crot"])
            c2, s2 = math.cos(a), math.sin(a)
            ac, asn = abs(c2), abs(s2)
            bw = c["width"] / 2.0
            bh = c["height"] / 2.0
            if (abs(dx) < hw + bw * ac + bh * asn and abs(dy) < hh + bw * asn + bh * ac
                    and abs(dx * c2 + dy * s2) < bw + hw * ac + hh * asn
                    and abs(-dx * s2 + dy * c2) < bh + hw * asn + hh * ac):
                return False
    return True


def inside(zone, x, y):
    return abs(x - zone["x"]) <= zone["w"] / 2.0 + 0.01 and abs(y - zone["y"]) <= zone["h"] / 2.0 + 0.01


class Walker(object):
    def __init__(self, terrain, colliders, bridge_intact=True, block_ramp=False):
        self.terrain = terrain
        self.colliders = colliders
        self.bridge_intact = bridge_intact
        self.block_ramp = block_ramp

    def __call__(self, x, y, swim=False):
        if not can_stand(self.colliders, x, y):
            return False
        t = self.terrain
        if any(inside(z, x, y) for z in t["cliff"]):
            return False
        if any(inside(z, x, y) for z in t["rush"]):
            return False
        if self.block_ramp and any(inside(z, x, y) for z in t["ramp"]):
            return False
        if any(inside(z, x, y) for z in t["water"]):
            bridge = t["bridge"]
            if bridge and self.bridge_intact and inside(bridge, x, y):
                return True
            if any(inside(z, x, y) for z in t["ford"]):
                return True
            return swim
        return True


class Grid(object):
    def __init__(self, walk):
        self.walk = walk
        self.cols = MAP_W // GRID
        self.rows = MAP_H // GRID
        self.cache = {}

    def cell_ok(self, gx, gy):
        if gx < 0 or gy < 0 or gx >= self.cols or gy >= self.rows:
            return False
        key = gy * self.cols + gx
        value = self.cache.get(key)
        if value is None:
            value = self.walk((gx + 0.5) * GRID, (gy + 0.5) * GRID)
            self.cache[key] = value
        return value

    def center(self, gx, gy):
        return ((gx + 0.5) * GRID, (gy + 0.5) * GRID)

    def flood(self, start):
        sx, sy = start
        seeds = []
        for gy in range(int(sy / GRID) - 2, int(sy / GRID) + 3):
            for gx in range(int(sx / GRID) - 2, int(sx / GRID) + 3):
                if not self.cell_ok(gx, gy):
                    continue
                cx, cy = self.center(gx, gy)
                steps = max(1, int(math.ceil(math.hypot(cx - sx, cy - sy) / 8.0)))
                clear = True
                for i in range(1, steps + 1):
                    t = i / float(steps)
                    if not self.walk(sx + (cx - sx) * t, sy + (cy - sy) * t):
                        clear = False
                        break
                if clear:
                    seeds.append((gx, gy))
        seen = set(seeds)
        queue = deque(seeds)
        while queue:
            gx, gy = queue.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                nx, ny = gx + dx, gy + dy
                if (nx, ny) in seen:
                    continue
                if not self.cell_ok(nx, ny):
                    continue
                if dx and dy and not (self.cell_ok(gx + dx, gy) and self.cell_ok(gx, gy + dy)):
                    continue
                cx, cy = self.center(gx, gy)
                tx, ty = self.center(nx, ny)
                mx, my = (cx + tx) / 2.0, (cy + ty) / 2.0
                if not self.walk(mx, my):
                    continue
                seen.add((nx, ny))
                queue.append((nx, ny))
        return seen

    def near(self, seen, x, y, radius):
        for gy in range(int((y - radius) / GRID) - 1, int((y + radius) / GRID) + 2):
            for gx in range(int((x - radius) / GRID) - 1, int((x + radius) / GRID) + 2):
                if (gx, gy) in seen:
                    cx, cy = self.center(gx, gy)
                    if math.hypot(cx - x, cy - y) <= radius:
                        return (cx, cy)
        return None


def check_level(doc, level, spec, problems):
    model = build_level_model(doc, level, spec)
    terrain = model["terrain"]
    colliders = model["colliders"] + model["trunks"]
    landmarks = {}
    for key in ("home", "home-mine", "mine", "outpost", "enemy-keep", "ruins", "lumber-camp", "pass", "player"):
        node = model["landmark"](key)
        if not node:
            problems.append("第%d关缺少%s锚点" % (level, key))
            continue
        landmarks[key] = node
    if len(landmarks) < 9:
        return
    spawn = (landmarks["player"]["transform"]["x"], landmarks["player"]["transform"]["y"])

    # 锚点范围、结构与目标的间距
    for key, node in landmarks.items():
        t = node["transform"]
        w, h = t["width"], t["height"]
        if t["x"] - w / 2.0 < 40 or t["x"] + w / 2.0 > MAP_W - 40 or t["y"] - h < 40 or t["y"] + h / 2.0 > MAP_H - 30:
            problems.append("第%d关 %s 超出地图安全范围 (%.0f,%.0f)" % (level, key, t["x"], t["y"]))
    def center(key):
        t = landmarks[key]["transform"]
        return (t["x"], t["y"])
    pairs = [("outpost", "enemy-keep", 520), ("home", "home-mine", 260), ("home", "ruins", 420),
             ("home", "mine", 300), ("home", "outpost", 520), ("home", "enemy-keep", 700),
             ("outpost", "mine", 360), ("enemy-keep", "mine", 380), ("lumber-camp", "home", 420),
             ("pass", "outpost", 300), ("ruins", "lumber-camp", 300), ("ruins", "mine", 300)]
    for a, b, minimum in pairs:
        d = math.hypot(center(a)[0] - center(b)[0], center(a)[1] - center(b)[1])
        if d < minimum:
            problems.append("第%d关 %s 与 %s 太近 (%.0f < %d)" % (level, a, b, d, minimum))

    # 地形规则
    for zone in terrain["ford"]:
        for cx, cy in ((zone["x"] - zone["w"] / 2.0, zone["y"] - zone["h"] / 2.0),
                       (zone["x"] + zone["w"] / 2.0, zone["y"] - zone["h"] / 2.0),
                       (zone["x"] - zone["w"] / 2.0, zone["y"] + zone["h"] / 2.0),
                       (zone["x"] + zone["w"] / 2.0, zone["y"] + zone["h"] / 2.0)):
            if not any(inside(water, cx, cy) for water in terrain["water"]):
                problems.append("第%d关浅滩%s 没有落在深水区里" % (level, zone["id"]))
                break
    for zone in terrain["ramp"]:
        ok = False
        for high in terrain["high"]:
            if (abs(zone["x"] - high["x"]) <= high["w"] / 2.0 + 90
                    and abs(zone["y"] - high["y"]) <= high["h"] / 2.0 + 90
                    and not (abs(zone["x"] - high["x"]) < high["w"] / 2.0 - 40
                             and abs(zone["y"] - high["y"]) < high["h"] / 2.0 - 40)):
                ok = True
        if not ok:
            problems.append("第%d关斜坡%s 没有贴住高地边缘" % (level, zone["id"]))

    # 目标点、锚点、散布物都必须落在陆地而不是水里/崖里/急流里
    blocked_zones = terrain["water"] + terrain["rush"] + terrain["cliff"]

    def zone_name(x, y):
        for name, zones in (("深水", terrain["water"]), ("急流", terrain["rush"]), ("悬崖", terrain["cliff"])):
            for zone in zones:
                if inside(zone, x, y):
                    return name
        return ""

    objective = model["objective"]
    if objective:
        t = objective["transform"]
        bad = zone_name(t["x"], t["y"])
        if bad:
            problems.append("第%d关支线目标落在%s里 (%.0f,%.0f)" % (level, bad, t["x"], t["y"]))
        if GOAL_TYPES[level] == "high":
            if not any(inside(high, t["x"], t["y"]) for high in terrain["high"]):
                problems.append("第%d关高地支线目标不在高地上" % level)

    for resource in model["trees"] + model["rocks"]:
        bad = zone_name(resource["x"], resource["y"])
        if bad:
            problems.append("第%d关资源点 %s 落在%s里 (%.0f,%.0f)" % (level, resource["id"], bad, resource["x"], resource["y"]))

    for key in ("home", "home-mine", "mine", "outpost", "enemy-keep", "ruins", "lumber-camp", "pass"):
        t = landmarks[key]["transform"]
        for px, py in ((t["x"], t["y"]), (t["x"] - t["width"] / 2.0, t["y"]), (t["x"] + t["width"] / 2.0, t["y"]),
                       (t["x"], t["y"] - t["height"] * 0.5)):
            bad = zone_name(px, py)
            if bad:
                problems.append("第%d关 %s 有部分落在%s里 (%.0f,%.0f)" % (level, key, bad, px, py))
                break

    # 两套桥况：完好（可走桥）与已断（只能绕浅滩）
    results = {}
    for state in (True, False):
        label = "桥完好" if state else "桥断/无桥"
        walker = Walker(terrain, colliders, bridge_intact=state)
        grid = Grid(walker)
        seen = grid.flood(spawn)
        results[state] = (walker, grid, seen)
        if not seen:
            problems.append("第%d关（%s）出生点走不动 (%.0f,%.0f)" % (level, label, spawn[0], spawn[1]))
            continue

        def need(label_text, x, y, radius):
            spot = grid.near(seen, x, y, radius)
            if not spot:
                problems.append("第%d关（%s）到不了%s (%.0f,%.0f) 半径%d" % (level, label, label_text, x, y, radius))
            return spot

        for key in ("home", "home-mine", "mine", "outpost", "enemy-keep", "ruins", "lumber-camp", "pass"):
            cx, cy = center(key)
            need(key + "附近", cx, cy + 70, 170)
        if objective:
            t = objective["transform"]
            need("支线目标", t["x"], t["y"], 150)
        for tree in model["trees"]:
            need("树" + tree["id"], tree["x"], tree["y"] - 10, 90)
        for rock in model["rocks"]:
            need("岩石" + rock["id"], rock["x"], rock["y"], 100)
        lane_points = spec.get("routes", {})
        for lane, points in lane_points.items():
            for index, (px, py) in enumerate(points):
                if not state and terrain["bridge"] and inside(terrain["bridge"], px, py):
                    continue  # 桥断后桥面路线本身不再有人走，敌军按现况绕浅滩
                need("路线%s-%d" % (lane, index), px, py, 60)

    # 高地只能在斜坡口进出：封住斜坡后，台面内不该还能从出生点走到
    for (cx, cy, w, h, openings) in spec.get("plateaus", []):
        walker = Walker(terrain, colliders, bridge_intact=True, block_ramp=True)
        grid = Grid(walker)
        seen = grid.flood(spawn)
        inside_spot = None
        for gy in range(int((cy - h / 2.0) / GRID) + 2, int((cy + h / 2.0) / GRID) - 1):
            for gx in range(int((cx - w / 2.0) / GRID) + 2, int((cx + w / 2.0) / GRID) - 1):
                if grid.cell_ok(gx, gy):
                    inside_spot = (gx, gy)
                    break
            if inside_spot:
                break
        if inside_spot and inside_spot in seen:
            problems.append("第%d关高地(%.0f,%.0f) 封住斜坡后仍能走进去：墙体有缺口" % (level, cx, cy))
    return model


def scatter(doc, level, spec, templates, problems):
    """按关卡地形与可达性，在指定区域里撒树与岩石。"""
    model = build_level_model(doc, level, spec)
    terrain = model["terrain"]
    colliders = model["colliders"]
    walker = Walker(terrain, colliders, bridge_intact=True)
    grid = Grid(walker)
    spawn_node = model["landmark"]("player")
    spawn = (spawn_node["transform"]["x"], spawn_node["transform"]["y"])
    seen = grid.flood(spawn)
    if not seen:
        problems.append("第%d关撒点前出生点不可达" % level)
        return []
    anchors = []
    for key in ("home", "home-mine", "mine", "outpost", "enemy-keep", "ruins", "lumber-camp", "pass"):
        node = model["landmark"](key)
        if node:
            anchors.append(node["transform"])
    objective = model["objective"]["transform"] if model["objective"] else None
    route_points = [tuple(p) for points in spec.get("routes", {}).values() for p in points]
    existing = [(t["x"], t["y"]) for t in model["trees"]] + [(r["x"], r["y"]) for r in model["rocks"]]
    existing += [(o["x"], o["y"]) for o in model["obstacles"]]
    placed = []

    def clear_of_structure(x, y, margin):
        for t in anchors:
            if (x > t["x"] - t["width"] / 2.0 - margin and x < t["x"] + t["width"] / 2.0 + margin
                    and y > t["y"] - t["height"] - margin and y < t["y"] + margin):
                return False
        if objective and math.hypot(x - objective["x"], y - objective["y"]) < 130:
            return False
        return True

    def zone_hit(x, y):
        if any(inside(z, x, y) for z in terrain["water"] + terrain["rush"] + terrain["cliff"] + terrain["mud"]):
            return True
        return any(inside(z, x, y) for z in terrain["ramp"])

    def ok(x, y, kind):
        if x < 90 or x > MAP_W - 90 or y < 100 or y > MAP_H - 60:
            return False
        if zone_hit(x, y):
            return False
        if not grid.cell_ok(int(x / GRID), int(y / GRID)):
            return False
        if not grid.near(seen, x, y, 40):
            return False
        if not clear_of_structure(x, y, 120 if kind == "tree" else 100):
            return False
        for px, py in route_points:
            if math.hypot(x - px, y - py) < (110 if kind == "tree" else 95):
                return False
        spacing = 105 if kind == "tree" else 95
        for px, py in existing + placed:
            if math.hypot(x - px, y - py) < spacing:
                return False
        return True

    def place(kind, count, zones):
        nodes = []
        rng = random.Random(level * 1000 + (17 if kind == "tree" else 71))
        order = list(range(len(zones)))
        for index in range(count):
            box = zones[order[index % len(order)]]
            found = None
            for _ in range(400):
                x = round_half(rng.uniform(box[0], box[2]))
                y = round_half(rng.uniform(box[1], box[3]))
                if ok(x, y, kind):
                    found = (x, y)
                    break
            if not found:
                problems.append("第%d关%s区 %s 放不下更多%s（已放 %d/%d）" % (level, ZONE_NAMES.get(kind, ""), box, kind, index, count))
                continue
            placed.append(found)
            nodes.append(found)
        return nodes

    tree_points = place("tree", spec["trees"], spec["tree_zones"])
    rock_points = place("rock", spec["rocks"], spec["rock_zones"])
    out = []
    rng = random.Random(level * 977)
    for index, (x, y) in enumerate(tree_points):
        node = deep(templates["tree-home-1"])
        node["id"] = "c%d-tree-%d" % (level, index + 1)
        node["name"] = "第%d关 · 野杉%d" % (level, index + 1)
        node["order"] = 10 + index
        node["transform"]["x"] = x
        node["transform"]["y"] = y
        node["transform"]["width"] = round(rng.choice([110, 120, 130, 140]))
        node["transform"]["height"] = round(node["transform"]["width"] * rng.choice([1.5, 1.6, 1.7]))
        node["gameplay"]["logicKey"] = "c%d_tree_%d" % (level, index + 1)
        node["gameplay"]["tags"] = ["level-%d" % level]
        out.append(node)
    palettes = [("#8a9699", "#b0b9ae"), ("#8d8f93", "#a9b0a4"), ("#938c86", "#b6ad9c")]
    for index, (x, y) in enumerate(rock_points):
        node = deep(templates["rock-center"])
        node["id"] = "c%d-rock-%d" % (level, index + 1)
        node["name"] = "第%d关 · 采石岩%d" % (level, index + 1)
        node["order"] = 15 + index
        node["transform"]["x"] = x
        node["transform"]["y"] = y
        node["transform"]["width"] = 160
        node["transform"]["height"] = 100
        color, accent = palettes[index % len(palettes)]
        node["editorPreview"]["params"] = {"color": color, "accentColor": accent}
        node["gameplay"]["logicKey"] = "c%d_rock_%d" % (level, index + 1)
        node["gameplay"]["tags"] = ["level-%d" % level]
        out.append(node)
    return out


def strip_generated(doc):
    keep = []
    for node in doc["nodes"]:
        nid = node["id"]
        if re.match(r"^c[1-9]-", nid):
            continue
        if re.match(r"^chapter-\d+-(anchor-|route-|tree)", nid):
            continue
        if re.match(r"^campaign-\d+-", nid):
            continue
        keep.append(node)
    doc["nodes"] = keep


def main():
    dry = "--dry" in sys.argv
    doc = load_doc()
    templates = {}
    for node in doc["nodes"]:
        if node["id"] in ("home", "home-mine", "mine", "outpost", "enemy-keep", "ruins",
                          "lumber-camp", "pass", "player", "road-main", "road-keep",
                          "tree-home-1", "rock-center", "rubble-road"):
            templates[node["id"]] = node
    missing = [k for k in ("home", "home-mine", "mine", "outpost", "enemy-keep", "ruins",
                           "lumber-camp", "pass", "player", "road-main", "road-keep",
                           "tree-home-1", "rock-center", "rubble-road") if k not in templates]
    if missing:
        print("缺少基础模板节点:", missing)
        return 1
    strip_generated(doc)
    problems = []
    for level in range(1, 10):
        spec = SPEC[level]
        doc["nodes"].extend(build_nodes(doc, level, spec, templates))
        obj = None
        for node in doc["nodes"]:
            if node["id"] == "chapter-%d-objective" % level:
                obj = node
        if not obj:
            problems.append("第%d关缺少支线目标节点" % level)
            continue
        obj["transform"]["x"], obj["transform"]["y"] = spec["objective"]
    for level in range(1, 10):
        doc["nodes"].extend(scatter(doc, level, SPEC[level], templates, problems))
    for level in range(1, 10):
        check_level(doc, level, SPEC[level], problems)
    summary = []
    for level in range(1, 10):
        spec = SPEC[level]
        model = build_level_model(doc, level, spec)
        trees = [n for n in model["nodes"] if (n.get("editorPreview") or {}).get("presetId") == "tree"]
        rocks = model["rocks"]
        summary.append("第%d关：地形区 %d 个，树 %d 棵，岩石 %d 块，落石障碍 %d 处，路线 %d 条" % (
            level, sum(len(model["terrain"][k]) for k in ("water", "ford", "rush", "cliff", "ramp", "high", "mud")),
            len(trees), len(rocks), len(model["obstacles"]), len(spec.get("routes", {}))))
    print("\n".join(summary))
    if problems:
        print("发现问题 %d 处：" % len(problems))
        for item in problems[:60]:
            print(" -", item)
        return 2
    print("全部关卡校验通过。")
    if not dry:
        doc["revision"] = doc.get("revision", 0) + 1
        with open(SCENE_PATH, "w", encoding="utf-8") as handle:
            json.dump(doc, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
        print("已写回", SCENE_PATH, "revision =", doc["revision"], "节点数 =", len(doc["nodes"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
