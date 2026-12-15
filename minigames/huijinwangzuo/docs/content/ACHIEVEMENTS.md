# 成就系统（游戏侧接入）

> 更新日期：2026-11-27（远端 403 状态未变，见 [STATUS.md](../STATUS.md) §五）
> 目标平台：TapTap Android / iOS / PC
> 状态：**本地接入完成；远端定义未创建（成就服务未开通）**

---

## 一、当前状态

| 项目 | 状态 |
|---|---|
| 游戏侧目录 / 上报封装 | ✅ 完成（`scripts/Game/Meta/Achievements.lua`） |
| SDK listener 与 toast | ✅ 完成（`Start` 注册一次，`Stop` 注销） |
| 触发点接线（胜利 / 隐藏 / 遗物 / 等级 / 混战） | ✅ 完成 |
| 每日页成就目录 UI | ✅ 完成（只读目录 + 打开平台成就） |
| TapTap 远端成就定义 | ⛔ **未创建**：`sync_achievements` 返回 403「该应用没有开通成就服务」 |
| 发布 / 测试数据重置 | ⛔ 未执行（服务未开通，且发布需开发者显式确认） |

### 开通前必须做的事

1. 开发者前往 TapTap 开发者中心，为当前应用（app_id 1095028 / developer_id 545276）开通**成就服务**。
2. 开通后重新执行 `achievement(op="sync_achievements")`。
3. 按下方目录创建 22 个普通成就（`achievement_id`、`total_steps`、`title`、`sub_title`、`is_hidden`）。
4. 创建即进入审核；**不要自动发布**，需开发者确认后再 `check_publish_achievements` → `publish_achievements`。
5. 真机联调前用 `add_achievement_test_users` 添加测试账号；重测用 `reset_achievement` / `reset_achievement_test_user`（破坏性，需明确要求）。

> 服务未开通期间，`Unlock` / `Increment` / `Show` 全部安全降级：只打印 `[Achievement] (offline) ...`，不影响游戏流程、不阻塞结算。

---

## 二、代码结构

| 文件 | 职责 |
|---|---|
| `scripts/Game/Meta/Achievements.lua` | 目录、SDK 生命周期、`Unlock` / `Increment` / `UnlockHidden` / `Show` 安全封装、`Debug()` |
| `scripts/main.lua` | `Start()` 调 `Achievements.Init()`；`Stop()` 调 `Achievements.Shutdown()` |
| `scripts/Game/Meta/Settlement.lua` | 胜利/结算触发：首胜、m01、m10、完美路线、重燃结局、遗物、Lv.21、混战 S、累计击杀 |
| `scripts/Game/App/LevelRunner.lua` | 隐藏目标完成时 `Achievements.UnlockHidden(def.id)` |
| `scripts/Game/App/AppState.lua` | `cmd.onOpenAchievements` → `Achievements.Show()` |
| `scripts/Game/UI/Screens/DailyScreen.lua` | 成就页签：目录列表、隐藏占位、累计步数、打开平台成就 |
| `scripts/Game/Debug.lua` | `DebugAchievements()` / `DebugUnlockAchievement(id)` |

设计约束（遵循 `setup-achievements` skill）：

- 只用 `sdk` 客户端接口，不自行接入原生成就 SDK。
- listener 只注册一次；不按次注册/注销。
- 不对白金成就做任何主动上报，也不硬编码白金 ID。
- 单次成就用 `UnlockAchievement`，累计成就用 `IncrementAchievement` 且只传正整数增量。
- 同一事件不重复上报；`Achievements` 内部用 `sent_` 做本局去重。

---

## 三、成就目录（22 项普通成就）

### 主线 / 结局

