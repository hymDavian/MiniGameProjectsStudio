# 20 · Phase 3A：带队官成员方案与共享战斗成员规则

> 状态：**设计定稿**（2026-12-22；回归见 `tests/self-test-battle-membership-3a.mjs`）。
> 前置：[18 · 带队官统一 2A](18-officer-unification.md)、[19 · 带队官统一 2B](19-officer-unification-2b.md)。
> 范围：只做 Phase 3A（成员方案、目标/治疗/占点/编制/普通索敌 helper、随机 officer 独立更新、两个已知小问题）；**不合并经济/生产/科技与整段 update 主循环**（3B/3C 留给下一轮）。

## 1. A/B 决定：采用 A（两模式 officer 都不在 `world.allies`）

### 1.1 方案对比
- **方案 A（采用）**：战役与随机战的 `world.officer` / `world.roster.officer` 为同一对象并作为唯一权威；**两种模式的 officer 都不进入 `world.allies`**。`world.allies` 只放普通士兵、工人、雇佣兵与 AI 盟友部队。
  - 优点：没有“在 allies 里但到处排除”的隐藏规则；`allies` 循环（伤害/治疗/索敌/占点/编制/UI/寻路/碰撞）不会再意外把 officer 算进去；两模式真正同一成员语义。
  - 成本：所有需要包含 officer 的系统必须显式调用共享 helper；随机 officer 需要独立的共享控制入口（不能继续搭 `stepAllyUnits` 的便车）。
- **方案 B（不采用）**：两模式 officer 都在 `world.allies`，所有编制/占点/统计/目标循环再用 helper 排除。
  - 不采用原因：即便 helper 统一，仍会留下“先混进 allies、再逐系统排除”的隐性规则；渲染/寻路/碰撞/新系统仍可能漏排除。当前随机战已因此出现中立市场/佣兵营误计、`randomInfo.factions[].units` 误计等历史问题。
- **是否需要两轮**：不需要。本轮一次性完成 A，不保留两套成员规则；如果某处有意保留模式差异（如视野），在 §5 明确列出，不静默处理。

### 1.2 权威与别名
- `assignOfficer(world, officer)` 维护 `world.officer` 与 `world.roster.officer` 为同一对象；无 officer 时都为空。
- `world.allies` 不再包含 officer；创建、复活、UI/测试夹具都不再 push。
- 读取 officer 一律 `officerOf(world)`；不得用 `allies.find(kind==='officer')`。

## 2. 新增共享接口

### 2.1 `src/systems/battleRules.js`（成员/目标集合的唯一规则表）
依赖仅 `officerUnit.js`；不 import campaign/random，避免循环依赖。

| 导出 | 语义 |
|---|---|
| `isOfficer` / `isSquadCombatant` | 复用 `officerUnit.js`；编制口径：存活、非雇佣兵、非工人、非带队官。 |
| `isFieldCombatant(unit)` | 前线战斗单位：存活、未倒地、`hp>0`、非工人、非带队官；**包含雇佣兵**。用于敌方索敌候选、占点/遗迹/市场/佣兵营 presence、战场单位诊断。 |
| `heroAvailable(world)` / `officerReady(unit)` | 英雄未倒地且生命>0；officer 存活、未倒地、生命>0。 |
| `friendlyUnits(world, opts)` | 去重后的友方单位列表：默认 = 英雄（若可用）+ 存活友军（含工人/雇佣兵/AI 盟友）+ 带队官（若可用）；`opts` 可关 `hero/officer/workers/mercs`。officer 只从权威别名加入，不在 allies 循环里重复。 |
| `enemyTargetUnits(world)` | `friendlyUnits({ workers:false, mercs:true, hero:true, officer:true })`：可被普通敌方/中立怪索敌的候选（英雄 + 非工人友军 + 带队官）。 |
| `healableUnits(world, opts)` | 医疗兵/泉水/回春术/王令的默认候选；默认含英雄、officer、工人、雇佣兵、AI 盟友；`opts` 原样透传 `friendlyUnits`。 |
| `kingOrderUnits(world)` | 国王令回血候选：`friendlyUnits({ hero:false, workers:true, mercs:true, officer:true })`；**含 officer，仍不含英雄**。 |
| `capturePresence(world, x, y, radius)` | 占点/遗迹/中立市场/佣兵营的己方在场人数：英雄 1 + 范围内所有 `isFieldCombatant` 友军（含雇佣兵，排除工人/officer）；**不包含 officer**，边界为 `<= radius`。 |

