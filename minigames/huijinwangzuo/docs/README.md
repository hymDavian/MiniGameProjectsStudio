# 文档目录

> **进度入口**：[STATUS.md](STATUS.md)  
> **AI 开发规则**：默认在根目录 [AGENTS.md](../AGENTS.md)「项目开发规则」；详版 [ai/AI_DEV_RULES.md](ai/AI_DEV_RULES.md)  
> **归档**：[archive/](archive/README.md)（历史里程碑，**不作活规格**）

---

## 文档分层

| 层 | 路径 | 用途 |
|---|---|---|
| 现状 | [STATUS.md](STATUS.md) | 能玩什么、待办、提交哈希 |
| 设计 | [design/](design/README.md) · [campaign/](campaign/README.md) · [ui/](ui/README.md) · [terrain/](terrain/README.md) · [content/](content/ACHIEVEMENTS.md) | 策划、叙事、界面、数值契约 |
| **程序实现** | **[implementation/](implementation/README.md)** | 模块职责、数据流、文件地图 |
| **API 速览** | **[api/](api/README.md)** | 公开函数速查 |
| 资产 | [assets/](assets/ASSET_NAMING.md) | 命名、缺口、legacy |
| 归档 | [archive/](archive/README.md) | 已完成验证与旧 STATUS 明细 |

---

## 设计文件夹速查

| 文件夹 | 入口 |
|---|---|
| [design/](design/GDD.md) | [GDD.md](design/GDD.md) · [DESIGN_CONTRACTS.md](design/DESIGN_CONTRACTS.md) · [导读](design/README.md) |
| [campaign/](campaign/CAMPAIGN_01.md) | [战役导读](campaign/README.md) · [CAMPAIGN_01.md](campaign/CAMPAIGN_01.md) |
| [ui/](ui/UI_DESIGN.md) | [UI 导读](ui/README.md) · [UI_DESIGN.md](ui/UI_DESIGN.md) · [UI_CODE_DESIGN.md](ui/UI_CODE_DESIGN.md) |
| [content/](content/ACHIEVEMENTS.md) | [ACHIEVEMENTS.md](content/ACHIEVEMENTS.md) · [M4_CONTENT_INTEGRATION_GAPS.md](content/M4_CONTENT_INTEGRATION_GAPS.md) |
| [terrain/](terrain/PROCEDURAL_TERRAIN_SYSTEM.md) | [地形导读](terrain/README.md) |

---

## 程序模块（与 `scripts/Game/` 对齐）

| 域 | 实现说明 | API |
|---|---|---|
| App | [implementation/app/OVERVIEW.md](implementation/app/OVERVIEW.md) | [api/app.md](api/app.md) |
| Battle | [implementation/battle/OVERVIEW.md](implementation/battle/OVERVIEW.md) | [api/battle.md](api/battle.md) |
| Meta | [implementation/meta/OVERVIEW.md](implementation/meta/OVERVIEW.md) | [api/meta.md](api/meta.md) |
| UI | [implementation/ui/OVERVIEW.md](implementation/ui/OVERVIEW.md) | [api/ui.md](api/ui.md) |
| Data | [implementation/data/OVERVIEW.md](implementation/data/OVERVIEW.md) | [api/data.md](api/data.md) |
| Core | [implementation/core/OVERVIEW.md](implementation/core/OVERVIEW.md) | [api/core.md](api/core.md) |

---

## 战役文档列表（campaign/）

| 文件 | 状态 |
|---|---|
| [CAMPAIGN_01.md](campaign/CAMPAIGN_01.md) | 世界观与十章设定（活） |
| [CAMPAIGN_01_SCRIPT_M01_M03.md](campaign/CAMPAIGN_01_SCRIPT_M01_M03.md) | m01–m03 逐节点剧本 |
| [CAMPAIGN_SPATIAL_NARRATIVE.md](campaign/CAMPAIGN_SPATIAL_NARRATIVE.md) | 空间叙事总纲 v1 |
| [CAMPAIGN_M01_M03_BEATS.md](campaign/CAMPAIGN_M01_M03_BEATS.md) | 前三章空间段细纲 |
| [CAMPAIGN_M04_M10_OUTLINE.md](campaign/CAMPAIGN_M04_M10_OUTLINE.md) | 后七章纲要 |
| [NARRATIVE_PLAYER_ONBOARDING.md](campaign/NARRATIVE_PLAYER_ONBOARDING.md) | 开场 30 秒信息投放 |
| [NARRATIVE_OPTIMIZATION_BACKLOG.md](campaign/NARRATIVE_OPTIMIZATION_BACKLOG.md) | 🧊 已收档 |
| [CINEMATIC_TIMELINE_SYSTEM.md](campaign/CINEMATIC_TIMELINE_SYSTEM.md) | 提案，未实现 |
| [LEVEL_LAYOUT_PREVIEW.md](campaign/LEVEL_LAYOUT_PREVIEW.md) | 关卡鸟瞰；GUI 见 [tools/level_preview/README.md](../tools/level_preview/README.md) |
| 地形链 | 见 [campaign/README.md](campaign/README.md#地形与关卡布局) |

---

## 归档（archive/）

仅追溯历史；索引见 [archive/README.md](archive/README.md)。

| 文件 | 内容 |
|---|---|
| [M0_REPORT.md](archive/M0_REPORT.md) | M0 技术验证 |
| [milestones/](archive/milestones/) | 按日里程碑日志 |
| [STATUS-superseded-detail-2026-11-27.md](archive/STATUS-superseded-detail-2026-11-27.md) | 旧 STATUS 废止明细 |