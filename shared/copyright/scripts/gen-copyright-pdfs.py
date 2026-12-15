import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _kitcfg as kit
# -*- coding: utf-8 -*-
"""生成软件著作权登记所需的两份材料：
1) 源程序鉴别材料（前连续30页 + 后连续30页，共60页，页眉含软件名称/版本/页码/总页数）
2) 文档鉴别材料（用户手册，页眉同样含软件名称/版本/页码）

用法： python tools/gen-copyright-pdfs.py
"""
import glob
import math

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.pdfgen import canvas
from reportlab.platypus import (BaseDocTemplate, Frame, PageTemplate, Paragraph,
                                Spacer, Image, Table, TableStyle, PageBreak, KeepTogether)

ROOT = kit.project_root()
OUT_DIR = os.path.join(ROOT, "copyright")
os.makedirs(OUT_DIR, exist_ok=True)

SOFT_NAME = "猩红之约"
VERSION = "V1.0"

pdfmetrics.registerFont(UnicodeCIDFont("STSong-Light"))
CN = "STSong-Light"
MONO = "Courier"

PAGE_W, PAGE_H = A4


# ---------------------------------------------------------------- 源程序材料
def source_files():
    files = ["index.html", "style.css", "client.js", "logic.js"]
    files += sorted(os.path.relpath(p, ROOT).replace("\\", "/")
                    for p in glob.glob(os.path.join(ROOT, "kits", "*.js")))
    files += sorted(os.path.relpath(p, ROOT).replace("\\", "/")
                    for p in glob.glob(os.path.join(ROOT, "object-editor", "**", "*.*"), recursive=True)
                    if p.lower().endswith((".js", ".html", ".css")))
    return [f for f in files if os.path.isfile(os.path.join(ROOT, f))]


def source_lines():
    lines = []
    for rel in source_files():
        lines.append("/* ==================== %s ==================== */" % rel)
        with open(os.path.join(ROOT, rel), "r", encoding="utf-8", errors="replace") as fh:
            for raw in fh.read().splitlines():
                lines.append(raw.replace("\t", "    ").rstrip())
        lines.append("")
    return lines


def draw_mixed(c, x, y, text, size):
    """ASCII 用 Courier，中文用宋体，逐段推进，保证缩进对齐。"""
    while text:
        idx = 0
        is_ascii = text[0].isascii()
        while idx < len(text) and text[idx].isascii() == is_ascii:
            idx += 1
        chunk, text = text[:idx], text[idx:]
        font = MONO if is_ascii else CN
        c.setFont(font, size if is_ascii else size + 0.6)
        c.drawString(x, y, chunk)
        x += pdfmetrics.stringWidth(chunk, font, size if is_ascii else size + 0.6)


def build_source_pdf():
    lines = source_lines()
    per_page = 50
    total_pages = math.ceil(len(lines) / per_page)
    pages = list(range(total_pages))
    keep = pages[:30] + pages[-30:] if total_pages > 60 else pages

    out = os.path.join(OUT_DIR, "%s_%s_源程序.pdf" % (SOFT_NAME, VERSION))
    c = canvas.Canvas(out, pagesize=A4)
    c.setTitle("%s %s 源程序" % (SOFT_NAME, VERSION))

    for seq, page_index in enumerate(keep, start=1):
        # 页眉
        c.setFont(CN, 9)
        c.drawString(56, PAGE_H - 42, "%s %s" % (SOFT_NAME, VERSION))
        c.drawRightString(PAGE_W - 56, PAGE_H - 42, "第 %d 页 / 共 %d 页" % (page_index + 1, total_pages))
        c.setLineWidth(0.5)
        c.setStrokeColor(colors.black)
        c.line(56, PAGE_H - 48, PAGE_W - 56, PAGE_H - 48)

        y = PAGE_H - 68
        chunk = lines[page_index * per_page:(page_index + 1) * per_page]
        for line in chunk:
            if line:
                draw_mixed(c, 56, y, line[:150], 7.2)
            y -= 13.2
        c.showPage()

    c.save()
    return out, len(lines), total_pages


