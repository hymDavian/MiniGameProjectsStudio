# Meta 层实现说明

> 路径：`scripts/Game/Meta/`  
> 职责：**回廊**养成、长期进度、成就、每日、完美路线、命运文案。

| 文件 | 职责 |
|---|---|
| `Achievements.lua` | 22 项成就本地解锁 + TapTap 同步（403 时 offline） |
| `TalentTree.lua` | 天赋树点数、学习、洗点、施加到 `Unit` |
| `RelicCollection.lua` | 遗物装备 tier 门槛、合成 |
| `Settlement.lua` | 战斗胜利后的 Meta 资源入账 |
| `DailyTasks.lua` | 每日任务进度与领取 |
| `PerfectRoute.lua` | 完美路线隐藏统计 |
| `CastFate.lua` | 任务卡「命运追踪」文案行（`flags` + 章节） |

## 与 App / Data

- 存档读写一律经 `SaveManager`；Meta 模块**不**直接写云变量字段名（除 Achievements SDK 封装）。
- 遗物 tier 上限与章节关系：`RelicCollection.MaxRelicTier(missionId)`，与 `MapMeta.maxRelicTier` 对齐。
- 成就定义与图标映射：[ACHIEVEMENTS.md](../../content/ACHIEVEMENTS.md)

## 初始化

- `Achievements.Init()` / `Shutdown()` 仅在 [main.lua](../../../scripts/main.lua) 调用。