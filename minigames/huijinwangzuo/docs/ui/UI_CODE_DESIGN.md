# 《灰烬王座》UI 代码架构设计 v1.0

> 更新日期：2026-11-25
> 关联文档：`UI_DESIGN.md` v1.1（设计定稿，屏幕/动效/视觉规范以它为准）· `GDD.md` v0.4 · `STATUS.md` v2.5
> 定位：**UI 改造的代码侧设计定稿**。定义模块契约、依赖规则、迁移方案与硬性评审规则。本文档不包含实现——实现前必须按 §10 核对清单验证引擎 API。
> 执行基准：design-principles（R1 SRP / R2 KISS / R3 YAGNI / R4 DRY / R5 分层 / R6 显式依赖 / R7 Tell Don't Ask / R8 Boy Scout）。

---

## 目录

1. [现状盘点与问题定位](#1-现状盘点与问题定位)
2. [总体架构](#2-总体架构)
3. [模块契约](#3-模块契约)
4. [目录结构与命名规范](#4-目录结构与命名规范)
5. [依赖与数据流规则](#5-依赖与数据流规则)
6. [动效与输入的代码约束](#6-动效与输入的代码约束)
7. [现有代码迁移方案](#7-现有代码迁移方案)
8. [硬性规则清单](#8-硬性规则清单)
9. [评审检查清单](#9-评审检查清单)
10. [实现前核对清单](#10-实现前核对清单)

---

## 1. 现状盘点与问题定位

| 现状 | 规模 | 违反的原则 | 表现 |
|------|------|-----------|------|
| `Game/UI/HUD.lua` | 749 行 | **R1**：状态卡、任务卡、技能栏、背包、商店、结算、对话 7 个不相关职责堆在一个文件；**R5**：结算文本生成（`ShowResult`）混在渲染层 | 任何 UI 改动都碰同一文件，无法独立演进 |
| `Game/UI/MetaUI.lua` | 368 行 | **R1**：英雄/遗物/天赋三页 + 出击按钮 + 提示逻辑同文件；直接读 `SaveManager`/`RelicCollection`/`TalentTree` 全局模块 | UI 与 Meta 业务逻辑耦合，无法离屏测试 |
| 布局常量散落 | — | **R4/DRY**：`CARD_BG`、`PAD`、`fontSize` 在 HUD/MetaUI 各写一份且值不一致 | 视觉不一致的根因 |
| 无屏幕生命周期 | — | — | 弹窗互斥靠散落的布尔标志（`IsBagOpen`/`IsShopOpen`/`IsSheetOpen` 各自查询） |
| `Shop.BuildView` 先例 | 29 行 | ✅ 正确方向：逻辑层产出**纯视图数据表**，UI 只渲染 | 本方案的统一模式 |

**结论**：不做大爆炸重写。以「Screen 管理器 + Theme token」为骨架，现有控件**按批次迁移**（§7），每批次过回归断言。

---

## 2. 总体架构

### 2.1 分层图

```
┌────────────────────────────────────────────────────────────┐
│ main.lua（唯一事件订阅点，已有）                              │
│   └─ AppState（状态机 Boot/Meta/Battle，已有）               │
│        ├─ 每帧调用  UIApp.Update(dt)                        │
│        └─ 组装 UICtx（视图数据 + 命令回调）──注入──▶ UIApp    │
└────────────────────────────────────────────────────────────┘
                          │ 只读消费
┌─────────────────────────▼──────────────────────────────────┐
│ Game/UI/UIApp.lua   —— UI 程序总管（唯一门面）               │
│   ├─ ScreenManager  全屏栈：Boot/Title/Hearth/…/BattleHUD   │
│   ├─ Overlays       全局浮层队列：Toast/Confirm/Loading/     │
│   │                 RewardPop（不随屏幕销毁）                 │
│   ├─ SafeClick      全按钮防连点包装（300ms + 禁用音）        │
│   └─ Theme          token 引用（EmberTheme.lua）            │
└────────────────────────────────────────────────────────────┘
        │ 挂载/卸载                 │ 常驻
┌───────▼──────────────┐   ┌───────▼───────────────────────┐
│ Screens/             │   │ Widgets/（复合控件，可复用）    │
│  每屏一个文件：        │   │  StatCard / QuestCard /       │
│  BattleScreen 内部自持│   │  SkillBar / MiniMap /         │
│  浮层（Pause/Bag/Shop │   │  BossBar / BuffBar /          │
│  /Dialogue，互斥管理） │   │  SlotGrid / RelicSlot …       │
└──────────────────────┘   └───────────────────────────────┘
        ▲ 禁止反向引用
┌────────┴───────────────────────────────────────────────────┐
│ 逻辑层产出视图数据：BuildView() → 纯数据表（无函数字段）        │
│  Shop.BuildView（已有）扩展为：MetaView / BattleView /        │
│  ResultView / InventoryView … 由 App 层组装进 UICtx          │
└────────────────────────────────────────────────────────────┘
```

### 2.2 核心决策（为什么这样设计）

| 决策 | 理由 |
|------|------|
| **ScreenManager 只管全屏替换/推栈**，Battle 内浮层（Pause/Bag/Shop/Dialogue）由 BattleScreen 自持 | KISS：全屏切换语义单一；浮层需要保留 HUD 底层，不满足全屏栈模型。互斥规则（UI_DESIGN §2.2）在 BattleScreen 一处实现（R1） |
| **依赖全部走 `UICtx` 注入**，UI 模块不 `require` 业务模块 | R6 显式依赖；UI 可脱离业务逻辑做 headless 验证（喂假 UICtx 截图） |
| **视图数据 = 纯数据表，无函数字段** | R7：调用方不查询业务对象内部状态自行拼装 UI——业务对象自己 `BuildView` 给出"该显示什么"；纯数据表可离屏构造、可断言 |
| **UI 不订阅任何全局事件**，每帧更新由 `UIApp.Update` 单入口驱动 | 引擎约束：全局 `SubscribeToEvent` 同事件互相覆盖（后订阅静默替换先订阅）。UI 内部所有屏/浮层由 UIApp 依次调用（R5） |
| **命令回调集合 `ctx.cmd` 显式列出**（`onStartCampaign`、`onBuyItem`…） | R7 命令式交互：UI 发命令，不决策；命令组装在 App 层（已有 `HUD.Init(callbacks)` 模式的正式化） |
| **不做**：路由参数系统、屏幕预加载池、MVVM 绑定框架、Screen 接口继承 | R2/R3：Lua 表 + 约定函数足够；YAGNI——只有 22 个静态屏幕，无动态路由需求 |

---

## 3. 模块契约

> 以下为**必须遵守的接口契约**（签名级）。实现时不得增删公开接口；私有实现自由。

### 3.1 UIApp（门面）

```lua
-- Game/UI/UIApp.lua
local UIApp = {}

---@class UICtx 依赖注入容器（App 层组装，UI 层只读）
---@field meta   MetaView|nil      -- 回廊视图数据（货币/英雄/进度）
---@field battle BattleView|nil    -- 战斗视图数据（HUD 每帧刷新用）
---@field cmd    UICommands        -- 命令回调集合（见 3.5）

-- 生命周期（由 AppState 调用，UI 内部不得自行订阅事件）
function UIApp.Init(ctx: UICtx)
function UIApp.SetCtx(ctx: UICtx)          -- 模式切换时换数据源（Meta⇄Battle）
function UIApp.Update(dt: number)          -- 唯一每帧入口：当前屏 Update + 浮层 Update
function UIApp.Shutdown()

-- 屏幕与浮层转发
UIApp.ShowScreen(id)                       -- → ScreenManager.Show
UIApp.PushScreen(id) / UIApp.PopScreen()   -- → ScreenManager
UIApp.Toast(text, kind)                    -- kind: "info"|"success"|"warn"
UIApp.Confirm(spec)                        -- spec: {title, body, danger?, onOk, onCancel?}
UIApp.ShowLoading(spec)                    -- spec: {title, quote}
UIApp.HideLoading()
UIApp.RewardPop(items)                     -- items: RewardItem[]
```

### 3.2 ScreenManager（全屏栈）

```lua
-- Game/UI/ScreenManager.lua
-- 屏幕注册表 + 栈。栈深度约定：meta 子页最多 1 层（push），禁止嵌套 push。
ScreenManager.Register(id: string, def: ScreenDef)
ScreenManager.Show(id: string)      -- replace：清栈 + 挂载（自动过 Loading 由调用方控制）
ScreenManager.Push(id: string)      -- 当前屏 OnPause，新屏入栈
ScreenManager.Pop()                 -- 出栈，前屏 OnResume
ScreenManager.Current() -> string
ScreenManager.HandleBack() -> boolean  -- 物理返回键语义（UI_DESIGN §2.2）；已处理返回 true

---@class ScreenDef
---@field id      string
---@field Build    fun(ctx: UICtx): root: Widget, ctrl: ScreenCtrl|nil
---@field IsRoot   boolean|nil        -- true = 可作为栈底（Hearth/BattleHUD）

---@class ScreenCtrl  可选生命周期（Build 返回）
---@field OnShow      fun()|nil
---@field OnPause     fun()|nil      -- 被覆盖/推栈时（战斗浮层打开也算）
---@field OnResume    fun()|nil
---@field OnHide      fun()|nil      -- 卸载前（必须在此 CancelAll 动效、断开引用）
---@field Update      fun(dt: number)|nil
```

**生命周期纪律**：
- `OnHide` 必须执行：动画 CancelAll、临时状态清零、局部引用清空——防 GC 悬挂与残留动画
- Screen 内创建的 widget 不持有 Scene/Unit 引用，只持有 ViewData（R6）
- `Build` 幂等：同一 ctx 重复 Build 结果一致（不依赖调用顺序）

### 3.3 Overlays（全局浮层，不入 Screen 栈）

```lua
-- Game/UI/Overlays/ 每个一文件，互不依赖
Toast:    Toast.Push(text, kind)            -- 队列 ≤3，新换旧；2.5s；不模态
Confirm:  Confirm.Enqueue(spec)              -- 队列；同一时刻只显示一个；危险按钮 300ms 延迟亮起
Loading:  Loading.Show(spec) / Loading.Hide() -- 全屏；最短 600ms；Battle 屏内浮层不经过它
RewardPop:RewardPop.Enqueue(items)           -- 逐条队列；点击跳过 = 全队列置终态
```

**规则**：Overlay 只读 `UICtx`，不发命令（Confirm 的 onOk 是调用方传入的回调，不属于命令系统）；Overlay 之间不互相调用。

### 3.4 Widgets（复合控件）

- 只依赖 `Theme` 与 urhox-libs 原生控件；不依赖 Screens、不依赖 Overlays
- 数据入口统一为 `def.Build(spec)` → 返回根 widget + `ctrl`（同 ScreenCtrl 子集），`spec` 为纯数据
- **新增前先查**：urhox-libs 已有 45+ 控件（R4）——Modal/Toast/Drawer/Tabs/Badge/ScrollView 优先直接用；Widgets/ 只放「游戏语义复合体」（血条卡、技能钮、小地图这类）

### 3.5 UICommands（命令集合，显式声明）

命令由 App 层组装并注入，UI 只调用：

```lua
---@class UICommands  随 UICtx 提供；每个命令 = function，UI 不做参数加工以外的决策
-- Shell
-- （无；退出确认由 Title/Hearth 调 UIApp.Confirm + cmd.onQuit）
-- Meta
---@field onSetHero        fun(heroId)
---@field onEquipRelic     fun(heroId, slot, relicId)
---@field onUnequipRelic   fun(heroId, slot)
---@field onSynthRelic     fun(relicId)
---@field onTalentPick     fun(heroId, nodeId)
---@field onTalentReset    fun(heroId)
---@field onStartCampaign  fun(missionId)
---@field onStartArena     fun()
---@field onClaimDaily     fun(taskId)
-- Battle（HUD）
---@field onInteract       fun()
---@field onSheetOption    fun(optionId)
---@field onFollowerCmd    fun(cmdId)          -- gather/disperse/hold
---@field onCastSkill      fun(slotId)
---@field onUseItem        fun(itemId)
---@field onOpenBag / onCloseBag
---@field onOpenShop / onCloseShop / onBuyItem(itemId) / onSellItem(itemId)
---@field onPause / onResume / onAbandonRun
---@field onNextMission    fun()               -- 结算连打（UI_DESIGN 决议 #3）
---@field onReviveAd       fun() / onRetry / onGiveUp
```

**约束**：UI 调命令前不做业务校验（如金币够不够）——校验属逻辑层，UI 依据 ViewData 里的预判字段（如 `canAfford`）决定按钮态。**按钮置灰 ≠ UI 自己算条件**，条件由 ViewData 给出。

### 3.6 ViewData 契约

```lua
-- 统一命名：XxxView / BuildXxxView()，与 Shop.BuildView 同构（R4）
-- 纯数据表：字段全部为基础类型或嵌套纯数据表；禁止函数、禁止引擎对象（Node/Unit）引用
-- 例：
---@class MetaView
---@field stardust integer
---@field embers integer
---@field hero { id, name, level, portraitTag }
---@field loadout { slots: (RelicCardSpec|nil)[2] }
---@field campaign { currentMissionId, missionName, levelCap, maxRelicTier, canEnter }
```

每帧刷新的 BattleView 只包含**变化量呈现所需字段**（HP/Mp/金币/技能 CD 状态/Buff 快照/任务进度/交互提示），由 BattleState 组装；HUD 不遍历 Unit 对象。

---

## 4. 目录结构与命名规范

```
scripts/Game/UI/
  UIApp.lua                    -- 门面（预估 ≤200 行）
  ScreenManager.lua            -- ≤150 行
  Overlays/
    Toast.lua  Confirm.lua  Loading.lua  RewardPop.lua   -- 各 ≤150 行
  Screens/
    BootScreen.lua  TitleScreen.lua
    HearthScreen.lua
    HeroesScreen.lua  RelicsScreen.lua  CodexScreen.lua
    TalentsScreen.lua  CampaignMapScreen.lua  ArenaScreen.lua
    DailyScreen.lua
    BattleScreen.lua           -- HUD 根 + 浮层互斥管理
    ResultScreen.lua  ReviveScreen.lua
    BattleModals/
      PauseModal.lua  BagModal.lua  ShopModal.lua  DialogueBar.lua
  Widgets/
    StatCard.lua  QuestCard.lua  SkillBar.lua  MiniMap.lua
    BossBar.lua  BuffBar.lua  FollowerCmds.lua  InteractKey.lua
    SlotGrid.lua  RelicSlot.lua  CurrencyBar.lua
  Theme/
    EmberTheme.lua             -- 色板/字号/尺寸/动效 token（唯一来源）
```

**命名**：
- 模块文件 PascalCase；`local M = {}` + `return M`（现有项目风格）
- 公开函数/变量 camelCase；私有字段与文件内局部量 `_` 后缀（`animProgress_`、`tab_`，沿用现有风格）
- 屏幕注册 id 用 UI_DESIGN 的 S 编号语义：`"boot"/"title"/"hearth"/"heroes"/…/"battle_hud"/"result"/"revive"`
- 常量表全大写 snake：`STRINGS`、`COOLDOWN_MS`

**文件规模**：单文件软上限 **800 行**；Screen 文件超过必须把可复用块下沉 Widgets（R1）。现有 `HUD.lua` 749 行即达红线，迁移时必须拆。

---

## 5. 依赖与数据流规则

### 5.1 允许的依赖方向（单向，禁止环）

```
main.lua → AppState → UIApp → ScreenManager → Screens → Widgets → Theme → urhox-libs/UI
                     └──▶ Overlays ─────────▶ Widgets/Theme
Screens 不得 require：Game/App/**、Game/Battle/**、Game/Meta/**、Game/Data/**
Screens 允许 require：UIApp（仅 UIApp.Toast/Confirm 等门面方法）、ScreenManager（仅 id 常量）、Widgets、Theme
Widgets 仅允许：Theme、urhox-libs 原生控件
```

> UIApp 是唯一例外门面：Screen 通过 `require("Game.UI.UIApp")` 调 Toast/Confirm——这是项目约定的合法全局访问（对应 R6 的例外条款），其余依赖一律 ctx 注入。

### 5.2 数据流（单向）

```
逻辑层 State 变化 →（App 层组装）→ UICtx.XxxView（纯数据）→ Screen.Update 读 → 渲染
用户操作 → Screen 事件 → ctx.cmd.onXxx(...) → 逻辑层 → 下帧 View 更新
```

**禁止**：Screen 直接改 SaveManager/Unit；Screen 缓存上帧业务数据做决策（视图层无记忆，需要历史就进 ViewData）；逻辑层直接改 widget 属性（必须走 ViewData → Update 渲染，已有 `SetInfo`/`RefreshQuest` 式直呼 widget 的旧代码全部迁走）。

### 5.3 事件接线（引擎约束）

- 全局事件订阅权只在 `main.lua`（已有架构）；UIApp 及其子模块**零订阅**
- `input`/触摸命中：游戏输入协调点在 BattleScreen 内统一做 `UI.FindWidgetAt` 过滤（UI_DESIGN §6），Screen/Widget 不各自处理触摸拦截

---

## 6. 动效与输入的代码约束

### 6.1 动效 token（Theme/EmberTheme.lua 内定义）

```lua
M.MOTION = {
  FAST   = 0.09,  PANEL = 0.22,  SCREEN = 0.32,  MIN_LOADING = 0.6,
  EASE_IN  = "easeInCubic", EASE_OUT = "easeOutCubic",
  EASE_INOUT = "easeInOutCubic", POP = "easeOutBack",
}
```

**规则**：
1. 时长/缓动只引用 `MOTION`，禁止散写数字（R4）
2. 使用 `urhox-libs/UI` 的 `Transition` 与 `Modal`/`Toast` 内置动画；**任何自写缓动插值先确认 Transition 已有能力不可覆盖**（R4）
3. 动画生命周期归属：谁发起谁负责——Screen/浮层 `OnHide` 必须对其 widget 执行 `Transition.CancelAll(pool)`；挂载中不启动 `SCREEN` 级演出（Loading 未收起前）
4. **L3 演出必须注册跳过**：ResultScreen 的演出序列提供 `ctrl.Skip()`，首个点击事件置终态；奖励入账在跳过时立即生效（UI_DESIGN §5.3 纪律）
5. 战斗内只允许 L1/L2（UI_DESIGN §5.1）；BattleScreen.Update 里新增的任何动画调用时长 >0.32s 一律评审驳回

### 6.2 输入与防误触

```lua
-- UIApp.SafeClick(fn) -> function
-- 全部按钮 onClick 必须经过它：300ms 防连点 + 禁用态音效 + 自动 unpress 视觉复位
```

1. 按钮 onClick 一律 `UIApp.SafeClick` 包装（新写按钮评审必查项）
2. 长按语义（技能三态/对话跳过/遗物槽卸下）：统一走 Widgets 内的长按封装（0.5s 阈值常量在 Theme），不允许各屏自写计时
3. 危险确认：`UIApp.Confirm` 的 danger 态自动带 300ms 延迟亮起，Screen 不自实现
4. 广告类命令按钮（`onReviveAd`/结算 ×2）：SafeClick 后立即置 loading 态，回调返回前不可再点（防重复领取）

---

## 7. 现有代码迁移方案

### 7.1 拆分映射表

| 现有 | 行数 | 迁往 | 说明 |
|------|------|------|------|
| `HUD.lua` 状态卡/血蓝条/金币 | — | `Widgets/StatCard.lua` + `CurrencyBar.lua` | 纯展示复合控件 |
| `HUD.lua` 任务卡 | — | `Widgets/QuestCard.lua` | 折叠/展开逻辑随控件走 |
| `HUD.lua` 技能栏 + 三态角标 | — | `Widgets/SkillBar.lua` | 长按切换在此实现 |
| `HUD.lua` 背包模态 | — | `Screens/BattleModals/BagModal.lua` | 数据改走 `InventoryView` |
| `HUD.lua` 商店面板 | — | `Screens/BattleModals/ShopModal.lua` | 渲染 `Shop.BuildView`（已有，保留）+ 卖回页 |
| `HUD.lua` action sheet / 交互键 | — | `Widgets/InteractKey.lua` + BattleScreen 内 sheet | |
| `HUD.lua` 对话条 | — | `Screens/BattleModals/DialogueBar.lua` | |
| `HUD.lua` 结算面板（`ShowResult`+`Result.BuildText`） | — | `Screens/ResultScreen.lua` | 文本拼接改为 `ResultView`；演出序列在此（R1：结算从 HUD 剥离） |
| `HUD.lua` 随从指令 | — | `Widgets/FollowerCmds.lua` | |
| `MetaUI.lua` 整文件 | 368 | `Screens/HearthScreen.lua` + 五个子页 + Widgets（RelicSlot/SlotGrid） | 每页独立文件，tab_ 状态由 ScreenManager.Push 取代 |
| `AppState` 的 HUD 装配段 | — | App 层保留，改为组装 `UICtx` + `UIApp.Init` | |

### 7.2 迁移批次（与 UI_DESIGN §8 P0/P1 对齐，每批次完成即回归）

| 批次 | 内容 | 验收断言（headless validate 既有设施） |
|------|------|------|
| B1 骨架 | UIApp + ScreenManager + Theme + Overlays（Toast/Confirm/Loading）；Boot/Title 两屏；AppState 接线 | ① Boot→Title→Hearth 导航链 ② 返回键语义 ③ Toast 队列换旧 ④ Confirm 队列互斥 |
| B2 战斗 HUD | BattleScreen + Widgets 全量迁移（含 StatCard/QuestCard/SkillBar）；ResultScreen/ReviveScreen 替换旧结算 | ① 现有 14/14 回归全绿 ② HUD 各模块拆出后无裸色值 ③ 结算演出可跳过且奖励入账 |
| B3 Meta 重构 | HearthScreen + Heroes/Relics/Talents 迁移 MetaUI | ① P2 的 29/29 断言复跑 ② 装配/洗点走 cmd 命令链 |
| B4 商业化界面 | Codex/CampaignMap/Arena/Daily/ShopModal 卖回 | 对应功能断言新增 |

**兼容期规则**：每批次内新旧**不得并存渲染**（UI.SetRoot 单根）。批次切换日一次性替换入口挂载点，旧文件在批次合并后删除（不留 `-- removed` 残迹）。

### 7.3 迁移期禁止事项

- 禁止在新代码里 `require("Game.UI.HUD")`（旧模块）；反向（旧引用新 Theme）允许，作为 B1 的止血（色值先收敛）
- 禁止为迁移新增「双路径开关」类配置（R3）
- `Debug.lua` 的 UI 调试接口（DebugOpenBag 等）随批次改调新入口，不保留旧直呼

---

## 8. 硬性规则清单

实现阶段逐条执行，评审时逐条核对（全部 MUST）：

| # | 规则 | 违反后果 |
|---|------|---------|
| H1 | UI 模块禁止 `require` Game/Battle、Game/Meta、Game/Data、Game/App | 驳回 |
| H2 | ViewData 禁止函数字段与引擎对象引用（Node/Unit/Widget） | 驳回 |
| H3 | UI 模块禁止 `SubscribeToEvent`；每帧更新只走 `UIApp.Update` | 驳回（会静默覆盖他人订阅） |
| H4 | 色值/字号/间距/时长禁止裸写，一律 `Theme` token | 驳回 |
| H5 | 用户可见文案集中在本 Screen 顶部 `STRINGS` 表（P2 机械替换 i18n key），禁止行内字符串拼接展示文案 | 驳回 |
| H6 | 按钮 onClick 必须 `UIApp.SafeClick` 包装；危险操作必须走 `UIApp.Confirm` | 驳回 |
| H7 | L3 演出必须可跳过且跳过不影响入账 | 驳回 |
| H8 | Screen `OnHide` 必须 CancelAll 自有动效并清理引用 | 驳回 |
| H9 | 单文件 ≤800 行；Screen 超限必须下沉 Widgets | 驳回 |
| H10 | 全屏切换必经 Loading（O03）；Battle 浮层不得触发全屏 Loading | 驳回 |
| H11 | ScreenManager 栈深 ≤2（Hearth root + 1 子页）；Battle 浮层互斥在 BattleScreen 单点管理 | 驳回 |
| H12 | 新增控件前先查 urhox-libs 原生控件与已有 Widgets（R4）；重复实现同类控件驳回 | 驳回 |
| H13 | 每批次合并前：LSP 0 Error + 对应回归断言全绿 | 阻塞合入 |
| H14 | UI 命令只调 `ctx.cmd.*`，禁止绕过命令直接触达业务模块；UI 不做业务校验，条件态读 ViewData 预判字段 | 驳回 |

---

## 9. 评审检查清单

每次 UI 代码产出后内部自检；用户问询时按此表输出：

| # | 原则 | UI 改造检查点 |
|---|------|--------------|
| R1 | SRP | 一个 Screen 文件 = 一屏；结算不在 HUD 里；浮层互斥逻辑只在 BattleScreen；Widgets 不含屏幕专属状态 |
| R2 | KISS | 未引入路由/绑定框架；ScreenDef 是普通表不是类继承；能用原生控件不写自定义绘制 |
| R3 | YAGNI | 无"未来屏幕"占位文件；无预留参数；主题 token 只含 UI_DESIGN 已定义项 |
| R4 | DRY | 色值/动效参数走 token；按钮/长按/确认走统一封装；ViewData 构造复用 BuildView 模式；未重复实现已有 Widget |
| R5 | 分层 | 渲染/数据/命令三层不串；STRINGS 在屏顶；结算文本生成移出渲染函数 |
| R6 | 显式依赖 | Screen 无全局业务单例访问；ctx 注入完整；UIApp 门面仅限 §5.1 声明的例外 |
| R7 | Tell Don't Ask | UI 不查 Unit/SaveManager 字段拼逻辑；条件态读 ViewData；命令式回调 |
| R8 | Boy Scout | 迁移触碰到旧文件时，同文件死代码/裸色值以「💡 顺便发现」提示，不顺手大改 |

---

## 10. 实现前核对清单

以下引擎 API 在编码前必须按权威来源核实（不猜 API——CLAUDE.md 纪律），核实结果回写本节：

| # | 待核对项 | 核对来源 | 影响 | 核实结果（2026-11-25 已回写） |
|---|---------|---------|------|------------------------------|
| 1 | 自定义主题注册方式（`UI.Init{theme=}` 是否接受自定义主题表/文件） | `.cache/packages/urhox-libs/current/urhox-libs/UI/Theme/` 与 `engine-docs/recipes/ui.md` | Theme 落地形式 | ✅ `Theme.RegisterTheme(name, table)` + `Theme.ExtendTheme(base, overrides)`；`UI.Init{theme="name"}` 接受注册名。落地为 `Theme/EmberTheme.lua`（注册名 `"ember"`，基于 `default-dark` 覆盖色板/排版/组件默认值） |
| 2 | `UI.SetRoot` 换根成本（重建 vs 保留），决定 Screen 挂载策略 | `urhox-libs/UI/init.lua` | ScreenManager 实现 | ✅ `UI.SetRoot(widget, destroyOld=false)` 仅换引用 + 标脏布局，成本极低，无需复用池。**关键约束**：换根会整体替换显示树，常驻 Overlay 层必须随换根重挂 —— ScreenManager 增加 `SetOverlayLayer` / `AttachOverlay`，在 Show/Push/Pop 后把 Overlay 层 `AddChild` 到新根最上层 |
| 3 | `Transition` pool 的驱动方式（是否需要手动 Update，或由 UI 内部驱动） | `urhox-libs/UI/Core/Transition.lua` | UIApp.Update 接线 | ✅ 控件级 `transition` 属性与 `Widget:Animate()`（Keyframe）由 `UI.Update(dt)` 内部的 `activeTransitionWidgets_` 集合驱动，无需手动 Update pool。UIApp.Update 只需调 `UI.Update(dt)` 且仅调一次（`UI.Init` 默认已开 autoEvents.update，故**不得**再额外订阅 Update，否则同事件订阅互相覆盖） |
| 4 | `UI.FindWidgetAt` 签名与坐标换算（`/UI.GetScale()`） | `engine-docs/recipes/ui.md`「pointerEvents 与游戏输入协调」 | BattleScreen 输入过滤 | ✅ `UI.FindWidgetAt(x, y)` 收基准像素；物理像素坐标需 `/UI.GetScale()`。落地为 `UIApp.HitTest(px, py)`，LevelRunner 的 TapPick 前置调用 |
| 5 | 长按手势是否可用内置手势识别（`VirtualControls`/手势模块）而非自写计时 | `urhox-libs/UI/` README | 长按封装实现 | ✅ 内置 `Gesture.Config.longPressMinDuration = 500`ms，控件层暴露 `props.onLongPressStart/onLongPressEnd`（`Widget:OnLongPressStart` 分发）。技能三态切换、对话跳过长按、遗物槽卸下全部走该原生事件，**无自写计时**。长按结束后的 click 由 SkillBar 内部 0.25s 抑制窗口吞掉 |
| 6 | `UI.Scale` 预设值与 1280×720 基准的对应 | `engine-docs/recipes/ui.md` | Theme 分辨率段 | ✅ 预设：`DPR` / `DPR_DENSITY_ADAPTIVE`(=DEFAULT) / `DESIGN_RESOLUTION(w,h)` / `DESIGN_SHORT_SIDE(shortSide)`。采用 `UI.Scale.DEFAULT`（DPR + 小屏密度适配，PC 参考短边 720），与设计基准 1280×720 一致；字号 token 按 pt 值（设计像素 ÷ 1.4）写入 `EmberTheme.FONT` |
| 7 | F9 Inspector 在自定义主题下可用性（调试基建） | `urhox-libs/UI` README | 开发流程约定 | ✅ `UI.Init` 在 `GetTapMakerEnvString()=="preview"` 时自动 `UI.Inspector.Init`（F9），与主题无关；自定义主题不影响 Inspector。另注：`UI.Init` 自动 `UI.SetRoot` 会把根 `pointerEvents` 设为 `box-none`，日志会打一条提示，属正常行为 |

### 10.1 实现期新增约束（核实中发现，需长期遵守）

| 约束 | 原因 |
|------|------|
| Overlay 层必须是 `position="absolute"` + 四边 0 + 显式 `width/height 100%` | Yoga 同时设 left/right/top/bottom 不拉伸尺寸；缺显式尺寸时居中内容会下坠并被裁切（S02 设置浮层实测复现） |
| 全屏遮罩类 Overlay 一律显式 `width="100%" height="100%"` | 同上；已在 Confirm/Loading/RewardPop/Pause/Bag/Shop/Settings 统一 |
| 字体只含 MiSans/Noto 子集：`✦ ◆ ◈ ⏸ ⚙ ✓ ✗ ▶ ▸ ▾ ⏸` 等符号缺字形 | 全部替换为中文标签或 ASCII（`> v X`），否则渲染为空白/方框 |
| `Widget:AddChild` 会自动把节点从旧父级摘除 | 可安全用于「重挂」逻辑（ScreenManager.AttachOverlay），无需手工 RemoveChild |

---

*文档版本 v1.1 · 2026-11-25 · §10 核对清单已全部核实并回写；B1（骨架）+ B2（战斗 HUD）已实现*
