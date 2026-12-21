"""确定性整理北向02—15候选；不清理、旋转、镜像、补面或接入运行代码。"""
import hashlib
import io
import json
import math
import re
from pathlib import Path

from PIL import Image, __version__ as PILLOW_VERSION

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path('public/generated/a4d8914a-0358-41c8-ad06-1e6f13fe917c/manifest.json')
RIG = Path('src/characters/ironGuardNorthRig.js')
ATLAS = Path('public/characters/iron-guard/north/parts-atlas.png')
METADATA = ATLAS.with_suffix('.json')
REPORT = Path('docs/diagnostics/iron-guard-north-atlas.json')
EXPECTED_MANIFEST = '861c2914bccdffd5dc12e160f7d1ece41248a40f929c66262c4c3f0197e079b6'
EXPECTED_RIG = 'ded57fe0856a3cac3da50eb9cc27e5a6cc076f011a01e3fa4902edf5a8b42586'
IDS = tuple(range(2, 16))
PAD = 8
CANVAS = 1536
SCALE_DIVISOR = 3
STATUS = 'north_grouped_trial'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read(path):
    return (ROOT / path).read_bytes()


def rect(x, y, width, height):
    return {'x': x, 'y': y, 'width': width, 'height': height}


def box(region):
    x, y, width, height = (region[key] for key in ('x', 'y', 'width', 'height'))
    return x, y, x + width, y + height


def intersects(a, b):
    ax, ay, ar, ab = box(a)
    bx, by, br, bb = box(b)
    return ax < br and bx < ar and ay < bb and by < ab


def rgba(data):
    with Image.open(io.BytesIO(data)) as source:
        require('A' in source.getbands(), '源图必须包含alpha通道')
        return source.convert('RGBA')


def records(rig, name):
    match = re.search(r'\b' + re.escape(name) + r':\s*\[(.*?)^\s*\],', rig, re.S | re.M)
    require(match is not None, '无法解析绑定数组: ' + name)
    body = match.group(1)
    # 允许绑定表内写行注释，解析前剔除。
    body = re.sub(r'//[^\n]*', '', body)
    entries = re.findall(r'\{[^{}]*\}', body)
    remainder = re.sub(r'\{[^{}]*\}', '', body)
    require(not remainder.replace(',', '').strip(), '绑定数组存在未解析内容: ' + name)
    return entries


def parse_binding(data):
    text = data.decode('utf-8')
    match = re.search(r'export const IRON_GUARD_NORTH_RIG\s*=\s*\{(.*?)^\};', text, re.S | re.M)
    require(match is not None, '找不到北向绑定定义')
    rig = match.group(1)
    for field, value in (('status', "'experimental'"), ('direction', "'north'"),
                         ('canvasSize', str(CANVAS)), ('texturePadding', str(PAD))):
        require(re.search(r'\b' + field + r':\s*' + re.escape(value) + r'\s*,', rig),
                '绑定元数据不符合预期: ' + field)
    bones = []
    for entry in records(rig, 'bones'):
        match = re.fullmatch(r"\{\s*id:\s*'([^']+)',\s*parent:\s*(null|'[^']+'),\s*x:\s*(-?\d+),\s*y:\s*(-?\d+)\s*\}", entry)
        require(match is not None, '无法完整解析bone')
        identity, parent, x, y = match.groups()
        bones.append({'id': identity, 'parent': None if parent == 'null' else parent[1:-1],
                      'x': int(x), 'y': int(y)})
    draw_order = []
    for entry in records(rig, 'sprites'):
        match = re.fullmatch(r"\{\s*layer:\s*(\d+),\s*bone:\s*'([^']+)'\s*\}", entry)
        require(match is not None, '无法完整解析sprite')
        draw_order.append({'layer': int(match[1]), 'bone': match[2]})
    groups = []
    for entry in records(rig, 'groups'):
        match = re.fullmatch(r"\{\s*id:\s*'([^']+)',\s*layers:\s*(\[[\d,\s]+\]),\s*bone:\s*'([^']+)',\s*reason:\s*'([^']+)'\s*\}", entry)
        require(match is not None, '无法完整解析group')
        groups.append({'id': match[1], 'layers': json.loads(match[2]), 'bone': match[3], 'reason': match[4]})
    require(len(bones) == 17 and len(draw_order) == 14 and len(groups) == 1,
            '绑定必须完整包含17 bones / 14 sprites / 1 group')
    known = set()
    for bone in bones:
        require(bone['id'] not in known and (bone['parent'] is None or bone['parent'] in known),
                '骨骼顺序、唯一性或父级无效')
        known.add(bone['id'])
    require(bones[0]['id'] == 'root' and sum(b['parent'] is None for b in bones) == 1, '根骨骼无效')
    require(sorted(sprite['layer'] for sprite in draw_order) == list(IDS), '绘制层必须恰为02—15')
    require(all(sprite['bone'] in known for sprite in draw_order), 'sprite引用未知骨骼')
    group = groups[0]
    require(group['id'] == 'overlap-03-07' and group['layers'] == [3, 7]
            and group['bone'] == 'rightArmorGroup' and group['bone'] in known, '03/07分组发生变化')
    require(all(sprite['bone'] == group['bone'] for sprite in draw_order if sprite['layer'] in (3, 7)),
            '03/07不得独立绑定腰胯或大腿')
    return {'canvas_size': CANVAS, 'texture_padding': PAD, 'bones': bones,
            'draw_order': draw_order, 'groups': groups}