| achievement_id | 名称 | 说明 | 隐藏 | 步数 |
|---|---|---|---|---|
| `first_victory` | 初次胜利 | 完成任意一局战斗 | 否 | 1 |
| `m01_clear` | 离开村庄 | 通关 m01 燃尽的村庄 | 否 | 1 |
| `all_clear` | 走到最后 | 通关 m10 灰烬王座 | 否 | 1 |
| `perfect_route` | 有炉火的世界 | m01–m09 全部隐藏目标达成 | 是 | 1 |
| `ending_rebirth` | 重燃 | 达成完美结局「重燃」 | 是 | 1 |

### 章节隐藏目标（映射 `HIDDEN_MAP`）

| achievement_id | 名称 | 说明 | 对应隐藏目标 |
|---|---|---|---|
| `hidden_m01_children` | 一个都不能少 | 救下 m01 的 3 名村民 | `h_m01_all_children` |
| `hidden_m02_treants` | 林子的沉默 | m02 不伤害任何树精 | `h_m02_spare_treants` |
| `hidden_m03_ghost_rest` | 不该挖的东西 | 让 m03 矿工幽灵安息 | `h_m03_ghost_rest` |
| `hidden_m03_the_cut` | 有人来过 | 查看 m03 矿壁切口 | `h_m03_the_cut` |
| `hidden_m04_no_death` | 一个都不许少 | m04 全程无随从倒地 | `h_m04_no_follower_death` |
| `hidden_m05_all_survivors` | 一个都不留 | 救下 m05 全部 4 名幸存者 | `h_m05_all_survivors` |
| `hidden_m05_share_all` | 分走所有 | 把 m05 全部余烬分给商队 | `h_m05_share_all` |
| `hidden_m06_all_priests` | 他们信的也是真的 | 说服救下 m06 全部 3 名祭司 | `h_m06_save_all_priests` |
| `hidden_m07_all_refugees` | 这里是家 | 救下 m07 全部 6 名难民 | `h_m07_all_refugees` |
| `hidden_m07_hold_all` | 寸土不让 | m07 胜利时守住全部 3 个区域 | `h_m07_hold_all` |
| `hidden_m08_the_ember` | 如果 | 找到 m08 雪地里的余烬 | `h_m08_the_ember` |
| `hidden_m09_spare_wardens` | 他们等了很久 | m09 停手放过守炉人 | `h_m09_spare_wardens` |

### 长期目标

| achievement_id | 名称 | 说明 | 隐藏 | 步数 |
|---|---|---|---|---|
| `first_relic` | 第一件遗物 | 获得任意一件遗物 | 否 | 1 |
| `relic_ten` | 拾烬收藏家 | 累计获得 10 件不同遗物 | 否 | 10 |
| `level_21` | 走到极限 | 英雄达到 Lv.21 | 否 | 1 |
| `arena_s` | 混战大师 | 自由混战获得 S 评级 | 否 | 1 |
| `kills_100` | 一百次熄灭 | 累计击杀 100 个敌人 | 否 | 100 |

---

## 四、触发规则

| 成就 | 触发位置 | 判定 |
|---|---|---|
| `first_victory` | `Settlement.CommitVictory` | 每次胜利调用，SDK/本地去重 |
| `kills_100` | `Settlement.CommitVictory` | `Increment(kills)`，按本局击杀累加 |
| `m01_clear` / `all_clear` | `Settlement.CommitVictory` | 以「通关过该图」为条件，不依赖首通，重打可补报 |
| `perfect_route` | `Settlement.CommitVictory` | 本局完美 + `PerfectRoute.IsEligible()` |
| `ending_rebirth` | `Settlement.CommitVictory` | `data.reason == "rebirth"` |
| `first_relic` | `Settlement.CommitVictory` | 结算后拥有 ≥1 件遗物 |
| `relic_ten` | `Settlement.CommitVictory` | 每解锁一件**新**遗物 `Increment(1)` |
| `level_21` | `Settlement.CommitVictory` | 局内等级 ≥21 |
| `arena_s` | `Settlement.CommitVictory` | 混战评级 S |
| `hidden_mXX_*` | `LevelRunner` 隐藏目标 `complete` | `UnlockHidden(def.id)`，经 `HIDDEN_MAP` 映射 |

