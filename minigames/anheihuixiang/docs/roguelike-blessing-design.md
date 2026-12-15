# 《暗黑回响》肉鸽祝福系统升级设计

> 文档状态：策划 / 系统设计稿（本轮只写设计，不修改源码、配置或资源）
> 设计目标：把现有“可随时回营、可恢复挂起远征”的刷宝 ARPG，升级为“单程远征 + 局内构筑 + 死亡结算”的肉鸽循环。
> 设计依据：`docs/game-design.md`、`docs/archive/gameplay-guidance-design.md`、`docs/archive/objective-system-progress.md`、当前源码。
> 与现有系统的边界：不实现 S07.3 的章节奖励二选一、称号、终章结算与无尽模式；不改地牢生成、怪物 AI、掉落总表、Boss 机制的既有规则；祝福只通过新增的原子访问层接入。

---

## 1. 结论摘要

本轮建议把“祝福”做成三层结构：

1. **原子规则层**：把当前散落在 `world.js`、`player.js` 中的战斗可影响因素，收口为一组有稳定 ID、带游戏性名称、可独立测试的访问器。例如“伤害倍率”叫「锋刃」、“暴击几率”叫「猎心」、“投射物数量”叫「裂影」。
2. **祝福编排层**：祝福不再直接写死某个技能或某段战斗代码，而是一个数据配方：
   - 1～3 个原子访问器；
   - 每个访问器的数值、每级成长、触发条件；
   - 可选的 `onAcquire / onTick / onRelease` 生命周期；
   - 标签、稀有度、力量预算、诅咒代价。
3. **战斗接入层**：`world.js` 只在真实结算点调用统一访问器；`ui.js` 只读取祝福快照。以后新增祝福只需要在数据表里组合原子，不需要改每个技能分支。

核心体验规则：

- 从营地进入战斗后，**右上角营地按钮和 B 键不再返回营地**；中途没有“回营再回来”的入口。
- 营地仍可选择任意已解锁层数，但每次进入都是**新远征、新地图、新祝福**；不再恢复上一场战斗的位置。
- 每次从营地出发，先进行**初始祝福选择**：三选一或跳过。
- 祝福在整个远征内持续，跨层保留；**死亡回营时清空**。
- 每层有概率出现**祝福神殿**，可获取新祝福或升级已有祝福。
- 祝福选择可以重随：**免费 1 次 + 看广告 2 次，总计 3 次**。
- 初始选择时可以用**看广告**或**余烬币**额外获得 1 个祝福（建议各限 1 次/次远征）。
- 新增**稀有度、标签共鸣、诅咒、祝福图鉴**，让构筑有变化，但不把局内祝福变成永久数值成长。

命名上建议把新系统称为**「回响祝福」**，与商店里已有的服务器权益**「余烬祝福」**（`profile.benefits.emberBlessingUntil`，MF +50%）区分。两者可以同时存在，但数据、UI 文案、字段都不混用。

---

## 2. 当前工程现状与改造边界

### 2.1 当前真实链路

| 环节 | 当前实现 | 对肉鸽改造的影响 |
| --- | --- | --- |
| 进入营地 | `startNewGame` / `continueGame` → `enterCamp`（`src/game/world.js`） | 可以保留；但进入营地后应清空本局远征与祝福 |
| 选择层数 | `setDepth` 修改 `profile.selectedDepth`，`enterDungeon(depth)` 直接 `startRun` | 保留选层；进入前插入祝福选择 |
| 进入地牢 | `enterDungeon` → `startRun`（`world.js`） | 改为“确认祝福后才 `startRun`” |
| 返回营地 | HUD `hud.campBtn`（`src/game/ui.js:405`）与 B 键（`src/game/input.js:453-459`）→ `openPanel('camp')` → `enterCamp('panel')`（`world.js:1288-1309`） | 必须移除地牢内这条路径 |
| 恢复远征 | `resumeRun`（`world.js:626-668`）；营地面板“返回本层”（`ui.js:1616`） | 必须移除入口，保留函数也应拒绝恢复 |
| 下一层 | `requestDescend` → `descend` → `startRun(..., { continuous: true })`（`world.js:4766-4804`） | 改为携带祝福运行时与生命/法力状态进入下一层 |
| 死亡 | `damagePlayer` → `playerDeath`（`world.js:4849-4884`）→ `reviveToCamp`（`world.js:1350-1361`） | 在此快照并清空祝福，死亡页展示构筑回顾 |
| 属性总入口 | `deriveStats(profile, options)`（`src/game/player.js:258-384`），已有 `options.buffs`（`player.js:354-357`） | 增加祝福属性汇总入口，保持一次推导、上限收敛 |
| 伤害结算 | 玩家打怪 `damageMonster`（`world.js:3537-3585`），玩家受伤 `damagePlayer`（`world.js:3587-3619`） | 两处是绝大多数伤害的最终收口，适合插入祝福修正 |
| 普攻/技能 | `basicAttack`、`weaponParts`、`skillDamageParts`、`castSkill`（`world.js`） | 投射物数量、穿透、溅射、冷却等在此读取原子 |
| 移动 | `updatePlayerInput` 中 `178 * (1 + stats.moveSpeed/100)`（`world.js:2911-2913`） | 接入移动速度原子 |
| 击杀/掉落 | `killMonster`（`world.js:3621-3652`）、`dropLoot`（`world.js:4394-4462`） | 接入击杀触发、金币、MF、掉落数量 |
| 交互 | `run.interactables` + `requestInteract` + `interactCandidates`（`world.js`） | 祝福神殿复用这套交互与点击管线 |
| 广告 | `watchAdAndClaimEmber`（`src/game/adRewards.js:203-280`）只发放 30 余烬币，每日 10 次 | 不能直接复用为“重随”；需要新增“只播广告、不发余烬”的入口 |
| 余烬扣费 | `exchangeProduct`（`src/game/payments.js:228-241`）→ `world.exchangePaid`（`world.js:1621-1667`） | 额外祝福应走服务端商品/消耗，不在客户端直接扣余额 |
| 营地面板 | `campHTML` / `campExpeditionHTML`（`ui.js:1559-1646`） | 增加祝福说明、祝福图鉴入口，移除“返回本层”与“远征已挂起” |
| 三选一 UI | 当前只有二选一确认 `showConfirm`（`ui.js:2394`），没有通用三选一组件 | 需要新增祝福选择弹层，复用现有面板/卡片样式 |

### 2.2 不能破坏的现有契约

- **D01 区域契约**：`area='camp'` 与 `area='dungeon'` 是唯一活动区域；营地是和平更新，不推进 `run.clockMs`。本改造继续让营地和地牢各自独立，不把祝福做成“营地 buff”。
- **D02 通关唯一入口**：层完成只能通过 `commitFloorClear`；祝福神殿不能绕过主线、传送门或 `requestDescend` 的门槛。
- **D10 增益契约**：现有支线临时增益（SID04/SID12）使用 `addBuff`，同类同 ID 覆盖；祝福系统是独立数据，不改变 `addBuff` 的语义，也不把祝福塞进 `run.player.buffs` 的限时列表。
- **付费隔离**：`profile.benefits.emberBlessingUntil` 是服务器权益；祝福只在 `run` 内存在，不写入 `profile` 作为永久能力。
- **目标系统**：S07.3/S08 未完成；本设计不新增章节奖励二选一、不实现称号、不改终章/无尽结算。
- **场景边界**：不新增 Scene Document，不改造营地/地牢的稳定空间数据源。祝福神殿复用现有 3D 程序化场景与 `run.interactables`，只增加程序化外观和交互语义。

### 2.3 本轮明确不改的内容

- 不改动地牢房间/走廊生成算法；
- 不改动怪物 AI、Boss 技能与精英词缀；
- 不改动基础掉落表、装备词缀、符文/宝石规则；
- 不新增每日任务、签到、排行榜或联机；
- 不改变当前死亡 10% 金币损失规则；
- 不在祝福里发放余烬币、角色槽等付费权益。

---

## 3. 新循环与核心规则

### 3.1 循环总览

```
主菜单 / 营地
  → 选择已解锁层数
  → 初始祝福选择（3 选 1 或跳过；可重随；可广告/余烬追加）
  → 进入地牢（新 run，不可回营）
  → 逐层推进（祝福跨层保留；每层概率遇到祝福神殿）
  → 死亡结算（清空祝福，展示本局构筑）
  → 回到营地（可再次选择层数，开始新远征）
```

### 3.2 单程远征

- 进入地牢后，**不存在返回营地的 UI 或键位**：
  - HUD 右上角“营地 B”在地牢内隐藏或替换为“祝福 V”；
  - `B` 在地牢内不再打开营地，只给一次明确反馈：“远征中无法返回，倒下方可回归。”
  - `world.openPanel('camp')` 在地牢内必须拒绝，返回 `{ ok:false, reason:'run_locked' }`，不能调用 `enterCamp`。
  - `resumeRun` 保留新版本兼容，但对新远征返回 `{ ok:false, reason:'camp_return_removed' }`，不能恢复旧入口。
- 营地仍然是安全区：补给、商店、熔炉、仓库、余烬服务、角色面板都可使用。
- 营地层数选择保留，但每次点击“开始远征”都会创建新 run；不会恢复上一次的地图、怪物、掉落或位置。
- 死亡是唯一的中途回营方式。若未来需要“终章通关后凯旋”，应作为单独的“远征完成”结算，而不是中途回营入口；本稿在 §18 标为待确认项。

