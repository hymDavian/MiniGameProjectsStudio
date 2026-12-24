# 23. Phase 4 玩家反馈：技能/交互/镜头/金库/引导/UI 信息架构

- 状态：**已实现**（Phase4 + Phase5 小修；回归见 `tests/self-test-player-feedback-4.mjs`）。
- 目标：直接回应玩家反馈——“UI 过于复杂但实际操作简单、UI 简陋、找不到建箭塔/买雇佣兵/强制存钱、交互键位置、30 帧/手感、点击驻守等按钮在移动时无效、找不到回到英雄视角”。
- 非目标：不重写玩法规则/数值；不新增存档字段；不改 3A-3C 已冻结的共享行为（officer/英雄/医疗/占点/治疗统计拆分）。本文件只记录已拍板方案与已落地接口/UI/残余。

## 1. 反馈 → 方案映射

| 玩家反馈 | 根因（审计 03:43） | Phase 4 方案 |
|---|---|---|
| 找不到建箭塔 | 主入口藏在“部队”子页；`修箭塔` 在 “发展→纲领” 又被默认“科技”页藏；无教程 | 新底栏“军务”hub 第一张卡即 `修箭塔`（`#campaign-hub-build`）；旧 `#campaign-build` 保留；主入口+成本直接显示；随机不显示成本的问题保留待后续（见残余） |
| 找不到买雇佣兵/市场 | 只在已占领点位 220 内的交互→点位浮动菜单；`军需` 页实为广告/宝石/抽卡；无教程 | “军务→设施”页（`#campaign-facilities`，`data-facility-action="market-buy|merc-hire"`）；保留点位快捷入口；点位菜单改**固定底部动作条**；`军需` 改名/收进“补给站”，不再与市场/雇佣兵混名 |
| 找不到“强制存钱” | 全仓无 `存钱|强制存|存资源|储蓄` 入口；只有 `ledger-6 国库` 科技（+150 开局金）和自动“攒资源”台账 | 金币 20% 自动入**英雄金库**，玩家可调 0/20/50/100%；金库只给玩家花、AI 不可花；玩家支付金库优先；原路退款。**资源保留/预算锁仍未实现**（语义待拍板，见 §5） |
| UI 复杂但操作简单 | 底栏 4 项里“采运/战况”0 操作；纯信息占主位；约 25 个常驻可点目标；主 HUD 重复兵力滑条 | 底栏改 `指挥/军务/情报` 三键 + 菜单；军务/情报为图标 hub；采运/战况/台账归情报；兵力滑条只保留左上一条（兵种面板内仍同源） |
| UI 简陋 | 无图像层级、按钮 22-34px、长时间文字、无 disabled 原因、hover-only 提示 | 共享 UI 美术/建筑图、hub 卡/横幅、金库面板、设施卡、点位底栏；按钮加大；disabled 样式/原因；标题/aria 补原因；引导/补给标签化 |
| 交互键位置 | 交互与技能同区但无上下文说明；点位操作浮在点位上方；回城位置战役/演练不一致；键盘无交互/镜头键 | 交互保持右下大按钮、按下即响应（`hero:interact`）；上下文 label/hint 明确；点位改底栏；回城保留左上并统一；新增镜头按钮；保留 J/K/U/L；键位说明待后续帮助层（残余） |
| 30 帧/手感 | 无 30fps 帽；每帧两次 renderHud；隐藏小地图仍每帧重画；镜头平滑 0.18/死区 20%；技能按下即施放无预览 | HUD store 订阅单次/帧、`updateFrame` 不再 renderHud；小地图仅 drill 重画；引导/技能/交互改为按下预览、抬起释放；未改帧率/未做真机 profiling（残余） |
| 移动时点驻守无效 | “驻守目标”默认选敌方被禁；点位菜单跟相机移动/离开 220 关闭；click 在 release 判定时落点漂移；pointKey 变化重建 DOM；disabled 无样式；旧引导 mask 拦截 | 随机默认目标改**首个非敌方**（可驻守）；disabled 原因挂 title/aria；点位改 fixed 底栏、positionPointMenu 清 inline；引导遮罩 `pointer-events:none`；点位按钮 disabled 样式；旧 `pointKey` 重建保留但底栏稳定（仍建议后续减少重建，见残余） |
| 找不到回英雄视角 | 仅左上信息板标题可点；`#map-mode` 在战斗被隐藏；左上“跟随英雄”是部队军令 | `#campaign-camera-follow`（回英雄）在镜头工具区，与 `#drill-heading` 都可点；`map:follow`；`data-camera-mode`/`.is-free`；教程 camera 步；文案区分“部队跟随” |

