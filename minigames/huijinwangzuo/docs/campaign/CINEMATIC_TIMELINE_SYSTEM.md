# 剧情演出时间线系统（Cinematic Timeline）设计规格

> 版本：**v0.1 提案**（2026-11-26）  
> 状态：待评审；**未实现**  
> 关联：`docs/design/GDD.md` §11（剧情演出）· §17.3（触发器）· `docs/campaign/CAMPAIGN_SPATIAL_NARRATIVE.md`（TBD-演出）· `docs/ui/UI_CODE_DESIGN.md`（L3 可跳过演出）

---

## 1. 问题陈述

[`CAMPAIGN_SPATIAL_NARRATIVE.md`](CAMPAIGN_SPATIAL_NARRATIVE.md) 与 [`CAMPAIGN_M01_M03_BEATS.md`](CAMPAIGN_M01_M03_BEATS.md) 中的 **Spatial Beat** 需要：**镜头推拉、临时演员入场、场上单位走位/动作、世界安全冻结、可跳过、结束回调**。当前工程只能部分满足：

| 能力 | GDD / 策划期望 | 现行实现 | 缺口 |
|---|---|---|---|
| 台词 | 电影条 + 字幕 | `Dialogue` + `TriggerSystem` `subtitle`/`dialogue` | 无与镜头/动作的**时间轴对齐** |
| 镜头 | 对话时拉近 + 轻摇；演出可 `lockCamera` | `FollowCamera` 仅 explore/combat/boss 跟随玩家 | **无**看向指定单位/轨迹/临时焦点 |
| 单位表演 | `moveUnit`、播动画、临时 NPC | `spawnUnit` 战斗用；`CharacterView` 程序化 walk/attack | **无**编排向移动、**无** timeline 绑动画 |
| 世界安全化 | 演出期不战斗、不倒计时、不失守 | `inDialog` 只停 `UpdateActors`；**玩家仍可移动**；崩塌/区域仍走 | 非完整 **Stage Safemode** |
| 编排 | 数据驱动、可复用片段 | 触发器动作为**瞬时列表**，无 `duration` 链 | **无 Timeline** |
| 跳过 | L3 可跳过且不影响入账 | 结算屏有；对话可点穿 | **无**统一 Cinematic Skip |

结论：需要一层 **演出导演（Director）+ 时间线（Timeline）+ 舞台安全模式（Safemode）**，与现有 `TriggerSystem` **并存**：触发器负责「何时开播」，Timeline 负责「播什么、多久、如何收场」。

---

## 2. 设计目标与非目标

### 2.1 目标

1. **数据驱动**：策划在 MapDef（或独立 `Data/Cinematics/*.lua`）写轨道，**零代码**复现 m01 开场、m04 缄默入场等 Beat。  
2. **与 GDD 11 分层**：  
   - **Tier A · 战斗内**：仅字幕/音效，不抢输入（现有规则保持）。  
   - **Tier B · 电影条对话**：可冻结 AI，镜头轻微偏移（扩展现有 `Dialogue`）。  
   - **Tier C · Blocking 过场**：完整 Safemode + 镜头轨迹 + 演员；**必须可跳过**（对齐 UI 纪律）。  
3. **演员模型**：  
   - **场上绑定**（bind）：`unitId` / `enemyName` / `followerId`  
   - **临时演员**（spawn）：演出结束 despawn 或 handoff 为战斗单位  
4. **镜头**：轨迹关键帧或预设（lookAt 插值、距离/俯角），结束 **恢复** FollowCamera。  
5. **安全化**：可配置 mask（见 §5），默认 Tier C 冻结战斗与经济（崩塌计时可选暂停）。

### 2.2 非目标（首版不做）

- 全屏预制 CG 视频轨（可走现有 `VideoPlayer` 另立项）。  
- Sequencer 可视化编辑器（先手写 Lua/表，后可选导出工具）。  
- 每骨骼过场动画剪辑（继续程序化 `CharacterView`，仅扩展 `PlayAction` 种类）。  
- 联网同步演出（单机战役优先）。

---

## 3. 架构总览

