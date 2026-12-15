"""
闪电附着 fx 离线去绿底（直接写回原 webp 素材）。

attach-lightning 两张中心是一块不透明绿幕 / 暗褐圆盘，叠加时透出整块绿色底色。
规则：保留暖黄电弧（红偏亮、红不弱于绿、红明显高于蓝），绿幕（g>r）与暗褐低饱和底置透明。
原素材已备份到 .tmp/fx-backup/。复跑：python scripts/cutout-lightning-fx.py
"""
from PIL import Image
import os

FX_DIR = os.path.join(os.path.dirname(__file__), '..', 'public', 'images', 'fx')
TARGETS = ['attach-lightning-1.webp', 'attach-lightning-2.webp']

# 与运行时抠底一致的暖色阈值（略放宽，避免削掉电弧边缘过渡像素）。
R_MIN = 128
R_G_TOL = 12      # 红不弱于绿多少
R_B_GAP = 28      # 红明显高于蓝


def warm_alpha(r, g, b, a):
    if a == 0:
        return 0
    warm = r >= R_MIN and r >= g - R_G_TOL and r - b >= R_B_GAP
    return a if warm else 0


def main():
    for name in TARGETS:
        path = os.path.normpath(os.path.join(FX_DIR, name))
        if not os.path.exists(path):
            print('missing', path)
            continue
        im = Image.open(path).convert('RGBA')
        px = im.load()
        w, h = im.size
        kept = 0
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                na = warm_alpha(r, g, b, a)
                if na == 0:
                    px[x, y] = (r, g, b, 0)
                else:
                    kept += 1
        im.save(path, 'WEBP', quality=90, lossless=False)
        print(f'{name}: {w}x{h}, kept {kept} px')


if __name__ == '__main__':
    main()
