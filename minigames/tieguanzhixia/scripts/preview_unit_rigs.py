"""把 unit-rigs.json 的分件按渲染器同样的骨骼数学摆出若干姿态，用于核对装配与动作幅度。

用法：python scripts/preview_unit_rigs.py key [key ...]
输出：docs/unit-rig-preview/<key>.png（待机 / 行走两相 / 攻击三相）
"""
import json
import math
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / 'public/characters/units/unit-rigs.json'
OUT_DIR = ROOT / 'docs/unit-rig-preview'


def mul(a, b):
    return [a[0]*b[0] + a[2]*b[1], a[1]*b[0] + a[3]*b[1],
            a[0]*b[2] + a[2]*b[3], a[1]*b[2] + a[3]*b[3],
            a[0]*b[4] + a[2]*b[5] + a[4], a[1]*b[4] + a[3]*b[5] + a[5]]


def smooth(t):
    x = max(0.0, min(1.0, t)); return x * x * (3 - 2 * x)


def ease_out(t):
    x = max(0.0, min(1.0, t)); return 1 - (1 - x) * (1 - x)


def pose_for(defn, state):
    H = defn['size'][1] if defn.get('size') else 256
    pose = {}
    t = state.get('elapsed', 0.0)
    action = state.get('action', 'idle')
    armF = armB = torso = head = hipY = lunge = legF = legB = 0.0
    if action == 'attack':
        p = max(0.0, min(1.0, state.get('progress', 0.0)))
        style = defn.get('attackStyle', 'melee')
        if p < 0.28:
            swing = -smooth(p / 0.28) * 0.95
        elif p < 0.55:
            swing = -0.95 + ease_out((p - 0.28) / 0.27) * 2.05
        else:
            swing = 1.1 * (1 - smooth((p - 0.55) / 0.45))
        if p < 0.28:
            lean = -0.07 * smooth(p / 0.28)
        elif p < 0.55:
            lean = -0.07 + 0.24 * ease_out((p - 0.28) / 0.27)
        else:
            lean = 0.17 * (1 - smooth((p - 0.55) / 0.45))
        torso = lean; head = -lean * 0.55
        if p < 0.28:
            lunge = -H * 0.012 * smooth(p / 0.28)
        elif p < 0.55:
            lunge = -H * 0.012 + H * 0.075 * ease_out((p - 0.28) / 0.27)
        else:
            lunge = H * 0.063 * (1 - smooth((p - 0.55) / 0.45))
        if style == 'bow':
            armF = -0.42 + swing * 0.22; armB = 0.35 - swing * 0.95
        elif style == 'cast':
            armF = -0.35 + swing * 0.55; armB = -0.5 + swing * 0.85
        elif style == 'swing':
            armF = swing; armB = -swing * 0.35
        else:
            armF = swing * 0.62; armB = -swing * 0.22
        hipY = -H * 0.006 * (smooth(p / 0.28) if p < 0.55 else 1 - smooth((p - 0.55) / 0.45))
    elif action == 'walk':
        period = state.get('walkPeriod', 0.52)
        ph = (t / period) * math.pi * 2
        swing = math.sin(ph) * 0.52
        legF = swing; legB = -swing; armF = -swing * 0.72; armB = swing * 0.72
        torso = 0.06; head = -0.04
        hipY = -abs(math.cos(ph)) * H * 0.014
    else:
        ph = (t / 2.4) * math.pi * 2
        hipY = math.sin(ph) * H * 0.008
        torso = math.sin(ph) * 0.02
        head = math.sin(ph + 0.6) * 0.035
        armF = math.sin(ph + 0.4) * 0.05
        armB = -armF * 0.6
    pose['root'] = (0, lunge, 0)
    pose['hip'] = (torso * 0.35, 0, hipY)
    pose['torso'] = (torso, 0, 0)
    pose['head'] = (head, 0, 0)
    pose['armFront'] = (armF, 0, 0)
    pose['armBack'] = (armB, 0, 0)
    pose['legFront'] = (legF, 0, 0)
    pose['legBack'] = (legB, 0, 0)
    pose['weapon'] = (0, 0, 0)
    pose['shield'] = (0, 0, 0)
    return pose


def render(defn, atlas, state, box, zoom):
    """把单位画进 box=(w,h) 的画布，zoom 为显示放大倍数。"""
    W, H = box
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    foot = defn.get('foot', [128, 256])
    content_h = max(1, defn.get('contentHeight', 256))
    scale = (defn.get('height', 36) * zoom) / content_h
    pose = pose_for(defn, state)
    bones = {b['id']: b for b in defn['bones']}
    mats = {}
    for b in defn['bones']:
        parent = bones.get(b.get('parent')) if b.get('parent') else None
        pm = mats.get(parent['id']) if parent else None
        ang, dx, dy = pose.get(b['id'], (0, 0, 0))
        c, s = math.cos(ang), math.sin(ang)
        tx = (b['x'] - parent['x'] if parent else b['x']) + dx
        ty = (b['y'] - parent['y'] if parent else b['y']) + dy
        local = [c, s, -s, c, tx, ty]
        mats[b['id']] = mul(pm, local) if pm else local
    dirn = state.get('dir', 1)
    ground = H - 8
    G = [scale * dirn, 0, 0, scale, W / 2 - foot[0] * scale * dirn, ground - foot[1] * scale]
    for part in defn['parts']:
        bone = bones.get(part['bone'])
        m = mats.get(part['bone'])
        if not bone or not m:
            continue
        bx, by, bw, bh = part['box']
        at = part['at']
        sub = atlas.crop((bx, by, bx + bw, by + bh))
        # part 像素 (u,v) -> 骨局部坐标 (at - bone + (u,v)) -> 画布
        B = m
        M = mul(G, mul(B, [1, 0, 0, 1, at[0] - bone['x'], at[1] - bone['y']]))
        det = M[0] * M[3] - M[2] * M[1]
        if abs(det) < 1e-9:
            continue
        inv = [M[3] / det, -M[2] / det, (M[2] * M[5] - M[3] * M[4]) / det,
               -M[1] / det, M[0] / det, (M[1] * M[4] - M[0] * M[5]) / det]
        layer = sub.transform((W, H), Image.AFFINE, inv, resample=Image.BICUBIC)
        canvas.alpha_composite(layer)
    return canvas


def build(key, zoom=4):
    data = json.loads(MANIFEST.read_text(encoding='utf-8'))
    defn = data['units'][key]
    atlas = Image.open(ROOT / defn['atlas']).convert('RGBA')
    poses = [
        ('idle', {'action': 'idle', 'elapsed': 0.6}),
        ('walk0', {'action': 'walk', 'elapsed': 0.13}),
        ('walk1', {'action': 'walk', 'elapsed': 0.39}),
        ('atk20', {'action': 'attack', 'progress': 0.2}),
        ('atk45', {'action': 'attack', 'progress': 0.45}),
        ('atk70', {'action': 'attack', 'progress': 0.7}),
    ]
    cell = (int(defn['height'] * zoom * 1.6), int(defn['height'] * zoom * 1.35))
    sheet = Image.new('RGB', (cell[0] * 3, cell[1] * 2), (206, 214, 200))
    for i, (name, st) in enumerate(poses):
        img = render(defn, atlas, st, cell, zoom)
        flat = Image.new('RGBA', cell, (206, 214, 200, 255))
        flat.alpha_composite(img)
        sheet.paste(flat.convert('RGB'), ((i % 3) * cell[0], (i // 3) * cell[1]))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / (key + '.png')
    sheet.save(out)
    return out


if __name__ == '__main__':
    for key in sys.argv[1:]:
        print('preview', build(key))
