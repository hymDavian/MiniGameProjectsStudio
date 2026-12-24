# 22 · Phase 3C：战斗阶段主循环、单位治疗与占点/遗迹共享

> 状态：**设计定稿**（2026-12-22；回归见 `tests/self-test-battle-loop-3c.mjs`）。
> 前置：[20 · Phase 3A](20-phase3a-battle-membership.md)、[21 · Phase 3B](21-phase3b-shared-economy-orders.md)。
> 用户决定：先 3B（已完成），再 3C。本轮目标：合并两模式的战斗阶段主循环骨架、单位治疗（医疗/敌方医疗）、占点进度与遗迹探索；随机战不再保留独立的 `stepAllyUnits`/`stepEnemyUnits` 顶层循环。

## 1. 目标与边界

### 1.1 本轮做什么
1. **战斗阶段主循环共享**（`battleLoop.js`）：
   - `runBattleLoop(world, dt, options, step)`：统一“固定 tick（战役 30Hz 上限 120 tick）/ 子步（随机 0.05s、单帧上限 0.5s）”的外层推进与 outcome 中断；阶段内容仍由模式传入。
   - `stepAllyUnits(world, dt, { stepUnit, include, after })` / `stepEnemyUnits(...)`：统一友军/敌方阶段遍历与死后压缩；两模式都调用。
   - 随机战移除 `stepAllyUnits`/`stepEnemyUnits` 的**独立循环体**：逐单位逻辑移入 `stepRandomAllyUnit` / `stepRandomEnemyUnit`（逐单位适配），由共享阶段循环驱动。随机战可保留同名**薄兼容包装**（只转发到共享 `stepAllyUnits`/`stepEnemyUnits`，不含任何遍历/AI 逻辑），以保持既有调用点与静态断言；战役的 `updateAlly`/`updateEnemyCampaign` 同样由共享阶段循环驱动。
2. **治疗共享**（`healing.js`）：
   - `healNearby(world, healer, dt, { side, onEffect })` 统一医疗兵/敌方医疗的计时、目标选择（最低血比例、范围内、排除自己/倒地/死亡）、`healReduce`、`fireShot` 与 `stats.heals`/`enemyHeals`。战役 `stepAllyHeal`/`stepEnemyHeal`、随机 `stepMedicHeal` 改为薄包装/直接调用。
3. **占点进度共享**（`captureCore.js`）：
   - `stepPointCapture(world, point, dt, options)` 统一 `capturePresence` + 敌方在场计数、己方/敌方分支、占领增长、失守衰减、队伍切换、`garrison`/`contested`；两模式的矿点/林场/关隘/中立市场/佣兵营全部走此入口。
   - `options` 显式保留模式规则：`radius/captureRate/decayRate/maxCount/lossTeam/ownedDecay/neutralDecay/track/enemyInclusive` 与 `onCaptured/onLost/onOwnedTick` 回调。
4. **遗迹探索共享**（`ruinsCore.js`）：
   - `stepRuinsProgress(world, ruins, dt, { presenceRadius, exploreSeconds, reward, onExplored })` 统一在场人数、探索进度、一次性奖励（金/石 + 经济台账 + `stats.explored`）、探索/队伍/时间；战役瞬发（`exploreSeconds:0`）与随机计时（6s）由参数区分配置，两模式共用。
5. **清理**：删除/收口两模式重复的医疗、占点、遗迹实现；保留兼容导出（如需要）。

### 1.2 明确不做 / 保留为模式适配
- **不合并逐单位/逐敌 AI 决策算法**：战役的目标选择（命令/守备/分点/拆路/任务）与随机战的目标选择（军令岗位/波次/回城）仍各自提供 `stepRandomAllyUnit`/`stepRandomEnemyUnit`/`updateAlly`/`updateEnemyCampaign` 作为阶段适配；本轮合并的是阶段循环、治疗、占点/遗迹与共享支撑，**不改变随机战 AI 节奏/数值**。若要做 AI 决策级统一，需要另立设计与产品确认（可能改变随机节奏）。
- 不合并经济派工/训练选兵/发展效果表/目标定义（3B 已明确保留）。
- 不改数值/配置/掉落/装备/光环/HUD/存档；不改随机营寨/波次/点位规则、战役关卡目标。
- 不改 `stepRandomOfficer` 的移动/攻击逻辑（3A/3B 已定）；`stepRandomEnemyUnit` 保留敌方技能/目标/工事/中立营逻辑。
- 不做浏览器手动验收与长期性能基准（仍列入风险）。

## 2. 新增共享接口

