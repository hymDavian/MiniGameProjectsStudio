# 18 · 带队官统一（Phase 2A：真实待命英雄与共享模型）

> 状态：**设计定稿**（2026-12-22）。
> 关联：[17 号装备系统](17-equipment-progression.md)、[19 · 带队官统一 2B](19-officer-unification-2b.md)、[20–22 共享战斗设计](20-phase3a-battle-membership.md)。
> 用户决策：带队官统一；随机战不继承战役局外成长；保留英雄独立占点/搜遗迹；随机战英雄可攻击敌方建筑；特权按 B 方案显式化。

## 1. 问题与目标

### 1.1 当前两套实现
- **战役**：`world.roster.officer`，真实 standby 英雄，不在 `world.allies`；3 槽持久装备、英雄熟练/圣物/等级加成、光环、10 秒后撤复活；由 `campaignRoster.tickRoster` 独立更新。
- **随机战**：`world.officer`，固定通用对象 `officer:1`，在 `world.allies`；固定属性、1 件临时装备、无光环；自动技能从“本族带坚壁阵的英雄”里挑一个，可能是未拥有英雄；18 秒回城复活；由 ally 循环更新。
- 相同点：自动技能效果已统一到 `heroAutoSkills.js`（战术技能 4 种）、身份 `resolveHero` 可用于战役。
- 问题：随机战的“带队官”不是玩家待命英雄，技能甚至来自未拥有英雄；两套对象/别名/复活/目标集合分散。

### 1.2 本轮（2A）目标
1. **真实身份**：随机战带队官 = 玩家的真实待命英雄（与本族 `resolveHero` 同一来源）；不再生成通用 `officer:1`，不再从英雄池挑未拥有英雄。
2. **无待命英雄则无带队官**：随机战不凭空补一个通用军官；HUD 给出“无带队官”的空态说明；战役规则不变（第 2 关起才有待命位）。
3. **共享模型**：新增 `systems/officerUnit.js`：统一选择待命英雄、创建 officer 对象、统一别名 `world.officer` ↔ `world.roster.officer`、统一 officer 查询与“编制单位”判定 helper。
4. **技能来自真实英雄**：战役/随机都调用 `heroAutoSkills.tryOfficerAutoSkill`，随机用真实 standby 的 skill2（可施放坚壁阵/疾风连射/回春术/铁骑破阵）；随机补齐 `damageEnemy` hook。
5. **alias + helper 收口**：战役也设置 `world.officer` 别名；`officerOf(world)`、`isOfficer`、`isSquadCombatant` 用于目标/编制/UI 的包含判断，减少两套写法。
6. 战役行为不回归：真实 standby、装备/熟练/光环/复活/编制排除保持原样。

### 1.3 本轮明确不做（留给 2B/3）
- 不改变团战成员关系：随机战 officer 仍在 `world.allies`；战役 officer 仍不在 `world.allies`。
- 不合并战役/随机的单位、敌方、占点/遗迹、经济、生产主循环（Phase 3）。
- 不统一 officer 装备：战役 3 槽、随机 1 件临时装备；随机 officer 仍不继承战役持久装备/槽位强化/熟练/圣物等。
- 不新增随机 officer 的光环；不统一基础属性（战役 180HP/16 攻·1.3 秒，随机 240HP/26 攻·1.1 秒仍是模式基础值）；不统一复活读秒（10s / 18s）。
- 不改变 officer 被中立怪/敌方锁定的现有差异；不将随机 officer 从 `allies` 移出。

> 结论：2A 统一“带队官是谁、技能从哪来、对象/别名与基础 helper”；2B/3 再统一装备/光环/目标集合/主循环。不要把 2A 说成“两套带队官完全一致”。

## 2. 数据与接口

### 2.1 共享模块 `src/systems/officerUnit.js`
- `chooseStandbyHeroId({ activeHeroId, standby, ownedHeroIds })`：
  - 若 `standby` 在已拥有列表中且不等于 active，取 `standby`；
  - 否则取已拥有列表中第一个不等于 active 的英雄；
  - 否则返回 `''`。
  - 战役：仅 `w.levelId >= 2` 时调用；不拥有/未解锁的英雄不会入选。
  - 随机：不设关卡门槛；已拥有由 `heroIdsOf(factionId).filter(id => heroUnlocked(progress, id))` 得到。
- `createOfficer({ heroId, factionId, role, mode, team, x, y, base })`：返回两模式字段的超集：
  - 身份：`id`、`heroId`、`name`、`kind: 'officer'`、`role`、`mode`（随机会话用）、`faction`、`team`；
  - 位置/移动：`x/y/spawnX/spawnY/facing/moving/hurtTime/state/targetId/navigationRoute/stallTime`；
  - 战斗：`hp/maxHp/alive/down/retreat/radius/speed/attack/attackDamage/range/interval/attackInterval/cooldown`；
  - 技能状态：`skillCooldown/stanceRemaining/stanceRadius/stanceReduce/stanceAllyReduce/stanceEffectId`；
  - 英雄配置来自 `resolveHero(factionId, heroId)`（名/技能由英雄表读取；基础属性由 base 参数传入，模式差异显式留在调用方）。
- `assignOfficer(world, officer)`：设置 `world.officer` 与 `world.roster.officer` 为同一对象（或都 null）。
- `officerOf(world)`：返回两个别名中的有效对象。
- `isOfficer(unit)`、`isSquadCombatant(unit)`：`alive && !merc && kind !== 'worker' && !isOfficer`——用于编制/小兵统计；不用于“可被敌方技能命中”的目标集合（后者仍由战斗模块的 target/zone helper 负责）。