```
TriggerSystem / Interact / Region
        │ startCinematic(id) / queueCinematic
        ▼
┌───────────────────────────────────────┐
│  CinematicDirector（单例，关卡内）     │
│  · 状态：Idle / Playing / Skipping     │
│  · Safemode 栈（可嵌套 Tier B in C）  │
│  · 绑定 ActorRegistry + CameraRig      │
└───────────────────────────────────────┘
        │ Tick(dt)  ← LevelRunner.HandleUpdate
        ▼
┌─────────────┬─────────────┬─────────────┐
│ Timeline    │ StageActors │ CameraRig   │
│ 轨道求值    │ 移动/动画   │ 轨迹/混合   │
└─────────────┴─────────────┴─────────────┘
        │ onComplete / onSkip
        ▼
TriggerSystem 继续 / 解锁交互 / setFlag
```

**建议模块路径**（实现时）：

| 模块 | 职责 |
|---|---|
| `Game/Battle/CinematicDirector.lua` | 播放入口、Safemode、跳过、与 Dialogue 互斥 |
| `Game/Battle/CinematicTimeline.lua` | 轨道时间与 clip 调度 |
| `Game/Battle/StageActor.lua` | 绑定解析、临时演员生命周期 |
| `Game/Battle/CameraRig.lua` | 扩展 `FollowCamera` 或旁路 camera |
| `Game/Data/Cinematics/*.lua` | 可复用时间线定义（可选） |

---

## 4. 时间线数据模型

### 4.1 定义容器

```lua
---@class CinematicDef
---@field id string
---@field tier string          -- "combat" | "dialogue" | "blocking"
---@field duration number|nil  -- 可选硬上限；nil 则由轨道结束决定
---@field skippable boolean|nil  -- 缺省 true（Tier C）；combat 轨道 false
---@field safemode CinematicSafemode|nil
---@field tracks CinematicTrack[]
```

### 4.2 轨道类型（首版 MVP）

| track | 用途 | clip 字段示例 |
|---|---|---|
| `camera` | 镜头 | `{ t=0, type="blend", mode="explore" }` · `{ t=0.5, type="lookAt", target="bind:ying", dist=18, pitch=52, dur=1.5 }` |
| `actor` | 单位 | `{ t=0, type="spawn", role="silent", enemyId="...", pos=..., despawnAtEnd=true }` · `{ t=1, type="moveTo", bind="hero", pos=..., speed=3 }` · `{ t=2, type="playAction", bind="silent", action="taunt" }` |
| `dialogue` | 电影条 | `{ t=0, type="lines", lines=... }`（内部调 `Dialogue.Play`，阻塞到播完） |
| `subtitle` | 字幕 | `{ t=0, type="text", text="...", dur=2.5 }` |
| `game` | 世界 | `{ t=0, type="setFlag", flag="...", value=true }` · `{ t=0, type="spawnUnit", ... }`（委托 Trigger 动作子集） |
| `audio` | 音频 | `{ t=0, type="playSound", id="..." }` |
| `wait` | 节拍 | `{ t=3, type="delay", dur=0.5 }`（通常内化到 clip.dur） |

**时间**：`t` 为自开播起的秒；同一轨道内 clip **顺序**执行，不同轨道 **并行**。

### 4.3 演员绑定语法

| 引用 | 含义 |
|---|---|
| `bind:hero` | 玩家单位 |
| `bind:name:林母` | 按 `Unit.name` |
| `bind:interact:npc_ying` | 最近映射到交互物生成的表现（可选） |
| `role: silent_one` | 本时间线内 `spawn` 声明的临时 id |

临时演员：

```lua
{ t = 0, type = "spawn", role = "silent_one", kind = "cinematic",
  view = { enemyId = "...", human = true },  -- 或 heroId / legacyKey
  pos = Vector3(...), face = "bind:hero",
  onEnd = "despawn" }   -- despawn | keep | handoff_combat
```

`handoff_combat`：演出末将单位注册进 `enemies_` 并恢复 AI（缄默清狼后介入战斗）。

### 4.4 MapDef 挂载方式

```lua
-- MapDef 新增可选字段
M04.Cinematics = {
    silent_arrival = require("Game.Data.Cinematics.m04_silent_arrival"),
}

M04.Triggers = {
    {
        id = "t_silent_help",
        on = "onTimer",
        params = { delay = 45 },
        once = true,
        actions = {
            { type = "startCinematic", cinematicId = "silent_arrival" },
        },
    },
}
```