### 3.3 祝福生命周期

| 时机 | 行为 |
| --- | --- |
| 营地初始选择 | 生成 3 个候选；选中 1 个或跳过；可追加 1 个 |
| 进入地牢 | 把初始祝福写入 `run.blessings`，初始化属性、触发器和计时器 |
| 跨层 | 祝福实例、等级、计时器、共鸣全部保留；只触发 `onFloorEnter` |
| 祝福神殿 | 新增祝福或升级已有祝福；立即重算属性并刷新 UI |
| 暂停 / 面板 / 加载 / 竖屏 / 后台 | 不推进祝福计时，不触发间隔效果 |
| 死亡 | 先快照到死亡页，再 `releaseAll('death')` 清理所有实例、召唤物、光环、计时器 |
| 回到营地 | 本局祝福不存在；营地 HUD 不显示任何局内祝福 |
| 刷新页面 / 退出 | run 本来就不持久化；祝福丢失，不补发、不恢复 |
| 新远征 | 重新生成，不继承上一局任何祝福 |

### 3.4 首次进入的祝福教学

- 第 1 层首次进入时，初始选择池**至少出现 1 个普通祝福**，不出现诅咒。
- 第 1 层地牢固定生成 1 座祝福神殿（作为教学例外），用于让玩家在 3 分钟内体验“获得/升级祝福”。
- 第 2 层起恢复概率生成；本层教学提示只出现一次。

---

## 4. 原子规则层设计

### 4.1 什么是一个“原子”

一个原子是**可以对战斗产生影响的、最小可独立测试的规则访问器**。它必须满足：

1. 有稳定 ID（用于存档外的运行时与测试）；
2. 有游戏性名称（显示给玩家、可用于生成祝福名）；
3. 明确单位（百分比、点数、布尔、枚举、整数）；
4. 明确叠加方式（加法、乘法、取最高、覆盖、只触发一次）；
5. 明确作用域（一次伤害、一次技能、一层、整局）；
6. 有上限/下限，避免组合爆炸；
7. 不直接持有 UI、DOM、渲染对象；
8. 随机触发必须使用 `run.blessings.rng`，不能新写 `Math.random()`。

原子分为四类：

| 类型 | 用途 | 接入方式 |
| --- | --- | --- |
| `stat` | 最大生命、暴击、攻速、移速、MF 等 | 汇总为 `{stat, value}`，在 `deriveStats` 中一次生效 |
| `query` | 投射物数量、穿透、处决阈值、掉落数量等 | 在真实结算点调用 `query(key, ctx)` 读取 |
| `proc` | 击杀回血、受击护盾、暴击连锁等 | 注册到事件总线，由 runtime 统一调度 |
| `meta` | 重随次数、神殿概率、额外选项 | 只影响抽卡/神殿生成，不影响战斗数值 |

### 4.2 统一访问器接口

建议新增 `src/game/blessings.js`，只暴露少量稳定入口：

```js
// 设计示意，不是本轮要落地的代码
createBlessingRuntime({ seed, depth, initial })
query(run, key, ctx)          // 返回 number / boolean / string
has(run, key, ctx)            // 布尔原子
modify(run, key, base, ctx)   // 按原子的叠加方式修改基础值
emit(run, event, payload)     // 触发 proc
acquire(run, option, source)  // 获取/升级
draw(run, count, context)     // 抽取候选
reroll(run, context)          // 重随
tick(run, dt)                 // 间隔触发
releaseAll(run, reason)       // 清理
snapshot(run)                 // 只读投影给 UI/自测
```

访问器内部维护一个**从实例重新计算的快照**：

```
instances[] → 重新计算 → {
  statMods: [{stat, value}],
  queries: { atomKey: [resolver...] },
  flags:   { atomKey: true },
  tags:    { tag: count },
  resonances: [...],
  revision: number
}
```

关键规则：

- **每次祝福变化后从实例全量重算**，不要在 `refreshStats` 里重复追加，否则会越叠越多。
- `refreshStats` 必须是幂等的：只读取快照，不改变祝福实例。
- `query` 默认返回 0 / false；没有祝福时行为与现在完全一致。
- 多个来源的同名原子按 `mode` 合并；同一祝福的多个等级不重复计入，只取当前等级的值。
- 触发类原子带独立冷却/每帧上限，避免“击杀触发击杀”的递归。

### 4.3 叠加与上限

| 原子类别 | 叠加方式 | 建议上限 |
| --- | --- | --- |
| 伤害百分比 | 加法 | +200% |
| 暴击几率 | 加法 | 75% |
| 暴击伤害 | 加法 | +300% |
| 攻速/施法速度 | 加法 | +150% |
| 冷却缩减 | 乘法后封顶 | 50% |
| 移动速度 | 加法 | +60% / -30% |
| 伤害减免 | 加法后封顶 | 60% |
| 格挡 | 加法 | 60% |
| 闪避 | 加法 | 40% |
| 吸血 | 加法 | 25% |
| 额外投射物 | 加法 | 单技能 +3，总计不超过 5 |
| 处决阈值 | 取最高 | 20% 最大生命 |
| 掉落数量 | 加法 | +50% |
| 重随次数 | 加法 | 每次选择最多 +2 |

现有支线临时增益的“同类取最高”仍由 `addBuff` 负责；祝福不改变这条规则。两者可以同时存在，但 UI 分开展示。

### 4.4 原子目录与游戏性名称

以下是首批建议开放的原子。ID 使用 `<域>.<行为>`，名称为玩家可见的游戏性名称，也是祝福命名器的词根。

#### 进攻

| 原子 ID | 名称 | 单位 | 默认叠加 | 说明 |
| --- | --- | --- | --- | --- |
| `offense.damage` | 锋刃 | % | 加法 | 全局伤害 |
| `offense.critChance` | 猎心 | % | 加法 | 暴击几率 |
| `offense.critDamage` | 断骨 | % | 加法 | 暴击伤害 |
| `offense.attackSpeed` | 疾风 | % | 加法 | 普攻速度 |
| `offense.castSpeed` | 吟唱 | % | 加法 | 施法速度 |
| `offense.cooldown` | 回转 | % | 乘法后封顶 | 技能冷却缩减 |
| `offense.lifesteal` | 饮血 | % | 加法 | 伤害吸血 |
| `offense.execute` | 斩尽 | % | 取最高 | 对低于阈值生命的普通怪直接处决 |
| `offense.armorPen` | 破甲 | % | 加法 | 忽略目标物理减伤 |
| `offense.bossDamage` | 破军 | % | 加法 | 对精英/Boss 伤害 |

#### 防御与生存

| 原子 ID | 名称 | 单位 | 默认叠加 | 说明 |
| --- | --- | --- | --- | --- |
| `defense.damageTaken` | 铁壁 | % | 加法 | 受到伤害降低 |
| `defense.blockChance` | 格挡 | % | 加法 | 格挡概率 |
| `defense.dodgeChance` | 闪身 | % | 加法 | 闪避概率 |
| `defense.allRes` | 守誓 | % | 加法 | 全抗 |
| `defense.elementRes` | 抗性 | % | 加法 | 单系抗性 |
| `vital.maxLife` | 厚血 | % | 加法 | 最大生命 |
| `vital.maxMana` | 深泉 | % | 加法 | 最大法力 |
| `vital.lifeRegen` | 续燃 | 点/秒 | 加法 | 生命回复 |
| `vital.manaRegen` | 静流 | 点/秒 | 加法 | 法力回复 |
| `vital.potionPower` | 药引 | % | 加法 | 药水恢复量 |
| `vital.deathPrevent` | 不灭 | 布尔 | 取最高 | 每局一次免死 |
| `mobility.moveSpeed` | 踏影 | % | 加法 | 移动速度 |

#### 投射物与范围

| 原子 ID | 名称 | 单位 | 默认叠加 | 说明 |
| --- | --- | --- | --- | --- |
| `projectile.count` | 裂影 | 个 | 加法 | 额外投射物 |
| `projectile.pierce` | 贯日 | 次 | 加法 | 额外穿透 |
| `projectile.splash` | 震荡 | 半径 | 加法 | 命中溅射 |
| `projectile.chain` | 雷引 | 目标 | 加法 | 连锁目标 |
| `projectile.speed` | 疾矢 | % | 加法 | 投射物速度 |
| `area.radius` | 回响 | % | 加法 | 技能范围 |
| `area.damage` | 余波 | % | 加法 | 范围伤害 |

#### 召唤

| 原子 ID | 名称 | 单位 | 默认叠加 | 说明 |
| --- | --- | --- | --- | --- |
| `summon.count` | 群兽 | 个 | 加法 | 召唤物数量 |
| `summon.damage` | 兽怒 | % | 加法 | 召唤物伤害 |
| `summon.duration` | 兽契 | % | 加法 | 召唤物持续时间 |

#### 掉落与成长

