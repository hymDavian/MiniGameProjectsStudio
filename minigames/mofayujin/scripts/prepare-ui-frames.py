#!/usr/bin/env python3
"""Inspect/crop existing UI artwork; preserve source pixels and shared CSS metrics.

Run through project.python.run, never through a shell. `inspect` is read-only.
`prepare` creates lossless, unscaled WebP derivatives and appends manifest slots.
"""
import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image

TARGETS = {
    'panel': 'ui_panel_bg',
    'top': 'ui_top_bar',
    'bottom': 'ui_bottom_bar',
    'main': 'ui_btn_main_normal',
    'main-pressed': 'ui_btn_main_pressed',
    'main-disabled': 'ui_btn_main_disabled',
    'secondary': 'ui_btn_secondary_normal',
    'secondary-pressed': 'ui_btn_secondary_pressed',
    'secondary-disabled': 'ui_btn_secondary_disabled',
    'core-slot': 'ui_bar_core_slot',
    'core-fill': 'ui_bar_core_fill',
    'harvest-slot': 'ui_bar_collect_slot',
    'harvest-fill': 'ui_bar_collect_fill',
    'relic-empty': 'ui_relic_slot_empty',
    'relic-filled': 'ui_relic_slot_filled',
    'ring-empty': 'ui_ring_slot_empty',
    'ring-used': 'ui_ring_slot_used',
}
MANIFEST = Path('public/data/asset_manifest.json')


def bbox_for(image, threshold):
    return image.getchannel('A').point(lambda v: 255 if v > threshold else 0).getbbox()


def runs(values):
    result = []
    start = 0
    last = values[0]
    for index, value in enumerate(values[1:], 1):
        if value != last:
            result.append([start, index - 1, last])
            last = value
            start = index
    result.append([start, len(values) - 1, last])
    return result


