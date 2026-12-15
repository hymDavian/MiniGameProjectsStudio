# UI API 速览

## UIApp

| API | 说明 |
|---|---|
| `Init(ctx)` / `SetCtx` / `GetCtx` | 依赖注入 |
| `Update(dt)` / `Shutdown` | 帧驱动 |
| `RegisterScreen(def)` | 注册屏定义 |
| `ShowScreen` / `PushScreen` / `PopScreen` / `CurrentScreen` | 全屏栈 |
| `RefreshCurrentScreen` / `HandleBack` / `Skip` | 导航 |
| `Toast` / `Confirm` / `ShowLoading` / `HideLoading` / `RewardPop` | 全局浮层 |
| `OpenSettings` | 设置 |
| `OverlayRoot` | 浮层根节点 |

## ScreenManager

| API | 说明 |
|---|---|
| `Show` / `Push` / `Pop` / `Current` / `Rebuild` / `HandleBack` | 栈操作 |

## 屏幕约定

每个 `Screens/*.lua` 通常导出：

- `id` — 屏幕 id 字符串
- `Build(ctx)` — 返回 UI 控件树
- `Update?(dt, ctx)` — 可选每帧
- `OnShow?` / `OnHide?` — 生命周期

战斗模态由 `BattleScreen` 内部管理，不经全屏栈。

## Widgets

复合控件（`QuestCard`, `MiniMap`, `SkillBar` 等）多为**构建函数**或带 `Build`/`Update` 的小模块——调用方见 `BattleScreen` / `HearthScreen`。