| 原子 ID | 名称 | 单位 | 默认叠加 | 说明 |
| --- | --- | --- | --- | --- |
| `loot.gold` | 贪火 | % | 加法 | 金币获取 |
| `loot.magicFind` | 拾遗 | % | 加法 | MF |
| `loot.quantity` | 丰饶 | % | 加法 | 掉落数量 |
| `loot.rarity` | 命运 | 权重 | 乘法 | 提高高品质权重 |
| `loot.pickupRange` | 磁引 | % | 加法 | 拾取/交互半径 |
| `progress.xp` | 速悟 | % | 加法 | 经验获取 |

#### 触发与元素

| 原子 ID | 名称 | 单位 | 默认叠加 | 说明 |
| --- | --- | --- | --- | --- |
| `proc.onKill` | 噬魂 | 事件 | 独立冷却 | 击杀时触发 |
| `proc.onHurt` | 灰盾 | 事件 | 独立冷却 | 受伤时触发 |
| `proc.onCrit` | 暴响 | 事件 | 独立冷却 | 暴击时触发 |
| `proc.onTick` | 回响 | 事件 | 独立计时 | 周期触发 |
| `element.convert` | 转相 | 比例 | 取最高 | 物理转元素 |
| `element.bonus` | 元素 | % | 加法 | 单系元素增伤 |
| `element.status` | 附魔 | 布尔 | 取最高 | 附加灼烧/减速/感电/中毒 |

#### 构筑与风险

| 原子 ID | 名称 | 单位 | 默认叠加 | 说明 |
| --- | --- | --- | --- | --- |
| `meta.reroll` | 重织 | 次 | 加法 | 每次选择额外重随 |
| `meta.shrineChance` | 寻殿 | % | 加法 | 提高神殿出现率 |
| `meta.extraChoice` | 抉择 | 个 | 加法 | 初始候选数量 |
| `risk.monsterDamage` | 代价 | % | 加法 | 怪物伤害提高（诅咒） |
| `risk.monsterSpeed` | 躁动 | % | 加法 | 怪物移速提高（诅咒） |
| `risk.goldLoss` | 贫瘠 | % | 加法 | 金币获取降低（诅咒） |
| `risk.maxLife` | 脆弱 | % | 加法 | 最大生命降低（诅咒） |

这些名称既用于 UI 说明，也用于生成祝福名。例如：

- 「锋刃」+「猎心」→ 生成名 **锋刃·猎心**（稀有，锋锐）；
- 「焚薪」+「裂影」+「转相」→ 生成名 **焚心·裂影**（史诗，烈焰/回响）；
- 手工配方可以覆盖生成名，例如「不灭余烬」「回响潮汐」。

---

## 5. 祝福编排层设计

### 5.1 祝福的数据结构

```js
// 设计示意
{
  id: 'ember_heart',
  name: '熔火之心',
  rarity: 'epic',                 // common / rare / epic / legendary / curse
  tags: ['fire'],
  maxRank: 3,
  power: 32,                      // 用于抽卡预算与平衡
  atoms: [
    { key: 'element.convert', value: 0.4, mode: 'convert', when: 'physical' },
    { key: 'element.bonus', value: 0.25, perRank: 0.08, element: 'fire' },
    { key: 'element.status', value: 'burn', perRank: 0 }
  ],
  hooks: {
    onAcquire(run, inst) {},
    onTick(run, inst, now) {},
    onRelease(run, inst) {}
  },
  flavor: '火焰不是你的武器，是你借来的记忆。'
}
```

规则：

- **一个祝福最多 3 个原子**；超过 3 个会难以阅读，也容易产生失控组合。
- `perRank` 表示每级成长；不写则使用 `value`。
- 原子可以带 `when` 条件：`hpBelow`、`targetElite`、`element`、`skillType`、`targetTag`、`depthAtLeast`。
- 生命周期钩子只做“祝福自身”的事情：创建护盾、注册计时器、生成召唤物、清理视觉；不直接操作 UI。
- 祝福的数值、名称、稀有度、标签全部在 `src/game/data/blessings.js`；运行逻辑在 `src/game/blessings.js`。

### 5.2 稀有度与力量预算

| 稀有度 | 原子数 | 力量预算 | 权重（基础） | 说明 |
| --- | --- | --- | --- | --- |
| 普通 | 1 | 10 | 55% | 单一明确收益 |
| 稀有 | 1～2 | 20 | 30% | 有条件的强化或小机制 |
| 史诗 | 2～3 | 32 | 12% | 改变打法，有代价或触发 |
| 传说 | 3 | 48 | 3% | 每局标志性构筑 |
| 诅咒 | 1～2（负预算） | -10～-20 | 独立池 | 用风险换力量 |

权重随层数微调：

- 第 1～2 层：普通 65%，稀有 28%，史诗 7%，传说 0%；
- 第 3～5 层：普通 52%，稀有 34%，史诗 12%，传说 2%；
- 第 6 层以上：普通 42%，稀有 34%，史诗 19%，传说 5%。

### 5.3 随机排列组合（祝福配方生成器）

除了手工写好的祝福，建议提供“程序化配方”能力，满足“对原子访问器随机排列组合”的玩法感：

1. 按稀有度预算选取**核心原子**（决定主标签和名字前半）。
2. 从兼容池中选取 0～2 个**修饰原子**：
   - 不能重复同一原子；
   - 不能同时出现互斥标签（烈焰 ↔ 霜寒；召唤 ↔ 孤身）；  
   - 不能同时出现两个“免死/处决”类稀有原子；
   - 不能超出 3 个原子。
3. 用 `run.blessings.rng` 在原子数值范围内 roll 数值，并检查总力量预算。
4. 生成名字：
   - 1 个原子：核心原子名；
   - 2 个原子：`核心名·修饰名`；
   - 3 个原子：优先匹配手工配方；没有匹配时用“核心名·修饰名”并加副词尾（如“·回响”）。
5. 生成标签：核心原子标签 + 修饰原子标签（去重）。
6. 若与已有祝福重复，则转为升级卡；若已满级，则重新 roll。

好处：

- 新祝福只需要增加原子或调整权重，不需要写新的技能分支；
- 同一套原子可以生成大量可读的组合；
- 可以用自动化测试校验 10,000 次抽取的数值上限、标签分布和稀有度比例。

### 5.4 获取、升级、叠加

- **获取**：把新实例加入 `instances`，记录 `source`（initial/shrine/boss/curse）、`acquiredDepth`、`rank=1`。
- **升级**：同 ID 再次获取时，`rank+1`，不新增第二条实例；每个祝福最多 3 级。
- **满级重复**：转为“升级另一项已有祝福”；若所有祝福都满级，则转化为 50 金币与一次免费重随（防止空奖励）。
- **上限**：初始 8 个祝福槽；诅咒/传说可提供 +1 槽，最多 12 个。槽满后只出升级卡。
- **属性重算**：每次获取/升级/移除后，从实例全量重算 `statMods` 和 `queries`，再调用 `refreshStats`。
- **同名不同级**：只保留一个实例，等级决定数值；不要出现两个“锋刃 I/II”同时叠加。

### 5.5 标签与共鸣

每个祝福带 1～2 个标签。集齐 3 个**不同祝福**的同标签，激活第一层共鸣；集齐 6 个激活第二层。等级重复不重复计数。

| 标签 | 3 件共鸣 | 6 件共鸣 | 主要原子映射 |
| --- | --- | --- | --- |
| 锋锐 | +8% 伤害，+5% 暴击 | +18% 伤害，+10% 暴击 | offense.damage / critChance |
| 烈焰 | +15% 火焰伤害，攻击附带 3 秒灼烧 | +35% 火焰伤害，灼烧可扩散 | element.fire / status |
| 霜寒 | +10% 冰冷伤害，减速 10% | +25% 冰冷伤害，10% 冻结 | element.cold / status |
| 雷暴 | 8% 命中连锁 1 个目标 | 20% 命中连锁 2 个目标 | projectile.chain |
| 鲜血 | +5% 吸血 | +12% 吸血，低血时 +15% 伤害 | offense.lifesteal |
| 守护 | +8% 减伤 | +18% 减伤，进层获得护盾 | defense.damageTaken / onHurt |
| 召唤 | +20% 召唤物伤害 | +1 召唤物，+40% 召唤物伤害 | summon.* |
| 贪婪 | +15% 金币 | +35% 金币，+15% MF | loot.gold / magicFind |
| 疾行 | +6% 移速，+6% 攻速 | +15% 移速，+15% 攻速 | mobility / attackSpeed |
| 回响 | 10% 几率重复一次技能（30% 威力） | 25% 几率重复（50% 威力） | proc.onCast |
| 代价 | 每有一个诅咒，+1 祝福槽 | 3 个诅咒时 +15% 全伤害 | risk.* |

共鸣不是独立祝福，不占槽；它由 runtime 根据 `tags` 自动计算，并作为只读状态显示在 HUD/构筑面板。

### 5.6 诅咒

诅咒是“负数原子 + 正面补偿”的祝福，只在特定神殿或高难度事件出现：

- 不进入普通祝福池；
- 不占普通祝福槽（单独最多 3 个）；
- 可以被“净化祭坛”移除；
- 标签为“代价”，参与共鸣；
- 死亡后同样清空。

示例：

| 名称 | 负面 | 正面 |
| --- | --- | --- |
| 脆弱 | -15% 最大生命 | +1 祝福槽 |
| 迟滞 | -8% 移速 | +12% 伤害 |
| 贫瘠 | -20% 金币 | +15% MF |
| 焦渴 | 药水效果 -30% | 每次选择 +1 重随 |
| 风暴 | 怪物移速 +10% | 掉落数量 +15% |
| 空茫 | -20% 最大法力 | +12% 伤害 |

