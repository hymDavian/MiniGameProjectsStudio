"""Remove baked per-tile vignette from generated material; preserve source art.
Only illumination and existing repeated boards change, no scene or rule mutation.
"""
from pathlib import Path
from PIL import Image, ImageFilter, ImageEnhance
out=Path('public/images/battle-parts')
for name in ('battle_ground_stone_tile','battle_route_dust_tile'):
    path=out/(name+'.webp')
    image=Image.open(path).convert('RGB')
    illumination=image.convert('L').filter(ImageFilter.GaussianBlur(44))
    pixels=image.load(); light=illumination.load()
    mean=sum(illumination.getdata())/(image.width*image.height)
    for y in range(image.height):
        for x in range(image.width):
            factor=max(.72,min(1.38,(mean/max(1,light[x,y]))**.85))
            pixels[x,y]=tuple(max(0,min(255,round(c*factor))) for c in pixels[x,y])
    for pos in range(image.width):
        a=image.getpixel((pos,0));b=image.getpixel((pos,image.height-1));m=tuple((a[k]+b[k])//2 for k in range(3));image.putpixel((pos,0),m);image.putpixel((pos,image.height-1),m)
    for pos in range(image.height):
        a=image.getpixel((0,pos));b=image.getpixel((image.width-1,pos));m=tuple((a[k]+b[k])//2 for k in range(3));image.putpixel((0,pos),m);image.putpixel((image.width-1,pos),m)
    image.save(path,'WEBP',quality=92)
tile=Image.open(out/'battle_ground_stone_tile.webp').convert('RGBA').resize((256,256),Image.Resampling.LANCZOS)
for point in ('ruins','forest','library','rift'):
    path=out/('ground_board_'+point+'.webp')
    original=Image.open(path).convert('RGBA');alpha=original.getchannel('A')
    image=Image.new('RGBA',original.size)
    for y in range(0,image.height,256):
        for x in range(0,image.width,256):
            image.paste(tile,(x,y))
    if point=='forest': image=ImageEnhance.Color(image).enhance(.65)
    elif point=='library': image=ImageEnhance.Brightness(image).enhance(.92)
    elif point=='rift': image=ImageEnhance.Color(image).enhance(.8)
    image.putalpha(alpha);image.save(path,'WEBP',quality=90)
print('Polished 2 periodic material tiles and 4 existing assembled ground resources; original AI sources retained.')
