"""由已有静态分件整理图集；不生成新造型，不修改源图。"""
import hashlib
import json
import math
import re
from pathlib import Path
from PIL import Image

SOURCE = Path('public/generated/6db40ec7-5c3d-4797-9341-a07050253633/manifest.json')
RIG = Path('src/characters/ironGuardSouthRig.js')
OUT = Path('public/characters/iron-guard/south')
REPORT = Path('docs/diagnostics/iron-guard-south-atlas.json')
PAD = 8
EXPECTED_SOURCE = '29db2e9a5e1570984bf09a141d9336b82a4e0fc59d705a6cc8dd7b03cb1c2434'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def rect(x, y, w, h):
    return {'x': x, 'y': y, 'width': w, 'height': h}


def intersects(a, b):
    return a[0] < b[0]+b[2] and b[0] < a[0]+a[2] and a[1] < b[1]+b[3] and b[1] < a[1]+a[3]


def pack(entries, width, height, area_first=False):
    free = [(0, 0, width, height)]
    placed = {}
    ordered = sorted(entries, key=lambda e: (-(e['image'].width*e['image'].height) if area_first else -max(e['image'].size), -e['image'].height, str(e['id'])))
    for entry in ordered:
        w, h = entry['image'].size
        choices = [(min(f[2]-w, f[3]-h), max(f[2]-w, f[3]-h), f[1], f[0], f) for f in free if w <= f[2] and h <= f[3]]
        if not choices:
            return None
        chosen = min(choices)[-1]
        used = (chosen[0], chosen[1], w, h)
        placed[entry['id']] = used
        split = []
        for f in free:
            if not intersects(f, used):
                split.append(f)
                continue
            x, y, fw, fh = f
            ux, uy, uw, uh = used
            if ux > x: split.append((x, y, ux-x, fh))
            if ux+uw < x+fw: split.append((ux+uw, y, x+fw-ux-uw, fh))
            if uy > y: split.append((x, y, fw, uy-y))
            if uy+uh < y+fh: split.append((x, uy+uh, fw, y+fh-uy-uh))
        unique = sorted(set(split))
        free = [a for a in unique if not any(a != b and a[0] >= b[0] and a[1] >= b[1] and a[0]+a[2] <= b[0]+b[2] and a[1]+a[3] <= b[1]+b[3] for b in unique)]
    values = list(placed.values())
    assert not any(intersects(a, b) for i, a in enumerate(values) for b in values[i+1:])
    return placed


raw_manifest = SOURCE.read_bytes()
assert digest(raw_manifest) == EXPECTED_SOURCE, '源清单已变化，需重新核对'
source = json.loads(raw_manifest)
assert source['canvas'] == {'width': 1536, 'height': 1536}
rig_text = RIG.read_text()
bones = []
for identity, parent, x, y in re.findall(r"\{ id: '([^']+)', parent: (null|'[^']+'), x: ([-\d.]+), y: ([-\d.]+) \}", rig_text):
    bones.append({'id': identity, 'parent': None if parent == 'null' else parent.strip("'"), 'x': float(x), 'y': float(y)})
draw_order = [{'layer': int(layer), 'bone': bone} for layer, bone in re.findall(r"\{ layer: (\d+), bone: '([^']+)' \}", rig_text)]
assert len(bones) == 15 and len(draw_order) == 14, '骨架解析不完整'
known = set()
for bone in bones:
    assert bone['id'] not in known and (bone['parent'] is None or bone['parent'] in known)
    known.add(bone['id'])
assert all(sprite['bone'] in known for sprite in draw_order)

