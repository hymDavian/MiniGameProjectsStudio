# -*- coding: utf-8 -*-
"""把 shared/copyright/assets 里的手写笔迹贴到《暗黑回响》申请表第 3 页签名区。

输入：copyright/申请表_2026R11L4636585.pdf（空白申请表 4 页）
输出：copyright/签章页_申请表_胡原铭_2026R11L4636585.pdf（贴好笔迹的 4 页）
坐标单位为 PDF pt（595.32 x 841.92），按 200dpi 渲染实测。
"""
import os
import fitz

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CP = os.path.join(ROOT, "copyright")
ASSETS = r"G:\MyProjects\agent-work\MiniGameProjects\shared\copyright\assets"

SRC = os.path.join(CP, "申请表_2026R11L4636585.pdf")
OUT = os.path.join(CP, "签章页_申请表_胡原铭_2026R11L4636585.pdf")

# (素材, 目标 Rect(x0, y0, x1, y1))
INKS = [
    # 承诺语手抄：提示行下方空白区，占满内宽
    ("手抄承诺_胡原铭.png", fitz.Rect(24, 431, 544, 471)),
    # 签名：申请人（自然人）签名：横线上方
    ("签名_胡原铭_纯黑.png", fitz.Rect(449, 487, 492, 506)),
    # 身份证号：身份证号码：横线上方
    ("身份证号_胡原铭.png", fitz.Rect(449, 506, 535, 523)),
]


def main():
    doc = fitz.open(SRC)
    page = doc[2]  # 第 3 页签名页
    for name, rect in INKS:
        path = os.path.join(ASSETS, name)
        page.insert_image(rect, filename=path, keep_proportion=True)
        print("贴入", name, rect)
    doc.save(OUT, garbage=4, deflate=True)
    print("输出", OUT, "页数", doc.page_count)
    # 渲染预览
    pix = doc[2].get_pixmap(dpi=150)
    pix.save(os.path.join(CP, ".tmp", "signed-p3.png"))


if __name__ == "__main__":
    main()