---

## 6. 祝福神殿与随机事件

### 6.1 生成规则

- 每层在 `spawnFloorQuest` 之后、`syncQuestObjects` 之前，生成 0～2 座神殿。
- 神殿只放在**可达的非 Boss 房间**，与主线/支线对象保持至少 96 世界单位，避免重叠。
- 位置使用 `reachableRooms` + `openPointInRoom` / `findOpenPointNear`，与现有任务对象同一套可走性与视线校验。
- 第 1 层固定 1 座（教学）；第 2～4 层 60% 概率 1 座；第 5 层起 75% 概率 1 座，另有 15% 概率第二座。
- 每座神殿只能交互一次，交互后 `state='done'`，不再出现在候选里。
- 神殿不阻挡主线：玩家可以完全不交互，直接打 Boss/下一层。

### 6.2 神殿类型

| 类型 | 概率 | 交互结果 | 阶段 |
| --- | --- | --- | --- |
| 祝福神殿 | 65% | 三选一：新祝福或升级已有祝福 | P1 |
| 回响祭坛 | 25% | 三选一：只出“升级已有祝福” | P2 |
| 试炼神殿 | 10% | 激活后刷 2 只精英 + 4 只小怪，击败后给 1 个稀有以上祝福 | P3 |
| 净化祭坛 | 仅当有诅咒 | 移除 1 个诅咒，或把诅咒转为正面祝福 | P3 |
| 贪婪祭坛 | P3 | 支付 200 金币，随机获得 1 个祝福；金币不足时不可用 | P3 |

首版（P1）只做“祝福神殿”，但数据层预留 `shrine.kind`，后续加类型不需要改交互主流程。

### 6.3 交互与选择

- 神殿作为 `run.interactables` 的一项：
  - `kind: 'blessing_shrine'`
  - `role: 'blessing'`
  - `available: true`
  - `state: 'idle'`
  - `priority: 25`（主线 30 > 祝福 25 > 支线 20 > 传送门 10 > 地面 5）
- `requestInteract` 在找到目标后、调用 `quests.commitInteract` 之前分支：
  - 若 `role === 'blessing'`，打开祝福选择弹层，不消耗任务事实；
  - 选择完成后把目标标记 `done`，发自测事件 `blessing.shrine.resolved`。
- 世界点击（`tapWorld`）与 `F` 共用同一入口；面板打开期间暂停。
- 关闭弹层但未选择时，神殿保持可用；已选择后不可重复。

### 6.4 选择内容

祝福神殿的三张卡：

- 至少 1 张“新祝福”；
- 当已拥有祝福 ≥ 3 时，有 40% 概率出现 1 张“升级：某已有祝福”；
- 若祝福槽已满，则三张全部为升级卡；
- 不出现与当前标签互斥的祝福（例如已有 3 个烈焰，不再出霜寒核心卡，除非是特殊传说）。

回响祭坛：

- 三张都是升级卡，目标从已拥有祝福中随机；
- 若没有可升级祝福，则退化为普通祝福神殿。

### 6.5 重随

- 每次祝福选择（初始选择、祝福神殿、回响祭坛）都有：
  - 免费重随 1 次；
  - 看广告重随 2 次；
  - 合计 3 次。
- 重随只替换当前未选择的候选，不改变已选结果。
- 广告重随失败/取消/超时：不扣次数、不替换候选、不伪造成功。
- 每局广告重随总数建议封顶 6 次（防止连续刷广告），可在配置中调整。
- 重随不消耗金币或余烬币。

### 6.6 额外祝福

初始选择时，玩家选中 1 个祝福后，可以：

- 看 1 次广告：额外随机获得 1 个祝福（不发放余烬币）；
- 花 20 余烬币：额外随机获得 1 个祝福；
- 两种方式各限 1 次/次远征，合计最多 +2 个初始祝福；
- 额外祝福可能触发升级/满级转换；
- 选择“跳过”时不能追加额外祝福（避免“跳过还付费”的歧义）。

神殿内不提供额外付费祝福，避免广告/付费入口过密。

---

## 7. 初始选择流程

### 7.1 状态机

```
营地点击「开始远征」
  → 校验层数已解锁
  → 打开初始祝福弹层（此时尚未 startRun）
  → 生成 3 个候选
  → 免费重随 / 广告重随 / 选择 / 跳过
  → 可选：广告追加 / 余烬追加
  → 点击「进入地牢」
  → startRun(profile, depth, { initialBlessings })
  → 关闭弹层，进入加载与战斗
```

取消：

- 在选择前取消：回到营地，不消耗任何资源。
- 已看广告重随后取消：广告次数已消耗，候选保留在本次草稿；下次打开重新生成。
- 已购买余烬额外祝福后：不允许取消；按钮改为“进入地牢”。若购买成功但页面异常，建议保留一个 `pendingExtra` 标记，下次开始远征时提示领取（见 §11.5）。

### 7.2 候选卡信息

每张卡至少显示：

- 名称、稀有度颜色、标签；
- 1～3 行效果（使用原子名，例如“锋刃 +15%”“猎心 +5%”）；
- 等级（新祝福为 I，升级卡显示“已有 II → III”）；
- 一句短风味文本（可选，横屏窄屏可省略）；
- 与当前构筑的提示：如“与烈焰共鸣 2/3”。

### 7.3 跳过

- “跳过”按钮始终可用（除非已购买额外祝福）。
- 跳过不获得补偿，不消耗资源。
- 下一层仍可通过神殿获取祝福，因此跳过不是死路。

---

## 8. 战斗接入设计

### 8.1 属性接入

在 `deriveStats(profile, options)` 中增加 `options.blessings`，与 `options.buffs` 一起在 `player.js:354-357` 之后汇总：

```
stats ← 基础 + 装备 + 套装 + 职业被动 + 光环 + 临时 buffs + 祝福 statMods
→ 百分比/上限收敛（player.js:359-381）
```

要求：

- 祝福的 `statMods` 只包含 `stat` 类原子；
- 与临时 buff 相同，使用 `{ stat, value }` 结构；
- `refreshStats(run)` 每次从祝福实例重算，不重复追加；
- `startRun` 先创建祝福 runtime、应用初始祝福，再计算 `baseStats` 和 `stats`，保证初始最大生命/法力正确；
- 跨层 `startRun` 携带 runtime 时，先保留实例，再刷新属性。

### 8.2 伤害接入

当前唯一的两处伤害收口：

- `damageMonster(run, m, parts, opts)`：玩家/召唤物/DoT 打怪；
- `damagePlayer(run, amount, element, sourceName)`：怪物/陷阱打玩家。

建议把祝福修正集中在这两处，或抽出两个纯函数：

```
resolveOutgoingParts(run, parts, opts) → parts'
resolveIncomingDamage(run, amount, element, opts) → amount'
```

具体顺序：

**玩家打怪：**

1. 技能/武器生成 `parts[]`（保持现有 `weaponParts` / `skillDamageParts`）；
2. 应用 `element.convert`；
3. 应用 `offense.damage`、`offense.bossDamage`、`offense.armorPen`；
4. 暴击判定：`critChance + offense.critChance`，暴击倍率 `critDamage + offense.critDamage`；
5. 目标护甲/抗性/亡灵修正（保留现有公式）；
6. 应用 `offense.execute`：普通怪低于阈值且未死则处决；Boss/精英按最大生命百分比伤害封顶；
7. 扣血、飘字、特效；
8. 命中后：吸血、元素状态、连锁、`proc.onHit`；
9. 击杀后：`killMonster` → 噬魂、掉落实用原子。

**玩家受伤：**

1. 闪避判定（`defense.dodgeChance`）；
2. 格挡判定（`stats.blockChance + defense.blockChance`）；
3. 物理防御/元素抗性（保留现有公式）；
4. `defense.damageTaken` 减伤；
5. 护盾吸收（`proc.onHurt` / 灰盾）；
6. 扣血；
7. 受伤后触发 `proc.onHurt`、反伤；
8. 致命伤时检查 `vital.deathPrevent`：触发免死、1 HP、2 秒无敌、击退周围敌人；
9. 否则 `playerDeath`。

不要在每个技能分支里单独乘祝福，否则会漏掉投射物、DoT、召唤物、圣火、旋风等路径。

### 8.3 技能与投射物接入

| 位置 | 接入 |
| --- | --- |
| `basicAttack` 冷却 | `basic.cooldown / (1 + attackSpeed/100)` 后应用 `offense.cooldown` |
| `castSkill` 冷却 | 同上，作用于 `p.skillCd` |
| `castSkill` 法力 | 法力消耗可受 `vital.maxMana` 影响，但不直接改技能消耗 |
| 投射物生成 | `projectile.count`：多发射击，围绕原方向均匀散布；总伤害按 `1/数量` 修正，避免纯倍增 |
| 投射物命中 | `projectile.pierce`、`projectile.splash`、`projectile.chain` |
| `applyAoE` | `area.radius` 扩大半径，`area.damage` 修正伤害 |
| `summon` | `summon.count` 上限内增加狼/召唤物；`summon.damage` 只作用于召唤物，不与玩家伤害重复乘算 |
| `updateRegen` | 属性已由 `deriveStats` 接入，无需额外改 |
| `updatePlayerInput` | `178 * (1 + stats.moveSpeed/100)` 已包含移动速度；祝福走 `moveSpeed` 属性 |
| `addExperience` | `progress.xp` 在调用前乘算，避免修改 `player.js` 的通用升级函数 |
| `dropLoot` | `loot.gold`、`loot.magicFind`、`loot.quantity`、`loot.rarity` |

