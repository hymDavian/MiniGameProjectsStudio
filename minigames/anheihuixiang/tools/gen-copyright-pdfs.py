# -*- coding: utf-8 -*-
"""生成《暗黑回响 V1.0》软件著作权登记所需的两份鉴别材料：
1) 源程序鉴别材料（前连续 30 页 + 后连续 30 页，共 60 页，页眉含软件名称/版本/页码/总页数）
2) 文档鉴别材料（用户手册，页眉同样含软件名称/版本/页码）

用法： python tools/gen-copyright-pdfs.py
输出： copyright/ 目录下
"""
import os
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
                                Spacer, Image, Table, TableStyle, PageBreak)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "copyright")
os.makedirs(OUT_DIR, exist_ok=True)

SOFT_NAME = "暗黑回响"
VERSION = "V1.0"

pdfmetrics.registerFont(UnicodeCIDFont("STSong-Light"))
CN = "STSong-Light"
MONO = "Courier"

PAGE_W, PAGE_H = A4


# ---------------------------------------------------------------- 源程序材料
def _is_skipped(rel):
    """排除自测回归脚本与类型声明文件，只保留业务程序源码。"""
    if rel.startswith("src/self-test/"):
        return True
    base = os.path.basename(rel)
    if base.endswith(".d.ts") or base.endswith(".d.mts"):
        return True
    return False