# ---------------------------------------------------------------- 用户手册
BODY = ParagraphStyle("body", fontName=CN, fontSize=10.5, leading=17,
                      firstLineIndent=21, spaceAfter=6, alignment=TA_LEFT)
H1 = ParagraphStyle("h1", fontName=CN, fontSize=16, leading=26, spaceBefore=10,
                    spaceAfter=10, alignment=TA_LEFT)
H2 = ParagraphStyle("h2", fontName=CN, fontSize=12.5, leading=20, spaceBefore=8,
                    spaceAfter=6)
CAP = ParagraphStyle("cap", fontName=CN, fontSize=9, leading=14, alignment=TA_CENTER,
                     textColor=colors.HexColor("#444444"), spaceAfter=12)
BUL = ParagraphStyle("bul", parent=BODY, firstLineIndent=0, leftIndent=18,
                     bulletIndent=6, spaceAfter=3)


def P(t):
    return Paragraph(t, BODY)


def H(t, level=1):
    return Paragraph(t, H1 if level == 1 else H2)


def B(t):
    return Paragraph(t, BUL, bulletText="·")


def IMG(path, width=430):
    from PIL import Image as PILImage
    with PILImage.open(path) as im:
        w, h = im.size
    return Image(path, width=width, height=width * h / w)


def TABLE(rows, widths):
    data = [[Paragraph(str(cell), ParagraphStyle("c", fontName=CN, fontSize=9, leading=13)) for cell in row]
            for row in rows]
    tb = Table(data, colWidths=widths, repeatRows=1)
    tb.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#888888")),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFEFEF")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return tb


