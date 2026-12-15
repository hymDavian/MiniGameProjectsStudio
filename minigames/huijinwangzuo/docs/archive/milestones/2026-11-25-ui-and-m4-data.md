# 归档 · UI 重构与 M4 首批数据（2026-11-25 / 26）

> 自 [STATUS.md](../../STATUS.md) v3.7 拆出。当时已完成，本文件只作记录，不再更新。
> 范围：原 §九–§十三（UI B1–B4、英雄技能/天赋首批、敌人变体与遗物首批）。

## 九、UI 重构 B1+B2（2026-11-25）

> 依据 `UI_CODE_DESIGN.md` v1.1 §2/§3/§4 的目录与契约实现；屏幕与视觉规格依据 `UI_DESIGN.md` v1.1。
> §10 七项引擎 API 核对全部完成并回写（含 4 条新增实现约束）。

### 9.1 新增文件（21 个，全部 ≤800 行）

| 目录 | 文件 | 职责 |
|---|---|---|
| `Game/UI/Theme/` | `EmberTheme.lua` | 「灰烬余火」全部 token（14 色 + 品质色 + 字号/尺寸/动效）+ urhox-libs 主题表（注册名 `"ember"`） |
| `Game/UI/` | `ScreenManager.lua` | 全屏栈（Show/Push/Pop/HandleBack/Skip），含 **Overlay 层随换根重挂** |
| `Game/UI/` | `UIApp.lua` | 唯一门面：主题初始化、屏幕转发、Overlay 转发、`SafeClick`（300ms 防连点）、`HitTest` |
| `Game/UI/Overlays/` | `Toast/Confirm/Loading/RewardPop.lua` | O01 队列≤3 换旧 / O02 危险按钮 300ms 延迟亮起 / O03 最短 600ms / O04 逐条弹入可跳过 |
| `Game/UI/Screens/` | `BootScreen/TitleScreen/HearthScreen/BattleScreen/ResultScreen/ReviveScreen.lua` | S00/S01/S10/S20/S25/S26 |
| `Game/UI/Screens/` | `SettingsModal.lua` | S02 设置浮层（音频滑条 / 画质档 / 摇杆模式，即时落盘） |
| `Game/UI/Screens/BattleModals/` | `PauseModal/BagModal/ShopModal/DialogueBar.lua` | S21/S22/S23/S24 |
| `Game/UI/Widgets/` | `StatCard/QuestCard/SkillBar/MiniMap/BossBar/BuffBar/FollowerCmds/InteractKey/SlotGrid/RelicSlot/CurrencyBar.lua` | 11 个复合控件 |
| `Game/App/` | `MetaView.lua` / `BattleView.lua` / `ResultView.lua` / `BattleHud.lua` | 视图数据（纯数据表）+ HUD 适配器 |

### 9.2 删除文件

`Game/UI/HUD.lua`（749 行）、`Game/UI/MetaUI.lua`（368 行）—— 按 §7.2「批次合并后删除，不留 `-- removed` 残迹」。

### 9.3 分层落地

```
main.lua → AppState → UIApp → ScreenManager → Screens → Widgets → Theme → urhox-libs/UI
                     └──▶ Overlays ─────────▶ Widgets/Theme

逻辑层 → BattleView/MetaView/ResultView（纯数据）→ Screen.Update 读 → 渲染
用户操作 → Screen 事件 → ctx.cmd.* → LevelRunner（业务）
```

- **H1**：Screens/Widgets/Overlays 零 `require` Game.Battle / Game.Meta / Game.Data / Game.App
- **H3**：UI 模块零 `SubscribeToEvent`；每帧只走 `UIApp.Update(dt)`
- **H4**：色值/字号/时长零裸写（全部 `Ember.C` / `Ember.FONT` / `Ember.MOTION`）
- **H5**：每屏顶部 `STRINGS` 表集中用户可见文案
- **H14**：UI 只调 `ctx.cmd.*`；按钮禁用态读 ViewData 的预判字段

### 9.4 验证记录

