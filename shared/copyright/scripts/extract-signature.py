import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _kitcfg as kit
# -*- coding: utf-8 -*-
"""从拍照件裁出手写素材（承诺语句 / 签名 / 身份证号），输出透明底 PNG。

输出目录 copyright/signature-assets/，按 200dpi 提取后 1.5 倍放大（≈300dpi 观感）。
"""
import numpy as np
import cv2
import pymupdf
from PIL import Image, ImageOps

ROOT = kit.project_root()
OUT = kit.copyright_dir(ROOT)
DEST = os.path.join(OUT, "signature-assets")
SRC = kit.src_dir()

DPI = 200
UPSCALE = 1.5
PAGE_NO = 3
PHOTO = "IMG_3505.JPG"
PAGE_RECT = [46, 271, 1608, 1562]
CORNERS = [[78.6, 149.4], [843.3, 149.4], [843.3, 773.3], [78.6, 773.3]]

# 各素材在 200dpi 页面坐标中的搜索区域 (x0,y0,x1,y1)
REGIONS = {
    "手抄承诺_胡原铭.png": ((40, 1215, 1600, 1345), 10),
    "签名_胡原铭.png": ((1230, 1358, 1400, 1411), 4),
    "身份证号_胡原铭.png": ((1225, 1416, 1520, 1472), 4),
}
COMBINED = ("签名与身份证号_胡原铭.png", (1225, 1358, 1520, 1472), 4)


def render_digital(doc, idx):
    pm = doc[idx].get_pixmap(dpi=DPI)
    arr = np.frombuffer(pm.samples, dtype=np.uint8).reshape(pm.height, pm.width, pm.n)
    return cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR if pm.n == 4 else cv2.COLOR_RGB2BGR)


def build_mask(digital_bgr, warped_bgr):
    pg = cv2.cvtColor(warped_bgr, cv2.COLOR_BGR2GRAY)
    dg = cv2.cvtColor(digital_bgr, cv2.COLOR_BGR2GRAY)
    h, w = pg.shape

    ink = (pg < 125).astype(np.uint8) * 255
    printed = cv2.dilate((dg < 205).astype(np.uint8) * 255, np.ones((9, 9), np.uint8))
    hand = cv2.subtract(ink, printed)

    for y in ((pg < 150).sum(1) > 0.55 * w).nonzero()[0]:
        hand[max(0, y - 7):y + 8, :] = 0
    for x in ((pg < 150).sum(0) > 0.55 * h).nonzero()[0]:
        hand[:, max(0, x - 7):x + 8] = 0

    hand = cv2.morphologyEx(hand, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(hand, 8)
    keep = np.zeros_like(hand)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 30:
            keep[lab == i] = 255
    return keep


def tight_box(mask, region, pad=10):
    x0, y0, x1, y1 = region
    sub = mask[y0:y1, x0:x1]
    ys, xs = np.nonzero(sub)
    if len(ys) == 0:
        return None
    return (x0 + xs.min() - pad, y0 + ys.min() - pad,
            x0 + xs.max() + pad, y0 + ys.max() + pad)


def save_png(warped_bgr, mask, box, name, black=False):
    h, w = mask.shape
    x0, y0, x1, y1 = box
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(w - 1, x1), min(h - 1, y1)
    alpha = mask[y0:y1 + 1, x0:x1 + 1]
    if black:
        rgb = np.zeros((alpha.shape[0], alpha.shape[1], 3), np.uint8)
    else:
        rgb = cv2.cvtColor(warped_bgr[y0:y1 + 1, x0:x1 + 1], cv2.COLOR_BGR2RGB)
    img = Image.fromarray(np.dstack([rgb, alpha]), "RGBA")
    if UPSCALE != 1.0:
        img = img.resize((int(img.width * UPSCALE), int(img.height * UPSCALE)), Image.LANCZOS)
    img.save(os.path.join(DEST, name))
    print("  %s  %dx%d px  ≈ %.0f×%.0f mm" % (name, img.width, img.height,
                                              img.width / (DPI * UPSCALE) * 25.4,
                                              img.height / (DPI * UPSCALE) * 25.4))
    return img


def main():
    os.makedirs(DEST, exist_ok=True)
    doc = pymupdf.open(os.path.join(OUT, "申请表.pdf"))
    digital = render_digital(doc, PAGE_NO - 1)
    h, w = digital.shape[:2]

    bgr = cv2.imread(os.path.join(SRC, PHOTO))
    pil = ImageOps.exif_transpose(Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)))
    photo = cv2.cvtColor(np.array(pil), cv2.COLOR_RGB2BGR)

    src = np.float32([[PAGE_RECT[0], PAGE_RECT[1]], [PAGE_RECT[2], PAGE_RECT[1]],
                      [PAGE_RECT[2], PAGE_RECT[3]], [PAGE_RECT[0], PAGE_RECT[3]]])
    dst = np.float32(CORNERS) * (photo.shape[1] / 900.0)
    Hinv = np.linalg.inv(cv2.getPerspectiveTransform(src, dst))
    warped = cv2.warpPerspective(photo, Hinv, (w, h), flags=cv2.INTER_LINEAR,
                                 borderMode=cv2.BORDER_CONSTANT, borderValue=255)

    mask = build_mask(digital, warped)
    tiles = []
    for name, (region, pad) in REGIONS.items():
        box = tight_box(mask, region, pad)
        if box is None:
            print("  %s 未找到笔迹，跳过" % name)
            continue
        print("  %s bbox %s" % (name, box))
        tiles.append(save_png(warped, mask, box, name))

    name, region, pad = COMBINED
    box = tight_box(mask, region, pad)
    if box:
        tiles.append(save_png(warped, mask, box, name))

    box = tight_box(mask, REGIONS["签名_胡原铭.png"][0], 4)
    if box:
        save_png(warped, mask, box, "签名_胡原铭_纯黑.png", black=True)

    pw = max(t.width for t in tiles) + 60
    ph = sum(t.height + 26 for t in tiles) + 30
    sheet = Image.new("RGB", (pw, ph), "white")
    y = 30
    for t in tiles:
        sheet.paste(t, (30, y), t)
        y += t.height + 26
    sheet.save(os.path.join(DEST, "_预览_白底.png"))
    print("预览 -> _预览_白底.png")
    doc.close()


if __name__ == "__main__":
    main()