## 2. 已拍板规则

### 2.1 技能：按下预览、抬起释放
- 三技能（主/副/专属）统一：按下**只建 `world.hero.aim`**，不 cast、不扣冷却、不写 casts/effects；按住刷新；抬起（`released>0`）**恰好一次**施放并写 `casts[index]++`、`cooldowns[index]=config.skillCooldowns[index]||skill.cooldown||16`；`cancelled>0`（pointercancel/失焦/取消手势）只清 aim，绝不 cast；`actions.cancel.pressed`（Esc）清 aim；无 held/released/cancelled 也清 aim。
- 短按：`pressed` 与 `released` 同帧 → cast 一次。冷却中按下只 feedback、不建 preview；倒地/outcome/缺技能不预览。
- 旧兼容：只有布尔 `{pressed:true}`（无 held/released/cancelled 键）的旧夹具直接施放一次；`{pressed:1}` 数值但无生命周期键按新语义清 aim、不 cast（测试据此锁定）。
- 自动辅助：dir 类（盾击/穿林箭/铁骑破阵）压下时吸附射程内最近可打敌人方向，否则 facing；拖动超过死区 10px 改方向（忽略距离）；target 类（灰烬咒/疾风连射）自动锁最近；point 类（荆棘/烈焰）预置最近敌或前方 140；self 类（坚壁阵/回春/铁冠震地/铁骑回旋）只显示半径。拖动落点受 range/通视钳制。释放用**同一份 aim**；目标失效则落空。
- 坚壁阵激活时再按 skill2：立即解除，不 cast、不进入预览、不增加 casts。
- 预览绘制：`heroCombatPainter.drawSkillAimOverlay` 每帧由 drawCombatLabels 调用，不占 effects 48 上限；UI `#drill-{shield,skill2,skill3}` `.is-aiming` / `data-aiming="true"`，`#drill.dataset.aiming`；按压携带 pointermove 位移。
- 输入：`InputState` 新增 `aims`、`actions[id].cancelled`；`setAim/releaseAim/setAction(...,{cancel})`；`sample().actions` 生命周期键。`ironCrown` actions 增 `cancel:['Escape']`。

### 2.2 交互：共享判定 + 敌人优先
- 唯一判定 `resolveHeroInteract(world, config)`；UI 显示、按下触发、runtime 执行共用。优先级：**普攻范围内最近可打敌人 > 可拾取装备（背包未满） > 岩石/路障 > 已占领点位 > 背包满(loot-blocked) > 空挥(forward)**；倒地/outcome 只保留 loot/point/loot-blocked，否则 none（不迎战、不空挥）。
- `hero:interact` payload `{type, enemyId?, obstacleId?}`；`campaignSystem`/`randomBattleSystem`/`drillSystem` 监听并调 `heroInteract`，系统写 feedback。`hero:attack-obstacle` 保留兼容（DrillUi 不再发，只在注释保留 token）。
- `DrillUi` 交互改 **pointerdown**（button 0）+ 键盘/程序化 `click`（detail 0）兜底；loot/point 仍走原事件；enemy/obstacle/forward 发 `hero:interact`。`data-interact`：`enemy|loot|loot-blocked|obstacle|point|forward|none`；label 敌人/空挥=攻击，岩石/路障=攻击+名。
- `heroInteract` 重新判定：enemy→`attackHeroEnemy`；obstacle→`attackHeroObstacle`（新增护栏：无当前攻击/冷却/连射时，若普攻范围有敌人则返回“附近有敌人，先迎战。”不开打）；forward→`attackHeroForward`；loot/point/空态返回 ''（UI 处理）。
- **岩石/路障蓄力中**：若敌人进入普攻范围，`attack.targetId` 改判为敌人、`redirected=true`，岩石不受击；若敌人又离开则落空。**空挥**只结算 `pickHeroAttackEnemy` 最近可打敌人；绝不结算建筑/岩石/路障。自动普攻仍“敌人→敌方建筑”，**不自动锁岩石**；岩石只由交互主动攻击。
- 冷却/回城/倒地/连射/已有攻击的 gate 顺序保留。