### 8.4 周期与事件接入

- `update(run, dt)` 在 `canCombatAct` 分支内调用 `blessings.tick(run, dt)`：
  - 位置建议在 `updateBuffs` 之后、`updateRegen` 之前；
  - 只在可战斗状态推进，营地/面板/加载/竖屏/后台冻结；
  - 最小间隔 250ms，单帧触发次数有上限。
- 事件：
  - `killMonster` 末尾 `blessings.emit('kill', { monster, run })`；
  - `damagePlayer` 末尾 `blessings.emit('hurt', { amount, element, source })`；
  - `damageMonster` 暴击后 `blessings.emit('crit', { target, damage })`；
  - `castSkill` 成功后 `blessings.emit('cast', { skill, rank })`；
  - 进入新层 `blessings.emit('floorEnter', { depth, run })`。
- 触发顺序按获取顺序，带 `procLock` 防止递归；每个 proc 有独立冷却。

### 8.5 层间携带

`descend()` 当前调用 `startRun(profile, next, { continuous: true })`，会重建 run。为了保留祝福：

- 在 `startRun` 增加 `options.carry`：
  - `carry.blessings`：同一个 runtime 对象；
  - `carry.hpRatio` / `carry.manaRatio`：当前生命/法力比例；
  - `carry.blessingClockMs`（如果 runtime 内部计时不在 runtime 上）。
- `startRun` 判断 `continuous` 时：
  - 不创建新的祝福 runtime，复用原对象；
  - 新 run 的 `blessings` 指向同一对象；
  - 玩家 HP/MP 按比例恢复，而不是直接满血；
  - 触发 `floorEnter`；
  - 不重新抽初始祝福。
- 非 continuous 的新远征：创建新 runtime，应用 `initialBlessings`。

建议默认**层间不回满生命/法力**，否则生存类祝福和药水价值会被每层满血削弱。若希望最小改动，可把 `carryVitals` 作为配置项，默认 `true`；关闭时保持现有每层满血。

### 8.6 死亡与清空

`playerDeath(run)` 中：

1. 生成 `ui.death.blessings = snapshot(run.blessings)`（名称、等级、标签、共鸣、获得层数、稀有度）；
2. `run.blessings.releaseAll('death')`；
3. 清空 `run.player.buffs` 中与祝福相关的召唤物/护盾（祝福自己的清理钩子负责）；
4. 继续现有 10% 金币损失、`profile.deaths++`、保存；
5. `reviveToCamp` 再幂等调用一次 `releaseAll`，然后 `run = null`。

死亡页新增：

- “本局构筑”：祝福列表与共鸣；
- “新发现”：加入图鉴的祝福数量；
- “全部祝福随远征消散”说明。

### 8.7 离开路径清理

以下路径都必须调用 `releaseAll`，并清空 `world.run`（如果还存在）：

- `reviveToCamp`（死亡）；
- `toMenu`（死亡后主菜单或角色面板退出）；
- `resetSave`；
- `startNewGame` 覆盖旧角色；
- `enterCamp` 的旧调用（若还有 legacy 挂起 run）；
- `beforeunload` 不保存 run，只保证不把祝福写入 profile。

---

## 9. 祝福神殿与交互接入细节

### 9.1 世界对象

```js
{
  uid: `${run.runId}:blessing:d${depth}:${i}`,
  kind: 'blessing_shrine',
  role: 'blessing',
  x, y,
  radius: 24,
  state: 'idle',
  available: true,
  priority: 25,
  shrineKind: 'blessing' | 'echo' | 'trial' | 'cleanse' | 'greed',
  used: false
}
```

- 与主线/支线共用 `run.interactables`，但不参与 `quests.commitInteract` 的进度。
- `interactLabel` 增加“祝福神殿 / 回响祭坛 / 试炼神殿”等名称。
- `updateQuestCues` 可复用 `effect('spark')` 做低频闪烁，颜色建议金色/青色；不需要新模型。
- 渲染层可用现有 `pillar`/`portal` 特效加程序化石台；如果 3D 需要独立外观，使用现有几何体组合，不新增批量美术。

### 9.2 交互优先级

在 `interactCandidates` 的合并逻辑中，祝福神殿优先级 25：

```
主线 30
祝福神殿 25
支线 20
传送门 10
地面物 5
```

这样玩家站在神殿旁按 F 不会误拾取地面物或误开传送门。

### 9.3 交互后的状态

- 打开弹层：`world.ui.blessingDraft = { source:'shrine', shrineUid, depth, options, ... }`；
- 选择/跳过/关闭：
  - 选择成功：`used=true`、`state='done'`、`available=false`，发事件；
  - 关闭未选：保持 `available=true`，允许再来；
- 不能通过重复交互刷祝福；同一 `shrineUid` 的奖励只结算一次。

---

## 10. UI / UX 设计

### 10.1 地牢 HUD

- 右上角“营地 B”在地牢内隐藏或替换为“祝福 V”：
  - 建议替换为“祝福 V”，点击打开本局构筑面板；
  - 原“营地”按钮只保留在营地内（营地 HUD 本来不需要回营）。
- `renderHud` 根据 `w.area` 决定按钮显示；不要只靠 CSS，避免无障碍读屏仍读到入口。
- 新增祝福条：
  - 位置：目标卡下方或 `#de-buffs` 上方；
  - 每个祝福一个 chip：图标/首字 + 名称 + 罗马等级；
  - 最多显示 6 个，超出显示“+N”；
  - 共鸣用金色小标签显示，例如“烈焰 3/6”。
- 点击 chip 或按 V 打开“本局构筑”面板：
  - 按标签分组；
  - 显示效果、等级、来源层数、共鸣进度；
  - 底部显示“本局祝福将在死亡后清空”。

### 10.2 初始祝福弹层

全屏遮罩 + 中央卡片，复用 `de-panel` 的暗色/金色视觉：

```
┌─ 选择一份回响祝福 ───────────────────────────┐
│ 第 3 层 · 本次远征的构筑起点                  │
│ ┌────────┐ ┌────────┐ ┌────────┐             │
│ │ 锋刃   │ │ 猎心   │ │ 灰盾   │             │
│ │ 普通   │ │ 普通   │ │ 稀有   │             │
│ │ +15%伤害│ │ +5%暴击 │ │ 受伤护盾│             │
│ └────────┘ └────────┘ └────────┘             │
│ [免费重随 1/1] [广告重随 2/2] [跳过]          │
│ 选中后可追加： [看广告 +1] [20余烬 +1]        │
│                         [进入地牢]            │
└──────────────────────────────────────────────┘
```

要求：

- 3 张卡在 844×390 横屏下并排显示，卡片最小宽度 150px，整体可纵向滚动；
- 每个按钮最小 44×44 CSS 像素；
- 稀有度颜色：普通灰白、稀有蓝、史诗紫、传说金、诅咒暗红；
- 重随按钮显示剩余次数，广告不可用时显示原因（不在233乐园环境/未加载/不支持），不伪造成功；
- 选择后卡片高亮，追加按钮才启用；
- 付费按钮显示“20 余烬币”和当前余额；余额不足时禁用并提示“余烬币不足”；
- 加载/支付/广告期间显示忙碌状态，禁止重复点击。

### 10.3 祝福神殿弹层

与原选择弹层共用组件，增加：

- 标题“祝福神殿”；
- 卡面标记“新祝福”或“升级 II → III”；
- 关闭按钮（未选择时可用）；
- 已选后显示“神殿已沉寂”。

### 10.4 死亡页

在现有 `#de-death` 中增加一块：

```
本局构筑
锋刃 III · 猎心 II · 灰盾 I · 烈焰共鸣 3/6
新发现：2 个祝福已记入图鉴
所有祝福随远征消散。
```

保留现有“下一步建议 / 返回营地 / 主菜单”按钮；不新增原地复活。

### 10.5 营地远征页

修改 `campExpeditionHTML`：

- 去掉“当前第 X 层远征已挂起”和“返回本层”；
- 增加规则说明：
  - “进入后无法返回营地，直到倒下。”
  - “每次远征从所选层数重新开始，祝福在死亡后清空。”
  - “初始可选择 1 个祝福，或跳过。”
- 保留层数选择、进入按钮、章节/目标、待领取；
- 增加“祝福图鉴”入口（可打开 `codex` 的祝福分页或独立面板）；
- 若检测到上次远征中断（`profile.runGuard`），显示一行“上次远征已中断，祝福已消散”，不提供恢复。

### 10.6 图鉴

- 在现有回响录 `codex` 增加“回响祝福”分页，或在营地面板增加独立入口；
- 已发现：显示名称、稀有度、标签、效果、最高到达等级；
- 未发现：显示剪影/问号与一句模糊提示；
- 图鉴只记录，不提供永久数值；
- 首次发现给一次性金币（建议 30～60 金币），不给余烬币。