| 验证项 | 结果 |
|---|---|
| LSP 诊断 | ✅ 0 Error（50 文件） |
| headless validate | ✅ `result: PASS`，`missing_resources: []`，无非环境噪音错误 |
| 界面截图核对 | ✅ 7 屏：Title（灰烬粒子+字标+王座剪影）/ Hearth（顶栏+英雄卡+六宫格）/ BattleHUD（状态卡/任务卡/随从指令/小地图/技能栏含冷却扫圈）/ Bag（5×2 网格+详情条）/ Shop / Result（评级+奖励逐条+隐藏目标揭示）/ Revive（倒地剪影+三选一）/ Settings（三分组+滑条） |
| 浮层互斥回归 | ✅ 暂停→冻结(`paused=true`)→关闭→解冻(`paused=false`)→背包(`bag`)→关闭(`nil`)→商店(`shop`)→结算跳转，全链路无错 |
| Boot 导航 | ✅ Boot(最短 600ms) → Title；存档存在时显示「继续冒险 + 进度 caption」，无存档只显示「新的旅程」 |
| Overlay 换根 | ✅ 修复前设置浮层不显示；引入 `SetOverlayLayer`/`AttachOverlay` 后正常 |

### 9.5 已知边界（B3 已补，B4 待办）

| 项 | 现状 |
|---|---|
| ~~英雄/遗物/天赋/图鉴 子页~~ | ✅ B3 已实现（见 §十） |
| ~~每日任务/成就、章节地图、混战参数~~ | ✅ B4 已实现（见 §十一） |
| 章节地图 / 混战参数页 | 无独立屏；「剧情出击」直接进当前续接图 |
| 商店卖回 | ShopModal 已实现卖回页 UI（`sellRows`），数据由 `BattleHud.AttachSellRows` 组装，卖价按 GDD 6.6 保底 10 金（物品定义暂无标价字段） |
| 广告位 ×5 | 按钮位已在 Result/Revive 就位，点击给出「接入后开放」toast |
| 拖动施法预览 | 技能栏未实现拖动手势（需世界层范围预览配合） |
| 迷你地图迷雾 | 已实现 32×32 网格探索累计 + 三态渲染；未接入真实 Fog 数据源（用视野半径近似） |

---

## 十、UI 重构 B3（2026-11-25）

> 依据 `UI_CODE_DESIGN.md` §7.2 B3 批次：HearthScreen + Heroes/Relics/Talents 迁移 MetaUI。
> 本批次额外补入 Codex（图鉴与合成），使 Meta 四子页全部可用。

### 10.1 新增文件

| 文件 | 行数 | 职责 |
|---|---|---|
| `Game/UI/Screens/MetaPage.lua` | 108 | Meta 子页共用外框（‹ 返回 + 标题 + 右侧货币 + 内容区） |
| `Game/UI/Screens/HeroesScreen.lua` | 262 | S11 英雄选择（4 卡片流 + 属性/技能/快捷入口 + 出战 CTA） |
| `Game/UI/Screens/RelicsScreen.lua` | 191 | S12 遗物装配（2 槽 + 按 tier 分组列表 + 门槛角标） |
| `Game/UI/Screens/CodexScreen.lua` | 306 | S13 图鉴与合成（收集度 / tier 页签 / 合成 CTA + O04 弹出） |
| `Game/UI/Screens/TalentsScreen.lua` | 358 | S14 天赋树（root + 3 分支 × 4 层 + 呼吸光 + 详情抽屉 + 洗点） |

### 10.2 扩展

| 文件 | 改动 |
|---|---|
| `Game/App/MetaView.lua` | +`BuildHeroes` / `BuildRelics` / `BuildTalents` / `BuildCodex` / `SetHero` / `HeroUnlockState` / `TierRarity` |
| `Game/UI/ScreenManager.lua` | +`Rebuild(ctx)`：原地重建栈顶屏（栈深度不变） |
| `Game/UI/UIApp.lua` | +`RefreshCurrentScreen(ctx)`：数据变更后刷新当前屏 |
| `Game/App/AppState.lua` | +`PushMetaScreen` / `PopMetaScreen` / `RefreshMetaView`；Meta 命令接入 `onSetHero` / `onEquipRelic` / `onUnequipRelic` / `onSynthRelic` / `onTalentPick` / `onTalentReset` |
| `Game/UI/Screens/HearthScreen.lua` | 「遗物图鉴」拆为「遗物装配」+「遗物图鉴」两个入口 |

