# 归档 · 叙事迭代（2026-11-27）

> 自 [STATUS.md](../../STATUS.md) 拆出。当时已完成，本文件只作记录，不再更新。  
> 命运追踪、炉边静场、大地图探索格等**代码增量**见 [2026-11-27-narrative-systems-ui-map.md](2026-11-27-narrative-systems-ui-map.md)（本地未提交；叙事文案本体以远端 `a086df6` 为准）。
> 范围：第一幕地形与对话、局外书架、去游戏化文案、m04–m10 叙事规范及 m04–m07 抽检。
> 仍有效的空间规格在 [CAMPAIGN_SPATIAL_NARRATIVE.md](../../campaign/CAMPAIGN_SPATIAL_NARRATIVE.md)；开场投放在 [NARRATIVE_PLAYER_ONBOARDING.md](../../campaign/NARRATIVE_PLAYER_ONBOARDING.md)。

## 1. 第一幕地形（m01–m03）

`Meta.terrainParams` 已落地。种子与出生：m01 `seed = 101`、spawn `(6, 24)`；m02 `seed = 202`、spawn `(0, 22)`；m03 `seed = 303`、spawn `(0, 32)`。主路与支路各有一段 `flatten` 圆。

**圆外缺口口径**：出生点与命名节拍落在圆内即算接上走廊；圆外的陡坡当软墙，不记成「走廊断了」。侧向救援是另开的小圆，不是主圆上的洞。

## 2. 局外书架

章节入口改为书架：左侧书脊 → 右侧封面散文（剧情 / 主角 / 规则）→「进入故事」后摊开章节书。封面文案在 `CampaignBrief.lua`。标题背景用 `image/art/promo/keyart_title.png`（`Art.Title`）。

## 3. 文案去游戏化

玩家可见串去掉「隐藏目标 / 点交互 / 解锁随从」一类说明书用语。波次字幕改成情境句。结算与章节页的隐藏项统称 **「未明的债」**（`Result.lua`、`ResultScreen.lua`、`CampaignMapScreen.lua`）。

## 4. m01–m03 对话

| 章 | 落地 |
|---|---|
| m01 | 开场旁白、商人、三名村民；`rescueChoice` + `rescueDeclineLabel` 承诺双键；答应后先播回应，再收起人 |
| m02 | 萤、俘虏；林母怜悯 / 愤怒两支台词 |
| m03 | 矿口商人、塌方岔路、祭坛交还（`dialogBeforeTrigger`） |

开场、`Quest.brief`、救援首句、隐藏 `hint` 按 onboarding 写检通过。

## 5. m04–m10 规范与抽检

m04–m10 对齐同一套：开场叙事、商店 `dialogBeforeShop`、救援双键 + `rescueConfirmDialog`。m04–m07 静态审计过 dialog 引用与祭司 `dialogIdNoItem`；m05 首领 `d_m05_leader_prep` 三分支改为叙事口吻。字幕小修两处：m04 霜狼波次、m07 街口波次，各 1–2 句。

m08 三幕正文在本归档时仍薄，不在本文件范围内。

## 6. m08–m10 加厚，与终局回廊余波

m08 记忆三幕、m09 前厅验证、m10 王座三选的局内对白已加厚，口吻接到前厅让路、王座在火上。坐、砸、重燃的胜利原因未改，仍是 `sit_throne` / `break_throne` / `rebirth`。

回到回廊之后补了余波。结算屏在这三条胜利原因下多一段；回廊首页在存档已有句点时显示同一段，未打过 m10 不显示。句点记在 `campaign.seasonEnding`（`sit` / `smash` / `rebirth`）。重燃段只在实际选过重燃之后出现。读档失败仍不覆盖原档。