### 2.2 `src/systems/officerControl.js`（共享 officer 控制/计时）
| 导出 | 语义 |
|---|---|
| `tickOfficerTimers(officer, dt)` | 冷却 `cooldown`、`skillCooldown`、`stanceRemaining` 归零。 |
| `tickOfficerCooldown(officer, dt)` | 只走普攻冷却（随机 auto-skill 计时仍在 `updateBattleHeroes`，避免双扣）。 |
| `tickOfficerSkillTimers(officer, dt)` | 只走技能/坚壁阵计时。 |
| `castOfficerAutoSkill(world, officer, opts)` | 解析真实 standby 英雄后调用共享 `tryOfficerAutoSkill`；两模式共用。 |
| `stepOfficerAssault(world, officer, dt, target, opts)` | 共享“面向目标 → 移动到射程 → 冷却好了出手”的骨架；`reach/moveAbove/stopAt/speedMul/interval/intervalMul/attack` 由模式传入。 |
|  | 模式差异仍由调用方给 target/anchor/attack 回调：随机 `stepRandomOfficer` 继续用 `battleUnitPost/pickSquadTarget` 并保留对建筑/路障的普攻；战役 `tickRoster` 保留岗位锚点、sortie、视野与仅打敌兵。**不复制一整段主循环**。 |

## 3. 包含规则（两模式统一后的口径）

| 系统 | 包含 | 排除 | 统一方式 |
|---|---|---|---|
| 敌方技能/持续伤害/地面区（DoT/slow/击退/aoe） | 英雄、officer、非工人友军（含雇佣兵、AI 盟友） | 工人、倒地/死亡 | `friendlyUnits({workers:false})`；`applyEnemySkillStatus` 入口保持可命中 officer |
| 医疗兵 | 英雄、officer、所有存活友军（含工人、雇佣兵、AI 盟友；不含自己/倒地） | 死亡/倒地 | `healableUnits` |
| 泉水 | 英雄、officer、所有存活友军（含工人/雇佣兵/AI 盟友） | 死亡/倒地/满血 | `healableUnits` + 按 `healReduce` |
| 回春术（英雄主动 + officer 自动） | 英雄、officer、所有存活友军（含工人/雇佣兵/AI 盟友） | 死亡/倒地/满血；officer 自动技只对范围内 | `healableUnits`；officer 走同一治疗/驱散路径 |
| 国王令 | 所有存活友军（含工人/雇佣兵/AI 盟友）+ officer | 英雄（两模式均不治，保持现状）、死亡/倒地 | `kingOrderUnits` |
| 编制/人口/生产上限 | 存活普通士兵（非雇佣兵/工人/officer） | 雇佣兵、工人、officer | `isSquadCombatant` |
| 占点（矿/林场/关隘）、遗迹、中立市场、佣兵营 | 英雄 + 范围内 `isFieldCombatant` 友军（含雇佣兵） | 工人、officer、死亡/倒地 | `capturePresence` |
| 普通敌方/中立怪索敌 | 英雄、officer、非工人友军（含雇佣兵；按各自视野/飞行/地形规则） | 工人、倒地/死亡 | `enemyTargetUnits` + 各模式可见性/飞行过滤 |
| 敌方营寨/箭塔火力（随机） | 英雄、officer、所有存活友军（含工人/雇佣兵/AI 盟友） | 死亡/倒地 | `friendlyUnits`（保持原 allies 全员口径 + 显式 officer） |
| 随机部队科技增益（arms-stable / arms-2） | 友军（含 AI 盟友/雇佣兵）+ officer | 英雄（另有 arms-3）、工人 | `friendlyUnits({hero:false,workers:false})`，保持 officer 原有受益 |
| 奔跑碰撞（campaignCrowd） | 友军 + 英雄 + officer | 工人、死亡 | `campaignCrowd` 显式加入 officer（两模式一致，随机保持原有碰撞） |
| 随机战争迷雾 | 英雄 + 友军 + officer | 死亡/倒地 | 随机 `friendlyUnits`；战役 officer 原本不给视野，保留差异并在 §5 记录 |
| 随机小地图 | 友军 + 英雄 + officer 圆点 | 死亡/倒地 | 随机 UI 显式读取 `world.roster.officer`（保持已有圆点）；战役小地图原本只画英雄/建筑/敌军，不新增 officer 圆点 |

### 3.1 普通索敌的最终口径
- 两模式普通敌军都按 `enemyTargetUnits` 选候选，再按各自规则过滤（战役：视野/通视/飞行/可走位；随机：守备/回防/波次/飞行/半径）。
- **中立野怪也纳入同一候选**：officer 会被中立怪锁定（与随机 2B 前一致；战役此前中立怪不锁 officer）。这是本轮有意的行为统一，列入 §4 行为变化。
- 随机守备/波次规则、战役任务/拆路/建筑目标规则不变。