> 设计取舍：不把上报挂在「首次」标记上。SDK 缺失或网络失败时本地不会记录，若只在首通上报会永久漏掉；改为每次满足条件都调用，由 SDK 与 `sent_` 去重。

---

## 五、UI

- 每日页 → 成就页签：展示完整目录（隐藏成就显示「隐藏成就 / 达成条件后揭晓」），累计成就显示「累计 N」。
- 顶部按钮「打开平台成就」调用 `onOpenAchievements`；SDK 不可用时 toast 提示「无法打开成就页（未开通或网络异常）」。
- 不提供自建领取/奖励 UI：成就进度与奖杯由 TapTap 平台展示（遵循 `setup-achievements` 的约束）。
- 每日页与成就页共用同一个 `UI.ScrollView` 容器，窄屏下不会裁切。

---

## 六、验证

| 验证项 | 结果 |
|---|---|
| 目录完整性 | ✅ 22 项，ID 无重复 |
| 隐藏目标映射 | ✅ 12/12，与 M01–M09 的 `Hidden.id` 一一对应 |
| LSP 诊断 | ✅ 0 Error |
| 官方 build | ✅ 成功 |
| 真机 / 平台成就 | ⛔ 待服务开通后执行 |

---

## 七、成就图标映射（AI 生成，256×256）

`create_achievement(image_url=...)` 时按 `achievement_id` 取用，路径相对 `assets/`：

| achievement_id | 图标文件 |
|---|---|
| `first_victory` | `image/art/achievements/first_victory.png` |
| `m01_clear` | `image/art/achievements/m01_clear.png` |
| `all_clear` | `image/art/achievements/all_clear.png` |
| `perfect_route` | `image/art/achievements/perfect_route.png` |
| `ending_rebirth` | `image/art/achievements/ending_rebirth.png` |
| `hidden_m01_children` | `image/art/achievements/hidden_m01_children.png` |
| `hidden_m02_treants` | `image/art/achievements/hidden_m02_treants.png` |
| `hidden_m03_ghost_rest` | `image/art/achievements/hidden_m03_ghost_rest.png` |
| `hidden_m03_the_cut` | `image/art/achievements/hidden_m03_the_cut.png` |
| `hidden_m04_no_death` | `image/art/achievements/hidden_m04_no_death.png` |
| `hidden_m05_all_survivors` | `image/art/achievements/hidden_m05_all_survivors.png` |
| `hidden_m05_share_all` | `image/art/achievements/hidden_m05_share_all.png` |
| `hidden_m06_all_priests` | `image/art/achievements/hidden_m06_all_priests.png` |
| `hidden_m07_all_refugees` | `image/art/achievements/hidden_m07_all_refugees.png` |
| `hidden_m07_hold_all` | `image/art/achievements/hidden_m07_hold_all.png` |
| `hidden_m08_the_ember` | `image/art/achievements/hidden_m08_the_ember.png` |
| `hidden_m09_spare_wardens` | `image/art/achievements/hidden_m09_spare_wardens.png` |
| `first_relic` | `image/art/achievements/first_relic.png` |
| `relic_ten` | `image/art/achievements/relic_ten.png` |
| `level_21` | `image/art/achievements/level_21.png` |
| `arena_s` | `image/art/achievements/arena_s.png` |
| `kills_100` | `image/art/achievements/kills_100.png` |

> 生成配置：`resolution 0.5K + quality low + seed 20261126`，风格与游戏余烬主题统一。白金成就图标已生成：`image/art/achievements/platinum.png`（已登记 `Art.Achievements.platinum`）。
>
> 遗物 / 物品图标同批生成（同配置），已登记 `Art.Relics` / `Art.Items`（`scripts/Game/Data/Art.lua`）。
