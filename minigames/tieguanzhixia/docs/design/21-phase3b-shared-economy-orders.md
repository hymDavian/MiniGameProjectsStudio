# 21 · Phase 3B：经济/工人、生产/订单、发展队列与目标适配器的共享内核

> 状态：**设计定稿**（2026-12-22；回归见 `tests/self-test-battle-core-3b.mjs`）。
> 前置：[20 · Phase 3A](20-phase3a-battle-membership.md)。
> 用户决定：**先 3B，再 3C**。本轮只做 3B（经济/工人状态机、生产/训练/守备/订单/配额、科技/发展队列、目标/胜负适配器），不合并单位/敌方 AI 主循环与占点/遗迹完整模块（3C）。

## 1. 目标与边界

### 1.1 本轮目标
把两模式中**规则相同、实现重复**的底层搬到共享模块，并让战役/随机战都调用同一份：
1. **资源账本/扣费/退款/损耗/入库**：金木石粮库存与台账只有一份实现。
2. **工人运输-卸货-入库状态机**：`haul → unload → deposit` 由 `workerAI.stepWorkerCargo` 统一；两模式的来源选择、采集时长、派工策略作为模式配置保留。
3. **训练队列推进**：按建造位/队列推进订单、完工出队由 `ordersCore.advanceTrainingQueue` 统一。
4. **守备合计与共享配额规则**：`postGuardTotal` 统一；`pointGuardLimit`/`setPointQuota`/`recallPointQuota`/`setPointGuardMode` 沿用已共享入口。
5. **发展队列推进与科技线排序**：`developCore.advanceDevelopProjects` 统一推进/完工出队；`developCore.orderTechLines` 统一按本族科技线与纲领排序（均衡策略由模式显式选择）。
6. **目标/胜负适配器**：`battleOutcome.resolveBattleOutcome` 统一“评估 → 落结果”的控制流；战役关卡目标与随机拆建筑胜负定义仍各自提供。

### 1.2 明确不做（不静默）
- **不合并**战役/随机单位与敌方 AI 主循环、占点/遗迹/中立设施完整模块（3C）。
- **不改**任何战斗/经济/发展/训练数值与配置、掉落、装备、光环、HUD、快捷经验、debuff 展示。
- **不改**战役关卡目标、随机拆建筑胜负规则；不改变随机战随机地图、波次、营寨/点位规则、开局/波次/补兵节奏。
- **不合并**以下模式策略（保留为模式适配，原因与残余列在 §6）：
  - 工人**来源选择/采集规则/派工/招工**：战役有外矿/家矿/树/岩石/麦田/分基地与需求驱动派工；随机有城下/点位岗位清单、自动补工与“工人上限随点位增长”。
  - 训练**选兵策略**：战役自动配比（缺口法）/分点本地招兵；随机玩家手动招募 + 配比游标。只共享队列推进、资源与守备合计。
  - 发展**均衡策略与效果表**：战役均衡“剩得最多”，随机均衡“完成最少”，并各自维护效果（随机是可用数值子集）；只共享排序工具（显式参数）、队列推进与资源账本。
  - 目标/胜负定义与目标列表：各自 objective 适配器。
- 没有产品确认前不改变随机战现有节奏；任何由共享化带来的可见行为差异必须写入 §4/§5 并由验证锁定。

## 2. 新增共享接口