def manual_story():
    s = []
    s.append(Spacer(1, 150))
    s.append(Paragraph("%s" % SOFT_NAME, ParagraphStyle("t1", fontName=CN, fontSize=34, leading=48, alignment=TA_CENTER)))
    s.append(Spacer(1, 12))
    s.append(Paragraph("用户手册", ParagraphStyle("t2", fontName=CN, fontSize=24, leading=36, alignment=TA_CENTER)))
    s.append(Spacer(1, 24))
    s.append(Paragraph("版本号：%s" % VERSION, ParagraphStyle("t3", fontName=CN, fontSize=12, leading=22, alignment=TA_CENTER)))
    s.append(Paragraph("软件分类：应用软件（游戏软件）", ParagraphStyle("t4", fontName=CN, fontSize=12, leading=22, alignment=TA_CENTER)))
    s.append(Paragraph("运行平台：浏览器 / 移动端网页 / 小游戏平台", ParagraphStyle("t5", fontName=CN, fontSize=12, leading=22, alignment=TA_CENTER)))
    s.append(PageBreak())

    s.append(H("目录"))
    for item in ["一、软件概述", "二、运行环境", "三、安装与启动", "四、界面说明",
                 "五、基础操作", "六、小队与角色成长", "七、装备与背包", "八、铁匠铺与经济系统",
                 "九、任务与契约", "十、难度、头目与突围", "十一、结算、评级与战报",
                 "十二、存档、设置与音频", "十三、适龄提示与健康游戏", "十四、常见问题", "十五、版本记录",
                 "附录：术语表"]:
        s.append(Paragraph(item, ParagraphStyle("toc", fontName=CN, fontSize=11, leading=22, leftIndent=24)))
    s.append(PageBreak())

    s.append(H("一、软件概述"))
    s.append(P("《%s》是一款 3D 体素风格的小队动作角色扮演游戏，运行于支持 WebGL 的浏览器与移动端网页环境，"
               "也可打包投放到小游戏平台。玩家操控由三名英雄组成的小队，在四个章节的战役地图中推进主线，"
               "通过即时战斗击败敌人、拾取并合成装备、分配属性与技能点，逐步强化小队并挑战章节头目。" % SOFT_NAME))
    s.append(P("软件采用无插件的纯前端架构：三维场景使用 WebGL 实时渲染，关卡由程序化地形与体素模型生成，"
               "音效与背景音乐由程序合成并与战斗事件绑定；全部玩法数据由项目内的数据表驱动，"
               "可在可视化对象编辑器中调整数值而无需修改程序代码。"))
    s.append(P("软件主要特色如下："))
    s.append(B("即时动作战斗：普通攻击、四个主动技能、冲刺闪避与受击反馈构成完整的战斗循环；"))
    s.append(B("小队养成：三名英雄定位不同，可分配属性点与技能点，形成差异化的输出与生存路线；"))
    s.append(B("随机装备：六个装备槽配合随机词条与品质，装备强度在每次掉落时独立生成；"))
    s.append(B("长线目标：四个章节、四个挑战头目、无尽波次突围模式与功绩徽章墙提供持续游玩动机；"))
    s.append(B("多端适配：同一套代码可在桌面浏览器与移动端触屏环境运行，并按设备性能自动调整渲染档位。"))

    s.append(H("二、运行环境"))
    s.append(H("2.1 硬件环境", 2))
    s.append(TABLE([["项目", "最低配置", "推荐配置"],
                    ["处理器", "双核 2.0GHz", "四核 2.5GHz 及以上"],
                    ["内存", "2GB", "4GB 及以上"],
                    ["显卡", "支持 WebGL 1.0 的集成显卡", "支持 WebGL 2.0 的独立显卡"],
                    ["存储", "无需安装，浏览器缓存约 10MB", "同左"],
                    ["显示", "1280×720", "1920×1080 或移动端全屏"]], [70, 160, 180]))
    s.append(Spacer(1, 10))
    s.append(H("2.2 软件环境", 2))
    s.append(P("操作系统：Windows 10/11、macOS 12 及以上、Android 8.0 及以上、iOS 13 及以上。"
               "浏览器：Chrome 90 及以上、Edge 90 及以上、Safari 15 及以上，需开启 WebGL 与 JavaScript。"
               "软件不依赖任何服务器端组件，首次加载完成后可离线运行（排行榜等平台能力除外）。"))

    s.append(H("三、安装与启动"))
    s.append(P("软件为网页形态，无需安装。启动方式有三种："))
    s.append(B("浏览器直接访问：在地址栏输入部署地址，页面加载完成后自动进入启动画面；"))
    s.append(B("小游戏平台：在平台内搜索游戏名称，点击即可启动，首次启动会下载资源包；"))
    s.append(B("本地运行：解压发布包后，用静态服务器托管目录（例如 node tools/serve.mjs 4177），再访问对应地址。"))
    s.append(P("首次进入会显示标题画面与“开始游戏”按钮，点击后进入大厅。若此前存在存档，大厅会恢复上次的英雄等级、"
               "装备与任务进度。"))

    s.append(H("四、界面说明"))
    s.append(P("游戏界面分为大厅界面与战斗界面两类。大厅用于养成与准备，战斗界面用于即时应战。"))
    s.append(H("4.1 大厅界面", 2))
    lobby = os.path.join(ROOT, "build", "hupu", "screens", "01-lobby.png")
    if os.path.exists(lobby):
        s.append(IMG(lobby, 420))
        s.append(Paragraph("图 1  大厅界面：左上为英雄信息，中部为功能入口，底部为页签", CAP))
    s.append(P("大厅界面自上而下分为四个区域：顶部显示英雄头像、等级、生命与经验条；左侧为功能按钮组，"
               "包括突围、记事、功绩与说明；中部为背包、商店、铁匠、任务等主要入口；底部为页签栏，"
               "可在背包、商店、铁匠、任务之间切换。右上角显示金币与血印两种货币的当前数量。"))
    s.append(H("4.2 战斗界面", 2))
    battle = os.path.join(ROOT, "build", "hupu", "screens", "02-battle.png")
    if os.path.exists(battle):
        s.append(IMG(battle, 420))
        s.append(Paragraph("图 2  战斗界面：左下为移动摇杆，右下为技能键，左上为生命与技能冷却", CAP))
    s.append(P("战斗界面左上角显示当前生命、护盾与技能冷却；左下角为移动摇杆（桌面端可用键盘代替）；"
               "右下角为普通攻击键与四个技能键；左侧中部为消耗品快捷栏，可直接点击使用药水；"
               "屏幕上方显示当前任务目标与敌人数量，进入头目战后切换为头目血条。"))

    s.append(H("4.3 背包界面", 2))
    s.append(P("背包界面左侧为六个装备槽与英雄模型，右侧为共享背包网格。装备槽为空时显示灰色剪影，"
               "已穿戴的装备显示对应图标与品质描边。点击任意格位会弹出详情面板，列出基础属性、"
               "随机词条与等级要求，并提供“穿戴”“出售”“丢弃”三个操作按钮。"))
    s.append(P("背包顶部提供筛选与排序：可按槽位筛选，按品质或获得时间排序；底部显示当前占用格位与上限，"
               "接近上限时以红色提示，避免战斗后掉落无处存放。"))
    s.append(H("4.4 商店界面", 2))
    s.append(P("商店分为购买与出售两个页签。购买页按章节出售消耗品、材料与基础装备，价格随章节推进提高；"
               "出售页展示背包内可出售的物品，并给出折价后的金币数量。金币不足时购买按钮置灰，"
               "鼠标悬停会提示还差多少金币。"))
    s.append(H("4.5 铁匠铺界面", 2))
    s.append(P("铁匠铺以配方卡片的形式呈现，每张卡片包含产出装备图标、所需材料格、消耗金币与产出范围。"
               "材料格内显示“已有/所需”的数量，缺少材料时整格去色。点击“锻造”后播放合成动画，"
               "成功后新装备直接进入背包并高亮提示。"))
    s.append(H("4.6 任务与记事", 2))
    s.append(P("任务面板列出当前主线、支线契约与种族枢纽任务，每条显示目标描述、进度计数与奖励。"
               "“记事”入口保存已完成的关键事件与剧情摘要，方便中途离开后回顾进度。"))
    s.append(H("4.7 功绩与说明", 2))
    badges = os.path.join(ROOT, "build", "hupu", "screens", "03-badges.png")
    if os.path.exists(badges):
        s.append(IMG(badges, 420))
        s.append(Paragraph("图 3  功绩界面：按章节陈列徽章，未解锁显示为暗色", CAP))
    s.append(P("功绩界面以徽章墙的形式展示达成情况，共 23 项成就，按章节与类型分组；"
               "已解锁徽章显示彩色字形与名称，未解锁显示暗色轮廓与达成条件。“说明”入口提供操作指引、"
               "技能说明与常见问题，可在战斗中随时打开查阅。"))

    s.append(H("五、基础操作"))
    s.append(TABLE([["操作", "桌面端", "移动端"],
                    ["移动", "W / A / S / D", "左下摇杆拖动"],
                    ["普通攻击", "鼠标左键", "攻击键"],
                    ["技能 1~4", "数字键 1 / 2 / 3 / 4 或点击技能图标", "技能键"],
                    ["冲刺", "空格", "冲刺键"],
                    ["使用消耗品", "点击快捷栏图标或按 Q", "点击快捷栏图标"],
                    ["打开背包", "B", "点击底部署签"],
                    ["暂停", "Esc", "点击右上暂停"]], [80, 200, 130]))
    s.append(Spacer(1, 8))
    s.append(P("攻击会自动锁定角色前方一定角度内的最近敌人，命中判定包含扇形范围与命中容差，"
               "移动端会在连续点击时自动微调朝向，避免小屏操作下频繁打空。"))

    s.append(H("六、小队与角色成长"))
    s.append(P("小队由三名英雄组成，分别偏向近战爆发、均衡防御与远程法术。每名英雄拥有独立的等级、"
               "属性点与技能点，切换英雄不会重置进度。"))
    s.append(H("6.1 属性", 2))
    s.append(TABLE([["属性", "作用"],
                    ["生命", "决定可承受伤害的上限，归零则战斗失败"],
                    ["攻击", "影响普通攻击与技能的伤害基数"],
                    ["防御", "按比例减免受到的伤害"],
                    ["暴击", "影响暴击发生率与暴击伤害倍率"],
                    ["攻速", "影响普通攻击动作的速度"],
                    ["移速", "影响角色移动与闪避的灵活性"]], [80, 330]))
    s.append(Spacer(1, 8))
    s.append(H("6.2 升级与加点", 2))
    s.append(P("击败敌人与完成任务获得经验，经验满值后等级提升，同时获得属性点与技能点。"
               "属性点可在角色面板中分配到上述六项属性；技能点用于学习或升级四个技能位上的技能。"
               "技能升级会提高伤害系数、缩短冷却或增加附加效果，界面中会给出升级前后的数值对比。"))

    s.append(H("6.3 技能一览", 2))
    s.append(P("三名英雄各有四个主动技能，技能消耗法力并受冷却限制。技能伤害与角色属性挂钩，"
               "升级技能可提高伤害系数或缩短冷却。"))
    s.append(TABLE([["英雄", "技能", "冷却", "法力", "作用"],
                    ["林川（剑客）", "斩空波", "1.5 秒", "18", "向前挥出剑气，直线范围伤害"],
                    ["林川（剑客）", "音速剑", "2.7 秒", "22", "短时间提升攻速并附加连击"],
                    ["林川（剑客）", "剑反击", "2.3 秒", "16", "格挡后反击，对近身敌人造成额外伤害"],
                    ["林川（剑客）", "衔月斩", "3.7 秒", "40", "终结技，对扇形范围造成高额伤害"],
                    ["凯恩（重装）", "重锤震地", "1.8 秒", "20", "砸地产生冲击波，附带短暂僵直"],
                    ["凯恩（重装）", "鼓舞", "2.3 秒", "16", "为全队提供攻击加成"],
                    ["凯恩（重装）", "裂地击", "1.7 秒", "18", "向前突进并击退敌人"],
                    ["凯恩（重装）", "天神下凡", "4.0 秒", "45", "短时间获得减伤与伤害提升"],
                    ["奥林（法师）", "奥术弹", "1.2 秒", "14", "快速弹射的单体法术伤害"],
                    ["奥林（法师）", "霜环", "1.7 秒", "18", "以自身为中心的范围伤害并减速"],
                    ["奥林（法师）", "火焰雨", "2.0 秒", "26", "在目标区域持续造成伤害"],
                    ["奥林（法师）", "法力盾", "3.0 秒", "30", "吸收伤害的护盾，破碎时反弹"]], [70, 70, 55, 45, 190]))
    s.append(Spacer(1, 8))

    s.append(H("七、装备与背包"))
    s.append(P("装备分为武器、盾牌、护甲、靴子、戒指、徽记六个槽位，每件装备拥有品质、基础属性与随机词条。"
               "品质越高，基础属性与词条数量越多。"))
    s.append(TABLE([["槽位", "主要影响"],
                    ["武器", "攻击力、暴击、攻速"],
                    ["盾牌", "格挡、防御、生命"],
                    ["护甲", "防御、生命，按重量分为重甲、中甲、轻甲"],
                    ["靴子", "移速、闪避"],
                    ["戒指", "暴击、元素加成"],
                    ["徽记", "技能强化与特殊效果"]], [80, 330]))
    s.append(Spacer(1, 8))
    s.append(P("背包为全队共享，格位有限。点击装备可查看详情并与当前装备对比，确认后穿戴；"
               "不需要的装备可以出售换取金币，或在铁匠铺作为合成材料消耗。背包内提供一键整理与筛选功能，"
               "可按槽位、品质排序。"))

    s.append(H("7.2 装备词条一览", 2))
    s.append(P("装备掉落时会随机附加词条，词条与槽位有关联：武器偏攻击，护甲偏防御与生命，靴子偏移速，"
               "戒指与徽记偏暴击与对精英加成。当前版本词条池共 16 条，部分词条仅在特定槽位出现。"))
    s.append(TABLE([["词条", "效果", "常见槽位"],
                    ["锋利", "提高攻击力", "武器"],
                    ["坚韧", "提高防御力", "盾牌、护甲"],
                    ["轻盈", "提高移动速度", "靴子"],
                    ["抗魔", "提高法术抗性", "盾牌、护甲"],
                    ["猎魔", "提高对精英与头目的伤害", "武器、戒指"],
                    ["体魄", "提高生命上限", "护甲、项链位装备"],
                    ["不摧", "大幅提高生命上限，降低移速", "重甲"],
                    ["锐眼", "提高暴击率", "武器、戒指"],
                    ["破心", "提高暴击伤害", "武器、戒指"],
                    ["汲血", "攻击回复生命", "武器、徽记"],
                    ["血誓", "提高攻击力，附带少量生命消耗", "徽记"],
                    ["壁垒", "受到伤害时获得短暂减伤", "盾牌"],
                    ["疾行", "冲刺后短时间提高移速", "靴子"],
                    ["镇魂", "提高法术抗性并降低控制时长", "徽记"],
                    ["斩将", "对头目额外增伤", "戒指"],
                    ["护心", "生命低于 30% 时提高防御", "护心类装备"]], [80, 230, 120]))
    s.append(Spacer(1, 8))
    s.append(P("同一件装备的词条数量由品质决定，品质越高词条越多。血印可用于重抽词条，"
               "重抽前界面会显示新旧词条的对比，确认后替换。"))

    s.append(H("八、铁匠铺与经济系统"))
    s.append(P("铁匠铺按配方消耗材料与指定装备，合成更高品质的装备。配方卡片会显示所需材料、"
               "消耗的金币以及成功后的产出范围，材料不足时对应材料格会变灰提示。"))
    s.append(P("软件包含两种货币：金币通过战斗掉落、出售装备与完成任务获得，用于商店购买与合成消耗；"
               "血印通过章节首通、功绩解锁与每日奖励获得，用于重抽装备词条与解锁特殊配方。"
               "所有货币与产出均在本机存档中记录，不涉及充值。"))

    s.append(H("九、任务与契约"))
    s.append(P("任务系统由三层构成：主线任务推动章节剧情并解锁新地图；支线契约由地图中的角色发布，"
               "完成后给予装备与货币奖励；种族枢纽任务在章节之间提供额外的挑战目标。"
               "任务面板会显示目标、进度与奖励，地图上以标记指引目标位置，完成时即时结算。"))

    s.append(H("9.1 章节结构", 2))
    s.append(TABLE([["章节", "场景", "初息难度基准等级", "关卡目标"],
                    ["第一章", "暮村与村外林地", "5 级", "清理村口敌人，护送村民，击败首个精英"],
                    ["第二章", "断桥与河谷", "12 级", "修复断桥通路，抵御夜袭，取得关卡钥匙"],
                    ["第三章", "矿坑与熔炉", "20 级", "深入矿坑采集材料，对抗熔炉守卫"],
                    ["第四章", "祭坛与王座", "28 级", "破解祭坛机关，挑战章节头目"]], [55, 105, 95, 175]))
    s.append(Spacer(1, 8))
    s.append(P("章节之间通过种族枢纽任务衔接，枢纽任务提供额外的材料与血印奖励，"
               "并解锁下一难度的进入条件。通关第四章后开放更高难度的完整战役。"))

    s.append(H("十、难度、头目与突围"))
    s.append(H("10.1 难度档位", 2))
    s.append(TABLE([["难度", "解锁条件", "章节基准等级（一至四章）", "特点"],
                    ["血契·初息", "默认开放", "5 / 12 / 20 / 28", "敌方属性为标准值，适合首次通关"],
                    ["血契·噩梦", "通关第四章后解锁", "36 / 42 / 48 / 54", "敌方生命与伤害提高、刷新更密、掉落品质提升"],
                    ["血契·地狱", "通关噩梦第四章后解锁", "60 / 68 / 76 / 85", "在噩梦基础上附加专属机制与精英护盾"]], [80, 110, 120, 150]))
    s.append(Spacer(1, 8))
    s.append(H("10.2 头目与突围", 2))
    s.append(P("每个章节末尾设有一个挑战头目，拥有多段技能与阶段变化，击败后解锁下一章。"
               "突围模式为无尽波次玩法，敌人强度随波次递增，每五波出现精英或头目，"
               "记录最高波次并计入功绩墙。"))

    s.append(H("十一、结算、评级与战报"))
    s.append(P("战斗结束（胜利或失败）后进入结算界面，显示击杀数、用时、获得金币与经验，"
               "并按完成度给出 S / A / B / C 评级。评级影响额外奖励的倍率。"
               "结算界面提供“生成战报”按钮，可将本次战绩以图片形式保存或分享到支持的平台；"
               "平台不支持分享时，软件会自动降级为本地保存。"))

    s.append(H("11.1 评级规则", 2))
    s.append(P("评级由击杀完成度、用时、受伤次数与是否死亡四项加权计算，界面上会同时列出各项得分，"
               "让玩家清楚知道差距在哪里。"))
    s.append(TABLE([["评级", "表现说明", "奖励倍率"],
                    ["S", "完成全部目标、用时短且未死亡", "金币与经验额外加成"],
                    ["A", "完成全部目标，存在少量失误", "金币与经验小幅加成"],
                    ["B", "完成主要目标，但用时较长或有死亡", "无额外加成"],
                    ["C", "仅完成部分目标或多次失败", "奖励按基础结算"]], [55, 250, 130]))
    s.append(Spacer(1, 8))
    s.append(H("11.2 战报分享", 2))
    s.append(P("战报卡片包含章节、难度、评级、击杀数、用时与获得的金币，可保存为图片。"
               "软件按平台能力依次尝试系统分享、平台分享接口、复制文本与本地下载四级降级方案，"
               "保证在任何环境下都能留下记录。"))

    s.append(H("十二、存档、设置与音频"))
    s.append(P("软件采用浏览器本地存储自动存档，每次进入大厅、完成任务或更换装备时写入。"
               "清除浏览器数据会重置进度。设置界面可调整音乐与音效音量、画面质量（自动/高/中/低）、"
               "摇杆灵敏度与是否显示受击数字。画面质量设为自动时，软件按实时帧率动态调整渲染档位。"))
    s.append(P("音频由程序合成：界面点击、普攻、命中、暴击、技能与头目出场均有独立音效，"
               "背景音乐按章节切换。若设备静音或浏览器禁止自动播放，首次点击后会自动恢复播放。"))

    s.append(H("十三、适龄提示与健康游戏"))
    s.append(P("本软件适龄提示为 12 周岁以上。游戏含有卡通风格的战斗与打击表现，不含血腥写实画面、"
               "不含赌博与付费抽奖内容，不含任何形式的充值入口。"))
    s.append(P("软件在启动画面与设置页展示健康游戏忠告，并内置连续游玩提醒：单次连续游玩达到 45 分钟时，"
               "界面会弹出休息提示，建议玩家起身活动并适当休息。"))

    s.append(H("十四、常见问题"))
    s.append(TABLE([["问题", "处理方式"],
                    ["页面黑屏或提示不支持 WebGL", "更新浏览器到最新版本，或在设置中开启硬件加速后刷新页面"],
                    ["没有声音", "检查设备音量与浏览器标签页是否静音；首次点击画面后音频才会启动"],
                    ["操作卡顿、帧率低", "在设置中把画面质量改为“中”或“低”，关闭其他占用显卡的页面"],
                    ["进度丢失", "确认未清理浏览器站点数据；更换浏览器或设备不会同步存档"],
                    ["技能无法释放", "检查技能是否处于冷却，或技能点未学习该技能"],
                    ["装备无法穿戴", "检查等级要求与槽位类型；部分装备限定特定英雄"]], [150, 260]))
    s.append(Spacer(1, 8))

    s.append(H("十五、版本记录"))
    s.append(TABLE([["版本", "说明"],
                    ["V1.0", "首个正式版本：四章战役、三名英雄、六槽装备与词条、铁匠与商店、"
                             "三档难度、四个挑战头目、突围模式、功绩墙、评级与战报、音频与多端适配"]], [60, 350]))
    s.append(PageBreak())
    s.append(H("附录：术语表"))
    s.append(TABLE([["术语", "含义"],
                    ["体素", "由立方体单元构成的三维模型，软件的角色、地形与道具均以体素拼装"],
                    ["小队", "玩家同时操控的三名英雄，可在战斗中切换"],
                    ["血契", "难度体系的名称，分为初息、噩梦、地狱三档"],
                    ["词条", "装备上随机附加的属性效果"],
                    ["血印", "高级货币，用于重抽词条与解锁特殊配方"],
                    ["契约", "支线任务的称呼，由地图中的角色发布"],
                    ["枢纽", "章节之间的中转区域，提供额外任务与补给"],
                    ["突围", "无尽波次挑战模式"],
                    ["功绩", "成就系统，达成后在徽章墙显示"],
                    ["结算", "战斗结束后的结果统计与评级界面"],
                    ["对象编辑器", "项目内置的可视化数据编辑工具，用于调整数值与内容表"],
                    ["渲染档位", "画面质量分级，软件按设备性能自动切换"]], [80, 330]))
    s.append(Spacer(1, 12))
    s.append(P("附注：本手册所述界面、数值与流程对应软件 %s 版本；后续版本如有调整，"
               "以软件内实际显示为准。" % VERSION))
    return s