def inspect(manifest):
    slots = {slot['id']: slot for slot in manifest['slots']}
    print('manifestSlots', len(slots))
    for key, source_id in TARGETS.items():
        image = Image.open(slots[source_id]['path']).convert('RGBA')
        thresholds = {str(t): bbox_for(image, t) for t in (0, 8, 32, 128, 240)}
        box = thresholds['8']
        x0, y0, x1, y1 = box
        pixels = image.load()
        print(json.dumps({'key': key, 'sourceId': source_id, 'size': image.size,
                          'manifestSize': [slots[source_id]['width'], slots[source_id]['height']],
                          'bbox': thresholds}, ensure_ascii=False))
        if key not in FRAME_PARAMETERS:
            continue
        # Original-resolution alpha contours, plus exact color transitions through
        # the center of each edge. No ratios are used to choose the source slices.
        rows = []
        for y in sorted(set([y0, y0 + 2, y0 + 4, y0 + 8, y0 + 12, y0 + 16,
                             y0 + 20, y0 + 24, y0 + 32, y0 + 40,
                             (y0 + y1) // 2, y1 - 40, y1 - 24,
                             y1 - 16, y1 - 8, y1 - 4, y1 - 1])):
            if not y0 <= y < y1:
                continue
            row = [x for x in range(x0, x1) if pixels[x, y][3] > 128]
            rows.append([y, [min(row), max(row)] if row else None])
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        # Print quantized RGB+A runs to identify fill plateau vs rim/shadow.
        quantize = lambda rgba: tuple((v // 8) * 8 for v in rgba)
        vertical = runs([quantize(pixels[cx, y]) for y in range(y0, y1)])
        horizontal = runs([quantize(pixels[x, cy]) for x in range(x0, min(x0 + 120, x1))])
        print(json.dumps({'key': key, 'opaqueRowContours': rows,
                          'verticalCenterRuns': vertical,
                          'leftCenterRuns': horizontal}, ensure_ascii=False))


# Source-pixel slices were selected after original-resolution alpha/RGB inspection.
# Panel's rim ends ~21px from its visible top; its corner straightens ~32px in.
# Top's rim ends ~15px in and its cap straightens ~24px in.
# Bottom's lower dark bevel/shadow remains separate from its upper highlight.
# Each button state's side slices retain its own half-height rounded caps.
# States are tightly cropped independently; their CSS border/padding stay equal.
FRAME_PARAMETERS = {
    'panel': ([40, 40, 40, 40], [9, 9, 9, 9], [12, 14, 12, 14]),
    'top': ([20, 34, 18, 34], [6, 8, 6, 8], [8, 12, 8, 12]),
    'bottom': ([38, 64, 42, 64], [8, 10, 11, 10], [10, 12, 12, 12]),
    'main': ([28, 78, 30, 78], [6, 8, 8, 8], [10, 14, 10, 14]),
    'main-pressed': ([26, 64, 28, 64], [6, 8, 8, 8], [10, 14, 10, 14]),
    'main-disabled': ([28, 84, 30, 84], [6, 8, 8, 8], [10, 14, 10, 14]),
    'secondary': ([28, 58, 24, 58], [6, 8, 7, 8], [8, 12, 8, 12]),
    'secondary-pressed': ([28, 68, 28, 68], [6, 8, 7, 8], [8, 12, 8, 12]),
    'secondary-disabled': ([28, 58, 24, 58], [6, 8, 7, 8], [8, 12, 8, 12]),
}
STATE_GROUPS = (
    ('main', 'main-pressed', 'main-disabled'),
    ('secondary', 'secondary-pressed', 'secondary-disabled'),
)


def expanded(box, size, margin=2):
    return (max(0, box[0] - margin), max(0, box[1] - margin),
            min(size[0], box[2] + margin), min(size[1], box[3] + margin))


def edge_profile(image, box):
    x0, y0, x1, y1 = box
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    px = image.load()
    # Keep exact RGBA on 44px of each edge; these are source pixels, no scaling.
    return {
        'origin': [x0, y0],
        'top': [px[cx, y] for y in range(y0, min(y0 + 44, y1))],
        'bottom': [px[cx, y] for y in range(max(y0, y1 - 44), y1)],
        'left': [px[x, cy] for x in range(x0, min(x0 + 44, x1))],
        'right': [px[x, cy] for x in range(max(x0, x1 - 44), x1)],
    }


def prepare(manifest):
    original_slots = json.loads(json.dumps(manifest['slots']))
    slots = {slot['id']: slot for slot in original_slots}
    assert len(slots) == len(original_slots), 'Duplicate existing manifest IDs'
    images = {key: Image.open(slots[source_id]['path']).convert('RGBA')
              for key, source_id in TARGETS.items()}
    hashes = {key: hashlib.sha256(Path(slots[source_id]['path']).read_bytes()).hexdigest()
              for key, source_id in TARGETS.items()}
    boxes = {key: bbox_for(image, 0) for key, image in images.items()}
    assert all(boxes.values()), 'Empty alpha artwork'
    crops = {key: expanded(boxes[key], images[key].size) for key in TARGETS}
    frames = {}
    specs = {}
    additions = []
    for key, source_id in TARGETS.items():
        source = slots[source_id]
        source_image = images[key]
        crop = crops[key]
        output = source_image.crop(crop)
        derived_id = 'ui_layout_' + source_id.removeprefix('ui_')
        output_path = Path('public/images/ui-layout') / (derived_id + '.webp')
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output.save(output_path, format='WEBP', lossless=True, exact=True, method=6)
        decoded = Image.open(output_path).convert('RGBA')
        # WebP must preserve all visible RGBA and every alpha sample exactly.
        assert decoded.size == output.size
        assert decoded.getchannel('A').tobytes() == output.getchannel('A').tobytes()
        assert all(a == b for a, b in zip(output.getdata(), decoded.getdata()) if a[3] > 0)
        alpha_box = bbox_for(output, 0)
        assert alpha_box[0] >= 2 and alpha_box[1] >= 2
        assert output.width - alpha_box[2] >= 2 and output.height - alpha_box[3] >= 2
        family = next((group[0] for group in STATE_GROUPS if key in group), key)
        parameters = FRAME_PARAMETERS.get(key)
        slices, border, padding = parameters if parameters else (None, None, None)
        if slices:
            top, right, bottom, left = slices
            assert top + bottom < output.height and left + right < output.width
            if family in ('main', 'secondary'):
                # Retain at least half the full visible height at both rounded ends.
                # Each state has its own source slices, never the normal state's.
                half_height = (boxes[key][3] - boxes[key][1] + 1) // 2
                assert crop[0] + left >= boxes[key][0] + half_height
                assert crop[2] - right <= boxes[key][2] - half_height
        metric = {
            'sourceId': source_id, 'sourcePath': source['path'],
            'sourceWidth': source_image.width, 'sourceHeight': source_image.height,
            'sourceSha256': hashes[key], 'id': derived_id, 'path': output_path.as_posix(),
            'crop': [crop[0], crop[1], output.width, output.height],
            'outputWidth': output.width, 'outputHeight': output.height,
            'threshold': 0, 'shadowProtectionPx': 2,
            'alphaBbox0': list(boxes[key]), 'alphaBbox8': list(bbox_for(source_image, 8)),
            'slice': slices, 'border': border, 'padding': padding,
            'renderMode': 'nine-slice' if slices else 'aspect-fit-background',
            'stateGroup': family if family in ('main', 'secondary') else None,
            'exactEdgeProfiles': edge_profile(source_image, boxes[key]),
        }
        frames[key] = metric
        spec = {name: metric[name] for name in (
            'id', 'path', 'sourceId', 'sourcePath', 'sourceWidth', 'sourceHeight',
            'crop', 'outputWidth', 'outputHeight', 'threshold', 'renderMode')}
        if slices:
            spec.update(slice=slices, border=border, padding=padding)
        specs[key] = spec
        derived_slot = dict(source)
        derived_slot.update(id=derived_id, path=output_path.as_posix(),
                            width=output.width, height=output.height, category='ui',
                            sourceId=source_id, sourcePath=source['path'],
                            crop=metric['crop'],
                            note=source.get('note', '') + '；原美术透明外边规范化派生，不缩放；源图：' + source['path'])
        # Idempotent reruns may replace only this script's exact derived ID slot.
        existing = next((s for s in manifest['slots'] if s['id'] == derived_id), None)
        if existing:
            assert existing.get('sourceId') == source_id, 'Unrelated derived ID collision'
            existing.clear()
            existing.update(derived_slot)
        else:
            additions.append(derived_slot)
        print(json.dumps({name: metric[name] for name in (
            'sourceId', 'id', 'crop', 'outputWidth', 'outputHeight', 'slice', 'border', 'padding')}, ensure_ascii=False))
    manifest['slots'].extend(additions)
    # Never change or drop any of the 186 original slots (also preserve any
    # concurrent unrelated additions present when this sandbox snapshot was made).
    original_by_id = {s['id']: s for s in original_slots if not s['id'].startswith('ui_layout_')}
    current_by_id = {s['id']: s for s in manifest['slots']}
    assert all(current_by_id[key] == value for key, value in original_by_id.items())
    assert all(hashlib.sha256(Path(slots[TARGETS[key]]['path']).read_bytes()).hexdigest() == hashes[key]
               for key in TARGETS), 'An original image was modified'
    assert len(current_by_id) == len(manifest['slots'])
    for group in STATE_GROUPS:
        assert len({tuple(frames[key]['border']) for key in group}) == 1
        assert len({tuple(frames[key]['padding']) for key in group}) == 1
    diagnostics = {
        'schema': 'ember-ui-frame-metrics/v1',
        'method': 'Pillow original-resolution alpha>0 bbox; 2px guard; per-state tight crop and source slice; shared CSS border/padding; lossless WebP crop only',
        'thresholdChoice': 'alpha>8 removes a real 1-3px low-alpha fringe; alpha>0 retains all nonzero source alpha and adds 2px transparent guard',
        'coordinateContract': 'crop=[x,y,width,height] in source pixels; bbox=[left,top,rightExclusive,bottomExclusive]; slice=[top,right,bottom,left] in cropped source pixels; border/padding same order in CSS pixels',
        'originalSlotsPreserved': len(original_by_id),
        'derivativeCount': len(frames),
        'newManifestSlotCount': len(additions),
        'totalManifestSlots': len(manifest['slots']),
        'sourceImagesUnchanged': True,
        'pixelValidation': 'Exact alpha + exact nontransparent RGBA after WebP round trip; no resize, trim of nonzero alpha, recolor or generation',
        'sliceRationale': {
            'panel': '40px corners include ~32px curve depth and ~21px rim; continuous corners confirmed visually',
            'top': '34px side caps retain the ~24px curve; center rim becomes fill by ~15px; 20px top / 18px bottom',
            'bottom': '64px side caps retain full curved ends; 38px top vs 42px bottom retains asymmetric lower bevel/shadow',
            'main': 'Per-state side caps normal78px / pressed64px / disabled84px each exceed half their original visible height; vertical cuts extend past rim transitions; states share CSS border/padding',
            'secondary': 'Per-state side caps normal58px / pressed68px / disabled58px each exceed half their original visible height; 28px top and 24-28px bottom protect highlight/bevel; states share CSS border/padding',
        },
        'limitations': [
            'Source button states have different intrinsic artwork sizes. Each state is tightly cropped with its own source-pixel slice; CSS border/padding are identical across states. Consumer must switch the state-specific slice with the image and keep the host border-box size unchanged. No image resize/repaint is performed.',
            'Slot/fill/square assets use individual alpha crops and aspect-fit-background, not nine-slice; preserve aspect ratio in the consumer.',
            'Border and padding values are initial CSS display contracts; no runtime layout, gameplay self-test or production build was performed by this resource task.',
        ],
        'frames': frames,
    }
    diagnostics_path = Path('docs/diagnostics/ui-frame-metrics.json')
    diagnostics_path.parent.mkdir(parents=True, exist_ok=True)
    diagnostics_path.write_text(json.dumps(diagnostics, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    js_path = Path('src/ui/emberFrameMetrics.js')
    js_path.parent.mkdir(parents=True, exist_ok=True)
    js_path.write_text(
        '// Deterministic crops of existing art. Source images remain unchanged.\n'
        '// slice: cropped source px; border/padding: CSS px; order: top right bottom left.\n'
        '// Missing slice/border/padding means aspect-fit background, not border-image.\n'
        '// Switch image AND source slice per state; keep host size and CSS border/padding fixed.\n'
        'export const EMBER_FRAME_SPECS = ' + json.dumps(specs, ensure_ascii=False, indent=2) + ';\n',
        encoding='utf-8')
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    # Sanity checks are limited to asset/data invariants, not build/self-test.
    assert json.loads(MANIFEST.read_text(encoding='utf-8')) == manifest
    assert json.loads(diagnostics_path.read_text(encoding='utf-8'))['derivativeCount'] == 17
    assert 'export const EMBER_FRAME_SPECS = ' in js_path.read_text(encoding='utf-8')
    print(json.dumps({'processed': len(frames), 'newSlots': len(additions),
                      'preservedOriginalSlots': len(original_by_id),
                      'manifestSlots': len(manifest['slots']), 'checks': 'passed'}, ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=('inspect', 'prepare'))
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    if args.mode == 'inspect':
        inspect(manifest)
    else:
        prepare(manifest)


if __name__ == '__main__':
    main()
