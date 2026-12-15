import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import io
import _kitcfg as kit
# -*- coding: utf-8 -*-
"""
把「申请表 4 页（已手写签章）」+「身份证复印件」合并成一个 5 页 A4 PDF，
供中国版权保护中心 R11 平台一次性上传。

用法：python tools/merge-submission-pdf.py
输入：
  copyright/签章页_申请表_胡原铭_20261212_清晰版.pdf   4 页
  C:/Users/60175/Downloads/IMG_3501.PNG                身份证正反面原图
输出：
  copyright/猩红之约_申请表及身份证_胡原铭.pdf          5 页
"""

import fitz  # PyMuPDF
import numpy as np
from PIL import Image

ROOT = kit.project_root()
CP = kit.copyright_dir(ROOT)

FORM = os.path.join(CP, kit.pick("form"))
ID_SRC = os.path.join(kit.src_dir(), kit.pick("id_photo"))
OUT = os.path.join(CP, kit.pick("out"))

MM = 72 / 25.4
CARD_W = 100 * MM          # 身份证卡宽 100mm（宽高比 85.6:54）
CARD_H = CARD_W * 54 / 85.6


def card_crops(path):
    """从白底扫描里自动切出上下两张身份证卡。"""
    im = Image.open(path).convert("RGB")
    g = np.asarray(im.convert("L"))
    mask = g < 242
    rows = mask.sum(axis=1) > g.shape[1] * 0.005
    bands, start = [], None
    for y, v in enumerate(rows):
        if v and start is None:
            start = y
        elif not v and start is not None:
            if y - start > 100:
                bands.append((start, y))
            start = None
    if start is not None and len(rows) - start > 100:
        bands.append((start, len(rows)))
    # 合并过近的带
    merged = []
    for b in bands:
        if merged and b[0] - merged[-1][1] < 60:
            merged[-1] = (merged[-1][0], b[1])
        else:
            merged.append(list(b))
            merged[-1] = (merged[-1][0], merged[-1][1])
    boxes = []
    for y0, y1 in merged:
        cols = mask[y0:y1].sum(axis=0) > (y1 - y0) * 0.02
        xs = np.where(cols)[0]
        if len(xs) == 0:
            continue
        x0, x1 = int(xs[0]), int(xs[-1]) + 1
        pad = 12
        boxes.append((max(0, x0 - pad), max(0, y0 - pad),
                      min(im.width, x1 + pad), min(im.height, y1 + pad)))
    boxes.sort(key=lambda b: b[1])
    return [im.crop(b) for b in boxes[:2]]


def id_page():
    cards = card_crops(ID_SRC)
    print("身份证卡数量:", len(cards), [c.size for c in cards])
    page = fitz.open()
    p = page.new_page(width=595.28, height=841.92)
    # 标题
    p.insert_textbox(fitz.Rect(0, 60, 595.28, 100), "身份证复印件",
                     fontname="china-s", fontsize=18, align=1)
    p.insert_textbox(fitz.Rect(0, 100, 595.28, 130),
                     "（正、反面｜著作权人：胡原铭）",
                     fontname="china-s", fontsize=10.5, align=1)
    top = (841.92 - (CARD_H * len(cards) + 14 * MM * (len(cards) - 1))) / 2 + 30
    x = (595.28 - CARD_W) / 2
    for i, c in enumerate(cards):
        y = top + i * (CARD_H + 14 * MM)
        rect = fitz.Rect(x, y, x + CARD_W, y + CARD_H)
        buf = io.BytesIO()
        c.save(buf, format="PNG")
        p.insert_image(rect, stream=buf.getvalue())
        p.draw_rect(rect, color=(0.6, 0.6, 0.6), width=0.6)
    return page


def main():
    out = fitz.open()
    out.insert_pdf(fitz.open(FORM))
    out.insert_pdf(id_page())
    out.set_metadata({"title": "猩红之约 V1.0 软件著作权登记 申请表及身份证",
                      "author": "胡原铭"})
    out.save(OUT, garbage=4, deflate=True)
    d = fitz.open(OUT)
    print("输出:", OUT, "页数:", d.page_count,
          "%.2f MB" % (os.path.getsize(OUT) / 1048576))


if __name__ == "__main__":
    main()