### 2.1 `src/systems/battleLoop.js`
- `runBattleLoop(world, dt, options, step)`：
  - 战役模式：`options = { stepSeconds: 1/30, maxTicks: 120, incrementElapsed: true }` → `ticks = min(maxTicks, max(1, ceil(dt/stepSeconds)))`，`step = dt/ticks`；每 tick 先 `world.elapsed += step` 再执行回调；`world.outcome` 时停止。
  - 随机模式：`options = { stepSeconds: 0.05, maxDt: 0.5 }` → `remaining = min(dt, maxDt)`，while `remaining > 1e-6 && !world.outcome`，`step = min(stepSeconds, remaining)`；不修改 `world.elapsed`（随机战由 heroCombat 计）。
  - 回调 `step(dt)` 只放阶段内容；不改变各阶段顺序、条件与后续收尾。
- `stepAllyUnits(world, dt, { stepUnit, include, after })`：
  - 遍历 `world.allies`；跳过 `!unit.alive`、可选 `include`；调用 `stepUnit(world, unit, dt)`；最后可选 `after(world, dt)`（随机战用于 `compactUnits(world.allies)`；战役保留既有末尾 compact）。
- `stepEnemyUnits(world, dt, { stepUnit, include, after })`：同上遍历 `world.enemies`；战役用 `include: enemy => enemy.external`，随机战无 include 并在 after 里 `compactUnits(world.enemies)`。

### 2.2 `src/systems/healing.js`
`healNearby(world, healer, dt, { side = 'ally', onEffect } = {})`：
- 前置：`healer.heal` 存在；`healer.healTimer` 递减；大于 0 直接返回。
- 候选：
  - ally：`healableUnits(world)`（与 3A 一致：英雄/officer/工人/雇佣兵/AI 盟友；倒地/死亡排除），排除 `healer`；
  - enemy：`world.enemies` 中 `alive && health>0 && maxHealth>0`，排除 `healer`。
- 选最低血比例（`< 0.999` 阈值、按比例最小），范围 `rule.radius`；没有目标时 `healTimer = 0.4` 返回。
- `healTimer = rule.interval`；`amount = min(rule.amount * healReduce, max - health)`；≤0 返回；选对字段（hero `health/maxHealth`；其他 `hp/maxHp`）回血。
- `fireShot(world, healer, target, { style:'mote', foe: side==='enemy' })`；调用 `onEffect(target, amount)`（战役用 `world.hooks.effect('heal', target, 0.5, amount)`，随机用 `spawnEffect(world,'heal',{x,y},0.5,amount)`）；`stats.heals`/`stats.enemyHeals` +1。
- 不负责目标死亡/复活；治愈量/顺序与此前一致。

### 2.3 `src/systems/captureCore.js`
`stepPointCapture(world, point, dt, options)`：
- 输入：`radius`（默认 180）、`captureRate`、`decayRate`（默认=captureRate）、`maxCount`（默认 3）、`lossTeam`（默认 `'neutral'`）、`ownedDecay`（默认 true）、`neutralDecay`（默认 true）、`track`（默认 true）、`enemyInclusive`（默认 true）、`hooks`。
- 计算：`friendly = capturePresence(world, point.x, point.y, radius)`；`enemies` = 范围内存活敌军数（`<=` 或 `<` 由 `enemyInclusive` 决定）。`track` 时写 `point.garrison = friendly`、`point.contested = enemies > 0`。
- 己方持有（`point.team === 'player'`）：
  - `enemies > 0`：若 `ownedDecay && friendly === 0` → `capture = max(0, capture - dt*decayRate*min(maxCount,enemies))`；≤0 时 `team = lossTeam`、`capture = 0`、`onLost`。
  - `enemies === 0`：`capture = min(1, capture + dt*captureRate)`；`onOwnedTick({friendly,enemies})`（战役矿点计时用）。
- 非己方持有：
  - `enemies > 0 || friendly <= 0`：若 `neutralDecay && enemies === 0` → `capture = max(0, capture - dt*decayRate)`；返回。
  - 否则 `capture = min(1, capture + dt*captureRate*min(maxCount, friendly))`；达到 1 → `team='player'`、`capture=1`、`contested=false`、`onCaptured({friendly,enemies})`。
- 返回 `{ friendly, enemies, captured:Boolean, lost:Boolean }`。
- 模式配置：战役矿点 `radius:180, captureRate:0.08, decayRate:0.08, lossTeam:'enemy', enemyInclusive:false`；市场/佣兵营 `radius: rule.captureRadius, captureRate: rule.captureRate, decayRate:规则同值, lossTeam:'neutral', enemyInclusive:false`；林场/关隘 `ownedDecay:false, neutralDecay:false, track:false, enemyInclusive:true`（保留旧“占下后不衰减/不掉进度”）；随机点位 `radius: RANDOM_BATTLE.points.presenceRadius, captureRate/decayRate 取配置, lossTeam:'neutral', enemyInclusive:true`。