parts = []
entries = []
original_hashes = {}
for item in source['artifacts']:
    identity = item['z_index']
    if identity == 0:
        continue
    path = Path(item['path'])
    data = path.read_bytes()
    original_hashes[str(path)] = digest(data)
    with Image.open(path) as image:
        image = image.convert('RGBA')
        assert image.size == (item['width'], item['height'])
        alpha = image.getchannel('A')
        assert alpha.getextrema()[0] == 0 and alpha.getextrema()[1] > 0
        x0, y0, x1, y1 = item['bounding_box']['absolute']
        assert 0 <= x0 < x1 <= 1536 and 0 <= y0 < y1 <= 1536
        assert abs(((x1-x0)/(y1-y0))/(image.width/image.height)-1) <= .015
        w, h = math.ceil((x1-x0)/3), math.ceil((y1-y0)/3)
        raw_preview = image.resize((w, h), Image.Resampling.LANCZOS)
        prepared = raw_preview.copy()
        original_removed = preview_removed = 0
        if identity == 13:
            assert image.size == (1303, 871)
            original_removed = sum(value > 0 for value in alpha.crop((1100, 0, image.width, image.height)).tobytes())
            edge = math.floor(w * 1100 / 1303)
            preview_removed = sum(value > 0 for value in prepared.getchannel('A').crop((edge, 0, w, h)).tobytes())
            prepared.paste((0, 0, 0, 0), (edge, 0, w, h))
            comparison = Image.new('RGBA', (w+2*PAD, h+2*PAD))
            comparison.paste(raw_preview, (PAD, PAD))
            entries.append({'id': 'original-sword', 'image': comparison})
        tile = Image.new('RGBA', (w+2*PAD, h+2*PAD))
        tile.paste(prepared, (PAD, PAD))
        tile_alpha = tile.getchannel('A')
        for region in [(0, 0, tile.width, PAD), (0, tile.height-PAD, tile.width, tile.height), (0, 0, PAD, tile.height), (tile.width-PAD, 0, tile.width, tile.height)]:
            assert tile_alpha.crop(region).getextrema() == (0, 0), '透明边不完整'
        entries.append({'id': identity, 'image': tile})
        parts.append({'id': identity, 'name': item['name'], 'semantic_status': 'needs_review' if identity in (4, 5) else 'candidate',
                      'source': {'path': str(path), 'sha256': digest(data), 'width': image.width, 'height': image.height},
                      'bind_frame': rect(x0, y0, x1-x0, y1-y0), 'content_width': w, 'content_height': h, 'padding': PAD,
                      'cleaning': {'source_pixels_removed': original_removed, 'preview_pixels_removed': preview_removed}})
assert len(parts) == 14
layout = None
for width, height in [(512, 512), (512, 1024), (1024, 1024)]:
    for area_first in (False, True):
        layout = pack(entries, width, height, area_first)
        if layout:
            break
    if layout:
        break
assert layout and len(layout) == 15
atlas = Image.new('RGBA', (width, height))
for entry in entries:
    x, y, w, h = layout[entry['id']]
    atlas.paste(entry['image'], (x, y))
    assert atlas.crop((x, y, x+w, y+h)).tobytes() == entry['image'].tobytes()
for part in parts:
    part['region'] = rect(*layout[part['id']])
    if part['id'] == 13:
        part['original_region'] = rect(*layout['original-sword'])
OUT.mkdir(parents=True, exist_ok=True)
REPORT.parent.mkdir(parents=True, exist_ok=True)
atlas_path = OUT / 'parts-atlas.png'
atlas.save(atlas_path, format='PNG', optimize=True)
atlas_sha = digest(atlas_path.read_bytes())
manifest = {'format': 'iron-crown-cutout-atlas', 'version': 1, 'status': 'south_prototype_creator_accepted', 'direction': 'south',
            'formal_character_ready': False, 'coordinate_status': 'experimental_endpoint_reconstruction',
            'source_manifest_sha256': EXPECTED_SOURCE,
            'atlas': {'path': str(atlas_path), 'width': width, 'height': height, 'sha256': atlas_sha, 'decoded_bytes': width*height*4},
            'binding': {'canvas_size': 1536, 'texture_padding': PAD, 'bones': bones, 'draw_order': draw_order},
            'parts': sorted(parts, key=lambda p: p['id'])}
(OUT/'parts-atlas.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n')
# 发布前再次核对输入未被脚本改变，原始14图和清单完整保留。
assert digest(SOURCE.read_bytes()) == EXPECTED_SOURCE
assert all(digest(Path(path).read_bytes()) == expected for path, expected in original_hashes.items())
report = {'status': 'prepared_not_formal_character', 'part_count': 14, 'tile_count': 15, 'original_sword_comparison': True,
          'atlas_size': [width, height], 'atlas_bytes': atlas_path.stat().st_size, 'decoded_bytes': width*height*4,
          'transparent_margin_pixels': PAD, 'validated_part_borders': 14, 'overlaps': 0,
          'source_files_unchanged': True, 'source_hashes': original_hashes, 'atlas_sha256': atlas_sha,
          'sword_cleaning': next(part['cleaning'] for part in parts if part['id'] == 13),
          'limitations': ['仅南向小样', '图04/05语义和隐藏面仍待核', '不代表正式四朝向或实战验收']}
REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')
print(json.dumps({key: value for key, value in report.items() if key != 'source_hashes'}, ensure_ascii=False))