### 10.7 文案

- 新系统统一叫“回响祝福”；商店权益叫“余烬祝福（MF +50%）”。
- 避免“buff”“词条”等术语混用；玩家看到的是“祝福”“共鸣”“诅咒”“祝福神殿”。
- 死亡提示明确：“装备、仓库、金币（扣除 10%）与已解锁层数保留；本局祝福消散。”

---

## 11. 数据模型与存档

### 11.1 run 内数据

```js
run.blessings = {
  version: 1,
  seed,
  rng,                 // 独立随机流，避免扰动掉落/任务
  clockMs: 0,          // 跨层累积，只在可战斗状态推进
  instances: [
    {
      uid, id, name, rarity, tags,
      rank,              // 1..3
      source,            // initial / shrine / boss / curse
      acquiredDepth,
      atoms,             // 冻结后的原子参数
      timers: {},        // 每个 proc/interval 的 nextAt
      flags: {},         // 每层/每局一次
      entities: []       // 召唤物/光效等需要清理的对象
    }
  ],
  statMods: [],
  queries: {},
  flags: {},
  tags: {},
  resonances: [],
  stats: {
    acquired: 0,
    upgraded: 0,
    rerolls: 0,
    adRerolls: 0,
    extraAd: 0,
    extraEmber: 0,
    shrines: 0
  },
  revision: 0
}
```

### 11.2 UI 草稿数据

```js
world.ui.blessingDraft = {
  source: 'camp' | 'shrine',
  shrineUid: '',
  depth,
  options: [ { kind:'new'|'upgrade', id, targetId, rank, ... } ],
  selectedId: '',
  rerollsLeft: 1,
  adRerollsLeft: 2,
  extraAdUsed: false,
  extraEmberUsed: false,
  busy: false,
  error: '',
  pendingConfirm: false
}
```

草稿只存在内存，不进入存档；页面刷新后丢失，未开始的远征不消耗。

### 11.3 profile 数据

```js
profile.blessingCodex = {
  version: 1,
  seen: [ 'ember_heart', ... ],   // 已发现 ID
  bestRarity: 'epic',
  runs: 0,
  bestRun: { depth: 7, blessings: 9, resonances: ['fire'] } // 只用于展示
}

profile.runGuard = {
  active: false,
  depth: 0,
  startedAt: 0,
  seed: 0,
  blessings: 0
}
```

- `blessingCodex` 只读成长，不提供战力。
- `runGuard` 用于识别“上次远征中断”，不保存 run 内容，不能用于恢复。
- 不把祝福实例写入 `profile`，避免刷新/跨局继承。

### 11.4 存档迁移

- `profile.version` 从 4 升到 5（建议），或在 `sanitizeProfile` 中按可选字段兼容；两者都可，但建议显式升版，便于后续。
- `createProfile` 增加 `blessingCodex` / `runGuard`。
- `sanitizeProfile` 白名单重建增加：
  - `blessingCodex.seen` 去重、截断（例如最多 200）；
  - `bestRarity` 只接受合法稀有度；
  - `runGuard` 只接受布尔/数字/字符串，不恢复 run。
- 老存档：`seen=[]`、`runGuard.active=false`；不补发任何奖励，不影响已有角色。
- `saveSlots` 容器版本仍为 2；角色快照版本升为 5。

### 11.5 付费额外祝福的可靠性

- 优先使用平台 `exchangeProduct` / 服务端消耗规则，例如新增商品码 `blessing_extra_draw`：
  - 成本 20 余烬币；
  - 发放 0 权益或 1 个本地“额外祝福凭证”；
  - 服务端返回 `delivered` 后才允许发放祝福。
- 如果平台目录没有该商品：按钮显示“服务未配置”，不发起支付，不在客户端扣余额。
- 支付成功但页面在开始远征前崩溃：
  - 建议在 `profile.blessingCodex.pendingExtra` 记录待使用次数；
  - 下次开始远征时优先提示使用；
  - 该字段只作为“已付费补救”，不替代服务器余额/权益。
- 在正式实现前需确认该商品是否支持订单查询/补单；若不能，建议把购买时机放在“确认进入地牢”之后，避免付款后取消。

---

## 12. 广告接入

### 12.1 为什么不能直接复用现有广告入口

`watchAdAndClaimEmber()` 的成功路径会调用 `ClaimActivityAsync('ad_ember_XX')` 并发放 30 余烬币。如果把它直接当成“重随”，会出现：

- 看广告重随同时白拿 30 余烬币，经济上过强；
- 每日 10 次余烬额度被重随消耗，玩家无法区分；
- 重随失败/取消时可能已经触发领取，状态不清晰。

### 12.2 建议新增的广告能力

在 `src/game/adRewards.js` 增加“只播广告、不发余烬”的入口：

```js
// 设计示意
watchRewardAdOnly({ purpose: 'blessing_reroll' | 'blessing_extra', timeoutMs })
```

- 复用 `ensureRewardAdSdk()` 与 `rewardAd.showRewardVideoAd`；
- 成功条件仍为 `success === true && status === 4`；
- 不发 `ClaimActivityAsync`，不碰余烬余额；
- 使用独立的本地每日计数器（例如 `blessingAdDaily`，每日 10 次），按账号/日期隔离；
- 失败/取消/跳过/超时：返回明确原因，不扣重随次数，不增加祝福；
- `mock` 状态在测试环境显示“模拟广告”，正式包不显示。

### 12.3 UI 状态

- 广告不可用：按钮禁用，提示“当前环境不支持广告，请在233乐园App内打开”；
- 广告加载中：按钮显示“广告准备中”，不可重复点击；
- 广告成功：立即重随或追加，并显示“已获得一次重随”；
- 广告失败：保留当前候选，显示原因，不消耗次数；
- 每日次数用完：显示“今日广告重随次数已用完”，免费重随仍可用。

---

## 13. 数值与节奏

### 13.1 每局祝福数量

| 层数 | 初始 | 神殿（期望） | 额外 | 总祝福（期望） |
| --- | --- | --- | --- | --- |
| 1～2 | 1 | 1.0 | 0～2 | 2～4 |
| 3～5 | 1 | 2.0 | 0～2 | 3～5 |
| 6～9 | 1 | 3.0 | 0～2 | 4～6 |
| 10+ | 1 | 每 2 层 1 | 0～2 | 持续增长，受 8～12 槽限制 |

### 13.2 力量曲线

- 普通祝福 1 级约等于 1～2 件魔法装备的词缀；
- 稀有约等于 2～3 件魔法装备；
- 史诗约等于 1 件核心暗金；
- 传说改变一局打法，但带代价；
- 预期到第 10 层，祝福提供约 80%～120% 的有效战力；怪物现有深度成长仍需保留，首版不做额外难度倍率，留出配置项 `blessing.difficultyScale` 供实测调整。

### 13.3 重随与广告预算

- 每次选择最多 3 次重随（1 免费 + 2 广告）；
- 每局广告重随最多 6 次；
- 初始额外祝福：广告 1 次 + 余烬 1 次；
- 广告每日总次数与“看广告得余烬”分开记录，避免互相挤占；
- 余烬额外祝福建议 20 余烬币/次，首版只允许 1 次/远征。

### 13.4 掉落与祝福的叠加

- `loot.magicFind` 与现有 MF、余烬祝福、回响余烬链相加；
- `loot.gold` 与 `goldFind` 相加；
- `loot.quantity` 只影响装备/材料数量，不影响任务物品保底；
- 不在祝福里直接发余烬币、角色槽或付费权益。

---

## 14. 代码接入清单

> 以下为实施时的落点建议，本轮不修改任何代码。

