"""把兵种分件拆层结果装配成 unit-rigs.json 与图集。

用法：python scripts/build_unit_rigs.py [key ...]
每个兵种的拆层目录登记在 UNITS 表里；脚本只读拆层输出，写出
public/characters/units/rigs/<key>.webp 与 public/characters/units/unit-rigs.json。
"""
import json
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SPACE = 256          # 单位坐标系（与单图 256×256 同尺度）
OUT_DIR = ROOT / 'public/characters/units/rigs'
MANIFEST = ROOT / 'public/characters/units/unit-rigs.json'
REPORT = ROOT / 'logs/art/unit-rigs-build.json'

# key: (拆层目录, 攻击动作类型, 显示高度[沿用 unitArt.js])
UNITS = {
    'ally_shield': ('public/generated/eae645c1-18d6-4a74-a999-50997745b8f2', 'swing', 36),
    'ally_archer': ('public/generated/95d14a3d-b337-43dd-bd40-100cf5274659', 'bow', 36),
    'ally_rider':  ('public/generated/a4af9fec-4500-43c2-b17c-ac016504b475', 'melee', 46),
    'ally_worker': ('public/generated/5b2621cb-bafb-4e31-9b28-2b2f766126b3', 'swing', 32),
    'ally_medic':  ('public/generated/df8554b6-44c4-4633-a67d-e0906a9cbda9', 'cast', 36),
    'ally_flyer':  ('public/generated/4455263e-5189-4d80-8b16-8d4aaea8d0ee', 'bow', 44),
    'ally_wader':  ('public/generated/30db5e39-6c1a-4e5b-aceb-cd259c6cef19', 'melee', 36),
    'foe_grunt':   ('public/generated/04660a88-b395-4720-a497-495d449da09e', 'swing', 40),
    'foe_archer':  ('public/generated/900bad49-a7bb-4e48-9201-b6a76454de3f', 'bow', 40),
    'foe_brute':   ('public/generated/26947b16-6da1-4742-9aed-2b9c1fdb9bb6', 'swing', 46),
    'foe_medic':   ('public/generated/0812a16f-715e-43c4-b609-28263fef34f9', 'cast', 40),
    'foe_flyer':   ('public/generated/78aeaff7-a251-4b8f-bc2d-2afe438b4709', 'bow', 44),
    # 新兵种·弩手（2026-12-21 追加）：只在设定文档与美术素材中登记，尚未接入运行逻辑。
    'ally_crossbow': ('public/generated/11ca1d9b-8437-4670-b5a6-4106201691f0', 'bow', 36),
    # 中立怪物族群首领（2026-12-21 追加）：只在设定文档与美术素材中登记，尚未接入运行逻辑。
    'neutral_fang_king':  ('public/generated/c83e6e8e-e4b5-4143-ae58-57efbd6321ee', 'melee', 68),
    'neutral_bog_mother': ('public/generated/2397f930-2e6f-4109-af56-7ba5607ca6a9', 'cast', 66),
    'neutral_rock_king':  ('public/generated/da9ac408-9da3-470d-ba1c-ac996928d7a4', 'swing', 72),
    'neutral_bone_knight': ('public/generated/fc469900-7902-40f2-a5a1-657ea4af15d8', 'melee', 70),
    'neutral_wind_roc':   ('public/generated/2f02e514-b528-48c4-a766-d111dfa1eb17', 'bow', 72),
    # 中立怪物族群其余 20 个单位（2026-12-21 补拆件）：同样只在设定文档与美术素材中登记，尚未接入运行逻辑。
    'neutral_fang_scout':   ('public/generated/0bf3460f-d09d-4f04-89d0-13f249d63938', 'melee', 36),
    'neutral_fang_slinger': ('public/generated/340878df-62ee-43da-9c1b-ff3ca93cb0f9', 'bow', 36),
    'neutral_fang_shaman':  ('public/generated/e96f7e24-0eda-4936-b856-49d858b0aef3', 'cast', 40),
    'neutral_fang_alpha':   ('public/generated/0d37566e-d9a5-423c-8e13-4a3d82fc5944', 'melee', 50),
    'neutral_bog_thrall':   ('public/generated/9d07a278-59f5-4fb3-9537-6f3b927292d8', 'swing', 34),
    'neutral_bog_spitter':  ('public/generated/d6905f05-3f57-42f9-bdb3-be0a55baf581', 'bow', 34),
    'neutral_bog_seer':     ('public/generated/c4b3c0af-e545-45bc-baec-fb167a39d00d', 'cast', 38),
    'neutral_bog_toad':     ('public/generated/7e52f338-3914-4554-b0e4-2343d642364d', 'bow', 48),
    'neutral_rock_lizard':  ('public/generated/82959138-6e33-422a-8d4e-09f0e10907c8', 'melee', 36),
    'neutral_rock_caster':  ('public/generated/ce5f4987-304f-4fbf-af1a-faa1ab0d78e6', 'bow', 36),
    'neutral_rock_priest':  ('public/generated/249195a3-5271-4de5-aceb-c0415ea7ef80', 'cast', 40),
    'neutral_rock_behemoth': ('public/generated/618ae3ce-caa8-47ac-889d-5c6bf7056676', 'swing', 52),
    'neutral_bone_grunt':   ('public/generated/9b88c04c-c4df-4608-8093-ae9c7cdbaa05', 'swing', 36),
    'neutral_bone_bowman':  ('public/generated/ac99fce9-2f5b-4b5b-b747-a404b4fe10fd', 'bow', 36),
    'neutral_bone_priest':  ('public/generated/69ef8b83-3bbc-4cc7-9c67-14592dc1b6d7', 'cast', 40),
    'neutral_bone_guard':   ('public/generated/be633356-a391-4bf7-ade2-ed5dbf9128d9', 'bow', 50),
    'neutral_wind_dart':    ('public/generated/4c2b7a90-c64c-48a4-994e-cf2e0b2ad629', 'melee', 34),
    'neutral_wind_thrower': ('public/generated/35b418fc-bbdb-4250-ba4a-923bee1a1965', 'bow', 34),
    'neutral_wind_priest':  ('public/generated/c896a311-d6ca-4213-af50-593590d6eb01', 'cast', 38),
    'neutral_wind_hawk':    ('public/generated/851374ea-0397-4cbf-ab30-711c7fd90659', 'bow', 48),
    # 英雄：单图 208—243×268，内容高 256，故显示高度按 HERO_ART 高度×256/268 换算，观感与单图一致。
    'hero_guard':  ('public/generated/c5ea14b1-9ee0-4c4e-9421-9aa331861f3a', 'swing', 65),
    'hero_ranger': ('public/generated/e1e32339-a05f-4499-ad2c-2ee1fd5ee7f0', 'bow', 63),
    'hero_mage':   ('public/generated/5a913e6f-baee-4088-8154-efefb10c1c72', 'cast', 63),
}