def build_manual_pdf():
    out = os.path.join(OUT_DIR, "%s_%s_用户手册.pdf" % (SOFT_NAME, VERSION))

    def deco(c, doc):
        c.saveState()
        c.setFont(CN, 9)
        c.drawString(56, PAGE_H - 42, "%s %s 用户手册" % (SOFT_NAME, VERSION))
        c.drawRightString(PAGE_W - 56, PAGE_H - 42, "第 %d 页" % doc.page)
        c.setLineWidth(0.5)
        c.line(56, PAGE_H - 48, PAGE_W - 56, PAGE_H - 48)
        c.restoreState()

    doc = BaseDocTemplate(out, pagesize=A4,
                          leftMargin=56, rightMargin=56, topMargin=64, bottomMargin=56,
                          title="%s %s 用户手册" % (SOFT_NAME, VERSION))
    frame = Frame(56, 56, PAGE_W - 112, PAGE_H - 120, id="normal")
    doc.addPageTemplates([PageTemplate(id="main", frames=[frame], onPage=deco)])
    doc.build(manual_story())
    return out


if __name__ == "__main__":
    src, n_lines, n_pages = build_source_pdf()
    print("源程序：%d 行，共 %d 页，已输出 %s" % (n_lines, n_pages, src))
    man = build_manual_pdf()
    print("用户手册已输出 %s" % man)