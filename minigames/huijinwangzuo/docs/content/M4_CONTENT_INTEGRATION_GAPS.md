# M4 内容填充：接入缺口与后续验证

> 日期：2026-11-26（接入点「已补齐」以本文 § 清单为准；**项目开放项**见 [STATUS.md](../STATUS.md) §六）  
> 范围：英雄技能/天赋、敌人变体、遗物被动数据填充。本文只记录内容配置边界、后续接入与验收事项，不代表这些逻辑已实现。

## 本批数据范围

- 英雄固有技能按 Lv.1 / 3 / 5 / 10 解锁；Lv.10 技能按奥义设计，提供新的战斗节奏，而非单纯增加单次伤害。
- 其余三位英雄各新增 4 个技能与一棵 16 节点天赋树；灰烬骑士新增 Lv.10 奥义并补齐誓约分支的第 4 层二选一节点。
- 技能只使用现有 `single_enemy` / `self` / `ground_aoe` 目标类型与 `damage` / `heal` / `applyBuff` / `modifyStat` / `cleanse` 效果；天赋只使用现有 `modifiers` / `skillPatch` / 遗物被动类型。
- 本批未生成独立技能图标或角色美术素材；当前技能栏使用文本占位，后续如要接图标需另行生成资源并接入展示。

## 代码接入点（2026-11-26 已补齐机制，内容数据仍待补）

以下机制已落地；具体技能/遗物/敌人内容在使用时再登记数据即可：

1. **友军主动技能目标**：`Skill` 现支持 `single_ally`（选最重伤友军）与 `ally_aoe`（施法者为中心）；`Targeting.IsAlly` 用阵营关系或同 `ownerPlayer` 判定，玩家与随从可互相治疗/加护。
2. **位移、击退与控制**：`Effect` 提供 `displace` / `knockback` / `stun` / `root`；`Unit:HasState` 读取 `Buff.stateFlags`，移动、普攻、施法三处闸口已接。
3. **敌人主动技能**：`Enemy.Create` 读取 `def.skills` 装配，`Enemy.Update` 驱动冷却与自动施法；`passive` 不主动施法，`defensive` 仅在激怒后施法。
4. **随从主动施法**：`Follower.Update` 已接入 `Skill.Update` / `Buff.Update` 与自动施法；HOLD 指令下不施法。
5. **遗物 `onKill` 目标效果**：目标死亡时按语义重解析——带 `radius` 打尸体周围敌对，无 `radius` 的伤害取最近敌对，其余效果作用于自身。
6. **Lv.10 奥义可达性**：`MapMeta.startLevel` 可注入起始等级，`Unit:SetLevel` 重算属性，调试接口 `DebugSetPlayerLevel(level)` 可直接验证奥义；现有剧情图等级上限不变。
7. **游侠章节解锁**：解锁条件新增 `fallback`；`m04_castle` 尚未注册时退到星尘解锁，章节接入后自动恢复通关条件。
8. **天赋点数校验**：`CanLearn` 已改为直接比较未分配点数（`talentPoints`），不再重复扣减已花点数。

## 本轮已落地：敌人变体与遗物数据（2026-11-26）

- `Data/Enemies.lua` 新增 6 个以现有注册基型为 base 的变体；M01 / M02 / M03 各只替换等量敌人条目，不提高总敌人数。
- `Data/Relics.lua` 新增 7 件固定词条遗物，使用已有 `onAttackHit` / `onSkillCast` / `damageAmplify` / `onKillReset` 被动。没有新增遗物光环，也未使用 `onKill`。
- M02、M03 的首通奖励分别加入新 T1、T2 遗物；其余新遗物走现有 tier 碎片图鉴/合成路径。

## 后续接入限制

- `LevelRunner.CreateEnemyActor` 没有把敌人定义的 `gold`、`leashRange` 完整传给 `Enemy.Create`；因此新增变体不依赖不同赏金或长脱战范围作为体验差异。
- 随机混战使用 `Battle/ArenaGenerator.lua` 的本地模板池，并不自动读取 `Data/Enemies.lua`；本轮没有改生成器，所以新变体目前只用于 M01–M03 明确引用的条目。
- M03 的 `maxRelicTier = 2`，所以首通获得的 T2 矿脉护符可用于重打 M03；m01/m02 仍受 T1 门槛限制，后续关卡接入后再扩展携带范围。
- 玩家/随从当前使用同一 `player` 阵营关系值为中立，`targetFilter="ally"` 的遗物光环是否作用于随从未确认；本批新增遗物未配置友军光环。