| 模块 | 文件 / 函数 | 改动 |
| --- | --- | --- |
| 祝福数据 | 新增 `src/game/data/blessings.js` | 原子表、祝福表、稀有度、标签、神殿、重随/上限配置 |
| 祝福运行时 | 新增 `src/game/blessings.js` | 抽取、获取、升级、重随、快照、tick、release、query |
| 属性 | `src/game/player.js` `deriveStats` | 增加 `options.blessings`，与 buffs 一起汇总 |
| 存档 | `src/game/player.js` `createProfile` / `sanitizeProfile` | 增加 `blessingCodex` / `runGuard`；版本 5 迁移 |
| 开始远征 | `src/game/world.js` `enterDungeon` / `startRun` | 初始草稿门禁；`initialBlessings`；`carry` 运行时 |
| 属性刷新 | `src/game/world.js` `refreshStats` | 传入祝福 `statMods`，保持幂等 |
| 伤害 | `src/game/world.js` `damageMonster` / `damagePlayer` | 插入原子查询、proc、免死、处决 |
| 投射物 | `src/game/world.js` `basicAttack` / `castSkill` / `spawnProjectile` / `updateProjectiles` | 数量、穿透、溅射、连锁、速度 |
| 范围 | `src/game/world.js` `applyAoE` | `area.radius` / `area.damage` |
| 召唤 | `src/game/world.js` `summon` / `updateAllies` | 数量、伤害、持续时间 |
| 移动 | `src/game/world.js` `updatePlayerInput` | 已按 `stats.moveSpeed`，确认祝福属性生效 |
| 击杀 | `src/game/world.js` `killMonster` | 触发 kill proc；掉落前应用掉落原子 |
| 掉落 | `src/game/world.js` `dropLoot` | 金币/MF/数量/品质 |
| 经验 | `src/game/world.js` `killMonster` 调用 `addExperience` 前 | `progress.xp` 乘算 |
| 药水 | `src/game/world.js` `usePotion` | `vital.potionPower` |
| 回复 | `src/game/world.js` `updateRegen` | 属性已接入；确认上限 |
| 主循环 | `src/game/world.js` `update` | 在 `canCombatAct` 分支调用 `blessings.tick` |
| 下一层 | `src/game/world.js` `descend` / `startRun` | 携带 runtime 与 HP/MP 比例 |
| 死亡 | `src/game/world.js` `playerDeath` / `reviveToCamp` | 快照、release、清空 |
| 返回营地 | `src/game/world.js` `openPanel` / `resumeRun` | 地牢内阻止 camp 面板；resume 返回明确拒绝 |
| 交互 | `src/game/world.js` `interactCandidates` / `requestInteract` / `interactLabel` | 祝福神殿优先级、标签、处理分支 |
| 神殿生成 | `src/game/world.js` `spawnFloorQuest` 后 | `spawnBlessingShrines(run)` |
| 营地 UI | `src/game/ui.js` `campExpeditionHTML` | 规则说明、移除挂起/返回本层、祝福图鉴 |
| HUD | `src/game/ui.js` `skeleton` / `renderHud` | 地牢隐藏营地按钮、增加祝福条/入口 |
| 选择弹层 | `src/game/ui.js` 新增 `renderBlessingDraft` | 初始/神殿选择、重随、额外祝福、错误态 |
| 构筑面板 | `src/game/ui.js` 新增 `blessingPanelHTML` | 本局祝福、标签、共鸣、规则 |
| 死亡页 | `src/game/ui.js` `renderDeath` | 本局祝福回顾、图鉴新发现 |
| 事件分发 | `src/game/ui.js` `onClick` | 新 `data-action` |
| 样式 | `src/game/styles.js` | 卡片、稀有度、标签、祝福条、移动端安全区 |
| 键位 | `src/game/input.js` | 地牢 B 拦截；可新增 V 打开祝福面板 |
| 广告 | `src/game/adRewards.js` | 只播广告入口、独立每日计数 |
| 余烬 | `src/game/payments.js` / `src/game/world.js` | `blessing_extra_draw` 商品/消耗；目录缺失时禁用 |
| 配置 | `src/config/game.json` / `src/config/tuning.js` | 新增 `blessing` 配置组，带安全回退 |
| 自测 | `src/self-test/` | 祝福合同、领域回归、快照事件 |

### 14.1 建议的配置项

```js
blessing: {
  initialChoices: 3,
  freeRerolls: 1,
  adRerolls: 2,
  adRerollsPerRun: 6,
  extraAdPerRun: 1,
  extraEmberPerRun: 1,
  extraEmberCost: 20,
  maxBlessings: 8,
  maxBlessingsWithCurse: 12,
  maxRank: 3,
  maxCurses: 3,
  shrineChance: 0.60,
  shrineChanceHighDepth: 0.75,
  secondShrineChance: 0.15,
  shrineFirstFloorGuaranteed: true,
  carryVitalsBetweenFloors: true,
  adDailyLimit: 10
}
```

所有配置必须有安全回退；缺失/非法值不阻止游戏启动。

---

## 15. 祝福目录（首批建议）

> 以下为手工配方示例；程序化生成器可以从同一批原子组合出新祝福。数值为 1 级与每级成长，最终以实测调优为准。

### 15.1 普通（1 原子，预算 10）

| 名称 | 标签 | 原子与数值 | 说明 |
| --- | --- | --- | --- |
| 锋刃 | 锋锐 | `offense.damage +12%`，每级 +5% | 最直接的伤害 |
| 疾行 | 疾行 | `mobility.moveSpeed +8%`，每级 +3% | 走位与拉扯 |
| 铁骨 | 守护 | `defense.damageTaken +6%`，每级 +3% | 减伤 |
| 厚血 | 生命 | `vital.maxLife +12%`，每级 +5% | 生存 |
| 静流 | 法力 | `vital.manaRegen +1.2`，每级 +0.5 | 法力续航 |
| 续燃 | 生命 | `vital.lifeRegen +1.5`，每级 +0.7 | 生命续航 |
| 猎心 | 锋锐 | `offense.critChance +5%`，每级 +2% | 暴击 |
| 贯日 | 回响 | `projectile.pierce +1`，每级 +0；3 级 +1 | 穿透 |
| 拾荒 | 贪婪 | `loot.gold +20%`，每级 +8% | 金币 |
| 磁引 | 疾行 | `loot.pickupRange +25%`，每级 +10% | 拾取/交互半径 |
| 焚薪 | 烈焰 | `element.bonus(fire) +12%`，每级 +5% | 火焰增伤 |
| 霜息 | 霜寒 | `element.bonus(cold) +12%`，每级 +5% | 冰冷增伤 |
| 雷印 | 雷暴 | `element.bonus(light) +12%`，每级 +5% | 闪电增伤 |
| 蚀骨 | 鲜血 | `element.bonus(poison) +12%`，每级 +5% | 毒素增伤 |
| 守誓 | 守护 | `defense.allRes +8%`，每级 +4% | 全抗 |
| 速悟 | 回响 | `progress.xp +15%`，每级 +8% | 升级速度 |
| 药引 | 守护 | `vital.potionPower +12%`，每级 +6% | 药水效果 |

### 15.2 稀有（1～2 原子，预算 20）

| 名称 | 标签 | 原子与数值 | 说明 |
| --- | --- | --- | --- |
| 回响箭 | 回响 | `projectile.count +1`，`offense.damage -8%`；每级 +1 数量、+3% 伤害补偿 | 多目标 |
| 饮血 | 鲜血 | `offense.lifesteal +4%`，每级 +2% | 吸血 |
| 灰盾 | 守护 | `proc.onHurt`：受伤后获得 8% 最大生命护盾，12 秒冷却；每级 +4% | 生存 |
| 棘甲 | 守护 | `proc.onHurt`：反弹 12% 近战伤害；每级 +6% | 反伤 |
| 霜环 | 霜寒 | `proc.onKill`：15% 概率触发 96 半径霜环；每级 +5% | 清群 |
| 雷引 | 雷暴 | `proc.onHit`：8% 概率连锁 1 个目标；每级 +3% | 连锁 |
| 狼契 | 召唤 | `summon.damage +20%`，每级 +10%；3 级额外 +1 狼 | 召唤 |
| 震荡 | 回响 | `area.radius +15%`，每级 +8% | 范围 |
| 贪火 | 贪婪 | `loot.gold +25%`，`loot.magicFind +8%`；每级各 +10%/+5% | 财富 |
| 猎杀 | 锋锐 | `offense.critDamage +25%`，每级 +15% | 暴伤 |
| 坚壁 | 守护 | `defense.blockChance +6%`，`defense.damageTaken +3%`；每级 +3%/+2% | 格挡 |
| 血偿 | 鲜血 | `proc.onKill`：回复 2% 最大生命；每级 +1% | 击杀续航 |
| 风痕 | 疾行 | `offense.attackSpeed +8%`，每级 +5% | 攻速 |
| 咒文 | 法力 | `offense.cooldown +6%`，每级 +3% | 冷却 |
| 拾遗 | 贪婪 | `loot.quantity +8%`，每级 +5% | 掉率数量 |
| 破军 | 锋锐 | `offense.bossDamage +15%`，每级 +8% | 精英/Boss |

### 15.3 史诗（2～3 原子，预算 32）

| 名称 | 标签 | 原子与数值 | 说明 |
| --- | --- | --- | --- |
| 万箭 | 回响 | `projectile.count +2`，`offense.damage -15%`，`offense.attackSpeed +10%`；每级 +1 数量、+5% 攻速 | 弹幕 |
| 熔火之心 | 烈焰 | `element.convert 40% 物理→火焰`，`element.bonus(fire) +25%`，命中附带灼烧；每级 +10% 转化/+8% 火焰 | 元素转化 |
| 雷暴 | 雷暴 | `proc.onHit`：12% 概率连锁 3 个目标，`element.bonus(light) +20%`；每级 +4% 概率/+8% 闪电 | 连锁清群 |
| 血怒 | 鲜血 | 生命低于 35% 时 `offense.damage +25%`、`offense.attackSpeed +10%`；每级 +10%/+5% | 低血爆发 |
| 狼王 | 召唤 | `summon.count +1`，`summon.damage +30%`，`summon.duration +20%`；每级 +10% 伤害/+10% 持续 | 召唤核心 |
| 余烬壁 | 守护 | `proc.onTick`：每 10 秒获得 15% 最大生命护盾；每级 +5% | 周期护盾 |
| 贪契 | 贪婪/代价 | `loot.gold +50%`，`loot.magicFind +30%`，`risk.monsterDamage +12%`；每级 +15% 金币/+5% 风险 | 高风险财富 |
| 献焰 | 烈焰/代价 | `offense.damage +30%`，`vital.maxLife -12%`；每级 +10% 伤害/-2% 生命 | 玻璃大炮 |

### 15.4 传说（3 原子，预算 48）