### 2.4 `src/systems/ruinsCore.js`
`stepRuinsProgress(world, ruins, dt, { presenceRadius = RUINS_RULES.presenceRadius, exploreSeconds = 0, reward = RUINS_RULES.reward, onExplored } = {})`：
- `soldiers = capturePresence(world, ruins.x, ruins.y, presenceRadius)`；`ruins.soldiers = soldiers`。
- 已探索：直接返回 `{ soldiers, justExplored:false }`（保持 soldiers 刷新）。
- 未探索且 `soldiers <= 0`：返回（不衰减进度，保持旧随机规则；战役本来无进度）。
- `exploreSeconds > 0`：`ruins.progress = min(1, (progress||0) + dt / max(1, exploreSeconds))`；<1 返回；否则完成。`exploreSeconds <= 0`：立即完成（战役旧瞬发）。
- 完成：`ruins.explored = true; ruins.team = 'player'; ruins.at = Math.round(world.elapsed || 0)`；资源加 `reward.gold/stone`；`world.economy.treasureGold/treasureStone` 累加；`world.stats.explored++`；调用 `onExplored({ soldiers })`（反馈日志由模式保留）。
- 一次性：已探索后再次调用不加奖励；`ruins.progress` 在战役会被写为 1（旧对象无该字段，纯附加，UI 不读）。

## 3. 接入映射

| 文件 | 接入 |
|---|---|
| `campaign.js` | `updateCampaign` 外层循环 → `runBattleLoop(..., { stepSeconds:1/30, maxTicks:120, incrementElapsed:true }, step => { ...现有阶段... })`；`for allies` → `stepAllyUnits(world, step, { stepUnit: updateAlly })`；`for external enemies` → `stepEnemyUnits(world, step, { stepUnit: updateEnemyCampaign, include: e => e.external })`；`stepAllyHeal`/`stepEnemyHeal` → `healNearby` 薄包装；`updateCapture`/`updateNeutralCapture`/`updateLumber`/`updatePass` → `stepPointCapture` + 现有反馈/日志/信息 hooks；`updateRuins` → `stepRuinsProgress`（`exploreSeconds:0`）+ 现有 info/反馈 hooks；删除旧重复逻辑。 |
| `randomBattle.js` | `updateRandomBattle` 外层 → `runBattleLoop(..., { stepSeconds:STEP, maxDt:0.5 }, step => { ...现有阶段... })`；旧 `stepAllyUnits` 循环体 → `stepRandomAllyUnit`，保留 `stepAllyUnits(world, dt)` 薄包装转发共享 `stepAllyUnits(world, dt, { stepUnit: stepRandomAllyUnit, after: w => compactUnits(w.allies) })`；旧 `stepEnemyUnits` 循环体 → `stepRandomEnemyUnit`，保留 `stepEnemyUnits(world, config, dt)` 薄包装转发共享 `stepEnemyUnits(world, dt, { stepUnit: (w,e,dt2)=>stepRandomEnemyUnit(w,e,dt2,config), after: w => compactUnits(w.enemies) })`；`stepMedicHeal` → `healNearby` 薄包装；`stepPoints` → `stepPointCapture` + 原 pointGain 文案/日志；`stepRuins` → `stepRuinsProgress`（`exploreSeconds:RANDOM_BATTLE.ruins.exploreSeconds`）+ 反馈/日志。 |
| `campaign.js` 与 `randomBattle.js` | 其余阶段（订单/经济/发展/英雄/工事/迷雾/目标）顺序与逻辑保持；`stepRandomOfficer` 仍独立在友军前；随机 `world.elapsed` 仍由 heroCombat。 |

## 4. 行为保持与约束
- **不改变各阶段顺序、步长/上限**：战役 30Hz tick、上限 120；随机子步 0.05s、单帧上限 0.5s；随机 elapsed 不在此增加。
- **治疗数值/顺序**：候选集合、0.999 阈值、healReduce、范围、healTimer 保持；`fireShot` 与效果回调保持模式原样。**统计键统一（有意变化）**：友方治疗一律 `stats.heals`、敌方治疗一律 `stats.enemyHeals`（与战役旧口径一致）。随机旧实现把敌方治疗也计入 `stats.heals`；3C 后随机改为 `heals`=友方、`enemyHeals`=敌方，二者之和等于旧 `heals` 总量。仅诊断统计，不参与玩法/结算；固定种子 3C 探针的 `random.stats.heals` 会因此拆分，其余字段应一致（验证按逐字段 + 总量恒等判定，不要求整串 hash 相同）。
- **占点数值**：各点位半径/增长率/衰减率/失守队伍/是否衰减/敌方边界（`<`/`<=`）按上表逐项配置；`garrison`/`contested` 的写入范围（林场/关隘旧不写）由 `track:false` 保持；矿点 `heldSeconds`、波次启动、失守/占领提示通过 hooks 保持；市场/佣兵营同旧。
- **遗迹数值**：战役瞬发 vs 随机 6s、奖励 60 金/30 石、一次性、已探索仍刷新 soldiers；进度为 0 时停留；随机反馈/日志文案与战役保留。
- **AI 决策适配不合并**：逐单位目标/移动/攻击/技能仍各自函数；共享循环只负责阶段遍历/compact 与公共支撑。随机战 AI 数值/节奏不得变化。
- 不新增存档字段。