## 本轮交付范围与剩余接入限制

- 敌人变体只在 M01–M03 明确引用；混战模板池仍独立于 `Data/Enemies.lua`，本轮没有改生成器。
- `LevelRunner.CreateEnemyActor` 尚未完整透传定义中的 `gold` / `leashRange`；变体未依赖这些字段产生差异。
- 本批遗物没有添加新 `aura`、友军光环或 `onKill` 被动；T1/T2 带取舍，属性数值按四英雄最低基础值校验 tier 红线，触发概率/玩法强度尚未实测。
- M03 首通矿脉护符为 T2，而 M02 当前允许的最高遗物等级为 T1；其首次可装备章节仍待内容推进。

## 本轮接入实现清单（2026-11-26）

| # | 接入点 | 实现 |
|---|---|---|
| 1 | 友军主动技能目标 | `Skill` 新增 `single_ally` / `ally_aoe`；`Targeting.IsAlly` / `MostInjuredAlly`；`AlliesInRadius` 以同 `ownerPlayer` 识别随从 |
| 2 | 位移、击退与控制 | `Effect` 新增 `displace` / `knockback` / `stun` / `root`；`Unit:HasState` 统一消费 `Buff.stateFlags`；移动/普攻/施法闸接入 |
| 3 | 敌人主动技能 | `Enemy.Create` 读 `def.skills` 装配；`Enemy.Update` 驱动 `Skill.Update` + 自动施法（passive 不施法，defensive 激怒后施法） |
| 4 | 随从主动施法 | `Follower.Update` 恢复 `Skill.Update` / `Buff.Update` 与自动施法；HOLD 指令下不施法 |
| 5 | 遗物 onKill 目标 | 目标已死亡时按语义重解析：`radius` 打尸体周围敌对、无 radius 的伤害取最近敌对、其余作用于自身 |
| 6 | Lv.10 奥义可达性 | `MapMeta.startLevel` 起始等级注入；`Unit:SetLevel`；调试接口 `DebugSetPlayerLevel(level)` |
| 7 | 游侠章节解锁 | 解锁条件支持 `fallback`；`m04_castle` 未注册时退到星尘解锁，章节接入后自动恢复通关条件 |
| 8 | 天赋点数校验 | `CanLearn` 不再重复扣减已花点数（`talentPoints` 本身即未分配点数） |

### 顺带修复的透传限制

- `LevelRunner.CreateEnemyActor` 现在完整透传 `gold` / `leashRange` / `skills`。
- `ArenaGenerator` 模板改为读取 `Data/Enemies` 注册表（`UNIT_POOL`），不再维护独立模板池；Boss 保持覆盖值不随变体漂移。
- 星尘解锁英雄现在会真实扣费（此前 `HeroUnlockState` 在余额足够时返回已解锁，导致免费解锁）。

### 本轮验证

- LSP：0 Error。
- 官方 build：成功。
- Runtime validate：`result: PASS`，`missing_resources: []`。
- 自定义断言：**14/14 通过**（友军目标、眩晕/定身、击退、敌人装配与自动施法、onKill 对尸体附近敌对生效）。

## 后续更新（2026-11-26 晚）

- m01–m10 已全部注册并串联；`Maps.lua` 不再只有前三章。
- m04 等级上限 10，且每章新增首通 `clearExp`，Lv.10 奥义可在 m04 自然到达；临时 Lv.10 试炼碑也已落地。
- 游侠的解锁节点 `m04_castle` 已存在，战役解锁路径可用。
- 新增 14 个章节敌人、6 个敌人技能、7 件遗物、4 件物品、3 个随从、5 个商店；均按严格红线与方案 A 校验。
- 简化项与后续系统（完美路线、三分支、多区域防守、全救判定）见 `docs/design/DESIGN_CONTRACTS.md` §2.6 与 [归档 §十六](../archive/milestones/2026-11-26-m4-systems-and-achievements.md)。

## 后续验收建议

- 验证四英雄 Lv.1 / 3 / 5 / 10 的技能装配、升级增量授予，以及每英雄在 16 个天赋节点内的分支前置和互斥选择。

- 人工试玩 Lv.10 奥义，观察它是否确实改变战斗节奏；再分别调整一个数值参数并复测，记录改动与结果。
- 对天赋树校验先补独立测试：root 免费、连续点亮多个节点、分支前置、四层二选一、洗点后重配。
- 在新增高等级关卡前，不把“早期剧情已验证奥义”作为结论。