| 名称 | 标签 | 原子与数值 | 说明 |
| --- | --- | --- | --- |
| 不灭余烬 | 守护/生命 | `vital.deathPrevent`：每局 1 次免死，1 HP、2 秒无敌、击退周围敌人；`vital.maxLife -15%` | 一次续命 |
| 回响潮汐 | 回响 | `proc.onCast`：20% 概率重复一次技能（40% 威力），`offense.cooldown +10%`（更长冷却为代价） | 技能回响 |
| 万兽之王 | 召唤 | `summon.count +2`，`summon.damage +40%`，`summon.duration +30%` | 召唤终局 |
| 命运织者 | 回响/贪婪 | `meta.reroll +1`（每次选择多 1 次免费重随），`meta.shrineChance +10%` | 构筑自由 |

### 15.5 诅咒（独立池，最多 3 个）

| 名称 | 标签 | 负面 | 正面 |
| --- | --- | --- | --- |
| 脆弱 | 代价/生命 | 最大生命 -15% | +1 祝福槽 |
| 迟滞 | 代价/疾行 | 移速 -8% | 伤害 +12% |
| 贫瘠 | 代价/贪婪 | 金币 -20% | MF +15% |
| 焦渴 | 代价/守护 | 药水效果 -30% | 每次选择 +1 重随 |
| 风暴 | 代价/雷暴 | 怪物移速 +10% | 掉落数量 +15% |
| 空茫 | 代价/法力 | 最大法力 -20% | 伤害 +12% |

### 15.6 程序化祝福命名示例

| 核心原子 | 修饰原子 | 生成名 | 稀有度 | 标签 |
| --- | --- | --- | --- | --- |
| 锋刃 | 猎心 | 锋刃·猎心 | 稀有 | 锋锐 |
| 焚薪 | 裂影 | 焚心·裂影 | 稀有 | 烈焰/回响 |
| 静流 | 回响 | 静流·回响 | 稀有 | 法力/回响 |
| 疾行 | 贯日 | 疾行·贯日 | 稀有 | 疾行/回响 |
| 厚血 | 铁壁 | 厚血·铁壁 | 稀有 | 生命/守护 |
| 狼契 | 兽怒 | 狼契·兽怒 | 稀有 | 召唤 |
| 焚薪 | 焚心 | 焚世之心 | 史诗 | 烈焰 |
| 雷引 | 雷暴 | 雷引·风暴 | 史诗 | 雷暴 |
| 饮血 | 血怒 | 血饮·狂怒 | 史诗 | 鲜血 |

生成名只用于程序化组合；手工配方仍可使用更有味道的专名。

---

## 16. 测试与验收

### 16.1 领域/静态测试

- 原子合并：同原子多来源加法、同祝福升级不重复、`refreshStats` 幂等。
- 上限：暴击、格挡、减伤、吸血、投射物、重随次数均不超过 §4.3。
- 抽卡：10,000 次抽样，稀有度分布符合权重，不出现互斥标签，不超过 3 原子。
- 稀有度/力量预算：任何生成配方不超过预算。
- 满级：重复获取正确转为升级/金币+重随，不产生空奖励。
- 清空：`releaseAll` 两次不重复扣属性、不残留召唤物/计时器。
- 存档：旧版 v4 档案迁移到 v5，`seen/runGuard` 默认值正确。
- 神殿：100 个种子 × 1～9 层，神殿可达、不与任务对象重叠、不在 Boss 房。
- 交互：神殿不推进任务事实、不绕过 `commitFloorClear`/`requestDescend`。
- 刷新：`runGuard` 标记中断，不恢复 run，不补发奖励。

### 16.2 浏览器交互

- 844×390 横屏：初始弹层 3 张卡完整可见，按钮 ≥44×44，不遮挡摇杆/技能球/血条。
- 选择/跳过/重随：计数正确，选择后追加按钮才可用。
- 广告失败/取消/超时：候选不变、次数不变、无祝福。
- 余烬不足/商品未配置：不发起扣费，显示原因。
- 初始祝福进入地牢后 HUD 显示；跨层保留；死亡后营地面板不显示。
- 神殿交互：F/点击均可打开，选择后不能再交互；未选择关闭后可再次打开。
- 地牢内 B 键/营地按钮不再回营；返回提示清晰。
- 死亡页显示本局祝福与共鸣；回营后新远征从 0 开始。
- 现有主线/支线/传送门/掉落/商店/熔炉回归不受影响。

### 16.3 自测事件

建议统一使用点号小写事件：

- `blessing.draft.opened`
- `blessing.draft.reroll`
- `blessing.acquired`
- `blessing.upgraded`
- `blessing.skipped`
- `blessing.extra`
- `blessing.shrine.opened`
- `blessing.shrine.resolved`
- `blessing.resonance`
- `blessing.cleared`
- `blessing.query.snapshot`

`world.snapshot()` 增加只读字段：

```
blessingCount, blessingIds, blessingRanks, blessingTags,
blessingResonances, blessingDraftOpen, blessingRerolls,
blessingShrines, runGuardActive
```

### 16.4 验收标准

1. 从营地选择任意已解锁层数，进入后不能回营；只有死亡能回营。
2. 每次进入都能选择 1 个祝福或跳过；初始选择有 1 免费 + 2 广告重随。
3. 祝福跨层保留；死亡回营后清空；再次进入从新祝福开始。
4. 每层有可交互的祝福神殿（概率符合配置），可获取/升级祝福。
5. 所有祝福效果都通过原子访问器生效；拆除祝福后数值与行为恢复。
6. 祝福不写入 profile、不发付费货币、不影响现有主线/支线/掉落规则。
7. 844×390 横屏下所有新增 UI 可用，无遮挡、无 44px 以下触控目标。
8. 现有 S07.3 未完成内容不被本改造覆盖或误实现。

---

## 17. 分阶段落地建议

### P1：最小可玩闭环

- 原子表 + 运行时骨架；
- 20 个普通/稀有祝福；
- 初始三选一/跳过；
- 免费 1 次重随；
- HUD 祝福条、构筑面板；
- 死亡快照与清空；
- 单程远征（移除地牢回营、移除 resume）；
- 第 1 层固定神殿 + 概率神殿；
- 存档 v5 迁移与 `runGuard`；
- 领域回归与 844×390 浏览器验收。

### P2：完整祝福循环

- 广告重随 2 次 + 每日独立计数；
- 余烬额外祝福（商品/消耗接入）；
- 回响祭坛升级；
- 史诗祝福、标签共鸣；
- 祝福图鉴；
- 层间携带 HP/MP 与祝福计时；
- 死亡页构筑回顾。

### P3：长线与趣味性

- 诅咒与净化祭坛；
- 试炼神殿、贪婪祭坛；
- 传说祝福；
- 程序化祝福命名器；
- Boss 回响奖励（可选）；
- 数值调优与难度配置。

### 明确不做

- 不实现 S07.3 章节奖励二选一、称号、终章结算、无尽；
- 不做每日任务、签到、排行榜；
- 不做自动寻路/自动战斗；
- 不新增付费货币或交易；
- 不重做地牢生成、AI、掉落总表；
- 不新增 Scene Document 或批量美术。

---

## 18. 风险与待确认项

### 18.1 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 组合爆炸导致数值失控 | 高 | 原子上限、力量预算、10k 次抽样测试 |
| 祝福过多导致 UI 拥挤 | 中 | 8～12 槽上限、chip 折叠、构筑面板分组 |
| 广告重随与余烬广告混淆 | 中 | 独立每日计数、独立入口、文案明确 |
| 余烬购买后取消/崩溃丢单 | 中 | 服务端商品可查/可补；`pendingExtra` 补救；必要时锁定购买后进入 |
| 刷新绕过死亡惩罚 | 低 | run 本就不持久化；`runGuard` 只记录中断，不提供恢复 |
| 与 S07.3 冲突 | 中 | 明确不做章节结算；祝福只挂 `run` 与神殿交互 |
| 层间满血削弱生存祝福 | 中 | 默认携带 HP/MP 比例；配置可关闭 |
| 性能 | 低 | 快照缓存、250ms tick、proc 上限、无逐帧分配 |

### 18.2 待确认的产品选择

以下为本稿默认方案，实施前可由用户确认：

1. **终章/最高层是否允许“远征完成”回营**：本稿默认“中途只能死亡回营；终章/最高层通关作为远征自然结束，可回营结算”，否则玩家会被困在最高层只能送死。
2. **层间是否保留 HP/MP**：本稿默认保留比例，不自动满血；可配置关闭以保持最小改动。
3. **额外祝福的余烬价格**：本稿默认 20 余烬币/次，1 次/远征。
4. **广告重随是否发放余烬币**：本稿默认不发放，使用独立每日计数；若希望复用 10 次余烬广告池，需要重新评估经济。
5. **诅咒是否进入 P1**：本稿默认 P3，首版先做纯正面祝福。
6. **祝福槽上限**：本稿默认 8，诅咒/传说最多扩到 12。
7. **是否允许“跳过初始祝福”**：本稿默认允许，不补偿。

---

## 19. 一句话总结

**把战斗规则拆成有名字的原子访问器，用数据配方随机组合成回响祝福；每次远征从营地三选一开始，祝福跨层保留、死亡清空，地牢内不再回营，祝福神殿负责中局成长。** 这样后续增加祝福只需要扩展原子与配方，不需要再改每个技能分支。