### 2.3 镜头与镜头引导
- `#campaign-camera-follow` 在 `.ic-camera-tools`、`#map-zoom` 前；`#drill-heading` 保留；两者均发 `map:follow`。仅当 `world.mode==='campaign'` 且 `world.tutorial && !done && step===1` 时，额外发 `campaign:guide-action {step:'camera'}`（campaignSystem 既有 handler 递增 `stats.guide.camera`）。
- `renderCamera` 每帧按 `camera.mode` 切 `.is-free` / `data-camera-mode`；**仅 `world.mode==='drill' && state==='playing'` 才重画 `#map-mini`**（战役/随机 `.ic-map-box` 隐藏，不再每帧画）。
- `CampaignUi.updateFrame` 不再 `renderHud`：HUD 仅由 `store.subscribe(() => this.renderHud())` 单次/帧；`updateFrame` 只清/保持点位定位（fixed 底栏无需重算）。
- **未改** `GameApp` rAF/逻辑步长，未加任何限帧代码；30fps 问题按“先 profiling、去重复渲染”处理，本轮无性能数字（残余）。

### 2.4 英雄金库（默认 20%）
- `world.vault = {gold, ratio, goldRemainder}`；`initVault` 在两模式开局调用，默认 `DEFAULT_VAULT_RATIO=0.2`；旧夹具无 vault 时 `vaultOf` 懒建 ratio 0（不改变旧夹具行为）。每局重置，**不写存档**。
- **只工人金币**：`economyCore.deliverCargo` 全额入公共库存后，两模式 `onDeposited` 调 `vaultAfterDeposit`，仅 `delivered.kind==='gold'`（城下+外矿）按 `exact = remainder + amount*ratio; cut=min(amount, floor(exact+1e-9))` 从 `resources.gold` 划到 `vault.gold`；余量累进；ratio 0 清余量；ratio 1 全存。初始金/掉落/遗迹/奖励/广告/卖装备/路障石等**不进**金库；`deliveredGold/deliveredOuterGold/goldTrips` 保持 gross。
- **AI 不可花**：`stockOf/affordable/resourceShortage/payResources/refundResources` 签名与行为未改（只看公共库存）；AI 训练/发展/招工仍用这些。金库独立对象，不放进 resources/supply。
- **玩家金库优先**：`payPlayerResources` 金币先扣 `vault.gold` 再扣 `resources.gold`；木石粮只扣库存；`recordSpending` 仍记公共 `spent*` 全额；返回 `{gold:n}`。`playerGoldAvailable=resources.gold+vault.gold`；`playerAffordable/playerShortage/playerShortageText` 金币按 stock+vault，其他只 stock。
- **原路退款**：`refundPlayerResources(world, cost, paidVault, {recordRefund})`：`min(cost.gold, paidVault.gold)` 回金库、其余回库存；其他资源回库存；`recordRefund:true` 累计 stats.refunded（与 refundResources 同口径）。AI 训练/发展退款仍 `refundResources` 全回公共库存。玩家人工订单（本地招兵/随机训练）记录 `paidVault`；分点丢失/取消训练按原构成退。
- 玩家入口：campaign `buildTower`/`maybeBuild`、`rebuildSettlement`、`recruitLocal`、`marketBuy`、`hireMercenary`；`campaignRoster` 的 `action==='recruit'`（120 金）；random `recruitRandom`/`buildRandomTower`/`buildPointTower`/`cancelRandomTraining`/`accelerateBattleDevelop`；市场/雇佣兵/试炼三者已从直扣 `resources.gold` 改玩家 helper。
- 统计：`economy.vaultedGold`（毛划入）、`vaultSpentGold`（毛金库支出）、`vaultRefundedGold`（退回金库）；余额以 `vault.gold` 为准。`randomInfo.vault={gold,ratio}`，`randomInfo.economy` 补三项台账，`supply.gold` 仍是公共库存。
- UI：顶部 `#campaign-vault`（金库 chip）+ `#campaign-vault-pop` 弹窗（公共金/金库/比例滑条 0-100/预设 0,20,50,100）；默认标签 20%；`setVaultRatio` 即时写入；文案明确“工人金按比例、城主只花公共金、玩家优先用金库”。