CLOTH = ('箭袋', '披风', '斗篷', '围巾', '披肩', '翅膀', '腰带', '裙', '衣摆', '尾巴', '尾羽', '鬃毛')
ACCESSORY = ('武器', '剑', '弓', '矛', '弩', '镐', '棒', '盾', '箱', '杖', '箭', '枪', '锤', '斧', '刀', '旗杖', '巨石', '酸液囊', '雷珠', '匕首', '石块', '舌', '雷羽')


def classify(name):
    """按图层名字判定部件归属；返回 (part_kind, bone_id)。"""
    n = (name or '').replace('头狼', '狼')  # 「巨齿头狼」里的「头」不是头部
    if '舌' in n:
        return 'accessory', None
    if any(k in n for k in ('前侧手臂', '前臂', '前手', '前侧臂', '前手臂')):
        return 'armFront', 'armFront'
    if any(k in n for k in ('后侧手臂', '后臂', '后手', '后侧臂', '后手臂')):
        return 'armBack', 'armBack'
    if any(k in n for k in ('前腿', '前脚', '前侧腿', '前蹄')):
        return 'legFront', 'legFront'
    if any(k in n for k in ('后腿', '后脚', '后侧腿', '后蹄')):
        return 'legBack', 'legBack'
    if ('大翼' in n) or ('翼' in n and ('前' in n or '后' in n)):
        # 巨鸟的两片大翼当手臂使：前侧大翼挂前臂、后侧大翼挂后臂
        return ('armBack', 'armBack') if '后' in n else ('armFront', 'armFront')
    if '手臂' in n or '臂' in n:
        if '后' in n:
            return 'armBack', 'armBack'
        if '前' in n:
            return 'armFront', 'armFront'
    if any(k in n for k in ('腿', '脚', '蹄', '足', '爪', '肢')):
        if '后' in n:
            return 'legBack', 'legBack'
        if '前' in n:
            return 'legFront', 'legFront'
    if '头' in n or '头盔' in n or '兜帽' in n or '脸' in n:
        return 'head', 'head'
    if any(k in n for k in CLOTH):
        return 'cloth', 'torso'
    if any(k in n for k in ('躯干', '身体', '上身', '胸', '马身', '马躯干', '鞍')):
        return 'torso', 'torso'
    if any(k in n for k in ACCESSORY):
        return 'accessory', None
    return 'other', 'torso'