## 4. 行为变化清单（需由回归测试逐条锁定）
1. **随机 officer 移出 `world.allies`**：创建与复活不再 push；`world.officer`/`world.roster.officer` 为唯一来源。随机医疗/泉水/王令/光环/科技/迷雾/碰撞/建筑火力/敌方索敌均改为显式纳入 officer（行为保持）。
2. **随机 officer 独立更新**：`updateRandomBattle` 在 `updateBattleHeroes` 之后、`stepAllyUnits` 之前调用 `stepRandomOfficer`；使用共享 `stepOfficerAssault` 与既有 `battleUnitPost/pickSquadTarget`。普攻/建筑/路障/光环移速·攻速·暴击保持；处理顺序由“在 allies 队尾”变为“友军前一步”，属低风险时序变化。
3. **中立野怪可锁定 officer（两模式）**：战役中立怪分支从“英雄 + allies”改为 `enemyTargetUnits`，新增 officer；随机原本已能锁定。officer 被中立怪击杀仍走 10s 复活、不计损失。
4. **战役国王令现在治疗 officer**：从 `world.allies` 改为 `kingOrderUnits`（含 officer）；英雄仍不被国王令治疗（两模式一致）。随机王令原本因 officer 在 allies 治疗 officer，现在改为显式纳入，行为保持。
5. **回春术对 officer 也走同一驱散路径**：`heroCombat.castRejuvenation` 去掉特殊 officer 分支，改 `friendlyUnits`；战役 officer 现在与随机 officer 一样，在回春术范围内会同时回血并驱散 DoT/减速。自动回春术（`heroAutoSkills`）原本就全量治疗，改用同一 helper。
6. **战役 officer 参与人群碰撞**：`campaignCrowd` 显式纳入 officer，与随机 2B 前一致；战役 officer 移动会被友军阻挡/推开，其他单位也避让 officer。
7. **随机小地图仍显示 officer 圆点**（UI 显式读 `world.roster.officer`；战役小地图原本不画友军单位，本轮不新增，保持现状）。
8. **`randomInfo.factions[].units` 不再把 officer 计入玩家诊断数**（A 的直接结果；仅汇总，不参与玩法）；`playerUnits/playerKinds/allyUnits` 改用 `isFieldCombatant`，`guard/mobile/postGuards` 的 squad 改用 `isSquadCombatant`（与 UI 同一编制口径）。
9. **`heroSummary.gear.officer` 无 officer 时返回 `null`**（`officerCount=0`；`world.gear.officer` 内部仍保留空槽对象）。UI 已按 `officer===null` 判空，不生成“带队官 未装备/装给带队官”。
10. **随机 officer 的 `cooldown` 每 tick 递减**（旧实现只在射程内扣），无实战差异；随机 `officer` 不再被 `resetMobileRoutes` 在换军令时重置路线（其跟随/守城由岗位按钮与 `stepRandomOfficer` 独立控制）。
11. **随机 officer 自动技能计时仍由 `updateBattleHeroes` 负责**；移动/普攻由 `stepRandomOfficer` 的 `tickOfficerCooldown` 负责，两处不重复扣 `skillCooldown/stanceRemaining`。

## 5. 保留的模式差异（不静默）
- **视野**：随机 officer 计入 `refreshBattleFog`（保持 2B 前行为）；战役 officer 原本不计入 `refreshFog`，本轮**不统一**，留待后续；因此 `friendlyUnits` 不应被当作“视野唯一来源”。（若后续要统一，应另立规则并做迷雾回归。）
- 战役 officer 仍只打敌兵（sortie/视野限制），随机 officer 仍可按 `battleUnitPost` 打敌方建筑/路障（`pickSquadTarget`）；这是 2B 既有模式玩法差异，不在 3A 合并。
- 战役/随机兵种 AI、经济、生产、科技、整段 `update*` 主循环仍未合并（3B/3C）。
- 随机战仍不继承战役持久装备/背包/合成；officer 仍为临时 3 槽、共享基础值/复活 10s、光环基础 280/强度 1。

## 6. 测试计划（先写后跑）