### 2.1 `src/systems/economyCore.js`（资源/账本/入库）
| 导出 | 语义 |
|---|---|
| `RESOURCE_KINDS` / `RESOURCE_NAMES` | `gold/wood/stone/food` 与中文名；两模式统一。 |
| `stockOf(world)` | `world.resources`（兼容 `world.supply` 别名），只读。 |
| `affordable(world, cost)` | 四项资源是否够（负数/缺省按 0）。 |
| `resourceShortage(world, cost)` / `shortageText(world, cost)` | 战役既有缺口文案；“缺金 3 / 缺木 2”。 |
| `costParts(cost)` | 战役既有花费文案：“3 金 / 2 木”。随机 `costText` 文案保持原格式（仍由随机侧提供）。 |
| `recordSpending(world, cost)` | 只补 `economy.spent*` 台账（库存已在 `payResources` 扣）。 |
| `payResources(world, cost)` | 从库存扣费（下限 0）并记 `recordSpending`。 |
| `refundResources(world, cost, { recordRefund = false })` | 退回库存；`recordRefund` 时累计 `stats.refunded`（随机退单口径），战役原不带 stats 的退单保持默认 false。 |
| `recordWorkerCargoLoss(world, worker, { log = false, trees = null })` | 工人倒下：`workerLosses+1`、按 `carryKind` 累加 `lost*`；战役传 `log:true,trees` 保留日志与来源树 `lostWood`，随机不传。 |
| `deliverCargo(world, worker, { outer = false })` | 唯一入库写口：加库存、累计 `delivered*`/trips、必要时 `deliveredOuterGold`、写 `economy.deliveries`，清空工人携带字段；返回 `{ kind, amount, origin, outer }`。来源树/外矿判定由调用方在 `outer` 与 `onDeposited` 回调中处理。 |

### 2.2 `src/systems/workerAI.js`（运输-卸货-入库状态机）
`stepWorkerCargo(world, worker, dt, options)`：
- 仅处理 `worker.carry > 0` 的载货阶段：取卸货点 → 未到则移动（`arrive/stop` 可配）→ 到达进入 `unload` → 按 `economy.config.unloadSeconds` 倒计时 → 完成时调 `deliverCargo` 并回调。
- 选项：`deliveryPoint()`、`arrive`、`stop`、`assignDeliveryPoint`、`markMovingOnHaul`、`resetUnloadOnHaul`、`outer`、`onNoDeliveryPoint`、`onHaulMoved({ beforeX, beforeY, moved })`、`onDeposited(info)`。
- 返回 `'no-point'|'haul'|'unload'|'deposited'|''`。
- 战役的卡点换卸货点（`onHaulMoved`）、树来源记账（`onDeposited`）、`startTrip` 由调用方保留；随机的 `isOuter`、状态复位由调用方保留。来源查找、采集时长、储量消耗与派工不在本函数内（见 §1.2）。

### 2.3 `src/systems/ordersCore.js`（训练队列/守备合计）
| 导出 | 语义 |
|---|---|
| `advanceTrainingQueue(queue, dt, { slots = 1, drain = 'head' } = {})` | 前 `slots` 个订单推进 `remaining`；`drain:'head'`（战役：保持 FIFO，仅头部完工出队）或 `drain:'all'`（随机：所有已到期订单，自尾向头出队并返回）返回完工订单数组。 |
| `postGuardTotal(world, limitOf)` | 分点守备额度合计：各分点 `min(quota, limitOf(world, kind))` 之和；`limitOf` 由调用方传 `pointGuardLimit`，避免模块循环依赖。 |

### 2.4 `src/systems/developCore.js`（发展排序/队列推进）
| 导出 | 语义 |
|---|---|
| `orderTechLines(world, plan, { planned = () => false, balance = 'remaining' } = {})` | 返回本族科技线对象数组：非均衡按 `faction.config.tech.planLines[plan]`（缺省 `PLAN_LINES`）排序并补齐未点名线；均衡（`balanced`）按 `balance` 排序：`'remaining'` = 未计划节点最多优先（战役），`'done'` = 已完成最少优先（随机）。稳定排序，平手按本族科技线顺序。 |
| `advanceDevelopProjects(projects, dt, { order = 'queue' } = {})` | 所有在建工程 `remaining` 递减（下限 0）；`order:'queue'` 按原顺序返回完工项（战役），`order:'reverse'` 自尾向头移除并返回（随机）。 |

### 2.5 `src/systems/battleOutcome.js`（目标/胜负控制流）
`resolveBattleOutcome(world, { evaluate, finish } = {})`：
- `world.outcome` 已存在则不动；否则调用 `evaluate(world)`，只有返回 `'victory'|'defeat'` 时才调用 `finish(world, result)`，返回结果字符串。
- 评估/结算/报告内容仍由模式提供：战役 `updateCampaignObjective` + `finish`；随机建筑计数 + `finishBattle`。不合并目标定义。

