import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _kitcfg as kit
# -*- coding: utf-8 -*-
"""把照片里的手写笔迹搬到原始 PDF 的干净页面上。

1) 用表格外框的四个角点做透视校正，照片展平到 PDF 页面坐标系；
2) 展平照片里"深色、且 PDF 处没有印刷内容"的像素即手写笔迹；
3) 干净 PDF 页面 + 笔迹 = 清爽版签章页。
四个角点由表格边框线实测得到，可微调。
"""
import json
import sys
import numpy as np
import cv2
import pymupdf
from PIL import Image, ImageOps

ROOT = kit.project_root()
OUT = kit.copyright_dir(ROOT)
SRC = kit.src_dir()
DPI = 200
CFG_PATH = os.path.join(OUT, "_align.json")

# corners: 照片里表格外框四角，单位为"照片宽 900 时的像素"
DEFAULT = {
    "3": {"photo": "IMG_3505.JPG", "page_rect": [46, 271, 1608, 1562],
          "corners": [[78.6, 149.4], [843.3, 149.4], [843.3, 773.3], [78.6, 773.3]]},
    "4": {"photo": "IMG_3502.JPG", "mode": "scan",
          "crop": [0.085, 0.028, 0.935, 0.972]},
}


def load_cfg():
    if os.path.exists(CFG_PATH):
        with open(CFG_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return DEFAULT


def render_page(doc, idx):
    pm = doc[idx].get_pixmap(dpi=DPI)
    arr = np.frombuffer(pm.samples, dtype=np.uint8).reshape(pm.height, pm.width, pm.n)
    return cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR if pm.n == 4 else cv2.COLOR_RGB2BGR)


def warp_photo(photo_bgr, cfg):
    x1, y1, x2, y2 = cfg["page_rect"]
    src = np.float32([[x1, y1], [x2, y1], [x2, y2], [x1, y2]])
    scale = photo_bgr.shape[1] / 900.0
    dst = np.float32(cfg["corners"]) * scale
    H = cv2.getPerspectiveTransform(src, dst)
    return np.linalg.inv(H)


def composite(digital_bgr, photo_bgr, Hinv, ink_th=125, dilate=7):
    h, w = digital_bgr.shape[:2]
    pw = cv2.warpPerspective(photo_bgr, Hinv, (w, h), flags=cv2.INTER_LINEAR,
                             borderMode=cv2.BORDER_CONSTANT, borderValue=255)
    pg = cv2.cvtColor(pw, cv2.COLOR_BGR2GRAY)
    dg = cv2.cvtColor(digital_bgr, cv2.COLOR_BGR2GRAY)

    ink = (pg < ink_th).astype(np.uint8) * 255
    printed = cv2.dilate((dg < 200).astype(np.uint8) * 255, np.ones((dilate, dilate), np.uint8))
    hand = cv2.subtract(ink, printed)

    # 去掉展平照片里残留的表格长横线/竖线
    h, w = pg.shape
    rows = ((pg < 150).sum(1) > 0.55 * w).nonzero()[0]
    cols = ((pg < 150).sum(0) > 0.55 * h).nonzero()[0]
    for y in rows:
        hand[max(0, y - 6):y + 7, :] = 0
    for x in cols:
        hand[:, max(0, x - 6):x + 7] = 0

    hand = cv2.morphologyEx(hand, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(hand, 8)
    keep = np.zeros_like(hand)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 30:
            keep[lab == i] = 255
    hand = keep
    print("  笔迹像素 %d" % int((hand > 0).sum()))

    layer = Image.fromarray(cv2.cvtColor(pw, cv2.COLOR_BGR2RGB)).convert("RGBA")
    layer.putalpha(Image.fromarray(hand).convert("L"))
    base = Image.fromarray(cv2.cvtColor(digital_bgr, cv2.COLOR_BGR2RGB)).convert("RGBA")
    return Image.alpha_composite(base, layer).convert("RGB"), pw, hand


def scan_clean(photo_bgr, crop, page_size):
    """把拍照件做成"扫描件"：裁到纸张、压平底色、提对比，居中放到 A4 上。"""
    h, w = photo_bgr.shape[:2]
    x1, y1, x2, y2 = [int(round(v * (w if i % 2 == 0 else h))) for i, v in enumerate(crop)]
    page = photo_bgr[y1:y2, x1:x2]
    g = cv2.cvtColor(page, cv2.COLOR_BGR2GRAY).astype(np.float32)
    bg = cv2.GaussianBlur(g, (0, 0), 45)
    flat = np.clip(g / np.maximum(bg, 1) * 245.0, 0, 255)
    flat = np.clip((flat - 25) * 1.30, 0, 255).astype(np.uint8)

    pw, ph = page_size
    inner = int(pw * 0.92), int(ph * 0.94)
    scale = min(inner[0] / float(flat.shape[1]), inner[1] / float(flat.shape[0]))
    nw, nh = int(flat.shape[1] * scale), int(flat.shape[0] * scale)
    img = cv2.resize(flat, (nw, nh), interpolation=cv2.INTER_AREA)
    canvas = np.full((ph, pw), 255, np.uint8)
    ox, oy = (pw - nw) // 2, (ph - nh) // 2
    canvas[oy:oy + nh, ox:ox + nw] = img
    return cv2.cvtColor(canvas, cv2.COLOR_GRAY2BGR)


def ink_only(patch_bgr, th=130):
    """从裁切块里取深色笔迹，返回 RGBA。"""
    g = cv2.cvtColor(patch_bgr, cv2.COLOR_BGR2GRAY)
    m = (g < th).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m, 8)
    keep = np.zeros_like(m)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 25:
            keep[lab == i] = 255
    img = Image.fromarray(cv2.cvtColor(patch_bgr, cv2.COLOR_BGR2RGB)).convert("RGBA")
    img.putalpha(Image.fromarray(keep).convert("L"))
    return img


