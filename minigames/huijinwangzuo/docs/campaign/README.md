# 战役与叙事文档

世界观、剧本、空间叙事与关卡**设计**（非 Lua API）。

## 叙事与剧本（活）

| 文件 | 用途 |
|---|---|
| [CAMPAIGN_01.md](CAMPAIGN_01.md) | 十章世界观与机制摘要 |
| [CAMPAIGN_01_SCRIPT_M01_M03.md](CAMPAIGN_01_SCRIPT_M01_M03.md) | m01–m03 逐节点台词 |
| [CAMPAIGN_SPATIAL_NARRATIVE.md](CAMPAIGN_SPATIAL_NARRATIVE.md) | 空间叙事总纲 |
| [CAMPAIGN_M01_M03_BEATS.md](CAMPAIGN_M01_M03_BEATS.md) / [CAMPAIGN_M04_M10_OUTLINE.md](CAMPAIGN_M04_M10_OUTLINE.md) | 分段细纲 |
| [NARRATIVE_PLAYER_ONBOARDING.md](NARRATIVE_PLAYER_ONBOARDING.md) | 开场 30 秒投放 |

## 叙事优化（已收档 — 勿作迭代清单）

[NARRATIVE_OPTIMIZATION_BACKLOG.md](NARRATIVE_OPTIMIZATION_BACKLOG.md)：**批次 A/B 已完成，P5+ 不做**。现状对照见 STATUS §4。

## 演出提案（未实现）

[CINEMATIC_TIMELINE_SYSTEM.md](CINEMATIC_TIMELINE_SYSTEM.md) — 时间线演出；代码未接。

## 地形与关卡布局

**阅读顺序（避免三份地形文重复读）**：

1. **已实现管线** → [../terrain/PROCEDURAL_TERRAIN_SYSTEM.md](../terrain/PROCEDURAL_TERRAIN_SYSTEM.md)（modifiers、`GenerateHeightmap`）
2. **章节意图与 flatten 首版** → [TERRAIN_LEVEL_DESIGN.md](TERRAIN_LEVEL_DESIGN.md)（🔶 部分参数待按高度图重制）
3. **高度图分区详设** → [TERRAIN_HEIGHTMAP_LAYOUT.md](TERRAIN_HEIGHTMAP_LAYOUT.md)（**设计稿，未完全实施**）
4. **地表材质能力** → [TERRAIN_GROUND_TEXTURE_AUDIT.md](TERRAIN_GROUND_TEXTURE_AUDIT.md)

鸟瞰预览：[LEVEL_LAYOUT_PREVIEW.md](LEVEL_LAYOUT_PREVIEW.md) · 工具 [tools/level_preview/README.md](../../tools/level_preview/README.md)

## 与代码的对应

| 设计 | 代码 |
|---|---|
| 章节数据 | `scripts/Game/Data/M01.lua` … `M10.lua` |
| 触发器/交互 | 同上 + [TriggerSystem 说明](../implementation/battle/OVERVIEW.md) |
| 书架文案 | `CampaignBrief.lua` |