## 3. 接入映射（谁调用什么）

| 调用方 | 替换/新增 |
|---|---|
| `campaign.js` | 删除本地资源/花费/缺口 helper → `economyCore`；`updateTraining` → `advanceTrainingQueue(queue, dt, { slots, drain:'head' })`；`updateDevelop` → `advanceDevelopProjects(dev.projects, dt)`；`nextLineByPlan` → `orderTechLines(..., { planned: done∪reserved, balance:'remaining' })`；`postGuardTotal` → `ordersCore`（传 `pointGuardLimit`）；`updateObjective` → `resolveBattleOutcome`；本地 `PLAN_LINES` 删除。 |
| `workerEconomy.js` | `recordWorkerSpending`/`recordWorkerLoss` 变薄包装委托 `economyCore`；`updateWorkerEconomy` 的载货分支改调 `stepWorkerCargo`；`deposit` 入库部分由 `deliverCargo` 承担；`startTrip`/来源/派工/采集保留。 |
| `randomBattleEconomy.js` | `recordBattleSpending`/`recordBattleWorkerLoss` 变薄包装委托 `economyCore`；`stepWorker` 载货分支改调 `stepWorkerCargo`；本地 `deposit` 入库部分由 `deliverCargo` 承担；`jobList/stepDispatch/stepHiring/采集`保留。 |
| `randomBattleOrders.js` | 删本地 `affordable/pay/refund` → `economyCore`（`refundResources(..., { recordRefund:true })`）；`postGuardTotal` → `ordersCore`；`stepBattleOrders` 训练循环 → `advanceTrainingQueue(queue, dt, { slots: queue.length, drain:'all' })`；`recruitRandom/buildRandom* /king order/quota/mix` 保留。 |
| `randomBattleDevelop.js` | 删本地 `affordable/pay/refund`、`PLAN_LINES`、`planLinesFor` → `economyCore` + `developCore.orderTechLines(..., { planned: done, balance:'done' })`；`updateBattleDevelop` 队列推进 → `advanceDevelopProjects(..., { order:'reverse' })`；`EFFECTS`/选点/插队/加速/退单保留。 |
| `randomBattle.js` | `checkOutcome` 改走 `resolveBattleOutcome`（评估建筑/王城，结算仍 `finishBattle`）。 |
| `campaignRoster.js` | 无需改（继续用 `recordWorkerSpending` 兼容包装）。 |

## 4. 行为保持与实现约束
- **经济数值/节奏不变**：`arrive`（战役 36 / 随机 34）、`stop`（24 / 22）、`unloadSeconds`、来源、采集秒数、每次载量、外矿/林场/矿点加成、随机工人上限成长、开局资源与库存字段全部保持。
- **入库唯一写口**：只有 `deliverCargo` 增加 `world.resources`；`payResources` 扣；`refundResources` 退；`recordWorkerCargoLoss` 只记损耗。不得在别处补钱。
- **训练/发展出队顺序**：战役 FIFO 头部、随机自尾向头（保持原顺序）；随机多个同帧完工仍按原从尾到头结算。发展完工按原模式顺序回调。
- **科技线策略差异保留且显式**：战役均衡 `remaining`、随机均衡 `done`；共享 helper 用参数区分，不静默选一种。
- **目标定义不合并**：只统一 `evaluate → finish` 控制流；战役 `updateCampaignObjective`/`finish`、随机 `finishBattle` 及报告字段不变。
- **模式派工策略不合并**：见 §1.2/§6；`workerAI` 只统一载货/卸货/入库状态机。不得把随机工人改成战役需求驱动，或反之。
- **不新增存档字段**。

## 5. 测试计划（先写后跑）

