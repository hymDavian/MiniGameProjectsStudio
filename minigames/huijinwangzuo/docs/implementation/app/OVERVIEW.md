# App 层实现说明

> 路径：`scripts/Game/App/`  
> 职责：**应用状态机**、关卡生命周期、存档、战斗 HUD 桥接、纯视图数据（BuildView）。

## 核心模块

| 文件 | 职责 | 协作方 |
|---|---|---|
| `AppState.lua` | `Boot` → `Title` → `Meta` ⇄ `Battle`；组装 `UICtx` 与 `ctx.cmd` | `UIApp`, `LevelRunner`, `SaveManager` |
| `LevelRunner.lua` | 单局装配：地形、导航、单位、触发器、交互、商店、胜负 | `Battle.*`, `Data.Maps`, `BattleHud` |
| `CampaignRun.lua` | 章节 carry：等级/金币/物品/flags/followers 跨图 | `SaveManager`, `LevelRunner` |
| `SaveManager.lua` | 本地存档英雄、遗物、碎片、星尘、通关位 | Meta 各模块 |
| `WeaponLoadout.lua` | 主手武器 id 的读写与校验，写入 `loadouts[heroId].weapon` | `Player`, 局外 UI |
| `BattleHud.lua` | 战斗 HUD 与模态（背包/商店/暂停/对话）命令绑定 | `BattleView`, UI Screens |
| `BattleView.lua` | 战斗 HUD 用**纯数据**（英雄、任务、小地图探索格） | `UIApp` 每帧刷新 |
| `MetaView.lua` | 回廊各页视图数据 | `HearthScreen` 等 |
| `ResultView.lua` | 结算页数据 | `ResultScreen` |
| `LevelSpawner.lua` | 波次/区域刷怪 | `Enemy`, `UnitRegistry` |
| `LevelTerrain.lua` | 章节 `terrainParams` 注入 | `Terrain`, `TerrainCampaign` |
| `LevelCommands.lua` | 关卡内调试/命令 | `Debug` |
| `BattleState.lua` | 胜负判定入口 | `Result`, `LevelOutcome` |
| `LevelOutcome.lua` | 胜利/失败分支（含炉边静场钩子） | `AppState` |
| `ArenaResult.lua` | 混战评级与奖励 | `ArenaGenerator` |
| `Ads.lua` | 广告位占位（未接 SDK） | UI |
| `Sound.lua` | 程序化音效 | 全局 |

## 数据流要点

1. **进入战斗**：`AppState.EnterBattle(missionId)` → `CampaignRun.Load` → `LevelRunner.Start`。
2. **每帧**：`AppState.OnUpdate` → `LevelRunner.OnUpdate` + `UIApp.Update`；`BattleView` 由 LevelRunner 侧刷新字段。
3. **结算**：`CampaignRun.Capture` 使用 `entryLevel_`（见 DESIGN_CONTRACTS `tempLevel`）；再 `Settlement` / `SaveManager`。
4. **混战**：`LevelRunner.GenerateArena` + `AppState.EnterArenaSeeded`。
5. **武器装备**：`WeaponLoadout.Get/Set` 读写 `SaveManager.loadouts[heroId].weapon`（不占 relics 槽）；`Player.Create` 开局按当前英雄装备挂武器，`SetApplyHandler` 回调负责局内即时刷新。
6. **关键帧固定资产**：内置默认来自 `Data.AnimKeyframesPreset`（Lua 静态表，模块加载时合入 `ById`）；正式游戏与 AnimStudio 共用 `ById` 单一数据源。调试台内存编辑不写文件、不进存档，靠 UI 导出 Lua 文本后人工固化。

## 设计文档

- [GDD §16 架构](../../design/GDD.md)
- [UI_CODE_DESIGN §2–5](../../ui/UI_CODE_DESIGN.md)
- [DESIGN_CONTRACTS tempLevel / carry](../../design/DESIGN_CONTRACTS.md)

## 已知边界（见 STATUS）

- 地图边界钳制无物理围栏
- 广告 SDK 未接
- `Debug.ENABLED` 策略待产品定稿