或直接内联 `actions = { { type = "playCinematic", tracks = { ... } } }`（短镜头）。

---

## 5. 世界安全化（Safemode）

### 5.1 掩码（可组合）

```lua
---@class CinematicSafemode
---@field pauseCombat boolean       -- 停 Enemy/Follower AI、普攻、自动施法
---@field pausePlayerMove boolean   -- 停摇杆位移（Tier C 默认 true）
---@field pauseCollapseTimer boolean
---@field pauseZoneDefense boolean  -- ZoneControl 不扣分、不刷失守援军
---@field pauseInteract boolean
---@field pauseTriggers boolean     -- 仅允许 Director 注入的 game 轨
---@field hideHud string|nil        -- "minimal" | "none" | nil
```

**默认预设**：

| tier | 预设 |
|---|---|
| `combat` | 全 false（仅 subtitle 轨） |
| `dialogue` | `pauseCombat=true`，`pausePlayerMove=false`（与现 GDD 可并存；若策划要站桩对白则 true） |
| `blocking` | combat + playerMove + collapse + zone + interact；`hideHud="minimal"` |

### 5.2 与现 `inDialog` 的关系

- **收敛**：`CinematicDirector.IsBlocking()` 为真时，`LevelRunner.HandleUpdate` 早退路径与 `inDialog` **合并为** `GameplayFrozen()`。  
- **修复已知缺口**：今日 `Dialogue.IsActive()` 时玩家仍 `UpdateMove` — Tier B 若 `pausePlayerMove=true` 应一并冻结。  
- **崩塌/区域**：blocking 时 `collapseRemaining_` 与 `ZoneControl.Update` 跳过（除非 `safemode` 显式关闭暂停）。

### 5.3 跳过（Skip）

- Tier C：点按/长按跳过（对齐 `Dialogue` 与 `ResultScreen.Skip`）。  
- 跳过时：**立即** `timeline:SeekEnd()`，执行 `onSkip` 轨（可选）或跳至末尾 `game` 轨（保证 unlock/flag）。  
- **禁止**跳过导致软锁：末尾必须有 `unlock` / `setFlag` / `victory` 保底 clip（导演校验）。

---

## 6. 镜头系统（CameraRig）

在 `FollowCamera` 之上增加 **覆盖层**（不破坏跟随逻辑）：

| 模式 | 行为 |
|---|---|
| `follow` | 现状 |
| `lookAt` | `lookAt` 插值到目标世界点/单位；`dist`/`pitch` 覆盖 `distTarget_` |
| `pan` | GDD 11.2：1.5s 内水平偏移 ≤3m |
| `blendBack` | 演出结束 dur 内恢复 follow |

实现要点：

- 演出中 `FollowCamera.SetOverridden(true)`，由 `CameraRig.Update` 写 `cameraNode_.position`。  
- 对话说话人光圈：UI 或 scene 贴花，由 `actor` 轨 `highlight` clip 驱动。

**GDD `lockCamera`（17.3）** = 短 `lookAt` clip + `dur`，数据层一项动作即可。

---

## 7. 与 TriggerSystem 的集成

### 7.1 新增动作

| 动作 | 说明 |
|---|---|
| `startCinematic` | `cinematicId` 或内联 `CinematicDef` |
| `queueCinematic` | 当前播放结束后排队（防叠播） |
| `stopCinematic` | 强制结束（调试用） |

### 7.2 新增触发条件（可选，二期）

| 条件 | 说明 |
|---|---|
| `onCinematicEnd` | `cinematicId` 正常结束 |
| `onCinematicSkip` | 被跳过 |

### 7.3 Boss 阶段关系

Boss **仍无内置阶段机**。HP 触发器可：

- 仅 `subtitle`（Tier A，现状）  
- 或 `startCinematic` 播 2s 特写 + 召唤（Tier C 慎用，需 skippable）

---

## 8. 分级实施路线

### Phase 0 · 契约（1–2 天）

- 本文评审定稿；`TriggerSystem` 注释与 GDD 17.3 **动作表对齐**（标注已实现 / 未实现）。  
- `LevelRunner` 抽出 `GameplayFrozen()`，修复 dialogue 期间玩家仍可移动（若采用 Tier B 站桩）。

