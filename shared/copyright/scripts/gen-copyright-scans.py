import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _kitcfg as kit
# -*- coding: utf-8 -*-
"""把手机拍摄的签章页/申请表/身份证照片整理成可直接上传的 PDF。

- 自动应用 EXIF 方向；第 2 页（IMG_3506）额外逆时针旋转 90 度纠正
- 自动裁掉过大的白边（身份证扫描件尤其明显）
- 统一按 A4 排版，居中留边
"""
import pymupdf
from PIL import Image, ImageOps

ROOT = kit.project_root()
OUT = kit.copyright_dir(ROOT)
SRC = kit.src_dir()

SIGN_PAGES = [
    ("IMG_3507.JPG", 0),    # 申请表 第1页：软件基本信息、著作权人
    ("IMG_3506.JPG", 0),    # 申请表 第2页：权利说明、鉴别材料、软硬件、功能特点
    ("IMG_3505.JPG", 0),    # 申请表 第3页：办理方式、代理人、手抄承诺、签名
    ("IMG_3502.JPG", 0),    # 申请表 第4页：材料清单、签名
]
ID_IMAGES = ["IMG_3501.PNG"]

A4_W, A4_H = pymupdf.paper_size("a4")
MARGIN = 18  # pt


def load(path, angle):
    im = Image.open(os.path.join(SRC, path))
    im = ImageOps.exif_transpose(im).convert("RGB")
    if angle:
        im = im.rotate(angle, expand=True)
    return im


def autocrop_white(im, pad=30, threshold=248):
    mask = im.convert("L").point(lambda v: 255 if v >= threshold else 0)
    box = mask.getbbox()  # 非白区域
    if not box:
        return im
    left, top, right, bottom = box
    left, top = max(left - pad, 0), max(top - pad, 0)
    right, bottom = min(right + pad, im.width), min(bottom + pad, im.height)
    if (right - left) < im.width * 0.4 or (bottom - top) < im.height * 0.4:
        return im
    return im.crop((left, top, right, bottom))


def add_page(doc, im, tmp, jpeg_quality=85, max_edge=1700):
    im.thumbnail((max_edge, max_edge), Image.LANCZOS)
    im.save(tmp, format="JPEG", quality=jpeg_quality, optimize=True, progressive=True)
    page = doc.new_page(width=A4_W, height=A4_H)
    iw, ih = im.size
    max_w, max_h = A4_W - 2 * MARGIN, A4_H - 2 * MARGIN
    scale = min(max_w / iw, max_h / ih)
    w, h = iw * scale, ih * scale
    rect = pymupdf.Rect((A4_W - w) / 2, (A4_H - h) / 2, (A4_W + w) / 2, (A4_H + h) / 2)
    page.insert_image(rect, filename=tmp)


def main():
    tmp = os.path.join(OUT, "_tmp_page.jpg")

    sign_pdf = os.path.join(OUT, "签章页_申请表_胡原铭_20261212.pdf")
    doc = pymupdf.open()
    for name, angle in SIGN_PAGES:
        im = load(name, angle)
        im = autocrop_white(im)
        add_page(doc, im, tmp)
    doc.set_metadata({"title": "猩红之约 软著登记 签章页与申请表"})
    doc.save(sign_pdf, garbage=4, deflate=True)
    print("签章页 PDF：%d 页 -> %s" % (doc.page_count, sign_pdf))
    doc.close()

    id_pdf = os.path.join(OUT, "身份证复印件_胡原铭.pdf")
    doc = pymupdf.open()
    for name in ID_IMAGES:
        im = load(name, 0)
        im = autocrop_white(im)
        add_page(doc, im, tmp, jpeg_quality=92)
    doc.set_metadata({"title": "猩红之约 软著登记 身份证复印件"})
    doc.save(id_pdf, garbage=4, deflate=True)
    print("身份证 PDF：%d 页 -> %s" % (doc.page_count, id_pdf))
    doc.close()

    if os.path.exists(tmp):
        os.remove(tmp)


if __name__ == "__main__":
    main()