### 2.5 教程 6 步
- `TUTORIAL_STEPS` = `move → camera → quota → order → follow → fight`；删除 more/dev/ledger 强制步；无“盾击/更多/发展/台账”硬编码。
- `tutorialReady`：camera=`guideCount(world,'camera')>0`（仅 DrillUi 在 step 1 发 guide-action）；fight=`((world.casts&&world.casts[0])||0)>=1`（不再 proximity）；move 距离≥200；quota `stats.quotaChanges>=1`；order `command.type==='attack' && targetId==='outpost'`；follow `command.type==='follow'`。
- `GUIDE_VIEW` 6 项：move→`#drill-stick`；camera→`#campaign-camera-follow`；quota→`#cc-force-slider`；order→`[data-hud-page="order"]`（整页，自动开 order）；follow→`#cc-follow-btn`；fight→`#drill-shield`（说明“按住预览、松开释放，或按 J”）。
- 遮罩：最终规则 `.cc-guide-mask{pointer-events:none!important}`（基础规则仍 auto，被末尾覆盖）；不再拦截其余操作；target 不可见时不再作为强制步（ledger 已删）；`#campaign-coach-step` 占位/动态 `1/6`。
- 教程仅第一关；完成/跳过 `tutorialDone`、persist、skip 行为不变；**无新存档字段**；不持久化 step。

### 2.6 UI 信息架构（冻结）
- 战斗底栏：`指挥(order) / 军务(military) / 情报(intel)`；`军务` hub：修箭塔（`#campaign-hub-build` 新主入口，旧 `#campaign-build` 保留）、部队、发展、分点、设施、英雄；`情报` hub：采运、战况、台账（`hubCard('ledger','dev',...,'data-chip-jump="ledger"')`）；旧页面 `order/army/dev/posts/facilities/hero/market/work/field` 全部保留为子页，返回键回所属 hub。
- `补给站`：顶部 `#campaign-more`（标签“补给”，随机模式隐藏）→ `more` 子页；`market` 页仍只广告/宝石，不叫市场；大厅“军需处”保留。
- 设施页 `#campaign-facilities`：市场/雇佣兵购买（`data-facility-action`），仅已占+靠近可用；`market/hire` 仍由点位快捷入口可直达。
- 点位：`#cc-point-menu` 改 fixed 底栏（`bottom:84px`、居中、可滚动），`positionPointMenu` 清 inline left/top；禁用 `.cc-point-btn:disabled` 有样式；点击落点漂移问题消除。
- 金库见 §2.4；引导见 §2.5；镜头见 §2.3。
- 随机指挥：默认目标=**首个非敌方**（己方/盟友/野外点位），进攻需选敌方、驻守需选非敌方；禁用原因挂 `title`/`aria-disabled`；`commandHint` 前置“当前目标：xxx（敌方，只能进攻）/（可驻守）”。不能驻守敌方这一行为保留。
- 大厅：保留原 8 页/成长/收藏/军需/设置；`军需处` 名称保留；旧 `#campaign-*` IDs 尽量保留。

### 2.7 契约
- `src/self-test/projectSelfTestContract.js`：保留 `map.follow:'#drill-heading'`，新增 `map.camera_follow:'#campaign-camera-follow'`；随机底栏 `random.dock_order` 保留，新增 `dock_military/dock_intel`；`dock_army/dock_field` 改为 `hub_army/hub_field`（`[data-hub-card]`）；新增 `hub_ledger/hub_facilities`、`campaign.hub_build/build_tower/facilities/facility_market/facility_merc/vault/vault_pop/vault_slider/vault_ratio_*`；`random.build_tower` 改指 `#campaign-hub-build`，新增 `random.build_tower_army:'#campaign-build'`。行为断言不放宽。

## 3. 接口/文件索引（实现）