def check_padding(tile):
    alpha = tile.getchannel('A')
    width, height = tile.size
    strips = ((0, 0, width, PAD), (0, height - PAD, width, height),
              (0, 0, PAD, height), (width - PAD, 0, width, height))
    return all(alpha.crop(strip).getextrema() == (0, 0) for strip in strips)


def shelf_pack(parts, width, height):
    layout = {}
    x = y = shelf_height = 0
    ordered = sorted(parts, key=lambda part: (-(part['content_height'] + 2 * PAD),
                                              -(part['content_width'] + 2 * PAD), part['id']))
    for part in ordered:
        w, h = part['content_width'] + 2 * PAD, part['content_height'] + 2 * PAD
        if w > width or h > height:
            return None
        if x + w > width:
            x = 0
            y += shelf_height
            shelf_height = 0
        if y + h > height:
            return None
        layout[part['id']] = rect(x, y, w, h)
        x += w
        shelf_height = max(shelf_height, h)
    return layout


def validate_atlas(atlas, parts, hashes):
    require(atlas.mode == 'RGBA', '图集必须为RGBA')
    checks = []
    overlaps = [(a['id'], b['id']) for index, a in enumerate(parts) for b in parts[index + 1:]
                if intersects(a['region'], b['region'])]
    require(not overlaps, '图集区域相互重叠')
    unused_alpha = atlas.getchannel('A').copy()
    for part in parts:
        identity = part['id']
        region = part['region']
        x, y, right, bottom = box(region)
        require(0 <= x < right <= atlas.width and 0 <= y < bottom <= atlas.height,
                '区域越界: %02d' % identity)
        w, h = part['content_width'], part['content_height']
        require(region['width'] == w + 2 * PAD and region['height'] == h + 2 * PAD,
                '区域尺寸与补边不一致')
        source_bytes = read(part['source']['path'])
        require(digest(source_bytes) == hashes[part['source']['path']], '验证时源图已变化')
        source = rgba(source_bytes)
        require(source.size == (part['source']['width'], part['source']['height']), '验证时源尺寸已变化')
        expected = source.resize((w, h), Image.Resampling.LANCZOS)
        tile = atlas.crop((x, y, right, bottom))
        actual = tile.crop((PAD, PAD, PAD + w, PAD + h))
        require(actual.tobytes() == expected.tobytes(), '逐像素比对失败: %02d' % identity)
        require(check_padding(tile), '8px边带alpha非零: %02d' % identity)
        unused_alpha.paste(0, (x, y, right, bottom))
        checks.append({'id': identity, 'pixel_equal_to_source_lanczos': True,
                       'expected_rgba_sha256': digest(expected.tobytes()),
                       'actual_rgba_sha256': digest(actual.tobytes()),
                       'padding_8px_alpha_strictly_zero': True, 'in_bounds': True,
                       'region_non_overlapping': True})
    require(unused_alpha.getextrema() == (0, 0), '空白区域存在非零alpha')
    return {'validated_pixels': len(checks), 'validated_part_borders': len(checks),
            'validated_in_bounds': len(checks), 'overlaps': len(overlaps),
            'region_pairs_checked': len(parts) * (len(parts) - 1) // 2,
            'unused_alpha_strictly_zero': True, 'parts': checks}


def unchanged(hashes):
    require(digest(read(SOURCE)) == EXPECTED_MANIFEST, '源清单SHA已变化')
    require(digest(read(RIG)) == EXPECTED_RIG, '北向绑定SHA已变化')
    require(all(digest(read(path)) == sha for path, sha in hashes.items()), '源14图SHA已变化')


