"""只读分析原生北向拆层；输出隔离诊断图，不生产骨架或覆盖原图。"""
import hashlib
import json
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

BASE = Path('public/generated/a4d8914a-0358-41c8-ad06-1e6f13fe917c')
REFERENCE = Path('public/generated/6ceb771f-2864-48bf-a798-e83741c2bc04/00.webp')
OUT = Path('docs/diagnostics/iron-guard-north')
REPORT = Path('docs/diagnostics/iron-guard-north-review.json')
SIZE = 512


def checker(width, height):
    image = Image.new('RGBA', (width, height), '#e6eaea')
    draw = ImageDraw.Draw(image)
    for y in range(0, height, 16):
        for x in range(0, width, 16):
            if (x//16+y//16) % 2:
                draw.rectangle((x, y, x+15, y+15), fill='#c5cfd0')
    return image


manifest_bytes = (BASE/'manifest.json').read_bytes()
manifest = json.loads(manifest_bytes)
width, height = manifest['canvas']['width'], manifest['canvas']['height']
assert width > 0 and height > 0
excluded = [item for item in manifest['artifacts'] if item.get('z_index', 0) == 0 or (item.get('z_index') == 1 and item.get('name') == '原图底图')]
excluded_paths = {item['path'] for item in excluded}
parts = sorted((item for item in manifest['artifacts'] if item['path'] not in excluded_paths), key=lambda item: item['z_index'])
assert 0 < len(parts) <= 16
font = ImageFont.load_default(size=22)
contact = Image.new('RGBA', (4*320, math.ceil(len(parts)/4)*340), '#182b36')
report = {'status': 'candidate_not_rig', 'canvas': {'width': width, 'height': height}, 'source_manifest_sha256': hashlib.sha256(manifest_bytes).hexdigest(), 'parts': []}
report['output_count'] = len(manifest['artifacts'])
report['excluded_layers'] = [{'id':item.get('z_index'), 'name':item.get('name','底图'), 'path':item['path'], 'reason':'背景/底图不计角色部件，也不参与回贴'} for item in excluded]
for index, item in enumerate(parts):
    path = Path(item['path'])
    assert not path.is_absolute() and '..' not in path.parts and str(path).startswith(str(BASE)+'/')
    data = path.read_bytes()
    with Image.open(path) as raw:
        image = raw.convert('RGBA')
        assert image.size == (item['width'], item['height'])
        alpha = image.getchannel('A')
        lo, hi = alpha.getextrema()
        valid_alpha = lo == 0 and hi > 0
        zero_ratio = alpha.tobytes().count(0)/(image.width*image.height)
        edges = []
        for name, box in [('left',(0,0,1,image.height)),('right',(image.width-1,0,image.width,image.height)),('top',(0,0,image.width,1)),('bottom',(0,image.height-1,image.width,image.height))]:
            if alpha.crop(box).getextrema()[1] > 0:
                edges.append(name)
        candidate = item.get('bounding_box', {}).get('absolute')
        mapping = False
        aspect_error = None
        if isinstance(candidate, list) and len(candidate) == 4 and all(isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v) for v in candidate):
            x0,y0,x1,y1 = candidate
            if 0 <= x0 < x1 <= width and 0 <= y0 < y1 <= height:
                aspect_error = abs(((x1-x0)/(y1-y0))/(image.width/image.height)-1)
                mapping = aspect_error <= .015
        row = {'id':item['z_index'],'name':item.get('name',''), 'path':str(path),'sha256':hashlib.sha256(data).hexdigest(),'width':image.width,'height':image.height,'valid_alpha':valid_alpha,'strict_zero_alpha_ratio':round(zero_ratio,6),'touching_edges':edges,'raw_absolute':candidate,'endpoint_candidate_consistent':mapping,'aspect_error':aspect_error}
        report['parts'].append(row)
        thumb = image.copy()
        thumb.thumbnail((288,288), Image.Resampling.LANCZOS)
        cell_x,cell_y = (index%4)*320,(index//4)*340
        contact.alpha_composite(checker(304,304),(cell_x+8,cell_y+30))
        contact.alpha_composite(thumb,(cell_x+160-thumb.width//2,cell_y+182-thumb.height//2))
        ImageDraw.Draw(contact).text((cell_x+10,cell_y+3),str(item['z_index']).zfill(2),font=font,fill='#f1dda0')
OUT.mkdir(parents=True, exist_ok=True)
REPORT.parent.mkdir(parents=True, exist_ok=True)
contact.convert('RGB').save(OUT/'parts-contact.png', optimize=True)
eligible = all(row['valid_alpha'] and row['endpoint_candidate_consistent'] for row in report['parts'])
report['trial_created'] = eligible
report['coordinate_interpretation'] = 'experimental_endpoint_only_not_production_rig'
if eligible:
    trial = Image.new('RGBA',(SIZE,SIZE))
    for row in report['parts']:
        x0,y0,x1,y1 = row['raw_absolute']
        x,y = round(x0/width*SIZE),round(y0/height*SIZE)
        w,h = max(1,round((x1-x0)/width*SIZE)),max(1,round((y1-y0)/height*SIZE))
        with Image.open(row['path']) as raw:
            piece = raw.convert('RGBA').resize((w,h), Image.Resampling.LANCZOS)
            trial.alpha_composite(piece,(x,y))
    trial.save(OUT/'trial-transparent.png', optimize=True)
    comparison = Image.new('RGBA',(SIZE*2,SIZE),'#fffaf1')
    with Image.open(REFERENCE) as reference:
        comparison.alpha_composite(reference.convert('RGBA').resize((SIZE,SIZE),Image.Resampling.LANCZOS),(0,0))
    comparison.alpha_composite(checker(SIZE,SIZE),(SIZE,0))
    comparison.alpha_composite(trial,(SIZE,0))
    comparison.convert('RGB').save(OUT/'reference-vs-trial.png', optimize=True)
report['part_count'] = len(parts)
report['alpha_valid_count'] = sum(row['valid_alpha'] for row in report['parts'])
report['edge_touch_count'] = sum(bool(row['touching_edges']) for row in report['parts'])
report['limitations'] = ['原生拆层不是骨骼','触边不等于已证实截断','不预设隐藏面完整','不直接套用南向轴心']
REPORT.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'parts':report['part_count'],'valid_alpha':report['alpha_valid_count'],'edge_touches':report['edge_touch_count'],'trial_created':eligible,'report':str(REPORT)},ensure_ascii=False))