def label_components(mask):
    """4 连通分量标记（纯 numpy/python，掩码不超过 256×256）。"""
    h = len(mask)
    w = len(mask[0]) if h else 0
    labels = [[0] * w for _ in range(h)]
    comps = []
    cur = 0
    for y in range(h):
        row = mask[y]
        for x in range(w):
            if not row[x] or labels[y][x]:
                continue
            cur += 1
            stack = [(y, x)]
            labels[y][x] = cur
            pts = []
            while stack:
                cy, cx = stack.pop()
                pts.append((cy, cx))
                for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny][nx] and not labels[ny][nx]:
                        labels[ny][nx] = cur
                        stack.append((ny, nx))
            comps.append((cur, pts))
    return labels, comps


def alpha_mask(im, thr=24):
    a = im.split()[3]
    px = a.load()
    w, h = im.size
    return [[1 if px[x, y] > thr else 0 for x in range(w)] for y in range(h)]


def bbox_of_mask(mask):
    ys = [y for y, row in enumerate(mask) if any(row)]
    if not ys:
        return None
    xs = [x for y in ys for x, v in enumerate(mask[y]) if v]
    return (min(xs), min(ys), max(xs) + 1, max(ys) + 1)


def attach_point(mask, box, ref_box, fallback):
    """部件与躯干/手臂重叠处的质心当作关节位置；没有重叠时退回 fallback。"""
    x0, y0, x1, y1 = box
    rx0, ry0, rx1, ry1 = ref_box
    sx = sy = cnt = 0
    for y in range(max(y0, ry0), min(y1, ry1)):
        row = mask[y - y0]
        for x in range(max(x0, rx0), min(x1, rx1)):
            if row[x - x0]:
                sx += x
                sy += y
                cnt += 1
    if cnt >= 8:
        return [round(sx / cnt), round(sy / cnt)]
    return fallback