### Phase 1 · MVP Timeline（约 1 周）

- `CinematicDirector` + `camera`/`subtitle`/`wait` 轨。  
- 数据：`m01_open_descent`（镜头自高俯冲 + 旁白 subtitle，不接全动画）。  
- `startCinematic` 触发器动作；**可跳过**。

### Phase 2 · 演员轨（约 1 周）

- `spawn` / `moveTo` / `playAction` / `despawn`。  
- 首靶：`m04_silent_arrival`（临时缄默模型走来，台词，handoff 或 despawn）。  
- Safemode blocking 预设。

### Phase 3 · 与 Beat 管线对接

- [`CAMPAIGN_M01_M03_BEATS.md`](CAMPAIGN_M01_M03_BEATS.md) 中 `TBD-演出` 逐项挂 `cinematicId`。  
- 工具：`DebugPlayCinematic(id)`；日志输出轨道时间。

### Phase 4 ·  polish（可选）

- `dialogue` 轨与镜头 `lookAt` 自动对齐说话人。  
- 崩塌 `Fog`/UI 收缩 clip（`game` 轨调 API）。  
- i18n：`lines` 改 textKey。

---

## 9. 示例：m04 缄默入场（策划意图）

```lua
-- Game/Data/Cinematics/m04_silent_arrival.lua
return {
    id = "m04_silent_arrival",
    tier = "blocking",
    skippable = true,
    safemode = { pauseCombat = true, pausePlayerMove = true,
                 pauseCollapseTimer = true, pauseZoneDefense = true,
                 pauseInteract = true, hideHud = "minimal" },
    tracks = {
        camera = {
            { t = 0.0, type = "lookAt", target = "role:silent", dist = 24, pitch = 55, dur = 1.2 },
            { t = 1.2, type = "pan", delta = Vector3(2, 0, 0), dur = 1.0 },
            { t = 4.0, type = "blendBack", dur = 0.8 },
        },
        actor = {
            { t = 0.0, type = "spawn", role = "silent", view = { heroId = "silent_mentor" },
              pos = Vector3(-12, 0, 8), face = "bind:hero", onEnd = "despawn" },
            { t = 0.2, type = "moveTo", role = "silent", pos = Vector3(-4, 0, 6), speed = 4.5 },
            { t = 2.5, type = "playAction", role = "silent", action = "cast" },
        },
        dialogue = {
            { t = 1.0, type = "lines", lines = {
                { speaker = "缄默", text = "你带了三层的人下来。" },
                { speaker = "缄默", text = "塔顶的余烬，你只拿了四成。" },
            }},
        },
        game = {
            { t = 5.0, type = "spawnUnit", def = { enemyId = "frost_wolf" }, count = 0 }, -- 示例：清场由前序 trigger
            { t = 5.0, type = "setFlag", flag = "m04_silent_seen", value = true },
        },
    },
}
```

---

## 10. 风险与约束

| 风险 | 缓解 |
|---|---|
| 过场拖慢手游节奏 | 默认 skippable；首段 <8s；战斗内坚持 Tier A |
| 临时演员与战斗单位重复 | `role` 唯一；handoff 明确注册路径 |
| 镜头与跟随打架 | 单一覆盖栈；结束必须 `blendBack` |
| LSP/测试 | Director 纯 Lua 表驱动；`scripts/tests/cinematic_*.lua` headless 求值时间 |

---

## 11. 评审检查清单

- [ ] Tier A/B/C 与 GDD 11.3 表一致且无矛盾  
- [ ] 每条 blocking 时间线有 skip 保底 `game` 轨  
- [ ] m01/m04 至少各 1 条试点定义已写进 `Data/Cinematics/`  
- [ ] `CAMPAIGN_*` 文档 TBD-演出 改为链接本规格 + cinematicId  
- [ ] UI：blocking 时摇杆/技能灰显或隐藏（`hideHud`）

---

## 12. 变更记录

| 日期 | 版本 | 说明 |
|---|---|---|
| 2026-11-26 | v0.1 | 初稿：架构、数据模型、Safemode、分阶段路线 |