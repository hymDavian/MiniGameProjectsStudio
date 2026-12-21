"""Assemble real generated surface textures into scene-owned terrain instances.
No AI redraw, no deletion, no game rule changes. Original source images are retained.
"""
import json, math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageEnhance

ROOT=Path('.')
OUT=ROOT/'public/images/battle-parts'
OUT.mkdir(parents=True,exist_ok=True)
manifest_path=ROOT/'public/data/asset_manifest.json'
manifest=json.loads(manifest_path.read_text())
scene_manifest_path=ROOT/'src/partymaker-scenes/manifest.json'
scene_manifest=json.loads(scene_manifest_path.read_text())
derivatives=json.loads((ROOT/'docs/diagnostics/battle-presentation-derivatives.json').read_text())
by_source={r['sourceId']:r for r in derivatives['sprites']}
report={'schema':'ember-terrain-assembly/v1','sources_retained':True,'textures':[],'scenes':[]}

def register(ident,path,width,height,category='terrain',note=''):
    item={'id':ident,'path':str(path),'kind':'image','width':width,'height':height,'category':category,'priority':'P0','note':note}
    old=next((s for s in manifest['slots'] if s['id']==ident),None)
    if old: old.update(item)
    else: manifest['slots'].append(item)
    if not any(r['path']==str(path) for r in scene_manifest['resources']):
        scene_manifest['resources'].append({'path':str(path),'name':note or ident,'category':'scene' if category in ('terrain','env') else 'object'})

for row in derivatives['atmospheres']:
    register(row['id'],row['path'],row['width'],row['height'],'env','旧景降清晰度/饱和度/亮度的氛围远景')
for row in derivatives['sprites']:
    register(row['id'],row['path'],row['width'],row['height'],'world-sprite','原物件无损紧裁；统一脚底锚点')

def prepare_tile(path,ident):
    image=Image.open(path).convert('RGB')
    # Observed sources contain a white presentation margin. Crop only that flat margin.
    gray=image.convert('L')
    bbox=gray.point(lambda p:255 if p<220 else 0).getbbox()
    if not bbox: raise ValueError('No texture content')
    l,t,r,b=bbox
    image=image.crop((l+2,t+2,r-2,b-2)).resize((512,512),Image.Resampling.LANCZOS)
    # Periodic cross-fade opposite 32px edge bands; preserves real model texture.
    original=image.copy()
    for y in range(512):
        for x in range(32):
            a=original.getpixel((x,y)); z=original.getpixel((511-x,y))
            f=(32-x)/64
            image.putpixel((x,y),tuple(round(a[k]*(1-f)+z[k]*f) for k in range(3)))
            image.putpixel((511-x,y),tuple(round(z[k]*(1-f)+a[k]*f) for k in range(3)))
    original=image.copy()
    for x in range(512):
        for y in range(32):
            a=original.getpixel((x,y)); z=original.getpixel((x,511-y)); f=(32-y)/64
            image.putpixel((x,y),tuple(round(a[k]*(1-f)+z[k]*f) for k in range(3)))
            image.putpixel((x,511-y),tuple(round(z[k]*(1-f)+a[k]*f) for k in range(3)))
    target=OUT/(ident+'.webp'); image.save(target,'WEBP',quality=92)
    register(ident,target,512,512,'terrain','独立AI表面材质，去展示边并做周期边缘混合，按实际实例拼接')
    report['textures'].append({'id':ident,'source':str(path),'path':str(target),'sourceCrop':[l+2,t+2,r-2,b-2]})
    return image

ground=prepare_tile(ROOT/'public/images/character/generated_20261217_055733_185148.webp','battle_ground_stone_tile')
road=prepare_tile(ROOT/'public/images/character/generated_20261217_055733_7c8b84.webp','battle_route_dust_tile')

def tiled(texture,width,height):
    # 256 world units per tile, independent from output dimensions.
    tile=texture.resize((256,256),Image.Resampling.LANCZOS).convert('RGBA')
    image=Image.new('RGBA',(width,height))
    for y in range(0,height,256):
        for x in range(0,width,256): image.paste(tile,(x,y))
    return image

def node(ident,name,path,x,y,w,h,order,tags,rotation=0,layer='terrain'):
    return {'id':ident,'type':'sprite','name':name,'layerId':layer,'parentId':None,'order':order,'visible':True,'locked':False,'sortGroupId':'fixed','sortAnchorY':0,'sortOffset':0,
      'transform':{'x':x,'y':y,'width':w,'height':h,'rotation':rotation,'anchorX':.5,'anchorY':.5},
      'appearance':{'opacity':1,'flipX':False,'flipY':False},'resource':{'assetId':str(path)},
      'gameplay':{'role':'decoration','logicKey':ident.replace('-','.'),'tags':tags}}