def paste_scaled(base_rgba, src_rgba, target):
    tx, ty, tw = target
    k = tw / float(src_rgba.width)
    dst = src_rgba.resize((max(1, int(src_rgba.width * k)), max(1, int(src_rgba.height * k)),
                           ), Image.LANCZOS)
    base_rgba.alpha_composite(dst, (int(tx), int(ty)))


def main():
    cfg_all = load_cfg()
    sel = [a for a in sys.argv[1:] if not a.startswith("--")] or sorted(cfg_all)
    src_pdf = os.path.join(OUT, "申请表.pdf")
    out_pdf = os.path.join(OUT, "签章页_申请表_胡原铭_20261212_清晰版.pdf")
    doc = pymupdf.open(src_pdf)
    pages = {i: render_page(doc, i) for i in range(doc.page_count)}

    for key in sel:
        idx = int(key) - 1
        cfg = cfg_all[key]
        bgr = cv2.imread(os.path.join(SRC, cfg["photo"]))
        pil = ImageOps.exif_transpose(Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)))
        photo_bgr = cv2.cvtColor(np.array(pil), cv2.COLOR_RGB2BGR)
        print("第 %d 页 (%s)" % (idx + 1, cfg["photo"]))
        if cfg.get("mode") == "scan":
            hh, ww = pages[idx].shape[:2]
            pages[idx] = scan_clean(photo_bgr, cfg["crop"], (ww, hh))
            cv2.imwrite(os.path.join(OUT, "_m%d.png" % (idx + 1)), pages[idx])
            continue
        if cfg.get("mode") == "crop":
            base = Image.fromarray(cv2.cvtColor(pages[idx], cv2.COLOR_BGR2RGB)).convert("RGBA")
            for name in ("copy", "sign"):
                x1, y1, x2, y2 = cfg["boxes"][name]
                patch = photo_bgr[y1:y2, x1:x2]
                blk = ink_only(patch)
                print("   %s 笔迹像素 %d" % (name, int((np.array(blk)[:, :, 3] > 0).sum())))
                tx, ty, tw = cfg["targets"][name]
                if name == "sign":
                    tx = tx - tw
                paste_scaled(base, blk, (tx, ty, tw))
            pages[idx] = cv2.cvtColor(np.array(base.convert("RGB")), cv2.COLOR_RGB2BGR)
            cv2.imwrite(os.path.join(OUT, "_m%d.png" % (idx + 1)), pages[idx])
            continue
        Hinv = warp_photo(photo_bgr, cfg)
        merged, pw, hand = composite(pages[idx], photo_bgr, Hinv)
        pages[idx] = cv2.cvtColor(np.array(merged), cv2.COLOR_RGB2BGR)
        cv2.imwrite(os.path.join(OUT, "_m%d.png" % (idx + 1)), pages[idx])
        cv2.imwrite(os.path.join(OUT, "_w%d.png" % (idx + 1), ), pw)

    out = pymupdf.open()
    tmp = os.path.join(OUT, "_merge.png")
    for idx in range(doc.page_count):
        Image.fromarray(cv2.cvtColor(pages[idx], cv2.COLOR_BGR2RGB)).save(tmp)
        p = out.new_page(width=doc[idx].rect.width, height=doc[idx].rect.height)
        p.insert_image(p.rect, filename=tmp)
    out.set_metadata({"title": "猩红之约 软件著作权登记申请表（签章）"})
    out.save(out_pdf, garbage=4, deflate=True)
    print("输出 %d 页 -> %s" % (out.page_count, out_pdf))
    out.close(); doc.close()
    if os.path.exists(tmp):
        os.remove(tmp)


if __name__ == "__main__":
    main()