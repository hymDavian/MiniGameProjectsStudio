"""只读核对北向装配轴心、静止接缝与可见缺口；不改图片、不生成素材。"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RIG = Path('src/characters/ironGuardNorthRig.js')
ATLAS = Path('public/characters/iron-guard/north/parts-atlas.json')
REPORT = Path('docs/diagnostics/iron-guard-north-alignment.json')

# 上一轮轴心，仅用于记录本轮移动量；不参与运行。
PREVIOUS = {
    'collar': (685, 725), 'cape': (720, 600), 'head': (738, 610),
    'rightUpper': (820, 675), 'rightLower': (917, 856), 'sword': (997, 1044),
    'leftUpper': (542, 621), 'leftLower': (495, 730), 'shield': (452, 834),
    'rightArmorGroup': (865, 1000), 'leftThigh': (585, 1135),
    'rightShin': (843, 1220), 'leftShin': (585, 1210),
}
PAIRS = ['head/collar', 'torso/collar', 'rightUpper/rightLower', 'leftUpper/leftLower',
         'rightLower/sword', 'leftLower/shield', 'leftThigh/leftShin',
         'rightArmorGroup/rightShin', 'cape/head']
PROBES = {
    'right_thigh_outer': (895, 1125, 957, 1207),
    'left_ankle_and_foot': (515, 1364, 651, 1489),
    'back_center': (660, 700, 800, 900),
}


def records(text, name):
    match = re.search(r'\b' + re.escape(name) + r':\s*\[(.*?)^\s*\],', text, re.S | re.M)
    if match is None:
        raise SystemExit('无法解析绑定数组: ' + name)
    body = re.sub(r'//[^\n]*', '', match.group(1))
    return re.findall(r'\{[^{}]*\}', body)


def parse_rig():
    text = RIG.read_text(encoding='utf-8')
    match = re.search(r'export const IRON_GUARD_NORTH_RIG\s*=\s*\{(.*?)^\};', text, re.S | re.M)
    if match is None:
        raise SystemExit('找不到北向绑定定义')
    body = match.group(1)
    bones = {}
    for entry in records(body, 'bones'):
        found = re.fullmatch(r"\{\s*id:\s*'([^']+)',\s*parent:\s*(null|'[^']+'),\s*x:\s*(-?\d+),\s*y:\s*(-?\d+)\s*\}", entry)
        if found is None:
            raise SystemExit('bone 解析失败: ' + entry)
        identity, parent, x, y = found.groups()
        bones[identity] = {'parent': None if parent == 'null' else parent[1:-1], 'x': int(x), 'y': int(y)}
    sprites = []
    for entry in records(body, 'sprites'):
        found = re.fullmatch(r"\{\s*layer:\s*(\d+),\s*bone:\s*'([^']+)'\s*\}", entry)
        if found is None:
            raise SystemExit('sprite 解析失败: ' + entry)
        sprites.append({'layer': int(found.group(1)), 'bone': found.group(2)})
    groups = []
    for entry in records(body, 'groups'):
        found = re.fullmatch(r"\{\s*id:\s*'([^']+)',\s*layers:\s*(\[[\d,\s]+\]),\s*bone:\s*'([^']+)',\s*reason:\s*'([^']+)'\s*\}", entry)
        if found is None:
            raise SystemExit('group 解析失败: ' + entry)
        groups.append({'id': found.group(1), 'layers': json.loads(found.group(2)), 'bone': found.group(3)})
    return bones, sprites, groups


def union(rects):
    if not rects:
        return None
    return (min(r[0] for r in rects), min(r[1] for r in rects),
            max(r[2] for r in rects), max(r[3] for r in rects))


def main():
    bones, sprites, groups = parse_rig()
    manifest = json.loads(ATLAS.read_text(encoding='utf-8'))
    frames = {}
    names = {}
    for part in manifest['parts']:
        frame = part['bind_frame']
        frames[part['id']] = (frame['x'], frame['y'], frame['x'] + frame['width'], frame['y'] + frame['height'])
        names[part['id']] = part['name']
    per_bone = {}
    for sprite in sprites:
        per_bone.setdefault(sprite['bone'], []).append(frames[sprite['layer']])
    bone_box = {bone: union(rects) for bone, rects in per_bone.items()}

    pivots = []
    for identity, bone in bones.items():
        box = bone_box.get(identity)
        item = {'bone': identity, 'parent': bone['parent'], 'x': bone['x'], 'y': bone['y'],
                'bound_layers': sorted(s['layer'] for s in sprites if s['bone'] == identity)}
        if identity in PREVIOUS:
            item['previous'] = list(PREVIOUS[identity])
            item['delta'] = [bone['x'] - PREVIOUS[identity][0], bone['y'] - PREVIOUS[identity][1]]
        if box:
            item['coverage'] = 'inside' if box[0] <= bone['x'] <= box[2] and box[1] <= bone['y'] <= box[3] else 'outside'
            item['distance_to_box_edge'] = min(bone['x'] - box[0], box[2] - bone['x'],
                                              bone['y'] - box[1], box[3] - bone['y'])
        else:
            item['coverage'] = 'no_sprite'
        pivots.append(item)

    seams = []
    for pair in PAIRS:
        left, right = pair.split('/')
        a, b = bone_box.get(left), bone_box.get(right)
        if not a or not b:
            continue
        overlap_x = min(a[2], b[2]) - max(a[0], b[0])
        overlap_y = min(a[3], b[3]) - max(a[1], b[1])
        seams.append({'pair': pair, 'x_overlap': overlap_x, 'y_overlap': overlap_y,
                      'joined_at_rest': overlap_x > 0 and overlap_y > 0,
                      'gap_px': max(0, -overlap_y)})

    all_rects = list(frames.values())
    probes = []
    for name, probe in PROBES.items():
        covered = [layer for layer, rect in frames.items()
                   if rect[0] < probe[2] and probe[0] < rect[2] and rect[1] < probe[3] and probe[1] < rect[3]]
        probes.append({'probe': name, 'rect': list(probe), 'covering_layers': sorted(covered),
                       'covered_by_bounding_box': bool(covered)})

    bounds = union(all_rects)
    feet = {
        'right_shin_layer_09_bottom': frames[9][3],
        'left_greave_layer_10_bottom': frames[10][3],
        'root_ground_y': bones['root']['y'],
        'right_foot_on_ground': frames[9][3] == bones['root']['y'],
        'left_foot_present': False,
        'notes': '10号仅为护胫，无靴与足底；左脚素材缺失，本轮不做镜像或补画。',
    }
    group = groups[0]
    report = {
        'status': 'north_pivot_calibration',
        'formal_character_ready': False,
        'canvas_size': manifest['binding']['canvas_size'],
        'bone_count': len(bones), 'sprite_count': len(sprites),
        'rest_bounds': {'min_x': bounds[0], 'min_y': bounds[1], 'max_x': bounds[2], 'max_y': bounds[3],
                        'width': bounds[2] - bounds[0], 'height': bounds[3] - bounds[1]},
        'pivots': pivots,
        'rest_seams': seams,
        'coverage_probes': probes,
        'feet': feet,
        'group_overlap_03_07': {'group': group['id'], 'bone': group['bone'],
                                'contained': frames[3][0] >= frames[7][0] and frames[3][1] >= frames[7][1]
                                              and frames[3][2] <= frames[7][2] and frames[3][3] <= frames[7][3],
                                'note': '03完全落在07框内，同骨同向，不据此删除原图或改判语义。'},
        'part_names': [{'layer': layer, 'name': names[layer]} for layer in sorted(frames)],
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('bounds', report['rest_bounds'])
    for item in seams:
        print('seam', item['pair'], 'gap', item['gap_px'], 'joined', item['joined_at_rest'])
    for item in probes:
        print('probe', item['probe'], item['covering_layers'])
    print('feet', feet['right_foot_on_ground'])


if __name__ == '__main__':
    main()