road_cache={}
for point in ('ruins','forest','library','rift'):
    scene_path=ROOT/('src/partymaker-scenes/'+point+'.scene.json')
    doc=json.loads(scene_path.read_text())
    # Preserve IDs and all original gameplay/layout coordinates.
    for n in doc['nodes']:
        tags=n.get('gameplay',{}).get('tags',[])
        if 'world-background' in tags:
            n['resource']['assetId']='public/images/battle-parts/atmosphere_'+point+'.webp'
            n['name']='低对比氛围远景（非战斗地形）'
        ident=next((r['sourceId'] for r in derivatives['sprites'] if r['source']==n.get('resource',{}).get('assetId')),None)
        if ident:
            row=by_source[ident]; tr=n['transform']
            n['resource']['assetId']=row['path']
            if 'tower-slot-candidate' in tags:
                tr.update({'width':132,'height':84,'anchorY':.65})
            else:
                height=152 if 'collector' in tags else 250 if 'world-core' in tags else tr['height']
                tr.update({'height':height,'width':round(height*row['width']/row['height'],2),'anchorY':.90})
    if not any(l['id']=='terrain' for l in doc['layers']):
        doc['layers'].append({'id':'terrain','name':'独立地面与真实道路','order':40,'visible':True,'locked':False})
    collectors=sorted([n for n in doc['nodes'] if 'collector' in n.get('gameplay',{}).get('tags',[])],key=lambda n:n['transform']['x'])
    core=next(n for n in doc['nodes'] if 'world-core' in n.get('gameplay',{}).get('tags',[]))['transform']
    sites=[(c['transform']['x'],c['transform']['y']) for c in collectors]
    points=[(70,660),(350,660),(570,560)]+sites+[(core['x'],core['y'])]
    routes={'main':points,
      'reverse':[(1850,760),(1440,760)]+list(reversed(sites))+[(660,420),(1250,420),(core['x'],core['y'])],
      'reflux':[(980,980),(980,820),sites[-1],(core['x'],core['y'])]}
    board=tiled(ground,1920,1080)
    if point=='forest': board=ImageEnhance.Color(board).enhance(.65)
    elif point=='library': board=ImageEnhance.Brightness(board).enhance(.92)
    elif point=='rift': board=ImageEnhance.Color(board).enhance(.8)
    mask=Image.new('L',(1920,1080)); d=ImageDraw.Draw(mask)
    polygon=[(65,380),(240,320),(450,325),(640,270),(890,300),(1160,270),(1390,315),(1640,295),(1840,380),(1890,625),(1880,825),(1530,875),(1240,940),(1010,1030),(900,1020),(760,910),(500,855),(250,845),(75,725)]
    d.polygon(polygon,fill=255)
    feather=mask.filter(ImageFilter.GaussianBlur(8))
    # Rim shading is presentation only; ground collision/coordinates remain unchanged.
    inner=mask.filter(ImageFilter.MinFilter(25)).filter(ImageFilter.GaussianBlur(6))
    rim=ImageChops.subtract(mask,inner)
    shade=Image.new('RGBA',board.size,(9,10,20,0)); shade.putalpha(rim.point(lambda p:int(p*.55)))
    board=Image.alpha_composite(board,shade); board.putalpha(feather)
    board_path=OUT/('ground_board_'+point+'.webp');board.save(board_path,'WEBP',quality=90)
    register('ground_board_'+point,board_path,1920,1080,'terrain','可编辑战斗地面：由独立岩石纹理重复拼接，无烘焙玩法物件')
    doc['nodes']=[n for n in doc['nodes'] if not any(t in ('battle-ground','battle-road') for t in n.get('gameplay',{}).get('tags',[]))]
    doc['nodes'].append(node(point+'-terrain-ground','独立拼接地面',board_path,960,540,1920,1080,0,['battle-ground']))
    segments=[]
    for route_id,route_points in routes.items():
      for index,(a,b) in enumerate(zip(route_points,route_points[1:])):
        length=math.dist(a,b); width=112 if route_id=='main' else 88; pixels=math.ceil(length+width)
        key=(pixels,width)
        if key not in road_cache:
            strip=tiled(road,pixels,width)
            m=Image.new('L',(pixels,width)); dr=ImageDraw.Draw(m)
            dr.rounded_rectangle((2,2,pixels-3,width-3),radius=width//2-2,fill=255)
            m=m.filter(ImageFilter.GaussianBlur(5));strip.putalpha(m)
            suffix=str(pixels)+'_'+str(width)
            strip_path=OUT/('road_strip_'+suffix+'.webp');strip.save(strip_path,'WEBP',quality=92)
            register('road_strip_'+suffix,strip_path,pixels,width,'terrain','真实道路段：重复土路纹理与柔和圆帽连接')
            road_cache[key]=strip_path
        angle=math.degrees(math.atan2(b[1]-a[1],b[0]-a[0]))
        n=node(point+'-road-'+route_id+'-'+str(index),'进攻路线 '+route_id+' '+str(index+1),road_cache[key],(a[0]+b[0])/2,(a[1]+b[1])/2,round(length+width,4),width,10+index,['battle-road','route-'+route_id,'route-segment:'+str(index)],round(angle,6))
        if route_id!='main': n['appearance']['opacity']=.72
        doc['nodes'].append(n);segments.append(n['id'])
    doc['revision']+=1
    scene_path.write_text(json.dumps(doc,ensure_ascii=False,indent=2)+'\n')
    report['scenes'].append({'sceneId':doc['sceneId'],'revision':doc['revision'],'ground':str(board_path),'roadNodeIds':segments,'routePoints':points})
manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
scene_manifest['revision']+=1
scene_manifest_path.write_text(json.dumps(scene_manifest,ensure_ascii=False,indent=2)+'\n')
(ROOT/'docs/diagnostics/battle-terrain-assembly.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'scenes':len(report['scenes']),'textures':2,'road_assets':len(road_cache),'manifest_slots':len(manifest['slots']),'sources_retained':True}))