### 10.3 分层落实

- **H1**：四个子页零 `require` 业务模块，全部经 `ctx.meta` + `ctx.cmd` 读写
- **H2**：`MetaView.BuildHeroes/Relics/Talents/Codex` 全部返回纯数据表
- **H14**：UI 只调 `cmd.onSetHero(heroId)` 等命令，未解锁判定、星尘扣费等规则全在 App/Meta 层

### 10.4 验证记录

| 验证项 | 结果 |
|---|---|
| LSP 诊断 | ✅ 0 Error（54 文件） |
| B3 回归断言 | ✅ **34/34**：四类视图构建 / 四屏 push+pop 各 3 断言 / 换英雄写入存档 / 点亮天赋节点 |
| 全量 validate | ✅ `result: PASS`，`missing_resources: []` |
| 界面截图 | ✅ 英雄（4 卡 + 选中高亮 + 属性/技能）、遗物（空态引导）、图鉴（4 tier 进度 + 合成区）、天赋（root + 三分支树 + 未分配点数） |

### 10.5 B3 修复的问题

| 问题 | 原因 | 修复 |
|---|---|---|
| 天赋节点只显示 1 个字 | `string.sub(name, 1, 3)` 按字节截断中文 | 改为完整显示 + 2 行自动换行 |
| 第四层二选一节点挤压 | 分支列宽不足 | 节点 56→68px，列宽 = 2×NODE+6，分支间距 8→24 |
| `.ui` 子页数据过期 | 子页内变更后未刷新 ctx | 新增 `onRefreshMetaView` → 重建视图 → `Rebuild` 当前屏 |

---

## 十一、UI 重构 B4（2026-11-25）

> 依据 `UI_CODE_DESIGN.md` §7.2 B4 批次（Codex/CampaignMap/Arena/Daily/商店卖回）。
> Codex 与商店卖回已在 B3/B2 完成，本批次补齐其余三屏 + 广告位框架。

### 11.1 新增文件

| 文件 | 行数 | 职责 |
|---|---|---|
| `Game/App/Ads.lua` | 66 | 激励视频统一入口：一次完成态 + 两条失败路径兜底（无 SDK 环境自动降级） |
| `Game/Meta/DailyTasks.lua` | 176 | 每日任务：3 条指标任务、跨日重置、**可替换时间源**（`SetTimeSource`）、领取幂等 |
| `Game/UI/Screens/CampaignMapScreen.lua` | 275 | S15 章节地图（线性节点链 + 四态节点 + 信息卡 + 出击/重打） |
| `Game/UI/Screens/ArenaScreen.lua` | 222 | S16 混战参数（起始等级 / 本周词条 / 遗物 / 营地数 + S/A/B 评级说明） |
| `Game/UI/Screens/DailyScreen.lua` | 265 | S17 每日任务与成就（双页签 + 进度条 + 领取 + 刷新倒计时） |

### 11.2 扩展

