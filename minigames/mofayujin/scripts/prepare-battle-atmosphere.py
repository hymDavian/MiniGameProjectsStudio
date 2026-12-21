"""Deterministic presentation derivatives; all paid originals are retained.
No generated game content or rule/scene changes in this processing step.
"""
import json
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter

root = Path('.')
out = root / 'public/images/battle-parts'
out.mkdir(parents=True, exist_ok=True)
manifest = json.loads((root / 'public/data/asset_manifest.json').read_text())
report = {'schema': 'ember-world-presentation/v1', 'originals_retained': True, 'atmospheres': [], 'sprites': []}
for point in ('ruins', 'forest', 'library', 'rift'):
    source = root / ('public/images/env/env_' + point + '.webp')
    image = Image.open(source).convert('RGB')
    # User explicitly asks to lower detail, saturation and brightness of the old plate.
    image = image.filter(ImageFilter.GaussianBlur(max(image.size) / 95))
    image = ImageEnhance.Color(image).enhance(.24)
    image = ImageEnhance.Brightness(image).enhance(.48)
    image = ImageEnhance.Contrast(image).enhance(.72)
    target = out / ('atmosphere_' + point + '.webp')
    image.save(target, 'WEBP', quality=85)
    report['atmospheres'].append({'id': 'atmosphere_' + point, 'source': str(source), 'path': str(target), 'width': image.width, 'height': image.height})
for slot in manifest['slots']:
    ident = slot['id']
    selected = (ident.startswith('tower_') and ('_lv' in ident or ident == 'tower_slot_glow')) or ident.startswith('device_collector_') or ident.startswith('core_crystal_') or (ident.startswith('hero_') and ident.endswith('_battle'))
    if not selected:
        continue
    source = root / slot['path']
    image = Image.open(source).convert('RGBA')
    bbox = image.getchannel('A').getbbox()
    if not bbox:
        raise ValueError('Empty world image: ' + ident)
    x0, y0, x1, y1 = bbox
    # Include all alpha pixels and 2px guard; never cut off body or glow.
    crop = (max(0,x0-2), max(0,y0-2), min(image.width,x1+2), min(image.height,y1+2))
    derived = image.crop(crop)
    target = out / ('world_' + ident + '.webp')
    derived.save(target, 'WEBP', lossless=True, exact=True)
    report['sprites'].append({'id': 'world_' + ident, 'sourceId': ident, 'source': str(source), 'path': str(target), 'width': derived.width, 'height': derived.height, 'crop': list(crop), 'footAnchorY': .90})
report_path = root / 'docs/diagnostics/battle-presentation-derivatives.json'
report_path.parent.mkdir(parents=True, exist_ok=True)
report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'atmospheres': len(report['atmospheres']), 'sprite_derivatives':len(report['sprites']), 'report':str(report_path), 'originals_retained':True}))