### 5.1 新增 `tests/self-test-battle-core-3b.mjs`
- A. `economyCore`：`affordable/resourceShortage/shortageText/costParts`；`payResources` 扣库存+台账；`refundResources` 退库存、`recordRefund` 只影响随机口径；`recordSpending`；`deliverCargo` 入库/台账/`deliveries`/携带清空/outer 金；`recordWorkerCargoLoss` 战役日志+来源树 vs 随机无日志。
- B. `workerAI.stepWorkerCargo`：载货出发→到达→卸货→入库一次；`no-point` 回调；`onHaulMoved` 卡点回调；`onDeposited` 携带清空与调用时机；卸载计时/`workProgress`；`outer` 判定；重复调用不二次入库。
- C. 两模式真实经济：战役/随机各跑确定世界（无敌人/固定 seed/固定 30/60/120s 或等价 step 数），与 3B 前基线快照比对关键字段（资源、delivered/spent、工人数、workerCap、develop.done/projects、训练/builds、已训练/已建数、单位数）；必须一致（允许浮点最后一位；其余差异必须解释）。
- D. `ordersCore`：`advanceTrainingQueue` 战役 head / 随机 all 的完工顺序、slots 只推进前 N；`postGuardTotal` 与 `pointGuardLimit` 组合；真实随机 `recruitRandom`+`stepBattleOrders`、真实战役训练队列（通过 updateCampaign）行为。
- E. `developCore`：`orderTechLines` 非均衡计划顺序、均衡 `remaining` 与 `done`（铁冠 arms 5 节点时二者差异被显式锁定）；`advanceDevelopProjects` queue/reverse 顺序；真实随机 `updateBattleDevelop` 与战役 `updateCampaign` 发展路径对照基线。
- F. `battleOutcome.resolveBattleOutcome`：评估一次、只结算一次、已有 outcome 不重复；两模式静态都调用；随机真实 destroy-all / keep 毁路径不回归；战役胜利条件不回归（既有测试+至少本模块函数级）。
- G. 静态去重/接入：campaign/workerEconomy/random orders/develop/economy 不再各自实现资源扣退/入库/训练队列/发展推进；随机/战役无本地 `PLAN_LINES` 复制；两模式均 import 共享模块；不新增存档字段。
- H. 双模式冒烟：真实随机 60s（含发展/训练）、真实战役 75s（含训练/发展/经济；战役 `DEVELOP_RULES.startSeconds=61s`，t60 尚在发展开始前，故覆盖到建设期 75s）无异常、无 NaN、资源/台账有限且唯一写口未被破坏；既有 3A/2A/2B 与相关回归保持。

### 5.2 既有测试
- 不放宽任何断言；若因共享 helper 导致静态断言路径变化（例如 `campaign.js` 中旧 `PLAN_LINES`/`pay` 函数形态），只更新为实现无关的入口/行为断言，并在回归测试说明。

## 6. 3B 保留的模式适配与未做
- 工人来源/采集/派工/招工（见 §1.2）；`workerAI` 只合并载货→卸货→入库。
- 训练选兵/生产配比/分点本地招兵、随机手动招募与兵营/箭塔/分点工事队列的调度；只共享队列推进、资源与守备合计。
- 发展纲领的策略差异（剩余 vs 完成）与效果表；只共享排序、推进、资源。
- 战役目标/随机拆建筑胜负定义、目标列表、随机营寨/波次/点位规则。
- 3C：单位/敌方 AI 主循环、占点/遗迹/中立设施完整共享模块、随机战目标/建筑 AI 合并；经济派工策略若需算法级统一，应在 3C 之后另立产品确认（会改变随机节奏）。

## 7. 风险
- 共享入库/扣费若漏一个调用方，可能出现“库存与台账不一致”；缓解：唯一写口 + 基线快照 + 双模式真实运行。
- 战役 `worker` 到达卸货点后 `moving=false` 是共享状态机带来的细微表现变化（原字段未被显式清理）；不影响资源/位置/碰撞，列入验证。若发现视觉回归可在 workerAI 选项里保留原状。
- 随机训练/发展同帧多完工顺序、随机均衡排序若与旧实现有差异，基线对比会暴露；不得以“反正只是顺序”忽略，须解释或修正。
- 发展效果/目标定义仍分模式，后续若继续合并需另出设计。