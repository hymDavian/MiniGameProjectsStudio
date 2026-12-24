# 19 · 带队官统一 Phase 2B（装备 / 基础属性 / 复活 / 光环 / 目标-治疗）

> 状态：**设计定稿**（2026-12-22）。
> 前置：[18 · 带队官统一 Phase 2A](18-officer-unification.md)、[20–22 共享战斗设计](20-phase3a-battle-membership.md)。
> 2A 已完成：真实待命英雄身份、共享 `officerUnit`、别名、真实 skill2、无待命空态。本文处理 2A 剩下的 2B 数据/规则层。

## 1. 目标（2B）
1. **装备结构统一**：随机战英雄与带队官都从“1 件临时装备”改为 **3 槽临时装备**（武器/护甲/饰品），结构与战役 3 槽一致；仍然不继承战役持久装备/槽位强化/熟练/圣物，随机战装备每局重置。
2. **基础属性统一**：两模式带队官使用同一个共享基础值（HP 180 / 攻击 16 / 攻速 1.3s / 移速 110 / 射程 110 / 半径 13）；模式差异只保留成长/装备适配。
3. **复活读秒统一**：两模式带队官倒下后均 10 秒归队（共享常量）；战役后撤逻辑、随机回城逻辑保留。
4. **光环统一**：把“英雄光环 + 带队官光环”的效果应用抽成共享 helper；随机战也应用光环（此前随机战没有英雄/带队官光环）。来源规则与战役对齐：
   - 英雄光环：范围内己方非工人、非带队官单位；英雄倒地不生效。
   - 带队官光环：只在同岗位（`role`）友军范围内生效；随机战带队官按岗位映射：跟随=`mobile`、守城=`guard`；倒下不生效。
   - 同一目标只吃一个最强来源（英雄优先于带队官，与战役 `auraFor` 一致）。
   - 随机战不读战役成长（无指挥技能/遗物/渐入），使用基础半径 280、强度 1；战役继续用自己的渐入/指挥/遗物规则。
5. **目标与治疗规则对齐**：
   - 医疗兵/泉水治疗带队官：战役补齐（随机原本已因 officer 在 allies 而覆盖）；随机保持；同一对象不重复治疗。
   - 中立市场/雇佣兵营地占领计数排除带队官（两模式统一；随机 officer 原在 allies 会被误计）。
   - 敌方技能/地面区/回春术/阵亡处理继续走共享入口；`isSquadCombatant`/`isOfficer` 继续统一小兵编制。
   - 随机 officer 仍在 `world.allies`、战役不在；普通敌方索敌/单位 AI 循环成员差异保留到 Phase 3，不在 2B 强行搬动。
6. **装备/光环 UI**：
   - 随机 HUD 英雄/带队官装备从“单件”改为显示各自 3 槽与“装给英雄/装给带队官”；装备按钮按槽位自动替换；无带队官时仍不显示带队官装备。
   - 不新增随机战装备出售/丢弃语义（沿用现有“丢掉”）；不改变物品掉落池/频率。

## 2. 非目标 / 留给 Phase 3
- 不把随机 officer 移出 `world.allies`，也不把战役 officer 放进 `world.allies`；不合并单位/敌方/占点/经济/生产主循环。
- 不统一随机战英雄与战役英雄的**持久装备**（随机仍是本局临时装备；只是槽位结构统一）。
- 不统一随机/战役的成长（技能点、熟练、研究、圣物、遗物、槽位强化、持久图纸/合成等）；随机战仍不继承。
- 不新增随机战光环 UI；不改变随机战波次/营寨/经济数值。
- 不统一普通敌方索敌中 officer 的“在 allies”细节（Phase 3 的 A/B 成员决策一起做）。

## 3. 数据/接口

### 3.1 `src/systems/officerUnit.js`
- 新增/导出：
  - `OFFICER_BASE = { hp:180, attack:16, range:110, interval:1.3, speed:110, radius:13 }`
  - `OFFICER_REVIVE_SECONDS = 10`
  - `createOfficer` 的随机/战役调用方用 `OFFICER_BASE` 作为 base。
- `OFFICER_BASE` 是基础值；战役仍在其上乘 roster bonus/装备/熟练/圣物；随机只乘随机临时装备，不吃局外成长。

### 3.2 随机装备（`randomBattleHeroes.js` / `RANDOM_BATTLE.gear`）
- `world.gear`：
  ```js
  {
    items: [...], serial, kills,
    hero:    { weapon:'', armor:'', trinket:'' },
    officer: { weapon:'', armor:'', trinket:'' },
    heroAttack:1, heroHealth:1, officerAttack:1, officerHealth:1,
  }
  ```