### 6.1 新增 `tests/self-test-battle-membership-3a.mjs`
- A. `battleRules` 函数矩阵：`isFieldCombatant`、`isSquadCombatant`、`friendlyUnits`（含/不含 hero/officer/worker/merc/alien；officer 只在权威别名、去重）、`enemyTargetUnits`、`healableUnits`、`kingOrderUnits`、`capturePresence`（英雄/士兵/雇佣兵计入；工人/officer/倒地排除；边界 `<=`）。
- B. A 成员：真实战役/随机世界 officer 存在且**不在 allies**、别名同一对象；无待命随机世界无 officer 且 allies 无 officer；`randomInfo.factions[].units` 不含 officer；`playerUnits` 不含 officer。
- C. 治疗/目标：两模式医疗兵、泉水、国王令、回春术/DoT/地面区在 officer**不在 allies** 时仍命中/治疗一次；泉水/医疗/王令不重复；officer 倒下/死亡不参与；国王令不治英雄；回春术对 officer 的驱散走同一路径（函数级可测）。
- D. 占点/遗迹/市场/佣兵营：两模式仅 officer 在场时 garrison=0、进度不涨；加普通兵/雇佣兵/英雄后计数正确；officer 单独/混合均不增加 presence。
- E. 普通索敌：两模式敌兵/中立怪可选 officer（含战役中立怪新增）；工人/倒地 officer 不被选；飞行过滤保持；随机 `nearestIntruder/pickEnemyTarget` 行为。
- F. 随机 officer 独立更新：不在 allies 时仍能移动/普攻/拆建筑/自动技能/复活（固定位置/目标，函数级+真实 update 断言）；`stepRandomOfficer` 的伤害、冷却、auraCrit/auraInterval/auraMove 生效；officer 被击杀走 `officerDown` 10s 复活且不 push allies。
- G. 小问题与静态：`heroSummary.gear.officer===null`（无 officer）、`world.gear.officer` 空槽保持；两模式无 `allies.push(officer)`；目标/治疗/占点/编制循环调用共享 helper，不再在循环里写 `kind !== 'officer'`/`kind === 'officer'`（允许 `isOfficer` 在共享 helper 或 officer 受伤分支）；战役与随机都调用 `enemyTargetUnits/healableUnits/capturePresence/stepOfficerAssault`；`randomBattle` 不再把 officer 当 ally 更新。
- H. 双模式真实对局冒烟：真实地图/真实随机世界各运行若干秒（含敌我接战、officer 存活或复活），无异常、无 NaN、无 officer 混入 allies、统计有限；战役与随机各跑一局无 officer 的空态不崩溃。

### 6.2 更新既有测试（不放宽断言，只按新规则改口径）
- `self-test-officer-unification.mjs`：随机 officer 断言由“在 allies”改为“**不在 allies**”；回春术去重描述按 A 更新；其余真实 standby/空态/技能/UI 断言保持。
- `self-test-officer-unification-2b.mjs`：随机光环夹具去掉 `world.allies=[officer]`（officer 由别名提供）；医疗/泉水/占点描述按 A 更新且仍断言“一次”；`heroSummary.gear.officer===null`（无 officer）；DoT 去重静态断言改为共享 helper 形式；HUD/3 槽/装备断言保持。
- `self-test-hero-rules.mjs`：F 段 presence 静态断言改为“调用 `capturePresence` 且英雄可独立占点（功能级）”；G 段 ground zone/officer 断言保持并确认 officer 不在 allies 也命中。
- `self-test-dot-ticks.mjs`：E 段保留“allies+别名 officer 只结算一次”的防御性去重（若夹具仍把 officer 放 allies），断言不放宽；若实现不再支持该夹具则改为 A 口径并说明。
- 其余（debuff-status、equipment、foundation、cloud）不放宽；若因接口/静态路径需要改，逐条在回归测试说明。

## 7. 不在本轮（Phase 3B/3C 清单）
- 3B：随机战经济/工人状态机与战役合并；生产/训练/守备/订单/配额共享 helper；科技/发展队列合并；随机战目标/胜负适配器。
- 3C：合并单位/敌方 AI 主循环（`stepAllyUnits`/`stepEnemyUnits` 与 `updateCampaign/updateEnemyCampaign`）、占点/遗迹/中立设施完整合并为共享模块；删除重复函数但保留兼容导出。
- 随机战持久装备/槽位强化/熟练/圣物统一（非本轮）；随机光环 UI；战役/随机视野统一；随机数值/节奏调整（设计 17/18/19 已定稿，本轮不改）。

## 8. 风险
- A 的遗漏会以“静默失去包含”出现（尤其随机 officer 不再被 allies 循环覆盖）。缓解：共享 helper + 静态扫描 + 真实 update 测试 + 复核所有 `world.allies` 遍历。
- 随机 officer 改为独立更新可能改变出手时序/目标选择；保留 `battleUnitPost/pickSquadTarget` 与 aura 读数，固定世界对比。
- 战役中立怪/王令/回春术/碰撞的新增 officer 包含会改变战役体验（尤其中立怪可锁 officer）；需在回归测试记录并在用户体验后确认。随机小地图保留 officer 圆点；战役小地图不新增（按 §4.7 裁决）。
- 随机 `randomInfo` 诊断口径变化（factions/guard/playerUnits）可能影响观察脚本；它们不参与玩法，需固定字段断言。
- 性能：每 tick 多一次 helper 数组分配；对象数量小（友军数百内），后续可缓存；3B 再评估。