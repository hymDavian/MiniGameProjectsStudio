import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import io
import _kitcfg as kit
# -*- coding: utf-8 -*-
"""
给新的申请表 PDF（新流水号）重新贴上已有手写笔迹，并合并身份证页，产出可直接上传的 5 页 PDF。

原理：旧「清晰版」第 3 页 = 旧申请表矢量页 + 手写笔迹（已验证像素级对齐）。
因此 手写层 = 旧清晰版p3 − 旧申请表p3（灰度差），再把该手写层按整页坐标贴到新申请表p3，
不依赖照片透视，也不再需要重新对齐。

用法：python tools/resign-form.py
"""

import fitz
import numpy as np
from PIL import Image

ROOT = kit.project_root()
CP = kit.copyright_dir(ROOT)

OLD_PDF = os.path.join(CP, kit.pick("old"))
OLD_CLEAR = os.path.join(CP, kit.pick("clear"))
NEW_PDF = os.path.join(CP, kit.pick("new"))
ID_PDF = os.path.join(CP, kit.pick("id"))
OUT = os.path.join(CP, kit.pick("out"))

DPI = 200
PAGE_IDX = 2          # 第 3 页
MM = 72 / 25.4
CARD_W = 100 * MM
CARD_H = CARD_W * 54 / 85.6


def render(path, idx):
    d = fitz.open(path)
    pm = d[idx].get_pixmap(dpi=DPI)
    return np.frombuffer(pm.samples, dtype=np.uint8).reshape(pm.height, pm.width, pm.n)[:, :, :3].copy()


def ink_layer():
    old = render(OLD_PDF, PAGE_IDX).astype(np.int16)
    clr = render(OLD_CLEAR, PAGE_IDX).astype(np.int16)
    g_old = old.mean(axis=2)
    g_clr = clr.mean(axis=2)
    diff = g_old - g_clr                      # 正数 = 该处被手写变暗
    # 允许轻微抗锯齿噪声
    alpha = np.clip((diff - 6) / 55.0, 0, 1)
    # 去掉零星噪点（3x3 均值滤波，无 scipy 依赖）
    k = np.ones((3, 3), dtype=np.float32) / 9.0
    pad = np.pad(alpha.astype(np.float32), 1, mode="edge")
    h, w = alpha.shape
    smooth = np.zeros_like(alpha, dtype=np.float32)
    for dy in range(3):
        for dx in range(3):
            smooth += k[dy, dx] * pad[dy:dy + h, dx:dx + w]
    alpha = smooth
    alpha[alpha < 0.18] = 0
    # 只保留「手抄承诺 / 签名 / 身份证号 / 日期」区域，屏蔽表格线与页面边缘的微差
    h, w = alpha.shape
    box = np.zeros_like(alpha, dtype=bool)
    box[1230:1700, 60:min(w, 1580)] = True
    alpha[~box] = 0
    rgb = clr.astype(np.uint8)
    print("墨迹像素占比 %.3f%%" % (100.0 * (alpha > 0).mean()))
    out = np.dstack([rgb, (alpha * 255).astype(np.uint8)])
    img = Image.fromarray(out, "RGBA")
    return img


def id_page():
    src = Image.open(r"C:/Users/60175/Downloads/IMG_3501.PNG").convert("RGB")
    g = np.asarray(src.convert("L"))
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
    merged = []
    for b in bands:
        if merged and b[0] - merged[-1][1] < 60:
            merged[-1] = (merged[-1][0], b[1])
        else:
            merged.append(b)
    cards = []
    for y0, y1 in merged:
        cols = mask[y0:y1].sum(axis=0) > (y1 - y0) * 0.02
        xs = np.where(cols)[0]
        if len(xs) == 0:
            continue
        pad = 12
        cards.append(src.crop((max(0, int(xs[0]) - pad), max(0, y0 - pad),
                               min(src.width, int(xs[-1]) + 1 + pad), min(src.height, y1 + pad))))
    cards.sort(key=lambda c: c.size[0])
    page = fitz.open()
    p = page.new_page(width=595.28, height=841.92)
    p.insert_textbox(fitz.Rect(0, 60, 595.28, 100), "身份证复印件",
                     fontname="china-s", fontsize=18, align=1)
    p.insert_textbox(fitz.Rect(0, 100, 595.28, 130), "（正、反面｜著作权人：胡原铭）",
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
    ink = ink_layer()
    ink_path = os.path.join(CP, "_ink_layer.png")
    ink.save(ink_path)

    out = fitz.open(NEW_PDF)
    p3 = out[PAGE_IDX]
    p3.insert_image(fitz.Rect(0, 0, p3.rect.width, p3.rect.height), filename=ink_path)
    out.insert_pdf(id_page())
    out.set_metadata({"title": "猩红之约 V1.0 软件著作权登记 申请表及身份证（含手写签章）",
                      "author": "胡原铭"})
    out.save(OUT, garbage=4, deflate=True)
    d = fitz.open(OUT)
    print("输出:", OUT, "页数:", d.page_count, "%.2f MB" % (os.path.getsize(OUT) / 1048576))
    for i in range(d.page_count):
        d[i].get_pixmap(dpi=90).save(os.path.join(CP, "_out_p%d.png" % (i + 1)))


if __name__ == "__main__":
    main()