## 5. 测试计划

### 5.1 新增 `tests/self-test-battle-loop-3c.mjs`
- A. `runBattleLoop`：战役 tick 计算/上限/elapsed 递增/outcome 中断；随机子步上限/剩余时间/不增 elapsed/outcome 中断；回调次数与步长。
- B. `stepAllyUnits`/`stepEnemyUnits`：跳过死亡、include 过滤、after 压缩；战役/随机均调用共享循环；随机不再存在本地 `function stepAllyUnits(`/`function stepEnemyUnits(`（或兼容适配名），战役循环改走共享；调用顺序保持（officer → ally/enemy → 后续阶段）。
- C. `healing.healNearby`：友方/敌方选最低血、0.999 阈值、healReduce、范围、无目标 0.4s、healTimer、hero/officer/worker/merc 候选、stats.heals/enemyHeals、onEffect/fireShot；两模式薄包装真实 update 治疗不回归（含 M2B 医疗/泉水测试）。
- D. `captureCore.stepPointCapture`：中立→成长→占领→失守；己方/敌方分支、最大计数 3、ownedDecay/neutralDecay、lossTeam、enemyInclusive、track=false、hooks 顺序；与 3A capturePresence 排除 officer/工人、英雄独立占点一致。
- E. 两模式真实占点：战役矿点/林场/关隘/市场/佣兵营、随机 mine/lumber/pass——固定位置/兵力，逐 tick 对照旧规则数值（增长率、失守、失守队伍、garrison/contested、提示/heldSeconds/波次启动）；officer/工人不计。
- F. `ruinsCore.stepRuinsProgress`：战役瞬时、随机 6s 进度、soldiers 刷新、已探索不重复奖励、无人在场不衰减、奖励/台账/统计/onExplored；两模式真实 update 遗迹路径。
- G. 3C 固定种子真实对局基线：固定 `Math.random`、真实 update 120s（含接战/杀敌/占点）；**唯一预期差异为随机 `stats.heals` 拆为 `heals`（友方）+`enemyHeals`（敌方）且总量守恒**（有意统一，见 §4），其余字段一致；若占点/遗迹未在 120s 触发，另用定向夹具（E/F）。
- H. 双模式冒烟 + 既有回归：静态去重/接入；3B 经济/发展不受 3C 影响。

### 5.2 既有测试
- 3A 测试中 `stepAllyUnits(world, step)`/`function stepAllyUnits(`/`isOfficer(unit) continue` 等静态切片需按共享循环改入口断言（规则不变）；2B 的 aura 前后顺序断言需按新调用形态调整；hero-rules 的 `capturePresence` 静态断言需改到 `captureCore`/`stepPointCapture` 入口。不得放宽“officer 不在 allies/英雄独立占点/officer 不计占点”等行为断言。

## 6. 保留的模式适配与残余
- 逐单位/逐敌 AI 决策（目标选择、移动寻路、攻击结算、技能/拆路/任务/波次/回城、守备/岗位）仍分模式；共享的是阶段循环、治疗、占点、遗迹与公共支撑。
- 3B 保留的派工/训练选兵/发展策略/效果/目标定义不在 3C。
- 随机战“独立 stepAllyUnits/stepEnemyUnits 循环实现”已删除，只保留转发到共享阶段循环的薄兼容包装；其 `stepRandomAllyUnit`/`stepRandomEnemyUnit` 仍是 AI 决策适配。若未来要求决策级统一，需另立设计与产品确认。

## 7. 风险
- 占点/遗迹提取涉及失守/衰减/钩子文案，遗漏会造成数值或提示变化；用定向夹具 + 120s 固定种子基线 + 既有 3A/hero 测试锁定。
- 把随机逐单位循环拆成函数、由共享循环驱动，可能改变 `compactUnits` 时机/遍历期增删；保持原 after 压缩与两次循环边界；测试 H/G 验证。
- 战役 `stepAllyUnits` 共享循环跳过 `!alive` 与旧 `updateAlly` 自查一致；`stepEnemyUnits` 的 external 过滤保留。
- 治疗 tie-break/顺序沿用 3A `healableUnits` 规范顺序（英雄→allies→officer）与旧 2B 一致；本轮不引入新顺序。
- 战略/节奏风险低（不改 AI 决策与数值），但要在回归测试明确“AI 决策级统一未做”。