| 文件 | 改动 |
|---|---|
| `Game/App/MetaView.lua` | +`BuildCampaign` / `BuildArena` / `BuildDaily` / `CampaignChain`；`MetaViewData` 补 `fragmentTotals`；回廊 `dailyClaimable` 接真实数据 |
| `Game/App/AppState.lua` | +三屏注册；Meta 命令 `onOpenCampaignMap` / `onOpenArenaParams` / `onClaimDaily`；**广告命令** `WatchResultAdReward`（结算 ×2，带并发锁与一次性领取）/ `WatchReviveAd`（复活，带失败回滚） |
| `Game/App/ResultView.lua` | 星尘奖励行带原始数值；视图暴露 `adDoubleStardust` |
| `Game/UI/Screens/ReviveScreen.lua` | 广告按钮改为异步：失败时恢复按钮态（原来失败会卡死） |
| `Game/UI/Screens/HearthScreen.lua` | 「剧情出击」→ 章节地图、「自由混战」→ 混战参数页 |
| `Game/Meta/Settlement.lua` / `Game/App/BattleState.lua` | 每局结算记录每日任务进度（battle / win / kill） |
| `Game/App/LevelRunner.lua` | **回刷保护**：非当前战役节点胜利不推进战役链路（避免覆盖真实进度） |
| `Game/App/SaveManager.lua` | +`IsMissionCompleted` |
| `Game/Battle/Shop.lua` | 视图契约 `HUDShopView` / `HUDShopRow` 回迁（原定义在已删除的 HUD.lua 中） |

### 11.3 广告位落地状态（GDD 14.6 ×5）

| 广告位 | 状态 |
|---|---|
| 结算星尘 ×2 | ✅ 已接入（每局结算限一次，进行中防重复点击） |
| 失败复活 | ✅ 已接入（单局 ≤3 次守门在 `BattleState`，失败恢复按钮） |
| 商店刷新库存 | ⏸ 按 UI_DESIGN「接入前隐藏」，UI 未暴露 |
| 每日免费中等碎片 ×3 | ⏸ 待 TapTap 广告位配置后开放 |
| 其余 | ⏸ 同上 |

> 无 SDK 环境（headless / 编辑器预览）自动降级为 toast 提示，不会卡住流程。

### 11.4 验证记录

| 验证项 | 结果 |
|---|---|
| LSP 诊断 | ✅ 0 Error（58 文件） |
| B4 回归断言 | ✅ **39/39**：三类视图构建 / 三屏 push+pop / 每日进度→领取→重复领取拦截 / **跨日重置** / 广告降级 / 回廊字段 |
| 回刷保护断言 | ✅ **2/2**：回打非当前节点后 `campaign.current` 保持 m03 不被改写 |
| 全量 validate | ✅ `result: PASS`，`missing_resources: []` |
| 界面截图 | ✅ 章节地图（3 节点四态 + 信息卡）、混战参数（词条/遗物/评级表）、每日任务（进度条 + 领取态） |

### 11.5 B4 修复的问题

| 问题 | 原因 | 修复 |
|---|---|---|
| 回刷老图会覆盖战役进度 | `CommitCampaignProgress` 无条件按 nextMission 推进 | 增加「仅当前节点推进」判定 |
| 广告失败后复活按钮永久禁用 | 点击即锁按钮且清除待复活状态 | 命令改为携带完成回调，失败恢复按钮 |
| `HUDShopView` 类型悬空 | 类定义随旧 HUD.lua 一起删除 | 契约回迁到 `Shop.lua` |
| 混战参数「本周词条」竖排挤压 | Row 控件区无伸缩宽度 | 控件区 `flexGrow=1` + 标签固定宽 110 |

### 十二、M4 英雄技能与天赋内容首批（2026-11-26）

> 本批按数据填充执行；未新增战斗逻辑 / Effect / targeting。接入缺口与后续验收细节见 `docs/content/M4_CONTENT_INTEGRATION_GAPS.md`。

| 文件 | 本批内容 |
|---|---|
| `Game/Data/Skills.lua` | 新增英雄技能 13 个（骑士奥义 1 个；法师、游侠、守望者各 4 个）与支撑 Buff；Skills.lua 当前共有 17 个 Skill 注册。 |
| `Game/Data/Heroes.lua` | 四英雄技能配置统一为 Lv.1 / 3 / 5 / 10 解锁；Lv.10 槽位配置为手动奥义。法师/游侠远程射程 7m，守望者近战射程 2.4m。 |
| `Game/Meta/TalentTree.lua` | 法师、游侠、守望者各新增 16 节点；骑士补到 16 节点。三位英雄按铁壁 / 灰烬 / 誓约主题区分；只使用已有 modifiers / skillPatch / 被动类型。 |
| `docs/content/M4_CONTENT_INTEGRATION_GAPS.md` | 记录友军目标、位移控制、敌人/随从技能等缺口；记录 Lv.10 关卡可达性与后续实测要求。 |