def source_files():
    files = ["index.html"]
    for ext in ("*.js", "*.mjs", "*.ts", "*.mts"):
        files += sorted(
            os.path.relpath(p, ROOT).replace("\\", "/")
            for p in glob.glob(os.path.join(ROOT, "src", "**", ext), recursive=True)
        )
    files = sorted(set(files))
    return [f for f in files if not _is_skipped(f) and os.path.isfile(os.path.join(ROOT, f))]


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
                 "五、基础操作", "六、职业与技能", "七、副属性加点", "八、装备系统",
                 "九、符文、宝石与符文之语", "十、地牢、怪物与掉落", "十一、回响祝福构筑",
                 "十二、营地、余烬商店与余烬服务", "十三、周常裂隙、挑战榜与回响手册",
                 "十四、存档与角色槽", "十五、适龄提示与健康游戏", "十六、常见问题与版本记录",
                 "附录：术语表"]:
        s.append(Paragraph(item, ParagraphStyle("toc", fontName=CN, fontSize=11, leading=22, leftIndent=24)))
    s.append(PageBreak())

    # 一、概述
    s.append(H("一、软件概述"))
    s.append(P("《%s》是一款暗黑风格的单机刷宝动作角色扮演游戏（ARPG），运行于支持 WebGL 的浏览器与移动端网页环境，"
               "也可打包投放到小游戏平台。玩家在灰烬营地整备后进入随机生成的地牢，从法师、圣骑士、狂战士、德鲁伊"
               "四个职业中选择远征者，通过走位、技能循环与自动普攻击败怪物，拾取不同品阶的装备、符文与宝石，"
               "挑战层间守门者 Boss，逐层深入。" % SOFT_NAME))
    s.append(P("软件采用纯前端架构：三维场景基于 Three.js 实时渲染，初始化失败时自动降级为 Canvas 2D；"
               "玩法数据由项目内配置表驱动，技能、装备、词缀、怪物与祝福均可在数据层调整而无需改动主程序。"))
    s.append(P("软件主要特色如下："))
    s.append(B("四职业差异化成长：法师、圣骑士、狂战士、德鲁伊定位分明，每个职业拥有四个主动技能，且技能预留两套分支；"))
    s.append(B("随机地牢：每次进入重新生成房间、走廊、火把、装饰、怪物分布与 Boss，包含三种主题地形；"))
    s.append(B("刷宝构筑：六阶品阶装备、随机词缀、33 种符文、六类宝石与符文之语相互搭配，配合回响祝福三选一形成流派；"))
    s.append(B("长线目标：周常裂隙、挑战榜单、回响手册收集轨与无尽层数提供持续游玩动机；"))
    s.append(B("多端适配：同一套代码可在桌面浏览器与移动端横屏触屏环境运行，并按设备性能调整渲染档位。"))

    # 二、运行环境
    s.append(H("二、运行环境"))
    s.append(H("2.1 硬件环境", 2))
    s.append(TABLE([["项目", "最低配置", "推荐配置"],
                    ["处理器", "双核 2.0GHz", "四核 2.5GHz 及以上"],
                    ["内存", "2GB", "4GB 及以上"],
                    ["显卡", "支持 WebGL 1.0 的集成显卡", "支持 WebGL 2.0 的独立显卡"],
                    ["存储", "无需安装，浏览器缓存约 15MB", "同左"],
                    ["显示", "1280×720", "1920×1080 或移动端横屏全屏"]], [70, 160, 180]))
    s.append(Spacer(1, 10))
    s.append(H("2.2 软件环境", 2))
    s.append(P("操作系统：Windows 10/11、macOS 12 及以上、Android 8.0 及以上、iOS 13 及以上。"
               "浏览器：Chrome 90 及以上、Edge 90 及以上、Safari 15 及以上，需开启 JavaScript 与 WebGL。"
               "游戏主流程在本地运行，排行榜、云存档、广告与内购等平台能力以接入的小游戏平台为准。"))

    # 三、安装与启动
    s.append(H("三、安装与启动"))
    s.append(P("软件为网页形态，无需安装。启动方式有三种："))
    s.append(B("浏览器直接访问：在地址栏输入部署地址，页面加载完成后自动进入启动画面；"))
    s.append(B("小游戏平台：在平台内搜索游戏名称，点击即可启动，首次启动会下载资源包；"))
    s.append(B("本地运行：解压发布包后用静态服务器托管目录，再访问对应地址。"))
    s.append(P("启动与每次远征都会显示真实加载阶段、已处理/总项、成功/失败数与耗时；模型解析与首帧完成后才进入游戏。"
               "游戏采用横屏布局，竖屏时会显示“请横屏游玩”提示并暂停玩法，避免旋转设备时被怪物击杀。"
               "若此前存在存档，主菜单会恢复上次的角色、等级、装备与进度。"))

    # 四、界面说明
    s.append(H("四、界面说明"))
    s.append(H("4.1 灰烬营地", 2))
    s.append(P("营地是独立于地牢的固定布局区域，用于整备与补给。营地界面包含角色信息、背包与仓库、"
               "余烬商店、回响手册、周常裂隙与角色槽管理等入口；离开营地后进入随机地牢。"))
    s.append(H("4.2 地牢战斗界面", 2))
    s.append(P("战斗界面左上角显示生命、法力与技能冷却；左下角为移动摇杆（桌面端可用键盘代替）；"
               "右下角为攻击球与四个技能键；顶部提供背包、角色、营地、帮助与音效入口；底部中央为经验条。"
               "屏幕上方显示当前目标与敌人数量，进入 Boss 战后切换为 Boss 血条。"))
    s.append(H("4.3 背包与仓库", 2))
    s.append(P("背包为 10×5 单格网格，每件装备占一格；装备栏共 10 格：头盔、项链、胸甲、武器、盾牌、"
               "手套、腰带、靴子与两枚戒指。仓库分为一般仓库、堆叠物与公共库三部分：一般仓库保留装备，"
               "堆叠物集中存放符文与宝石，公共库为账号级跨角色共享容器。"))
    s.append(H("4.4 商店与手册", 2))
    s.append(P("余烬商店使用余烬币兑换祝福、仓库扩容、角色槽与余烬服务；回响手册展示图鉴、首杀与挑战层进度，"
               "并按收集进度兑换称号、头像框与传送门颜色等展示外观。"))

    # 五、基础操作
    s.append(H("五、基础操作"))
    s.append(TABLE([["操作", "桌面端", "移动端"],
                    ["移动", "W / A / S / D 或方向键", "左下摇杆拖动"],
                    ["普通攻击", "鼠标左键或空格", "按住攻击球"],
                    ["技能 1~4", "数字键 1 / 2 / 3 / 4 或点击技能图标", "右下技能键"],
                    ["治疗 / 法力药水", "Z / X", "点击左下药水栏"],
                    ["拾取 / 交互", "F", "点击拾取按钮"],
                    ["背包 / 角色 / 营地", "I / C / B", "点击顶部对应入口"],
                    ["关闭面板", "Esc", "点击遮罩或返回"]], [80, 200, 130]))
    s.append(Spacer(1, 8))
    s.append(P("自动普攻规则：近战敌人进入普攻范围时，角色自动朝向并攻击最近的无遮挡敌人；法师自动朝向屏幕内"
               "已照亮且无遮挡的最近敌人。移动与主动技能仍由玩家手动操作；按住攻击球、鼠标左键或空格可手动指定"
               "普攻方向，手动方向优先。生命低于 30% 且有可用治疗药水时会自动使用一瓶；蓝量不足释放技能时，"
               "先尝试一瓶法力药水再重新检查是否足够。"))

    # 六、职业与技能
    s.append(H("六、职业与技能"))
    s.append(P("四名职业各有独立的基础属性、被动定位与四个主动技能。技能点每级获得 1 点，可在技能旁的加号上"
               "学习或升级；40 级为技能点池上限（四技能各 10 级共 40 点），41 级起升级改为获得副属性点。"))
    s.append(TABLE([["职业", "定位", "被动特点"],
                    ["法师", "远程元素爆发 / 控场 / 位移", "元素亲和：按最大法力百分比持续回蓝，并获得全元素穿透"],
                    ["圣骑士", "灵光 / 防御 / 控制 / 克制亡灵", "信仰牧歌：自带全抗与对亡灵伤害，持盾格挡"],
                    ["狂战士", "物理爆发 / 回旋 / 怒吼", "血战：残血时穿透、增伤与吸血提升，濒死可短暂不屈"],
                    ["德鲁伊", "法术物理混合 / 召唤", "林地协同：狼群命中按比例回血，增伤强化召唤物"]], [60, 170, 180]))
    s.append(Spacer(1, 8))
    s.append(H("6.1 技能一览", 2))
    s.append(TABLE([["职业", "主动技能", "作用"],
                    ["法师", "炎爆术 / 霜环 / 雷链 / 闪现", "火球范围爆炸、寒霜减速、闪电连锁、瞬移脱离包围"],
                    ["圣骑士", "曜光矢 / 灵光切换 / 破阵冲 / 圣辉壁垒", "穿透圣光箭、切换威能/坚壁/净界光环、冲锋眩晕、短时护盾"],
                    ["狂战士", "血怒 / 回旋斩 / 威慑怒吼 / 饮血", "攻速移速增伤、旋转挥砍、眩晕降伤怒吼、暴击暴伤提升"],
                    ["德鲁伊", "唤灵狼群 / 熔火喷发 / 棘缚 / 古木守望", "召唤幽狼、地面熔岩爆发、荆棘定身、生命上限与回复召唤物"]], [60, 150, 200]))
    s.append(Spacer(1, 8))
    s.append(P("每个主动技能预留第二分支，分支调整技能类型、元素与结算方式，例如法师炎爆可走向引导锥形的地狱火、"
               "霜环可走向地面暴风雪；技能等级受装备上的“所有技能/职业技能”加成。"))

    # 七、副属性
    s.append(H("七、副属性加点"))
    s.append(P("41 级起每级获得 1 点副属性点，在角色面板的“副属性加点”悬浮窗内分配；营地与地牢内均可调整，"
               "地牢内分配后立即刷新战斗属性。可用余烬币兑换洗点服务，清空后全额返还。"))
    s.append(TABLE([["类别", "副属性", "效果"],
                    ["生存", "体魄 / 灵泉 / 铁壁 / 抗性 / 气息", "最大生命、最大法力、防御、全抗、跑动体力上限"],
                    ["进攻", "重击 / 猎首 / 嗜血", "暴击伤害、对首领与精英伤害、吸血"],
                    ["功能", "轻身 / 寻宝", "移动速度、魔法装备寻找"]], [60, 170, 180]))

    # 八、装备
    s.append(H("八、装备系统"))
    s.append(H("8.1 品阶", 2))
    s.append(P("装备品阶分为：普通（白/灰）、精良（白）、魔法（蓝）、稀有（黄）、套装（绿）、暗金（金）。"
               "颜色不是绝对强弱：魔法/稀有装备的词缀组合与变量可能超过普通暗金；符文之语可在白色/灰色底材上"
               "定制出顶级装备。"))
    s.append(TABLE([["品阶", "词缀数量", "特点"],
                    ["魔法", "1～2 条", "随机前缀或后缀"],
                    ["稀有", "3～6 条", "前缀/后缀各最多 3 条"],
                    ["套装", "固定词缀", "数值在变量范围内浮动"],
                    ["暗金", "固定词缀", "数值在变量范围内浮动"]], [80, 120, 210]))
    s.append(Spacer(1, 8))
    s.append(H("8.2 词缀与变量", 2))
    s.append(P("词缀包含生命、法力、伤害、增强伤害、防御、增强防御、四系抗性、全抗、攻速、施法、移速、暴击、"
               "暴伤、魔法装备寻找、金币寻找、生命/法力回复、对亡灵伤害、格挡、伤害减免、光照与技能等级等。"
               "部分武器/防具存在无形概率，基础伤害或防御提高但无法修理；魔法及以上头盔有概率附带照亮范围加成。"))

    # 九、符文宝石
    s.append(H("九、符文、宝石与符文之语"))
    s.append(H("9.1 宝石", 2))
    s.append(P("宝石共六类：红宝石、蓝宝石、黄玉、翡翠、钻石、骷髅；每类分碎裂、瑕疵、普通、无瑕、完美五级，"
               "可镶嵌到装备孔中。"))
    s.append(H("9.2 符文", 2))
    s.append(P("符文从低阶到高阶共 33 种，越高阶掉落权重越低；插入孔中提供属性，并参与符文之语判定。"
               "镶嵌菜单直接列出当前可用的符文与宝石，成功填孔才扣减一份，失败不扣。"))
    s.append(H("9.3 符文之语（示例）", 2))
    s.append(TABLE([["名称", "符文顺序", "底材", "主要效果"],
                    ["萌芽", "星砂 + 火印", "法杖", "+1 技能、火焰伤害、施法速度、火抗"],
                    ["淬锋", "星砂 + 烬纹", "剑/斧/钉锤", "增强伤害、攻速、暴击"],
                    ["潜影", "毒枝 + 风髓", "胸甲", "移速、施法、防御、毒抗"],
                    ["灵息", "毒枝+冰魄+雷骨+血契", "剑/盾", "+2 技能、施法、法力、全抗"],
                    ["远见", "火印+星砂+毒枝+日曜", "法杖/长柄", "+1 技能、法力回复、魔法装备寻找"],
                    ["和鸣", "疾影 + 风髓", "盾", "格挡、全抗、魔法装备寻找、防御"],
                    ["巨力", "血契 + 星砂", "剑/斧/钉锤", "增强伤害、暴击、生命"],
                    ["秘闻", "雷骨 + 日曜", "头盔", "+1 技能、电抗、法力、回复"],
                    ["烟幕", "幽砾 + 月华", "胸甲", "全抗、防御、移速"],
                    ["墨蚀", "冰魄 + 生息 + 幽砾", "钉锤", "增强伤害、暴击、减伤"]], [55, 130, 100, 130]))
    s.append(Spacer(1, 8))
    s.append(H("9.4 秘法熔炉", 2))
    s.append(TABLE([["合成类型", "配方"],
                    ["宝石升级", "3 颗同类型同等级宝石 → 1 颗更高一级"],
                    ["符文升级", "3 枚相同符文 → 1 枚下一阶符文"],
                    ["稀有重铸", "稀有装备 + 2 颗完美宝石 → 同底材新词缀"],
                    ["打孔", "白色/灰色无孔装备 + 1 符文 + 1 完美宝石 → 1～3 孔"],
                    ["暗金转化", "5 件稀有装备 + 2 颗完美宝石 → 随机暗金"]], [100, 310]))

    # 十、地牢怪物掉落
    s.append(H("十、地牢、怪物与掉落"))
    s.append(H("10.1 主题地形", 2))
    s.append(TABLE([["主题", "层数", "环境特征"],
                    ["暮林湖岸", "1～2 层", "青绿湖岸与绿草苔石"],
                    ["秋林湿地", "3～4 层", "灰绿沼泽、枯草与暗赭枫冠"],
                    ["月影林泽", "5 层以上", "靛紫深潭、枯树剪影、发光蘑菇与魂火"]], [90, 90, 230]))
    s.append(Spacer(1, 8))
    s.append(H("10.2 怪物类型", 2))
    s.append(P("怪物分为普通怪、强化怪（蓝名）与精英怪（金名，带 1～2 条精英词缀）。精英词缀包括狂暴、坚硬、"
               "冰冷强化、火焰强化、闪电强化、吸血、幻影与召唤者。层间守门者 Boss 包括骷髅王阿兹拉尔、"
               "腐化树魔格罗姆、深渊领主卡戎，具备扇形弹幕、范围重击、召唤小怪、冲锋或根须等技能。"))
    s.append(H("10.3 掉落与死亡", 2))
    s.append(P("普通怪以金币、药水与白/蓝装为主；精英与 Boss 显著提高魔法、稀有、套装与暗金概率。精英必掉 2 件，"
               "Boss 掉 3 件且首件保底稀有及以上；符文与宝石独立掉落，越靠近高层权重越高。死亡损失 10% 金币，"
               "装备、仓库、等级与已解锁层数保留，可回营地再次远征。"))

    # 十一、祝福
    s.append(H("十一、回响祝福构筑"))
    s.append(P("每次下楼或经过祝福祭坛时，会从回响祝福中三选一，选定后不可替换。祝福按稀有度分为普通、稀有、"
               "史诗、传说四档，高阶祝福包含更多词条与更高预算。"))
    s.append(TABLE([["类别", "祝福词条示例"],
                    ["进攻", "锋刃（伤害）、猎心（暴击几率）、断骨（暴击伤害）、疾风（攻击速度）、吟唱（施法速度）、"
                             "回转（冷却缩减）、饮血（吸血）、斩尽（处决阈值）、破甲（忽略物理减伤）、破军（对精英/Boss 伤害）"],
                    ["防御", "铁壁（受到伤害降低）、格挡（格挡几率）、闪身（闪避几率）、守誓（全抗）"],
                    ["生存", "厚血（最大生命）、深泉（最大法力）、续燃（生命回复）、静流（法力回复）、药引（药水恢复量）、"
                             "不灭（免死一次）"],
                    ["功能", "踏影（移动速度）、裂影（额外投射物）、贯日（穿透）、雷引（连锁目标）、回响（技能范围）"]], [60, 350]))

    # 十二、营地商店服务
    s.append(H("十二、营地、余烬商店与余烬服务"))
    s.append(P("余烬币为营地内使用的受保护货币，可通过平台充值档位购买，或每日观看激励视频获得（每账号每日有上限，"
               "完整观看才发放）。余烬币只能单向购买，不能兑换回平台货币；余额与权益由服务端账户维护，"
               "本地存档只缓存已同步的权益表现。"))
    s.append(TABLE([["兑换项", "说明"],
                    ["余烬祝福", "限时内提高魔法装备寻找"],
                    ["仓库扩容", "一般仓库永久增加格位"],
                    ["角色槽", "每次永久增加 1 个角色槽位，最多扩充到 6 个"],
                    ["符文服务", "随机高阶符文或自选低阶符文"],
                    ["打孔服务", "对无孔白色/精良底材随机打孔或打到满孔"],
                    ["装备铸造", "指定部位与底材类型，随机生成蓝色或金色装备"]], [100, 310]))
    s.append(P("购买流程先展示商品名称、数量、价格与取消入口，确认后才调用支付；到账以服务端资产为准，"
               "待确认订单保留查询入口，不重复下单。玩家间交易在当前版本未开放。"))

    # 十三、周常/榜单/手册
    s.append(H("十三、周常裂隙、挑战榜与回响手册"))
    s.append(H("13.1 周常裂隙", 2))
    s.append(P("每 3 天刷新 3 个周期目标，例如通关若干层地牢、击杀指定数量精英与 Boss 等；完成后回营地领取金币与"
               "拾烬者经验，并附带一个主题小加成。周常不做签到，也不改变怪物与掉落表。"))
    s.append(H("13.2 挑战榜", 2))
    s.append(P("挑战榜接入平台云端排行榜，提供三个稳定榜单：最深层数（越高越靠前）、最快通关（用时越短越靠前）、"
               "单局祝福数（越多越靠前）。当前平台不校验单机存档真实性，榜单统一表述为展示型榜单。"))
    s.append(H("13.3 回响手册", 2))
    s.append(P("回响手册为免费收集轨：回响点来自图鉴新发现、守门者首杀、周常完成与挑战层首通；"
               "可兑换称号、头像框、传送门颜色等固定外观。外观只影响展示，不改任何属性，不接付费轨。"))

    # 十四、存档
    s.append(H("十四、存档与角色槽"))
    s.append(P("软件使用项目隔离的浏览器本地存储，保存角色职业、等级、经验、技能点、技能等级、金币、药水、背包、"
               "装备、仓库、已解锁层数、击杀/死亡统计与最佳掉落。默认提供 3 个角色槽，每个槽位独立保存自己的"
               "角色、装备、仓库、金币与进度，可扩充至 6 个；新建角色只写入选中的空槽位，不会覆盖其他角色。"
               "旧版单角色存档会自动迁移到 1 号槽位。地牢本身不持久化，每次进入或继续都会生成新地图。"))

    # 十五、适龄
    s.append(H("十五、适龄提示与健康游戏"))
    s.append(P("本软件适龄提示为 12 周岁以上。游戏含有奇幻风格的战斗与打击表现，不含血腥写实画面、不含赌博与"
               "付费抽奖内容。软件在启动画面与设置页展示健康游戏忠告，并内置连续游玩提醒，长时间游玩时提示休息。"))

    # 十六、FAQ
    s.append(H("十六、常见问题与版本记录"))
    s.append(TABLE([["问题", "处理方式"],
                    ["页面黑屏或提示不支持 WebGL", "更新浏览器到最新版本，或在设置中开启硬件加速后刷新页面"],
                    ["没有声音", "检查设备音量与标签页是否静音；首次点击画面后音频才会启动"],
                    ["操作卡顿、帧率低", "在设置中调低画面质量，关闭其他占用显卡的页面"],
                    ["进度丢失", "确认未清理浏览器站点数据；更换浏览器或设备不会同步本地存档"],
                    ["技能无法释放", "检查技能是否处于冷却、是否已学习，以及法力是否充足"],
                    ["装备无法穿戴", "检查等级要求与槽位类型；部分装备限定特定职业"]], [150, 260]))
    s.append(Spacer(1, 8))
    s.append(H("16.1 版本记录", 2))
    s.append(TABLE([["版本", "说明"],
                    ["V1.0", "首个正式版本：四职业、随机地牢、六阶装备与词缀、符文宝石与符文之语、"
                             "回响祝福构筑、秘法熔炉、三主题地形、周常裂隙、挑战榜、回响手册与角色槽"]], [60, 350]))
    s.append(PageBreak())

    s.append(H("附录：术语表"))
    s.append(TABLE([["术语", "含义"],
                    ["词缀", "装备掉落时随机附加的属性效果，分前缀与后缀"],
                    ["符文之语", "按固定顺序把符文镶入指定底材后获得的组合配方"],
                    ["祝福", "地牢进程中三选一获得的临时构筑强化，选定后不可替换"],
                    ["精英词缀", "金名怪物额外携带的强化词条，改变怪物行为与强度"],
                    ["物等", "装备的物品等级，随地牢层数提高，决定可用底材与词缀层级"],
                    ["公共库", "账号级跨角色共享的装备仓库，固定格位"],
                    ["余烬币", "营地内受保护的兑换货币，用于权益与余烬服务"],
                    ["周常裂隙", "按周期刷新的轻量目标集合，完成后领取奖励"],
                    ["回响手册", "基于游玩进度的免费收集与外观兑换轨"]], [80, 330]))
    s.append(Spacer(1, 12))
    s.append(P("附注：本手册所述界面、数值与流程对应软件 %s 版本；后续版本如有调整，以软件内实际显示为准。" % VERSION))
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
