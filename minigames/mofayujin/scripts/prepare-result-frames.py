"""Tight crop retained result borders and register actual nine-slice sources.
No redraw; the original success/failure decorations remain unchanged.
"""
import json
from pathlib import Path
from PIL import Image

asset_path=Path('public/data/asset_manifest.json')
scene_path=Path('src/partymaker-scenes/manifest.json')
metrics_path=Path('src/ui/emberFrameMetrics.js')
assets=json.loads(asset_path.read_text())
scenes=json.loads(scene_path.read_text())
source=metrics_path.read_text(); prefix, body=source.split('export const EMBER_FRAME_SPECS = ',1)
metrics=json.loads(body.strip().removesuffix(';'))
rows=[]
for outcome,slices in [('ok',[160,180,110,180]),('fail',[150,150,115,150])]:
    original=Path('public/images/ui/ui_result_decor_'+outcome+'.webp')
    image=Image.open(original).convert('RGBA');bbox=image.getchannel('A').getbbox()
    if not bbox: raise ValueError('Empty result decoration')
    l,t,r,b=bbox;crop=(max(0,l-2),max(0,t-2),min(image.width,r+2),min(image.height,b+2))
    frame=image.crop(crop)
    target=Path('public/images/ui-layout/ui_layout_result_decor_'+outcome+'.webp');target.parent.mkdir(parents=True,exist_ok=True)
    frame.save(target,'WEBP',lossless=True,exact=True)
    ident='ui_layout_result_decor_'+outcome
    slot={'id':ident,'path':str(target),'kind':'image','width':frame.width,'height':frame.height,'category':'ui','priority':'P1','note':'结算边框原图无损紧裁；九宫格包围完整插画，保留原图'}
    old=next((row for row in assets['slots'] if row['id']==ident),None)
    if old: old.update(slot)
    else: assets['slots'].append(slot)
    for path in (original,target):
        if not any(row['path']==str(path) for row in scenes['resources']):scenes['resources'].append({'path':str(path),'name':'结算装饰框 '+outcome,'category':'ui'})
    metrics['result-'+outcome]={'id':ident,'path':str(target),'sourceId':'ui_result_decor_'+outcome,'sourcePath':str(original),'sourceWidth':image.width,'sourceHeight':image.height,'crop':[crop[0],crop[1],frame.width,frame.height],'outputWidth':frame.width,'outputHeight':frame.height,'threshold':0,'renderMode':'nine-slice','slice':slices,'border':[22,16,16,16],'padding':[0,0,0,0],'fill':False}
    rows.append({'id':ident,'width':frame.width,'height':frame.height,'slice':slices})
asset_path.write_text(json.dumps(assets,ensure_ascii=False,indent=2)+'\n')
scenes['revision']+=1;scene_path.write_text(json.dumps(scenes,ensure_ascii=False,indent=2)+'\n')
metrics_path.write_text(prefix+'export const EMBER_FRAME_SPECS = '+json.dumps(metrics,ensure_ascii=False,indent=2)+';\n')
print(json.dumps({'frames':rows,'originals_retained':True}))
