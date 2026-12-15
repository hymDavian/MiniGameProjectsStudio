# Data 层实现说明

> 路径：`scripts/Game/Data/`  
> 职责：**静态配置**与章节地图定义（无运行时状态）。

## 注册与章节

| 文件 | 说明 |
|---|---|
| `Maps.lua` | `Register` / `Get` / `Exists`；`DEFAULT_ID` 指向入门章 |
| `M01.lua` … `M10.lua` | 单章：`MapMeta`、敌波、交互、触发器、`terrainParams` |
| `CampaignBrief.lua` | 书架章节封面散文 |
| `SeasonCoda.lua` | m10 双结局回廊余波文案 id |
| `CastRoster.lua` | 命运系统角色名册 |

## 内容表

| 文件 | 说明 |
|---|---|
| `Heroes.lua` / `Skills.lua` / `Items.lua` / `Relics.lua` | 英雄与战斗内容池 |
| `Enemies.lua` / `Followers.lua` | 敌人与随从定义 |
| `Shops.lua` | 商店条目 |
| `Art.lua` / `LegacyArt.lua` / `LegacyModels.lua` | 美术路径与旧资产映射 |
| `Weapons.lua` | 武器挂点定义：`source`、`attachBone`、`socket`、程序化/精模资源 |
| `AnimKeyframes.lua` | 关键帧覆盖层数据源 `ById` + preset 合并 `MergePreset` + Lua 导出 `ExportLua`（ENG-025-final） |
| `AnimKeyframesPreset.lua` | 关键帧固定资产预设（Lua 静态表，与 `ById` 同构；由 AnimStudio 导出后人工粘贴固化） |

`LegacyModels.HeroModels.hero_knight` 自 2026-11-27 指向新无剑 rig（asset `3472114a2e8d4103bac3e35f9d54d74d`），41 骨 Tripo 命名；`attachBone = "R_Hand"` 用真名，旧 11-26 报废模型仅保留历史记录。`modelOffsetY = -0.08` 是视觉子节点的世界米制下移量，只影响渲染、不碰物理胶囊。

## 作者约定

1. 新章：复制邻近章 `M*.lua` 骨架，`Maps.Register("mNN", …)` 在文件末尾。
2. `MapMeta` 常用字段：`missionId`, `clearExp`, `collapseTime`, `maxRelicTier`, `terrainParams`, `startLevel` 等（以现有章为准）。
3. 触发器 `actions` 类型必须与 `TriggerSystem` 已实现分支一致；新 action 需先改 Battle 再填数据。
4. 叙事正文来源见 `docs/campaign/`，**不要**在 Data 里写长篇剧情以外的临时说明。

## 设计对照

- 章节节奏表：[DESIGN_CONTRACTS §2](../../design/DESIGN_CONTRACTS.md)
- 空间节拍：[CAMPAIGN_M01_M03_BEATS.md](../../campaign/CAMPAIGN_M01_M03_BEATS.md) 等