def build_unit(key):
    job_dir, style, height = UNITS[key]
    if not job_dir:
        return None
    d = ROOT / job_dir
    man = json.loads((d / 'manifest.json').read_text(encoding='utf-8'))
    layers = []
    for a in man['artifacts']:
        if a.get('z_index', 0) == 0:
            continue
        src = Image.open(d / Path(a['path']).name).convert('RGBA')
        box = [v / 4.0 for v in a['bounding_box']['absolute']]
        w = max(1, int(round(box[2] - box[0])))
        h = max(1, int(round(box[3] - box[1])))
        img = src.resize((w, h), Image.LANCZOS)
        layers.append({'name': a.get('name') or '', 'desc': a.get('description') or '', 'z': a.get('z_index', 0),
                       'img': img, 'x': int(round(box[0])), 'y': int(round(box[1]))})

    # 每个图层按 alpha 裁紧，得到单位坐标系里的矩形
    parts = []
    for L in layers:
        canvas = Image.new('RGBA', (SPACE, SPACE), (0, 0, 0, 0))
        canvas.paste(L['img'], (L['x'], L['y']))
        mask = alpha_mask(canvas)
        bb = bbox_of_mask(mask)
        if not bb:
            continue
        x0, y0, x1, y1 = bb
        crop = canvas.crop(bb)
        kind, bone = classify(L['name'])
        parts.append({'name': L['name'], 'desc': L.get('desc', ''), 'z': L['z'], 'kind': kind, 'bone': bone,
                      'img': crop, 'rect': [x0, y0, x1 - x0, y1 - y0]})

    if not parts:
        raise RuntimeError('no parts for ' + key)

    # 整体内容框
    cx0 = min(p['rect'][0] for p in parts)
    cy0 = min(p['rect'][1] for p in parts)
    cx1 = max(p['rect'][0] + p['rect'][2] for p in parts)
    cy1 = max(p['rect'][1] + p['rect'][3] for p in parts)
    content_h = cy1 - cy0
    foot = [round((cx0 + cx1) / 2), cy1]

    def find(kind):
        cand = [p for p in parts if p['kind'] == kind]
        if not cand:
            return None
        return max(cand, key=lambda p: p['rect'][2] * p['rect'][3])

    torso = find('torso')
    if torso is None:
        # 没有躯干图层时用内容框中部兜底
        torso = {'rect': [cx0 + (cx1 - cx0) // 4, cy0 + content_h // 3, max(4, (cx1 - cx0) // 2), max(4, content_h // 3)]}
    tbox = [torso['rect'][0], torso['rect'][1], torso['rect'][0] + torso['rect'][2], torso['rect'][1] + torso['rect'][3]]

    bones = {}
    def put(bid, parent, pt):
        bones[bid] = {'id': bid, 'parent': parent, 'x': int(pt[0]), 'y': int(pt[1])}

    put('root', None, foot)
    hip = [round((tbox[0] + tbox[2]) / 2), tbox[3]]
    put('hip', 'root', hip)
    put('torso', 'hip', hip)

    head = find('head')
    if head:
        hm = alpha_mask(head['img'])
        pt = attach_point(hm, [head['rect'][0], head['rect'][1], head['rect'][0] + head['rect'][2], head['rect'][1] + head['rect'][3]], tbox,
                          [head['rect'][0] + head['rect'][2] // 2, head['rect'][1] + head['rect'][3]])
    else:
        pt = [hip[0], cy0 + int(content_h * 0.28)]
    put('head', 'torso', pt)

    hands = {}
    for kind, bid, dx in (('armFront', 'armFront', 0.22), ('armBack', 'armBack', -0.22)):
        arm = find(kind)
        if arm:
            am = alpha_mask(arm['img'])
            r = arm['rect']
            shoulder = attach_point(am, [r[0], r[1], r[0] + r[2], r[1] + r[3]], tbox, [r[0] + r[2] // 2, r[1]])
            hand = [r[0] + r[2] // 2, r[1] + r[3]]
        else:
            shoulder = [hip[0] + int((cx1 - cx0) * dx), cy0 + int(content_h * 0.42)]
            hand = [shoulder[0], cy0 + int(content_h * 0.6)]
        put(bid, 'torso', shoulder)
        hands[bid] = hand

    for kind, bid in (('legFront', 'legFront'), ('legBack', 'legBack')):
        leg = find(kind)
        if leg:
            lm = alpha_mask(leg['img'])
            r = leg['rect']
            joint = attach_point(lm, [r[0], r[1], r[0] + r[2], r[1] + r[3]], tbox, [r[0] + r[2] // 2, r[1]])
        else:
            joint = [hip[0], hip[1]]
        put(bid, 'root', joint)

    # 手臂遮罩（单位坐标系），用于判断道具到底握在哪只手上
    arm_points = {}
    for kind in ('armFront', 'armBack'):
        arm = find(kind)
        pts_set = set()
        if arm:
            am = alpha_mask(arm['img'])
            arx, ary = arm['rect'][0], arm['rect'][1]
            for yy, row in enumerate(am):
                for xx, vv in enumerate(row):
                    if vv:
                        pts_set.add((arx + xx, ary + yy))
        arm_points[kind] = pts_set

    # 拆层描述里会写明「前侧持弓手臂」「后侧持盾手臂」这类信息，能明确对上道具名词时优先采信。
    NOUNS = ('弓', '剑', '矛', '盾', '杖', '镐', '棒', '弩', '箱', '斧', '锤', '刀')
    arm_descs = {}
    for kind in ('armFront', 'armBack'):
        arm = next((p for p in parts if p['kind'] == kind), None)
        arm_descs[kind] = (arm.get('desc', '') if arm else '') or ''

    def desc_hint(acc_name):
        hits = [(acc_name.find(n), n) for n in NOUNS if acc_name.find(n) >= 0]
        if not hits:
            return None
        nouns = sorted(set(n for _, n in hits))
        if len(nouns) != 1:
            return None
        noun = nouns[0]
        found = [bid for bid, desc in arm_descs.items()
                 if ('持' + noun) in desc or ('握' + noun) in desc or ('拿' + noun) in desc]
        return found[0] if len(found) == 1 else None

    # 动作曲线里主手是 armFront：弓弩、近战兵器优先挂主手，避免武器挂在拉弦手上被大幅甩动。
    def style_hint(acc_name):
        nouns = [n for n in NOUNS if n in acc_name]
        if style == 'bow' and any(n in ('弓', '弩') for n in nouns):
            return 'armFront'
        if style in ('swing', 'melee') and any(n in ('剑', '矛', '镐', '棒', '斧', '锤', '刀') for n in nouns):
            return 'armFront'
        return None

    # 附件（武器/盾牌/工具）：按连通块拆开，握在哪只手上就挂到那只手臂
    extra = []
    for p in parts:
        if p['kind'] != 'accessory':
            continue
        mask = alpha_mask(p['img'])
        _, comps = label_components(mask)
        if not comps:
            continue
        biggest = max(len(c) for _, c in comps)
        rx, ry = p['rect'][0], p['rect'][1]
        for _, pts in comps:
            if len(pts) < max(12, biggest * 0.06):
                continue
            ys = [t[0] for t in pts]
            xs = [t[1] for t in pts]
            x0, y0, x1, y1 = min(xs), min(ys), max(xs) + 1, max(ys) + 1
            sub = p['img'].crop((x0, y0, x1, y1))
            comp_pts = set((rx + t[1], ry + t[0]) for t in pts)
            px, py = rx + (x0 + x1) / 2, ry + (y0 + y1) / 2
            hinted = (desc_hint(p['name']) or style_hint(p['name'])) if len(comps) == 1 else None
            if '盾' in p['name']:
                hinted = 'armBack'
            if hinted:
                bid = hinted
                best = (None, bid, hands[bid])
            else:
                best = None
                for bid in ('armFront', 'armBack'):
                    hand = hands[bid]
                    overlap = len(comp_pts & arm_points[bid])
                    dd = (hand[0] - px) ** 2 + (hand[1] - py) ** 2
                    score = (overlap, -dd)
                    if best is None or score > best[0]:
                        best = (score, bid, hand)
                bid = best[1]
            extra.append({'name': p['name'], 'z': p['z'] + 0.5, 'kind': 'accessory', 'bone': bid,
                          'img': sub, 'rect': [rx + x0, ry + y0, x1 - x0, y1 - y0],
                          'hand': [int(best[2][0]), int(best[2][1])]})
    parts = [p for p in parts if p['kind'] != 'accessory'] + extra

    # 武器/盾牌骨骼：挂到对应手臂上，枢轴取手的位置
    for bid in ('weapon', 'shield'):
        bones[bid] = None
    for p in extra:
        bid = 'weapon' if p['bone'] == 'armFront' else 'shield'
        bones[bid] = {'id': bid, 'parent': p['bone'], 'x': int(p['hand'][0]), 'y': int(p['hand'][1])}
    for bid, arm in (('weapon', 'armFront'), ('shield', 'armBack')):
        if not bones[bid]:
            h = hands[arm]
            bones[bid] = {'id': bid, 'parent': arm, 'x': int(h[0]), 'y': int(h[1])}

    # 打包图集（1:1，2px 间隙）
    order = sorted(parts, key=lambda p: -p['rect'][3])
    PAD = 2
    atlas_w = max(SPACE, max(p['rect'][2] for p in order))
    x = y = PAD
    shelf_h = 0
    boxes = {}
    for p in order:
        w, h = p['rect'][2], p['rect'][3]
        if x + w + PAD > atlas_w:
            x = PAD
            y += shelf_h + PAD
            shelf_h = 0
        boxes[id(p)] = (x, y)
        x += w + PAD
        shelf_h = max(shelf_h, h)
    atlas_h = y + shelf_h + PAD
    atlas = Image.new('RGBA', (atlas_w, atlas_h), (0, 0, 0, 0))
    for p in order:
        ax, ay = boxes[id(p)]
        atlas.paste(p['img'], (ax, ay))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_rel = 'public/characters/units/rigs/%s.webp' % key
    atlas.save(ROOT / out_rel, 'WEBP', quality=92, method=6)

    draw_order = sorted(parts, key=lambda p: (p['z'], p['rect'][1]))
    part_list = []
    for p in draw_order:
        ax, ay = boxes[id(p)]
        pid = p['kind']
        if p['kind'] == 'accessory':
            pid = 'weapon' if p['bone'] == 'armFront' else 'shield'
        part_list.append({'id': pid, 'bone': p['bone'], 'box': [ax, ay, p['rect'][2], p['rect'][3]],
                          'at': [p['rect'][0], p['rect'][1]]})

    bone_list = [bones[b] for b in ('root', 'hip', 'torso', 'head', 'armFront', 'armBack', 'legFront', 'legBack', 'weapon', 'shield')]
    defn = {
        'atlas': out_rel,
        'size': [SPACE, SPACE],
        'foot': foot,
        'height': height,
        'contentHeight': content_h,
        'attackStyle': style,
        'bones': bone_list,
        'parts': part_list,
    }
    return {'key': key, 'def': defn, 'layers': [{'name': p['name'], 'kind': p['kind'], 'bone': p['bone'], 'rect': p['rect']} for p in parts],
            'atlas': [atlas_w, atlas_h]}


def main():
    keys = sys.argv[1:] or [k for k, v in UNITS.items() if v[0]]
    existing = {}
    if MANIFEST.exists():
        try:
            existing = json.loads(MANIFEST.read_text(encoding='utf-8')).get('units', {})
        except Exception:
            existing = {}
    report = {}
    if REPORT.exists():
        try:
            report = json.loads(REPORT.read_text(encoding='utf-8'))
        except Exception:
            report = {}
    for key in keys:
        out = build_unit(key)
        if not out:
            continue
        existing[key] = out['def']
        report[key] = {'layers': out['layers'], 'atlas': out['atlas'], 'foot': out['def']['foot'],
                       'contentHeight': out['def']['contentHeight'], 'bones': out['def']['bones']}
        print('built', key, 'parts', len(out['def']['parts']), 'atlas', out['atlas'])
    MANIFEST.write_text(json.dumps({'version': 1, 'units': existing}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('units in manifest:', sorted(existing))


if __name__ == '__main__':
    main()