- `equipGear(world, itemId, target)`：target ∈ hero/officer；按 `def.slot` 放入对应槽；同一物品从其他槽/其他目标移除；目标同一槽已有旧装备时换下（旧装备仍留背包）；点击已装备在目标上的同一物品为卸下。
- `scrapGear`：从所有槽移除并删除物品。
- `refreshGear(world, target)`：汇总该目标三槽的 `gearEffect` 倍率，重新计算英雄/带队官攻击/生命；带队官 `attackDamage` 同步；卸下时按倍率回落。
- `heroSummary.gear`：`items[].equippedBy` 可取 `'hero' | 'officer' | ''`；`hero`/`officer` 槽位名字对象（武器/护甲/饰品），并给出 `heroCount`/`officerCount`/`count`/`max`；无 officer 时 `officer` 为空槽，UI 以 `officer===null` 判断隐藏。
- 随机装备每局新建、不保存；不继承战役装备/槽位强化。

### 3.3 光环（`src/systems/heroAura.js` + 两模式）
- 新模块：
  - `AURA_RADIUS = 280`（随机战用；战役仍按指挥/遗物扩展）。
  - `resetAuraFields(unit)`：`auraMove/auraTaken/auraInterval/auraCrit` 归位。
  - `applyAuraToUnit(unit, aura, strength, dt)`：把 `hero.aura` 的 `taken/takenByKind/move/critByKind/interval/regen` 应用到单位；`regen` 受 `healReduce`；与战役原逐行逻辑等价。
- 战役：`campaignRoster.tickRoster` 用 `resetAuraFields/applyAuraToUnit`（保留 `auraFor` 的渐入/指挥/遗物/岗位过滤、stance/誓约/医疗圣物）。
- 随机：`randomBattle.applyRandomAuras(world, dt)`（建议导出便于测试）：
  - 每 tick 重置己方非工人/非带队官单位的 aura 字段；对 `team==='player'` 的友军按“英雄/带队官，范围内，最强来源（英雄优先）”应用；英雄/带队官自身不吃光环。
  - 带队官岗位映射：`mode==='hold' → 'guard'`，否则 `'mobile'`；战役职位保持。
  - 随机战斗读取 aura：
    - 受击：`unit.auraTaken`；
    - 移动：`unit.auraMove`；
    - 攻击间隔：`unit.auraInterval`；
    - 攻击暴击：`unit.auraCrit`（1.5 倍概率，随机战原有暴击无？按战役语义接入）；
    - 治疗/回复：`applyAuraToUnit` 的 regen。
  - 随机不读战役指挥/遗物/渐入；光环强度 1、半径 280。英雄自身和带队官自身不吃光环（与战役一致）。
- UI 不新增光环展示；随机 HUD 装备槽/队伍信息更新（见 3.4）。

### 3.4 治疗/占点排重
- 战役 `stepAllyHeal`（医疗兵）加入带队官候选；随机医疗兵已覆盖 officer（alive 才可被治）。
- 共享 `updateNeutralFacilities` 的泉水治疗：遍历 allies 后用 `seen` 去重，再补 `officerOf(world)`（战役/随机各一次）。
- 共享 `updateNeutralCapture` 的己方在场计数排除 `isOfficer(unit)`（随机 officer 不再被误计为占领人口；战役原本不在 allies）。
- 不改变工人/佣兵/英雄的既有包含规则；随机 `stepPoints/stepRuins` 仍排除 officer。

## 4. 风险 / 平衡
- 随机战基础值改为 180/16/1.3/110/13：带队官更脆/攻速更慢，但得到 3 件临时装备和光环；随机战节奏可能变化，后续按体验调随机战临时装备/光环强度（不改共享基础值）。
- 随机英雄/带队官可装备 3 件后强度上升；掉落仍是 6 杀/指挥官，背包上限 12，测试需覆盖槽位替换和卸下回落。
- 随机英雄光环是新增机制（之前完全没有）；会影响随机战难度；属于 2B 统一目标，先按配置值落地，再由体验调数值。
- `world.randomInfo.factions[].units` 目前在随机战中会把真实阵营 officer 计入 player 阵营单位数（仅诊断/汇总，未用于玩法）；2B 不改；后续清理或改用 `team`。
- 成员差异（随机 in allies、战役 not）仍在；不在 2B 做 A/B 搬动。

## 5. 验收
- 随机战英雄/带队官各 3 槽：装武器/护甲/饰品，同槽替换、跨目标/跨槽移动、点击已装备卸下、丢掉清空；属性按三件合计；无 officer 不生成 officer 槽按钮。
- 随机战初始 3 槽为空；每局不继承；装备/丢弃后下一局恢复空；不读战役持久装备/槽位强化。
- 两模式带队官基础值 180/16/1.3/110/13、复活 10 秒；战役属性含成长加成不回归。
- 随机战光环：英雄/带队官光环来源、范围、岗位映射、英雄优先、自身不吃、工人/AI 盟友不吃；移动/受伤/攻速/暴击/regen 实际生效；战役原有光环/渐入/遗物/职位过滤不回归。
- 随机战医疗兵/泉水可治 officer 且只一次；战役医疗兵/泉水也治 officer 且只一次；中立市场/雇佣兵营地占领不计 officer（两模式）。
- 与 17 号装备、2A officer、自动技能、属性、随机不继承成长、HUD 短文本保持兼容；UI 三槽操作符合本设计。
