# 归档 · 叙事系统批次 A/B 与大地图增强（2026-11-27）

> 自 [STATUS.md](../../STATUS.md) 拆出。记录叙事优化 backlog 已关闭项与地图 UI 增量。  
> **叙事层收档**：2026-11-27，见 [2026-11-27-narrative-layer-closed.md](2026-11-27-narrative-layer-closed.md)。  
> 叙事文案与地形节拍见 [2026-11-27-narrative-pass.md](2026-11-27-narrative-pass.md)（远端 commit `a086df6`）。  
> 本归档描述的**代码增量**（命运追踪、炉边静场、大地图探索格）已 Maker 同步 **`c268090`**（2026-11-27）。

## 1. 远端已提交（`a086df6` · 叙事与界面文案）

| 类别 | 内容 |
|---|---|
| 战役 m01–m10 | 开场统一 `Meta.openingDialog`；取烬 `hastenCollapse.text` 留空避免重复；崩塌 `t_collapse_*` 协议保留 |
| 环境描写 | `EnvHint.lua` + `BattleHud` 右侧色条，不进电影条/Toast |
| 章节 UI | 书架入口、`CampaignBrief` 封面散文、「未明的债」结算文案 |
| 季节终章 | `SeasonCoda.lua` sit 末句收束（去掉「下一季」指向） |
| 小地图雏形 | `MiniMap.lua` 首版随战斗 HUD 上线 |

## 2. 工作区未提交：叙事系统批次 A（P1 + P4）

| 文件 | 改动 |
|---|---|
| `BattleScreen.lua` | `ShowActionSheet` 支持 `hint` 后果提示行 |
| `LevelRunner.lua` | 救援面板一次性提示；`consequenceHint` 透传 |
| `M01.lua` / `M05.lua` | 交互物挂后果 hint 文案 |
| `SeasonCoda.lua` | P4 自洽收束（若与 a086df6 重复，以工作区为准） |

## 3. 工作区未提交：叙事系统批次 B（P2 + P3）

| 模块 | 说明 |
|---|---|
| `CastRoster.lua` / `CastFate.lua` | 10 人名册 + 任务卡「到了炉边 / 还在路上」追踪行 |
| `M01`–`M07` / `M09` | 23 处 `carryFlag`；M09 停手/击杀写 `fate_wardens_*` |
| `LevelRunner.lua` | `CommitRescue`、静场 `hearthInterlude`（M02/M06 首通胜利后） |
| `QuestCard.lua` 等 | `castFate` 视图字段，弱色常驻一行 |

炉边静场：`paused_` 冻结玩法，`Dialogue.Update` 仍推进；跳过走 `onFinish` 补结算。叙事者第三人称合并演出（约 8 句 → 3 段）。

## 4. 工作区未提交：大地图与小地图

相对 `a086df6` 的 `MiniMap.lua`（+356 行量级）与 `Fog.lua`（探索记忆缓冲）：

- 小地图 96×96 圆，点击打开全屏大地图（按 `terrainSize` 缩放，玩家钉中心）。
- 未探索暗色、已探索留轮廓、当前视野更亮；敌人仅当前视野内显示。
- `LevelRunner` 拍一份通行性栅格，UI 与地形 cell 对齐。

## 5. 批次 B 代码审核摘要（自 backlog §7 迁入）

| 检查 | 结果 |
|---|---|
| 全项目 Lua 解析 | 129 文件 ALL PARSE OK |
| 剧情引用 / 重复台词 | 0 问题 |
| `test_cast_fate.py` | 16 项通过 |
| `test_hearth_integration.py` | 6 项通过 |
| 名册 flag 写入闭环 | 10/10 |

已修复：批量 `carryFlag` 缺逗号；静场说话人过多；M09 名单截断与任务卡行数。

保留风险：静场 `paused_` 期间未做实机长测；窄屏追踪行可读性待验。

## 6. 叙事 backlog（收档后）

| 项 | 说明 |
|---|---|
| **P5 对话追问** | **不做**；叙事层已收档，见 [2026-11-27-narrative-layer-closed.md](2026-11-27-narrative-layer-closed.md) |

验收脚本仍位于 `.tmp/`（`parse_check.py`、`check_narrative.py`、`test_dialogue_merge.py`、`test_cast_fate.py` 等）。