### 2.2 战役接入
- `campaignRoster.initializeRoster` / `swapHeroes` / `recruit` / `rejoin` 用 `createOfficer` + `assignOfficer`；`swapHeroes` 更新 `id/heroId`；`retire` 调 `assignOfficer(world, null)`。
- `officerTarget` 用 `officerOf(w)`；`campaign.js` / `heroCombat.js` 中 officer 查询改 helper（行为不变）。
- 战役 standby 规则仍：第 2 关起，优先 `p.standby`，否则已拥有中非出战第一人；第 1 关无带队官。
- 战役 **不**改用 `world.allies` 成员关系；3 槽/光环/10 秒后撤复活不变。

### 2.3 随机战接入
- `createBattleHeroes(world, progress)`：
  - 用共享 `chooseStandbyHeroId` 从已拥有英雄中选真实 standby；无则 `officer = null`；
  - `world.roster = { ...(world.roster||{}), officer }`；`assignOfficer(world, officer)`；无 officer 时不推入 `world.allies`；
  - 有 officer 时 `world.allies.push(officer)`，保留现有随机战 ally 更新/AI/目标机制；
  - `world.officerMode = 'follow'`；`heroSummary.officer` 增加 `heroId/name`；无 officer 返回 null。
  - 无 officer 时 `world.feedback` 给出“本局无带队官：没有可用的待命英雄（需在战役中解锁第二名英雄并设为待命）”提示；HUD 显示空态。
- `randomBattle.js` 世界创建时把 `progress` 传给 `createBattleHeroes`；随机 `hooks` 增加 `damageEnemy(enemy, amount, kind, source)`（复用 `hitEnemyUnit`，让疾风连射/铁骑破阵可造成伤害）。
- `randomBattleHeroes.officerAutoSkill`：用 `resolveHero(factionId, officer.heroId || officer.id)` 作为真实英雄，不再从 `heroesOf()` 找 `guarding-stance`；仍保留 `skillCooldown` 递减与 `tryOfficerAutoSkill`。
- 随机 officer 的基础属性/复活秒数仍取自 `RANDOM_BATTLE.gear.officer`，避免改变随机战整体数值；真实 standby 只改变身份/技能来源。
- 无 officer 时 `equipGear(..., 'officer')` 拒绝；`setOfficerMode` 已拒绝；UI 隐藏/空态“带队官”。

### 2.4 UI 接入
- 随机 HUD 带队官行显示真实英雄名（如 `带队官：游侠·艾琳`），不再只写“带队官”；无 officer 时显示空态（或隐藏行 + 装备栏说明“本局无带队官”）。
- “装给带队官”按钮仅在存在 officer 时出现；装备行/队伍行不显示无意义的“带队官 未装备”。
- 渲染层继续用 `world.roster.officer.id` 画真实英雄造型；名称/技能随之变化。
- 战役 HUD/队伍页保持现有“待命英雄 + 机动官/守备官”显示。
- 装备页/HUD 等级经验等 17 号功能不受影响。

## 3. 验收
- 随机战（两名已拥有英雄，Standby 为 ranger）：`world.officer` 与 `world.roster.officer` 同一对象，`heroId==='ranger'`、`id==='ranger'`、name 为游侠；不再是 `officer:1`；自动技能按 ranger 的 `skill2`（rapid-volley）施放并造成伤害（或按实际英雄）。
- 随机战仅一名已拥有英雄/无待命：无 officer，无 `officer:1`，不崩溃；`heroSummary.officer === null`；HUD 空态；`equipGear` 拒绝装给带队官。
- 随机战不出现未拥有英雄的技能：`p.standby` 指向未拥有英雄时不会被选中。
- 战役：真实 standby 身份/技能/光环/装备/复活/编制行为不变；`world.officer` 与 `world.roster.officer` 同一对象；`officerOf` 可取；officer 仍不在 allies。
- `isSquadCombatant` 在随机编制/UI 小兵计数与 `squadOf` 中排除 officer/worker/merc，行为与旧过滤一致。
- 随机战不继承成长（原 17 号/英雄规则断言）仍通过；装备/背包/合成不受影响。
- 无 console error/exception；移动端随机 HUD 正常。

## 4. 风险与后续
- 一名英雄的新玩家随机战无带队官 → 难度上升；这是“不凭空生成/不用未拥有英雄”的直接后果。若产品要保留强度，可在随机战配置中加明确的“无待命时的 AI 佣兵”选项，而不是恢复通用军官。本轮不做。
- 随机 officer 实际技能由真实英雄决定：坚壁阵/疾风连射/回春术/铁骑破阵表现不同，可能改变随机战节奏；属预期，后续按数值/体感调。
- 2A 后仍存在“随机 officer 在 allies、战役不在”的成员差异；目标/治疗/占点 helper 与主循环合并见 `19`–`22`。

## 5. 后续（提醒用）
- Phase 2B：officer 装备/光环/复活/目标集合统一；`isCombatant`/presence helper 全量替换随机/战役循环；随机 officer 是否移出 allies 的 A/B 决策。
- Phase 3：随机战单位/敌方/占点/经济/生产循环并回战役主循环。
- 装备系统数值/掉落节奏/大厅出售等产品确认项（17 号 §5）。