def write_json(path, value):
    target = ROOT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def main():
    raw_manifest = read(SOURCE)
    require(digest(raw_manifest) == EXPECTED_MANIFEST, '源清单SHA不符，停止打包')
    manifest = json.loads(raw_manifest)
    require(manifest['canvas'] == {'width': CANVAS, 'height': CANVAS}, '母图画布不符')
    raw_rig = read(RIG)
    require(digest(raw_rig) == EXPECTED_RIG, '绑定已变化，请核对后再执行')
    binding = parse_binding(raw_rig)
    artifacts = manifest['artifacts']
    require(sorted(item['z_index'] for item in artifacts) == list(range(16)), '清单图层集合不符')
    candidates = sorted((item for item in artifacts if item['z_index'] in IDS), key=lambda item: item['z_index'])
    require(len(candidates) == 14, '必须恰为14个角色候选')
    parts, tiles, hashes, preparation = [], {}, {}, []
    for item in candidates:
        identity = item['z_index']
        path = SOURCE.parent / ('%02d.webp' % identity)
        require(item['path'] == path.as_posix(), '源图路径不符合预期')
        data = read(path)
        hashes[path.as_posix()] = digest(data)
        image = rgba(data)
        require(image.size == (item['width'], item['height']), '源图尺寸与清单不符')
        extrema = image.getchannel('A').getextrema()
        require(extrema[0] == 0 and extrema[1] > 0, '角色候选alpha无效')
        endpoints = item['bounding_box']['absolute']
        require(len(endpoints) == 4 and all(type(value) is int for value in endpoints), '端点数组无效')
        x0, y0, x1, y1 = endpoints
        require(0 <= x0 < x1 <= CANVAS and 0 <= y0 < y1 <= CANVAS, '母图端点越界')
        frame_width, frame_height = x1 - x0, y1 - y0
        aspect_error = abs((frame_width / frame_height) / (image.width / image.height) - 1)
        require(aspect_error <= .015, '端点比例误差超限: %02d' % identity)
        w, h = math.ceil(frame_width / SCALE_DIVISOR), math.ceil(frame_height / SCALE_DIVISOR)
        content = image.resize((w, h), Image.Resampling.LANCZOS)
        tile = Image.new('RGBA', (w + 2 * PAD, h + 2 * PAD), (0, 0, 0, 0))
        # 不传mask，逐字节保留缩放结果，包括其alpha；不做裁剪或源像素清理。
        tile.paste(content, (PAD, PAD))
        require(tile.crop((PAD, PAD, PAD + w, PAD + h)).tobytes() == content.tobytes(), '准备阶段像素不一致')
        require(check_padding(tile), '准备阶段边带alpha非零')
        tiles[identity] = tile
        parts.append({'id': identity, 'name': item['name'],
                      'semantic_status': 'needs_review' if identity in (3, 7) else 'candidate',
                      'source': {'path': path.as_posix(), 'sha256': hashes[path.as_posix()],
                                 'width': image.width, 'height': image.height},
                      'bind_frame': rect(x0, y0, frame_width, frame_height),
                      'content_width': w, 'content_height': h, 'padding': PAD,
                      'cleaning': {'source_pixels_removed': 0, 'preview_pixels_removed': 0}})
        preparation.append({'id': identity, 'endpoint_array': endpoints,
                            'bind_frame_aspect_error': aspect_error, 'aspect_error_within_0_015': True,
                            'content_size': [w, h], 'pixel_equal_to_source_lanczos': True,
                            'padding_8px_alpha_strictly_zero': True})
    layout = None
    attempts = []
    for width, height in ((512, 512), (512, 1024), (1024, 1024)):
        layout = shelf_pack(parts, width, height)
        attempts.append({'width': width, 'height': height, 'fits': layout is not None})
        if layout is not None:
            break
    require(layout is not None and len(layout) == 14, '候选规格均无法容纳14片')
    atlas = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    for part in parts:
        region = layout[part['id']]
        part['region'] = region
        atlas.paste(tiles[part['id']], (region['x'], region['y']))
    prepared_validation = validate_atlas(atlas, parts, hashes)
    unchanged(hashes)
    (ROOT / ATLAS).parent.mkdir(parents=True, exist_ok=True)
    atlas.save(ROOT / ATLAS, format='PNG', optimize=True, compress_level=9)
    png_bytes = read(ATLAS)
    with Image.open(io.BytesIO(png_bytes)) as saved:
        require(saved.format == 'PNG' and saved.mode == 'RGBA' and saved.size == (width, height),
                '落盘PNG格式、模式或尺寸不符')
        saved.load()
        require(saved.tobytes() == atlas.tobytes(), 'PNG落盘前后RGBA不一致')
        saved_validation = validate_atlas(saved, parts, hashes)
    unchanged(hashes)
    output = {'format': 'iron-crown-cutout-atlas', 'version': 1, 'status': STATUS,
              'rig_status': 'experimental', 'direction': 'north', 'formal_character_ready': False,
              'coordinate_status': 'experimental_endpoint_reconstruction',
              'source_manifest_sha256': EXPECTED_MANIFEST,
              'atlas': {'path': ATLAS.as_posix(), 'width': width, 'height': height,
                        'sha256': digest(png_bytes), 'decoded_bytes': width * height * 4},
              'binding': binding, 'parts': parts}
    write_json(METADATA, output)
    require(json.loads(read(METADATA)) == output, '落盘JSON与准备数据不一致')
    unchanged(hashes)
    report = {'status': STATUS, 'rig_status': 'experimental', 'direction': 'north',
              'formal_character_ready': False, 'part_count': 14, 'tile_count': 14,
              'excluded_layers': [0, 1], 'excluded_sources_deleted': False,
              'original_sword_comparison': False, 'original_region_present': False,
              'atlas_size': [width, height], 'atlas_bytes': len(png_bytes),
              'decoded_bytes': width * height * 4, 'atlas_sha256': digest(png_bytes),
              'metadata_sha256': digest(read(METADATA)), 'transparent_margin_pixels': PAD,
              'validated_pixels': saved_validation['validated_pixels'],
              'validated_part_borders': saved_validation['validated_part_borders'],
              'validated_in_bounds': saved_validation['validated_in_bounds'],
              'overlaps': saved_validation['overlaps'],
              'source_manifest_sha256': EXPECTED_MANIFEST, 'source_manifest_unchanged': True,
              'source_files_unchanged': True, 'source_hashes': hashes,
              'source_rig': {'path': RIG.as_posix(), 'sha256': EXPECTED_RIG, 'unchanged': True},
              'binding_counts': {'bones': 17, 'sprites': 14, 'groups': 1},
              'groups': binding['groups'],
              'resize': {'pillow_version': PILLOW_VERSION, 'filter': 'LANCZOS',
                         'canvas_from': CANVAS, 'canvas_to': 512,
                         'content_size_rule': 'ceil((x1-x0)/3), ceil((y1-y0)/3)',
                         'whole_source_pixels_scaled_only': True,
                         'rotation': False, 'mirror': False, 'hidden_faces_added': False,
                         'source_pixels_removed': 0, 'preview_pixels_removed': 0},
              'packing': {'algorithm': 'height-descending shelf; width-descending then id ties',
                          'rotation_allowed': False, 'attempts': attempts},
              'preparation': preparation, 'prepared_atlas_validation': prepared_validation,
              'saved_png_validation': saved_validation,
              'outputs': [ATLAS.as_posix(), METADATA.as_posix(), REPORT.as_posix()],
              'limitations': ['仅北向候选资源整理与同骨保守试装，不改南向、动作、JS或UI，不接实战。',
                              '03和07保留原名并共同绑定rightArmorGroup，不独立挂腰胯或大腿。',
                              '同骨分组未解决03/07真实语义、同源重叠或隐藏面问题；所有部件仍是候选。',
                              '不裁源像素、不清理北向剑、不补造隐藏面，不代表正式四朝向角色或实战验收。']}
    write_json(REPORT, report)
    require(json.loads(read(REPORT)) == report, '报告落盘校验失败')
    unchanged(hashes)
    paths = (Path('scripts/build_north_atlas.py'), ATLAS, METADATA, REPORT)
    print(json.dumps({'status': STATUS, 'atlas_size': [width, height], 'atlas_bytes': len(png_bytes),
                      'decoded_bytes': width * height * 4, 'atlas_sha256': digest(png_bytes),
                      'preparation_pixels_passed': prepared_validation['validated_pixels'],
                      'saved_png_pixels_passed': saved_validation['validated_pixels'],
                      'saved_png_borders_passed': saved_validation['validated_part_borders'],
                      'saved_png_in_bounds_passed': saved_validation['validated_in_bounds'],
                      'overlaps': saved_validation['overlaps'], 'region_pairs_checked': 91,
                      'source_files_unchanged': True, 'source_manifest_unchanged': True,
                      'binding_counts': report['binding_counts'], 'packing_attempts': attempts,
                      'max_bind_frame_aspect_error': max(p['bind_frame_aspect_error'] for p in preparation),
                      'files': [{'path': path.as_posix(), 'bytes': len(read(path)),
                                 'sha256': digest(read(path))} for path in paths]}, ensure_ascii=False))


if __name__ == '__main__':
    main()
