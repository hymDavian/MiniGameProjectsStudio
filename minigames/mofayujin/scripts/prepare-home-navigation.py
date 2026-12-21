"""Normalize existing UI icons and new home/map art without changing originals.
No generated source is discarded or repainted; only deterministic tight crops.
"""
import json
from pathlib import Path
from PIL import Image
root=Path('.');out=root/'public/images/home-navigation';out.mkdir(parents=True,exist_ok=True)
path=root/'public/data/asset_manifest.json';manifest=json.loads(path.read_text());report=[]
def store(ident,source,category='ui',opaque=False):
 image=Image.open(source).convert('RGBA')
 if opaque:
  bbox=image.convert('RGB').convert('L').point(lambda p:255 if p<225 else 0).getbbox()
 else:bbox=image.getchannel('A').getbbox()
 if not bbox:raise ValueError('Empty artwork '+ident)
 l,t,r,b=bbox;box=(max(0,l-2),max(0,t-2),min(image.width,r+2),min(image.height,b+2));image=image.crop(box)
 target=out/(ident+'.webp');image.save(target,'WEBP',lossless=True,exact=True)
 slot={'id':ident,'path':str(target),'kind':'image','width':image.width,'height':image.height,'category':category,'priority':'P0','note':'主界面与子页用紧裁派生，保留原资源'}
 old=next((s for s in manifest['slots'] if s['id']==ident),None)
 if old:old.update(slot)
 else:manifest['slots'].append(slot)
 report.append({'id':ident,'source':str(source),'path':str(target),'crop':list(box),'width':image.width,'height':image.height})
store('home_wordmark_ember',root/'public/images/character/generated_20261217_070726_1cd137.webp')
store('departure_world_map',root/'public/images/character/generated_20261217_070726_a0929d.webp',opaque=True)
store('home_base_landscape',root/'public/images/home/home_base_full.webp',category='env',opaque=True)
for slot in list(manifest['slots']):
 ident=slot['id']
 if ident.startswith(('home_module_','tech_','module_icon_','node_')) or ident in ['ui_icon_ring','ui_icon_settings','hero_mage_avatar','hero_second_avatar','hero_third_avatar']:
  store('home_ui_'+ident,root/slot['path'])
path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
Path('docs/diagnostics').mkdir(parents=True,exist_ok=True)
Path('docs/diagnostics/home-navigation-assets.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'derivedIcons':len(report)-3,'newHomeArt':report[:3],'originals_retained':True}))