| 文件 | 变更 |
|---|---|
| `src/systems/skillAim.js` | 新：`AIM_DRAG_DEADZONE=10`、`AIM_FULL_DRAG=120`、`AIM_FALLBACK_DISTANCE=140`；`clearPath/canHitEnemy/skillRayRange/volleyRange/pickVolleyTarget/pickZoneTarget/pickAshTarget/pickAimEnemy/skillAimMode/beginSkillAim/refreshSkillAim` |
| `src/systems/heroCombat.js` | 新导出 `clearHeroAim/castHeroSkillNow/resolveHeroInteract/heroInteract/attackHeroEnemy/attackHeroForward`；`hero.aim`；按下/抬起状态机；`attackHeroObstacle` 护栏；蓄力改判；`world.casts[0]` 真实施放 +1（供教程） |
| `src/components/controls/GameControls.js` | `InputState`：`aims`、`cancelled`、`setAim/releaseAim`；`bindButton({aim:true})` pointermove 位移；pointercancel/失焦取消；Escape cancel |
| `src/ui/game/DrillUi.js` | 回英雄按钮、指针位移/交互 pointerdown、技能 `is-aiming`、`hero:interact`、小地图仅 drill、`#drill-heading` 保留；camera guide-action 仅 step1 |
| `src/adapters/heroCombatPainter.js` | `drawSkillAimOverlay` 预览绘制 |
| `src/systems/campaignSystem.js` / `randomBattleSystem.js` / `drillSystem.js` | `hero:interact` 监听、`heroInteract`；旧 `hero:attack-obstacle` 兼容保留 |
| `src/systems/vaultCore.js` | 新：`DEFAULT_VAULT_RATIO/initVault/vaultOf/setVaultRatio/vaultAfterDeposit/playerGoldAvailable/playerAffordable/playerShortage/playerShortageText/payPlayerResources/refundPlayerResources` |
| `src/systems/campaign.js` | `TUTORIAL_STEPS` 6 步/`tutorialReady`；vault 初始化与玩家入口；`recruitLocal`/`localRecruit.paidVault`；`buildTower/marketBuy/hireMercenary`；`guideCount` |
| `src/systems/campaignRoster.js` | 120 金试炼招募用 `playerGoldAvailable/payPlayerResources`；移除 `recordWorkerSpending` |
| `src/systems/workerEconomy.js` / `randomBattleEconomy.js` | `onDeposited` 首行 `vaultAfterDeposit`；`deliverCargo` 未改 |
| `src/systems/randomBattleOrders.js` | 玩家招募/修塔/分点塔/取消训练用 player helper，`paidVault`；不再 import economyCore |
| `src/systems/randomBattleDevelop.js` | 加速用 player helper；AI fillProjects 仍 public；取消发展仍公共退款 |
| `src/systems/randomBattle.js` | `initVault`；`randomInfo.vault/economy` 金库台账 |
| `src/ui/game/campaignLayout.js` / `CampaignUi.js` / `campaign.css` / `randomBattle.css` / `uiArt.js` | 底栏 3 键、军务/情报/设施/金库/补给站/点位底栏/6 步 GUIDE_VIEW、新 token、随机默认目标、HUD 单次刷新 |

## 4. 兼容/行为边界
- 3A：officer 不在 allies、英雄独立占点/治疗、目标/编制/光环/碰撞等不变；旧 `{pressed:true}` 夹具兼容。
- 3B：共享内核 payResources/refundResources/affordable 签名与语义不变；AI 与旧夹具在无 vault 或 ratio=0 下与旧一致。
- 3C：自动战斗/占点/遗迹/治疗统计拆分不改；固定种子 ratio=0 与 pre hash 一致（3C）；敌方治疗仍记 `enemyHeals`、我方 `heals` 不增。
- 旧 UI 页面 ID/事件尽量保留；旧页面变子页，导航路径改变（测试/契约已同步）。

