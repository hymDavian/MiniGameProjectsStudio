# UI 层实现说明

> 路径：`scripts/Game/UI/`  
> 职责：基于 `urhox-libs/UI` 的屏幕、控件、主题与全局浮层。

## 架构（已实现方向）

与 [UI_CODE_DESIGN.md](../../ui/UI_CODE_DESIGN.md) 一致：

| 组件 | 路径 |
|---|---|
| 门面 | `UIApp.lua` — `Init` / `Update` / 屏幕栈 / Toast / Confirm / Loading |
| 屏幕栈 | `ScreenManager.lua` |
| 全屏 | `Screens/*.lua`（`Title`, `Hearth`, `BattleScreen`, `CampaignMapScreen`, …） |
| 战斗子模态 | `Screens/BattleModals/*` |
| 复合控件 | `Widgets/*`（`QuestCard`, `MiniMap`, `SkillBar`, …） |
| 浮层 | `Overlays/*`（`Toast`, `Confirm`, `EnvHint`, …） |
| 布局辅助 | `NvgLayout.lua`（raw NanoVG 与 UI 混排时的几何） |
| 主题 | `EmberTheme.lua`（token） |

## 数据流

1. `AppState` 组装 `UICtx`（`meta` / `battle` / `cmd` …）。
2. `UIApp.Update(dt)` 驱动当前屏；**UI 不订阅全局引擎事件**。
3. 用户操作调用 `ctx.cmd.*`，回到 `AppState` / `LevelRunner`。
4. 战斗 HUD 大数据由 `App.BattleHud` + `App.BattleView` 提供，非 UI 自算。

## 设计依据

- 视觉与交互：[UI_DESIGN.md](../../ui/UI_DESIGN.md) §7 差距表已与 `c268090` 对齐。
- 浮层互斥、炉边静场：`BattleScreen` 自持子模态栈。

## 未实现提案

- [CINEMATIC_TIMELINE_SYSTEM.md](../../campaign/CINEMATIC_TIMELINE_SYSTEM.md) — 时间线演出（仅规格）