**奥义方向**：骑士「王座燃烧」短时大幅提升攻防机动并持续回复；法师「灰烬王庭」以大范围灼烧和蚀甲建立清群爆发窗口；游侠「万矢归林」大范围标记并减速，转为群体压制；守望者「不灭守炉者」自身治疗、驱散并获得持续承压与自愈强化。数值属于首轮配置，需待 Lv.10 战斗实测后逐项调整。

| 验证项 | 结果 |
|---|---|
| LSP 诊断 | ✅ 0 Error（工作区诊断；有现存 warning，不作为本批新增错误） |
| `git diff --check` | ✅ 通过 |
| 官方 `build` | ✅ `main.lua` 构建成功 |
| UrhoX Runtime validate | ✅ 报告 `result: PASS`，`missing_resources: []`，过滤已知 headless/音频环境噪音后无真实脚本错误；`test_result: NOT_RUN`，无本批断言执行 |

> **限制**：m01/m02/m03 等级上限实际为 5/5/7，当前剧情章节无法解锁 Lv.10 奥义；游侠的 m04 解锁节点尚未注册。本轮没有英雄实战断言或奥义手感测试，也未生成图标/角色美术等项目资源。天赋点数校验问题已在 §十四 修复。

### 十三、M4 敌人变体与遗物首批数据（2026-11-26）

> 按“只写数据，不改逻辑”推进。敌人变体基于已有注册表展开，并在现有关卡等量替换；遗物只使用现有被动解释器支持的类型，不添加新效果。

| 文件 | 本批内容 |
|---|---|
| `Game/Data/Enemies.lua` | 新增 6 个 base 变体：灰原猎兽、灰岩巨兽、老练匪徒、游荡烬魂、猎人斥候、矿工监工幽灵。仅覆写现有单位属性、阵营继承和表现字段。 |
| `Game/Data/M01.lua` | 敌人数维持 6，只将等量普通敌人换成灰兽/匪徒/烬魂变体。 |
| `Game/Data/M02.lua` / `M03.lua` | 各等量换入 1 个猎人斥候 / 矿工监工幽灵，保留阵营与 `ghost` 隐藏目标标签。 |
| `Game/Data/Relics.lua` | 全库共 10 件固定词条遗物（M3 首版 3 件 + 本批新增 7 件）；首通奖励挂接林语 / 矿脉护符，属性按 GDD tier 红线核对。 |

**遗物 tier 分布**：T1 ×3 / T2 ×2 / T3 ×3 / T4 ×2。正向词条按四英雄最低基础值计算，均未超该 tier 上限；T1/T2 带负面属性词条。本批没有增加遗物 `aura`、`onKill` 或友军光环数据。变体只在 M01–M03 等量替换，没有增加刷怪数量。

| 验证项 | 结果 |
|---|---|
| 数据引用审查 | ✅ M01–M03 共 17 个敌人条目均可展开；6 个变体注册、首通遗物 ID 与定义相符 |
| LSP / `git diff --check` | ✅ 0 Error / 通过 |
| 官方 build / Runtime validate | ✅ 构建成功；自定义数据断言 **135/135**（敌人展开、全图引用、遗物被动类型/引用、属性 tier 红线、首通奖励），`result: PASS`、`missing_resources: []` |

**敌人字段限制**：变体基于当前创建器消费的属性字段，未配不同赏金或追击半径；随机混战模板池与 `Enemies.lua` 分离，本批变体只在 M01–M03 显式引用。M03 首通的 T2 矿脉护符可重打 M03 使用，在 m01/m02 受 T1 门槛限制。被动触发概率与组合强度还需实战调优。

> 上述 `gold` / `leashRange` 透传与混战模板池分离限制已在 §十四 修复。

---