## 5. 残余/风险/待拍板
1. **“强制存钱”语义未完全满足**：目前是“工人金自动 20% 入金库 + 玩家可调比例”，不是“保留资源/暂停城主自动开销/预算锁定”；若玩家要的是后者，需要新经济开关与 UI（不在本轮）。若指手动存档，仍在大厅→设置（3 步），战斗内无存档。
2. **教程仍不强制教建造/雇佣兵/市场/分点驻守/交互**：6 步聚焦“移动-镜头-守备-军令-跟随-主技能”；建造在军务 hub 第一卡、市场/雇佣兵在设施页/点位底栏，未进入强制引导（避免 8 步臃肿）；后续可做首次占点/首次打开军务的情境提示。
3. **金库不持久化**：每局重置，符合当前“对局内策略”定位；若要做跨局储蓄需改存档/经济设计。
4. **技能预览长按/拖动语义改变手感**：短按仍按下抬起即发，但按住会停在预览；触摸瞄准依赖从按钮拖动或自动辅助，未做双摇杆；需真机手感验收。
5. **30fps/性能**：仅去掉了重复 HUD 与隐藏小地图重画，未加/改帧率帽、未做 profiling；镜头 `followSmoothing .18`/死区 .2 未调，仍有“跟随慢”可能；需真机测。
6. **点位底栏**：按 fixed 底栏实现；`pointKey` 已剔除 gold，工人送货只由 `syncPointActionButtons` 同步禁用态，不重建交易按钮；但 `mercSlots`/分点塔倒计时/点位归属变化仍会重建 action HTML，本轮未做“全量局部更新/按下冻结”，真机若仍丢点击需继续优化。
7. **旧页子页化**：旧测试/外部链接若直接找 `[data-hud-tab="army"]` 会失效；契约已更新，文档/QA 需同步。
8. **随机默认目标改为非敌方**：打开指挥页时进攻默认禁用（需选敌方），与旧“默认打首个敌人”不同；已在按钮 title/aria 与 hint 解释，需新手验收。

## 6. Phase 5 小修（玩家追加反馈）

玩家追加三点：军务图标太大/要滚动、兵种面板左侧改兵种图标、拾取装备确认倒计时弹窗丢失。

### 6.1 已落地
1. **军务 hub 紧凑**（`campaign.css` Phase 5 段）：banner **58px**、hub 卡 **92px**、art **40×42**、按钮 **24px**、小字 8px；军务 3 列 6 卡（build/army/dev/posts/facilities/hero）两行不滚动；`@media (max-height:560px)`：banner **36px**、卡 **68px**、art **30×31**、按钮 **20px**、隐藏 banner/卡小字、兵种 3 列（卡 50 / 图标 26）。844×390 下：hub 6 卡两行、兵种面板落在视口内（无滚动）。
2. **兵种面板左侧图标**（`CampaignUi.buildMix` + CSS）：`UNIT_ART_IDS`（worker/shield/archer/rider/wader/medic/flyer/crossbow）；每卡 `<img class="cc-unit-art" src="images/units/unit_ally_<id>.webp">`；非铁冠阵营回退 `icons/sy-ui-party.svg`；兵种卡 56px、图标 30px；8 张 `public/images/units/unit_ally_*.webp` 均存在。
3. **拾取装备确认框**（`DrillUi.pickUpNearest`）：根因——拾取时 roster 把 `loot:<n>` 换成持久 `item:<m>`，旧实现用旧 loot id 调 `openEquipDialog` 找不到物品直接 return。修复——`beforeIds` → 同步 emit pickup → 从背包找新增 `added` → 校验 added/数量/旧掉落移除 → `openEquipDialog(added.id)`；`.ic-safe .ic-equip { z-index: 60; }` 兜底置顶，`html.ic-campaign-mode .ic-equip` 由 20 加固为 **60**。`openEquipDialog` 仍只接受背包内 id。
4. **点位交易按钮**：`pointKey` 剔除 gold，`syncPointActionButtons` 同步禁用态，工人送货不再重建交易按钮；`mercSlots`/塔倒计时/归属变化仍重建（残余）。

### 6.2 残余
- 不同缩放/字体/真机触控布局仍需真机复验；真实拾取确认/倒计时与按钮点击依赖真实 DOM 交互。
- 新族兵种图标统一回退 `sy-ui-party.svg`（无专属立绘）；军务 6 卡“不滚动”依赖固定 CSS 尺寸，不同字体/缩放需真机复验。
- Phase 5 未改 Phase 4 冻结接口/ID/存档。