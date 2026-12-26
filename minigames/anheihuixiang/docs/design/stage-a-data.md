# 《暗黑回响》阶段 A：现行数据与引用清单

2026-12-24 · [任务书 A1 源码抽查、A4](./v2-task-01-stable-baseline.md) · [现行基线](./v2-current-baseline.md) · [V2 设计稿 §13](./v2-complete-game-design.md)

在子游戏目录执行 `node scripts/stage-a-data.mjs`（只读，等同 `--check`）。检查失败或自动段与源码不符时退出码为 1；先核查旧键、兼容性和下列人工说明，再用 `node scripts/stage-a-data.mjs --write` 刷新自动段。引用检查有错误时不覆盖清单。使用本地配置和内存对象，无需联网、启动游戏或构建。未修改业务、存档结构或玩家数据；回滚仅需移除本清单和脚本。

## A1 源码抽查

以下相对路径以 `src/game/` 为起点。数量与标识见自动段；此处核对的是仓库源码，不是历史压缩包、真机或完整流程验收。

- `data/classes.js` 的 `CLASSES` 与基线一致：`sorceress` 法师、`paladin` 圣骑士、`berserker` 狂战士、`druid` 德鲁伊。每职业 4 槽，每槽 `original` 加一条分支；“4 个主动技能”指原路线，狂战士可把其中两槽换成被动。普攻 `basic` 和职业被动 `passive` 没有独立技能键，不计入 16 个技能。
- `player.js` 的 `createProfile` / `sanitizeProfile` 均产出版本 7；`worldSaveCore.js` 本地和云端槽负载版本均为 3。`src/config/game.json` 经 `tuning.js` 读取，层数上限 99。
- `data/items.js` 的 33 件暗金、6 套装备共 24 部件。现有套装断点统一为 2/4：四套 3 件雏形各补到 4 件，坚誓壁垒维持 4 件，狂战「血掠者」为 4 件雏形；6 件完整奖励预留未发。主题不是硬性职业限制；例如狼主契约的杖允许法师和德鲁伊使用。
- `data/blessings.js` 注册普通、稀有、史诗、传说、诅咒五档，配方数依次为 17、16、9、3、**0**。诅咒宝箱不是诅咒祝福。目录中零引用的原子是预留项，不是缺失引用。
- `data/monsters.js` 与 `data/quests.js`、`world.js` 联查：1～9 层先查章节固定首领，不能直接用 `pickBoss` 推主线。10～99 层轮换全部 7 位；`ethelin`、`sevil` 仅进无尽。`data/bossLoot.js` 只绑定 5 位主线首领的专属暗金，另外两位未配专属，不代表没有普通掉落。

## A4 检查范围与缺口

本次未发现阻断性缺失引用。核对图标注册、预载与非空源文件；逐件查底材、生成与清洗装备；套装部件键还要全局唯一，因 `countOwnedSetPiece` 只比较部件键。按可用底材与孔数实际镶嵌符文、核对配方顺序及保存结果。祝福逐条获取、序列化、恢复并检查原子汇总去向，另查共鸣各档的原子键。以上不证明图片可解码或每个效果都正确结算。

首领逐条用 `WorldSystem.createBoss`、`updateBoss` 触发，保留真实召怪、冲锋、预警与水牢更新，截取投射物、伤害、减速等输出。`fan` 发射弹幕；`summon` 生成指定模板；`charge` 位移命中；`water_prison` 生成持续伤害减速区。`slam`、`nova`、`root` 走 `triggerBossAbility` 的通用预警路径，最后一种另验定身。未知键即使进入兜底也报错。`updateBossPhase` 的涨潮、逆誓不在 `abilities[]`，不虚构技能键，也未在此逐阶段试玩。

**需跟进，未改业务：**

- 结算问题：`blessings.js` 的 `recomputeBlessings` 把“药引”送入属性修正，`world.js` 的 `usePotion` 却从查询表取值。下方给出对照试验结果。建议单独确认修复，避免同时读取两处造成重复加成。
- 表现与配置：自然精灵 `nature` 不在 `data/core.js` 的伤害元素表；当前不是直接伤害技能。首领 `charge` 配置了 `distance`、`telegraph`，实际直接赋予速度 500、持续 0.5 秒的冲锋，不按这两项做预警或定距。
- 兼容风险：祝福实例主键是 `id`，但 `collectBlessingProcs` / `tickBlessings` 的冷却子键是 `t${atomIndex}`，`serializeBlessingRuntime` 会保存它。不是祝福主键，仍依赖原子顺序；旧检查点有效期内不可无迁移重排。未证明任意历史坏档均无悬空引用：`sanitizeItem` 会筛底材，但不完整验证套装键对和所有已镶嵌键。

### 存档与掉落键

- `player.js` / `skillBranches.js`：`classId`、`skills[skillId]`、`skillBranches[skillId] = branchId`；缺省 `original` 可省略。`skills[0].id` 选初始技能，`castSkill(index)` 选操作槽，均不是把序号写成技能主键。
- `itemFactory.js`：实例 `id` 与模板 `baseKey` 分开；`rollDropItem` 按池抽样后写 `uniqueKey` 或 `setKey` + `setPieceKey`；图鉴按暗金键或 `套装:部件` 记录。符文用 `runeKey`，宝石用 `gemKey` + `tier`；等级是材料规格，符文次序影响升级和价值，不能替代模板键。`sockets[].key` 存材料键，`runeword.key` 存配方键。
- `world.js` / `data/bossLoot.js`：怪物与首领实例 `id` 只标识当局对象，模板 `key` 参与召唤和专属掉落，`bossExclusiveKeys` 保存首领键。轮换取模只负责选模板。`blessings.js` 用 `instances[].id` 回查定义，`uid` 区分实例。
- 脚本抽查固定种子掉落和上述数据往返，不是任意新代码的静态证明。人工复核新增存档字段时仍须排除数组下标主键；本次未新增业务写入。

### V2 建议字段与现行字段

| 领域 | V2 建议字段 | 现行来源与后续 |
| --- | --- | --- |
| 技能 | `skillId`、`classId` | `skills[].id`、所属职业 `id`；分支键在 `branches[].id`，按技能区分 `original` |
| 技能 | `tags[]` | 现用 `type`、`element` 和分支判断；阶段 B 再补标签，清单不把类型虚构成标签 |
| 技能 | `resourceCost`、`cooldownMs` | `mana`、`branches[].cooldown` 优先于 `cooldown`（毫秒）；通道和开关由 `world.js` / `TUNING.passive` 特判 |
| 技能 | `targeting`、`baseValues`、`scaling` | `type`、`range`、`radius`、`distance` 与 `resolveSkillCast`；`base`、`perRank`、`levelScale`、`weaponScale` 等散列字段 |
| 技能 | `statusEffects`、`vfxId`、`sfxId` | `buff`、`slow`、`root`、`stun` 等及战斗逻辑；特效由 `world.js` 分派，音效查 `audioCatalog.js` 的 `SKILL_AUDIO[skillId]`，没有统一三字段 |
| 装备 | `instanceId`、`baseId`、`rarity`、`itemLevel` | `id`、`baseKey`、`rarity`、`ilvl` |
| 装备 | `affixes[]`、`sockets[]`、`runes[]`、`ethereal` | `affixes` 与 `mods` 分存；`sockets` 中混合空孔、符文、宝石，无独立 `runes[]`；已有 `ethereal` |
| 装备 | `uniqueEffectId`、`createdAt`、`locked` | `uniqueKey` 指模板，不等于机制效果；阶段 B 再补 `uniqueEffectId`。未见通用装备时间戳、锁定字段，角色创建时间和教学保护不等价 |
| 房间 | `nodeId`、`roomType`、`themeId`、`difficultyTier`、`seed` | `dungeon.js` 的起点、首领房、刷怪房、密室按用途区分；`map.theme.key`、`depth`、`run.seed` 为现有近似数据，没有统一节点模型 |
| 房间 | `encounterPoolId`、`rewardPoolId`、`eventId`、`nextNodeIds[]` | 现按层数、怪物权重和掉落逻辑处理，有 `run.event.id`；无统一节点池键、后继节点表，属后续路线设计 |
| 存档 | `saveVersion` | `profile.version` 与槽负载 `version` 分层，未重命名；备份/迁移另属 A2 |

**读表口径：** `—` 表示无字段或不适用。技能冷却列是面板加速和祝福前的配置值，不是实战间隔。通道结束冷却另列；开关不压常规冷却，关闭免费，百分比按生命/法力上限，命中消耗按每次命中至少一人的普攻结算。两个被动分支无瞬发动作，但 `castSkill` 的被动返回在扣蓝、设冷却之后，不将配置填为零。分支共用原技能图标。底材孔数为容量，暗金/套装另列实际初始孔；符文之语须普通或精良，实际开孔数恰好等于配方长度。

<!-- stage-a-data:generated -->

## 自动核对结果

档案版本 7，本地/云端槽负载 3/3，层数上限 99。职业 4，技能 16 / 分支 36 / 图标 16，底材 48，暗金 33，套装 6 / 部件 24，符文之语 13，符文 33，宝石 6×5，怪物 18，首领 7 / 能力 23 条 7 种，祝福 45 / 原子 42 种被引用、目录 56 种。

- 非物理伤害动态查询 element.magic，无对应原子，按 0 加成处理。
- 非物理伤害动态查询 element.holy，无对应原子，按 0 加成处理。
- 非物理伤害动态查询 element.nature，无对应原子，按 0 加成处理。
- 药引 potion_guide：满血上限 1000、初始生命 1，未选/选 1 级分别回复 350/392；属性汇总 potionPower=12，单路加算生效。

### 技能分支（36）

| 职业 | skillId | 分支 | 名称 | 类型 | 起手蓝 | 配置冷却 ms | 元素 | 标签 | 解锁 | 特殊规则 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sorceress | fireball | original | 炎爆术 | projectile | 12 | 900 | fire | — | 1 | — |
| sorceress | fireball | inferno | 地狱火 | channel_cone | 12 | 900 | fire | — | 1 | 每秒 9% 蓝，结束冷却 300 |
| sorceress | fireball | flame_core | 炽炎核心 | projectile | 12 | 900 | fire | — | 1 | — |
| sorceress | frost_nova | original | 霜环 | nova | 20 | 3200 | cold | — | 3 | — |
| sorceress | frost_nova | blizzard | 暴风雪 | ground | 20 | 3200 | cold | — | 3 | — |
| sorceress | chain_lightning | original | 雷链 | beam | 18 | 2300 | light | — | 6 | — |
| sorceress | chain_lightning | orb_flash | 球状闪现 | channel_blink | 18 | 2300 | light | — | 6 | 每秒 12% 蓝，结束冷却 800 |
| sorceress | teleport | original | 闪现 | blink | 15 | 5200 | physical | — | 10 | — |
| sorceress | teleport | arcane_shockwave | 奥能冲击 | nova | 15 | 5200 | magic | — | 10 | — |
| paladin | holy_bolt | original | 曜光矢 | projectile | 8 | 760 | holy | — | 1 | — |
| paladin | holy_bolt | holy_ward | 圣光护卫 | summon | 8 | 760 | holy | — | 1 | — |
| paladin | holy_bolt | holy_judge | 圣光裁断 | projectile | 8 | 760 | holy | — | 1 | — |
| paladin | aura | original | 灵光切换 | aura | 0 | 350 | physical | — | 1 | — |
| paladin | aura | elemental_aura | 元素光环 | aura | 0 | 350 | fire | — | 1 | — |
| paladin | charge | original | 破阵冲 | charge | 14 | 4200 | physical | — | 6 | — |
| paladin | charge | smite_charge | 惩戒冲锋 | charge | 14 | 4200 | holy | — | 6 | — |
| paladin | holy_shield | original | 圣辉壁垒 | buff | 20 | 12000 | physical | — | 10 | — |
| paladin | holy_shield | blessed_blade | 祝福之剑 | buff | 20 | 12000 | holy | — | 10 | 开关，命中 5% 蓝 |
| berserker | frenzy | original | 血怒 | buff | 10 | 9000 | physical | — | 1 | — |
| berserker | frenzy | double_edge | 双刃剑 | buff | 10 | 9000 | physical | — | 1 | 开关，命中 4% 血 |
| berserker | whirlwind | original | 回旋斩 | whirlwind | 18 | 6000 | physical | — | 3 | — |
| berserker | whirlwind | battle_axe_split | 狂战斧 | passive | 18 | 6000 | physical | — | 3 | 被动，见说明 |
| berserker | battle_cry | original | 威慑怒吼 | shout | 15 | 8000 | physical | — | 6 | — |
| berserker | battle_cry | damage_convert | 伤害转化 | shout | 15 | 8000 | physical | — | 6 | 开关，命中 4% 蓝 |
| berserker | bloodlust | original | 饮血 | buff | 10 | 14000 | physical | — | 10 | — |
| berserker | bloodlust | weapon_mastery | 武器掌握 | passive | 10 | 14000 | physical | — | 10 | 被动，见说明 |
| berserker | bloodlust | blood_bargain | 嗜血转化 | buff | 10 | 14000 | physical | — | 10 | — |
| druid | summon_wolves | original | 唤灵狼群 | summon | 20 | 15000 | physical | — | 1 | — |
| druid | summon_wolves | summon_bear | 召唤巨熊 | summon | 20 | 15000 | physical | — | 1 | 另有死亡冷却 30000 |
| druid | summon_wolves | wolf_pack | 群居凶牙 | summon | 20 | 15000 | physical | — | 1 | — |
| druid | lava_burst | original | 熔火喷发 | ground | 16 | 2500 | fire | — | 3 | — |
| druid | lava_burst | feral_rage | 野性狂暴 | buff | 16 | 12000 | physical | — | 3 | — |
| druid | thorn_bind | original | 棘缚 | ground | 15 | 6000 | physical | — | 6 | — |
| druid | thorn_bind | werewolf_form | 变形术 | buff | 15 | 6000 | physical | — | 6 | 开关 |
| druid | oak_sage | original | 古木守望 | summon | 25 | 20000 | physical | — | 10 | — |
| druid | oak_sage | nature_spirit | 自然精灵 | summon | 25 | 20000 | nature | — | 10 | — |

### 技能图标（16）

| 图标键 | 源文件 |
| --- | --- |
| skill_sorceress_fireball | public/images/character/generated_20261114_023048_46245c.webp |
| skill_sorceress_frost_nova | public/images/character/generated_20261114_023048_2e0dad.webp |
| skill_sorceress_chain_lightning | public/images/character/generated_20261114_023048_44fc87.webp |
| skill_sorceress_teleport | public/images/character/generated_20261114_023628_481cd0.webp |
| skill_paladin_holy_bolt | public/images/character/generated_20261114_023200_5947ab.webp |
| skill_paladin_aura | public/images/character/generated_20261114_023206_d0e0b6.webp |
| skill_paladin_charge | public/images/character/generated_20261114_023628_f5f5fd.webp |
| skill_paladin_holy_shield | public/images/character/generated_20261114_023331_caf2d6.webp |
| skill_berserker_frenzy | public/images/character/generated_20261114_023052_1064c0.webp |
| skill_berserker_whirlwind | public/images/character/generated_20261114_023052_01b16a.webp |
| skill_berserker_battle_cry | public/images/character/generated_20261114_023052_eed13c.webp |
| skill_berserker_bloodlust | public/images/character/generated_20261114_023628_78409a.webp |
| skill_druid_summon_wolves | public/images/character/generated_20261114_023742_f610aa.webp |
| skill_druid_lava_burst | public/images/character/generated_20261114_023742_3d375a.webp |
| skill_druid_thorn_bind | public/images/character/generated_20261114_023750_4765e2.webp |
| skill_druid_oak_sage | public/images/character/generated_20261114_023330_66fcde.webp |

### 装备底材（48）

| key | 名称 | 种类 | 孔上限 | 可用职业 |
| --- | --- | --- | --- | --- |
| staff0 | 短法杖 | staff | 2 | 法师、德鲁伊 |
| staff1 | 战法杖 | staff | 3 | 法师、德鲁伊 |
| staff2 | 大法师杖 | staff | 4 | 法师、德鲁伊 |
| sword0 | 短剑 | sword | 2 | 圣骑士、狂战士 |
| sword1 | 长剑 | sword | 3 | 圣骑士、狂战士 |
| sword2 | 巨剑 | sword | 4 | 圣骑士、狂战士 |
| axe0 | 手斧 | axe | 2 | 狂战士 |
| axe1 | 战斧 | axe | 3 | 狂战士 |
| axe2 | 巨斧 | axe | 3 | 狂战士 |
| mace0 | 钉头锤 | mace | 2 | 圣骑士、德鲁伊 |
| mace1 | 战锤 | mace | 3 | 圣骑士、德鲁伊 |
| mace2 | 巨锤 | mace | 3 | 圣骑士、德鲁伊 |
| polearm0 | 长柄刀 | polearm | 2 | 圣骑士、狂战士 |
| polearm1 | 战戟 | polearm | 3 | 圣骑士、狂战士 |
| polearm2 | 巨镰 | polearm | 4 | 圣骑士、狂战士 |
| staff3 | 冥想法杖 | staff | 4 | 法师、德鲁伊 |
| sword3 | 锋锐长剑 | sword | 4 | 圣骑士、狂战士 |
| axe3 | 裂战斧 | axe | 3 | 狂战士 |
| mace3 | 雷锤 | mace | 3 | 圣骑士、德鲁伊 |
| polearm3 | 战镰 | polearm | 4 | 圣骑士、狂战士 |
| armor0 | 皮甲 | armor | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| armor1 | 锁子甲 | armor | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| armor2 | 板甲 | armor | 4 | 法师、圣骑士、狂战士、德鲁伊 |
| armor3 | 幽影甲 | armor | 4 | 法师、圣骑士、狂战士、德鲁伊 |
| helm0 | 皮帽 | helm | 1 | 法师、圣骑士、狂战士、德鲁伊 |
| helm1 | 全盔 | helm | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| helm2 | 巨盔 | helm | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| helm3 | 幽冥盔 | helm | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| shield0 | 圆盾 | shield | 2 | 圣骑士 |
| shield1 | 塔盾 | shield | 3 | 圣骑士 |
| shield2 | 鸢盾 | shield | 4 | 圣骑士 |
| shield3 | 圣堂塔盾 | shield | 4 | 圣骑士 |
| gloves0 | 皮手套 | gloves | 1 | 法师、圣骑士、狂战士、德鲁伊 |
| gloves1 | 锁手套 | gloves | 1 | 法师、圣骑士、狂战士、德鲁伊 |
| gloves2 | 板手套 | gloves | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| gloves3 | 幽魂手套 | gloves | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| boots0 | 皮靴 | boots | 1 | 法师、圣骑士、狂战士、德鲁伊 |
| boots1 | 锁靴 | boots | 1 | 法师、圣骑士、狂战士、德鲁伊 |
| boots2 | 板靴 | boots | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| boots3 | 疾风长靴 | boots | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| belt0 | 腰带 | belt | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| belt1 | 战腰带 | belt | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| belt2 | 巨腰带 | belt | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| belt3 | 锢腰带 | belt | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| amulet0 | 护符 | amulet | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| amulet1 | 共鸣护符 | amulet | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| ring0 | 戒指 | ring | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| ring1 | 格律戒指 | ring | 0 | 法师、圣骑士、狂战士、德鲁伊 |

### 暗金（33）

| key | 名称 | baseKey | 初始孔 | 底材上限 | 可用职业 |
| --- | --- | --- | --- | --- | --- |
| chaos_eye | 渊瞳 | staff1 | 0 | 3 | 法师、德鲁伊 |
| oathkeeper | 誓壁 | shield1 | 0 | 3 | 圣骑士 |
| bloodroar | 血啸 | axe1 | 0 | 3 | 狂战士 |
| heartwood | 古木心核 | amulet0 | 0 | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| ashen_grip | 烬握 | gloves1 | 0 | 1 | 法师、圣骑士、狂战士、德鲁伊 |
| nightwalker | 夜履 | boots1 | 0 | 1 | 法师、圣骑士、狂战士、德鲁伊 |
| greed_ring | 贪欲指环 | ring0 | 0 | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| bone_warden | 骨门守望者 | helm1 | 0 | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| verdant_bough | 青枝 | staff1 | 0 | 3 | 法师、德鲁伊 |
| ashbringer | 烬誓 | sword1 | 0 | 3 | 圣骑士、狂战士 |
| flame_hearth | 炉心 | staff3 | 0 | 4 | 法师、德鲁伊 |
| aegis_vow | 誓盾 | shield3 | 0 | 4 | 圣骑士 |
| butcher_howl | 屠嚎 | axe3 | 0 | 3 | 狂战士 |
| wolf_antler | 狼角杖 | staff3 | 0 | 4 | 法师、德鲁伊 |
| void_prism | 虚空棱镜 | staff3 | 0 | 4 | 法师、德鲁伊 |
| dawn_crown | 黎明冠 | helm3 | 0 | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| crimson_edge | 血誓锋 | sword3 | 0 | 4 | 圣骑士、狂战士 |
| den_grip | 窝爪护腕 | gloves3 | 0 | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| storm_heart | 雷暴核心 | staff3 | 0 | 4 | 法师、德鲁伊 |
| death_roar | 殁吼巨斧 | axe3 | 0 | 3 | 狂战士 |
| ember_reaper | 烬镰杖 | staff2 | 0 | 4 | 法师、德鲁伊 |
| chain_relic | 索魂法典 | staff1 | 0 | 3 | 法师、德鲁伊 |
| ash_veil | 灰幕甲 | armor1 | 0 | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| judge_circlet | 裁断盔 | helm2 | 0 | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| retort_grip | 反伤护手 | gloves2 | 0 | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| sanctuary_signet | 圣域戒 | ring0 | 0 | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| blood_ring | 嗜血战戒 | ring0 | 0 | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| skull_splitter | 碎颅巨斧 | axe2 | 0 | 3 | 狂战士 |
| giant_bane | 诛将战镰 | polearm2 | 0 | 4 | 圣骑士、狂战士 |
| pack_call | 群嚎鹿角杖 | staff2 | 0 | 4 | 法师、德鲁伊 |
| moss_carapace | 苔甲 | armor2 | 0 | 4 | 法师、圣骑士、狂战士、德鲁伊 |
| spring_root | 春根靴 | boots2 | 0 | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| grab_line | 拾攫腰带 | belt1 | 0 | 0 | 法师、圣骑士、狂战士、德鲁伊 |

### 套装部件（24）

| 套装 key | 套名 | 断点 | key | 名称 | baseKey | 初始孔 | 底材上限 | 可用职业 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| emberwalker | 灰烬行者 | 2/4 | ember_helm | 灰烬行者头冠 | helm1 | 0 | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| emberwalker | 灰烬行者 | 2/4 | ember_robe | 灰烬行者长袍 | armor1 | 0 | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| emberwalker | 灰烬行者 | 2/4 | ember_staff | 灰烬行者法杖 | staff1 | 0 | 3 | 法师、德鲁伊 |
| emberwalker | 灰烬行者 | 2/4 | ember_gloves | 烬行手套 | gloves1 | 0 | 1 | 法师、圣骑士、狂战士、德鲁伊 |
| deathjudge | 亡灵审判 | 2/4 | judge_shield | 审判者壁垒 | shield1 | 0 | 3 | 圣骑士 |
| deathjudge | 亡灵审判 | 2/4 | judge_mace | 审判者钉锤 | mace1 | 0 | 3 | 圣骑士、德鲁伊 |
| deathjudge | 亡灵审判 | 2/4 | judge_belt | 审判者腰带 | belt1 | 0 | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| deathjudge | 亡灵审判 | 2/4 | judge_boots | 审判者靴 | boots1 | 0 | 1 | 法师、圣骑士、狂战士、德鲁伊 |
| wolf_pact | 狼主契约 | 2/4 | wolf_pact_helm | 狼主契约头冠 | helm3 | 0 | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| wolf_pact | 狼主契约 | 2/4 | wolf_pact_robe | 狼主契约皮衣 | armor3 | 0 | 4 | 法师、圣骑士、狂战士、德鲁伊 |
| wolf_pact | 狼主契约 | 2/4 | wolf_pact_staff | 狼主契约角杖 | staff3 | 0 | 4 | 法师、德鲁伊 |
| wolf_pact | 狼主契约 | 2/4 | wolf_pact_gloves | 狼主爪套 | gloves3 | 0 | 2 | 法师、圣骑士、狂战士、德鲁伊 |
| flame_code | 烈焰法典 | 2/4 | flame_code_helm | 烈焰法典兜帽 | helm3 | 0 | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| flame_code | 烈焰法典 | 2/4 | flame_code_staff | 烈焰法典卷杖 | staff3 | 0 | 4 | 法师、德鲁伊 |
| flame_code | 烈焰法典 | 2/4 | flame_code_amulet | 烈焰法典护符 | amulet1 | 0 | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| flame_code | 烈焰法典 | 2/4 | flame_code_ring | 法典戒 | ring1 | 0 | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| oath_wall | 坚誓壁垒 | 2/4 | oath_wall_shield | 坚誓壁垒塔盾 | shield3 | 0 | 4 | 圣骑士 |
| oath_wall | 坚誓壁垒 | 2/4 | oath_wall_armor | 坚誓壁垒甲 | armor3 | 0 | 4 | 法师、圣骑士、狂战士、德鲁伊 |
| oath_wall | 坚誓壁垒 | 2/4 | oath_wall_helm | 坚誓壁垒盔 | helm3 | 0 | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| oath_wall | 坚誓壁垒 | 2/4 | oath_wall_belt | 坚誓壁垒腰带 | belt3 | 0 | 0 | 法师、圣骑士、狂战士、德鲁伊 |
| blood_reaver | 血掠者 | 2/4 | reaver_axe | 血掠者战斧 | axe2 | 0 | 3 | 狂战士 |
| blood_reaver | 血掠者 | 2/4 | reaver_helm | 血掠者盔 | helm2 | 0 | 3 | 法师、圣骑士、狂战士、德鲁伊 |
| blood_reaver | 血掠者 | 2/4 | reaver_armor | 血掠者甲 | armor2 | 0 | 4 | 法师、圣骑士、狂战士、德鲁伊 |
| blood_reaver | 血掠者 | 2/4 | reaver_gloves | 血掠者护手 | gloves2 | 0 | 2 | 法师、圣骑士、狂战士、德鲁伊 |

### 符文（33）

| key | 名称 | 材料键 |
| --- | --- | --- |
| El | 烬纹 | rune:El |
| Eld | 霜痕 | rune:Eld |
| Tir | 星砂 | rune:Tir |
| Nef | 幽砾 | rune:Nef |
| Eth | 风髓 | rune:Eth |
| Ith | 铁语 | rune:Ith |
| Tal | 毒枝 | rune:Tal |
| Ral | 火印 | rune:Ral |
| Ort | 雷骨 | rune:Ort |
| Thul | 冰魄 | rune:Thul |
| Amn | 血契 | rune:Amn |
| Sol | 日曜 | rune:Sol |
| Shael | 疾影 | rune:Shael |
| Dol | 苦痛 | rune:Dol |
| Hel | 暮色 | rune:Hel |
| Io | 生息 | rune:Io |
| Lum | 月华 | rune:Lum |
| Ko | 守御 | rune:Ko |
| Fal | 烈风 | rune:Fal |
| Lem | 金辉 | rune:Lem |
| Pul | 裂石 | rune:Pul |
| Um | 虹膜 | rune:Um |
| Mal | 锐意 | rune:Mal |
| Ist | 财源 | rune:Ist |
| Gul | 统御 | rune:Gul |
| Vex | 秘澜 | rune:Vex |
| Ohm | 磐力 | rune:Ohm |
| Lo | 裁决 | rune:Lo |
| Sur | 潮汐 | rune:Sur |
| Ber | 铁壁 | rune:Ber |
| Jah | 疾行 | rune:Jah |
| Cham | 极寒 | rune:Cham |
| Zod | 终焉 | rune:Zod |

### 宝石（6）

| key | 名称 | 碎裂 | 瑕疵 | 普通 | 无瑕 | 完美 |
| --- | --- | --- | --- | --- | --- | --- |
| ruby | 红宝石 | gem:ruby:0 | gem:ruby:1 | gem:ruby:2 | gem:ruby:3 | gem:ruby:4 |
| sapphire | 蓝宝石 | gem:sapphire:0 | gem:sapphire:1 | gem:sapphire:2 | gem:sapphire:3 | gem:sapphire:4 |
| topaz | 黄玉 | gem:topaz:0 | gem:topaz:1 | gem:topaz:2 | gem:topaz:3 | gem:topaz:4 |
| emerald | 翡翠 | gem:emerald:0 | gem:emerald:1 | gem:emerald:2 | gem:emerald:3 | gem:emerald:4 |
| diamond | 钻石 | gem:diamond:0 | gem:diamond:1 | gem:diamond:2 | gem:diamond:3 | gem:diamond:4 |
| skull | 骷髅 | gem:skull:0 | gem:skull:1 | gem:skull:2 | gem:skull:3 | gem:skull:4 |

### 符文之语（13）

| key | 名称 | 顺序 | 孔数 | 底材种类 → 可用职业 |
| --- | --- | --- | --- | --- |
| leaf | 萌芽 | Tir → Ral | 2 | staff → 法师、德鲁伊 |
| steel | 淬锋 | Tir → El | 2 | sword → 圣骑士、狂战士；axe → 狂战士；mace → 圣骑士、德鲁伊 |
| stealth | 潜影 | Tal → Eth | 2 | armor → 法师、圣骑士、狂战士、德鲁伊 |
| spirit | 灵息 | Tal → Thul → Ort → Amn | 4 | sword → 圣骑士、狂战士；shield → 圣骑士 |
| insight | 远见 | Ral → Tir → Tal → Sol | 4 | staff → 法师、德鲁伊；polearm → 圣骑士、狂战士 |
| rhyme | 和鸣 | Shael → Eth | 2 | shield → 圣骑士 |
| strength | 巨力 | Amn → Tir | 2 | sword → 圣骑士、狂战士；axe → 狂战士；mace → 圣骑士、德鲁伊 |
| lore | 秘闻 | Ort → Sol | 2 | helm → 法师、圣骑士、狂战士、德鲁伊 |
| smoke | 烟幕 | Nef → Lum | 2 | armor → 法师、圣骑士、狂战士、德鲁伊 |
| black | 墨蚀 | Thul → Io → Nef | 3 | mace → 圣骑士、德鲁伊 |
| infinity | 无垠 | Gul → Ohm → Lo → Jah | 4 | staff → 法师、德鲁伊；polearm → 圣骑士、狂战士 |
| doom | 裂界 | Pul → Mal → Ohm → Zod | 4 | sword → 圣骑士、狂战士；polearm → 圣骑士、狂战士 |
| stonewall | 磐岩 | Um → Ber → Jah → Io | 4 | armor → 法师、圣骑士、狂战士、德鲁伊；shield → 圣骑士 |

### 普通怪物（18）

| key | 名称 | 行为 | 起始层 |
| --- | --- | --- | --- |
| fallen | 堕落者 | melee | 1 |
| skeleton | 骷髅战士 | melee | 1 |
| zombie | 腐尸 | melee | 1 |
| archer | 黑暗弓手 | ranged | 1 |
| shaman | 羊头萨满 | caster | 2 |
| goatman | 羊头战士 | melee | 2 |
| wraith | 幽魂 | melee | 3 |
| spider | 洞穴蛛 | melee | 2 |
| brute | 深渊蛮兽 | melee | 3 |
| cultist | 邪教徒 | caster | 3 |
| hellhound | 地狱犬 | melee | 4 |
| bone_archer | 白骨射手 | ranged | 4 |
| drowned | 溺骸 | melee | 1 |
| leech_swarm | 血蛭群 | melee | 2 |
| ash_penitent | 灰烬苦修者 | caster | 2 |
| flayer | 剥皮者 | melee | 3 |
| mirror_stalker | 镜影猎手 | melee | 5 |
| frost_banshee | 霜语女妖 | caster | 5 |

### 精英词缀（8）

| key | 名称 |
| --- | --- |
| berserk | 狂暴 |
| sturdy | 坚硬 |
| cold_enchanted | 冰冷强化 |
| fire_enchanted | 火焰强化 |
| light_enchanted | 闪电强化 |
| vampiric | 吸血 |
| spectral | 幻影 |
| summoner | 召唤者 |

### 首领（7）

| key | 名称 | 主线层 | 无尽 | 能力 id（召唤 → 怪物） | 专属暗金 |
| --- | --- | --- | --- | --- | --- |
| azrael | 骷髅王 阿兹拉尔 | 1–2 | 是 | slam、fan、summon → skeleton | bone_warden |
| grove | 腐化树魔 格罗姆 | 3–4 | 是 | nova、summon → spider、root | heartwood |
| charon | 深渊领主 卡戎 | 5–6 | 是 | fan、charge、summon → hellhound | bloodroar |
| warden | 三印守门者 | 7–8 | 是 | slam、fan、summon → wraith | oathkeeper |
| echo_shadow | 回响之影 | 9–9 | 是 | fan、nova、charge、summon → wraith | ashbringer |
| ethelin | 溺冠女皇 娥瑟琳 | — | 是 | fan、nova、water_prison、summon → drowned | — |
| sevil | 鸦誓主教 塞维尔 | — | 是 | fan、nova、summon → cultist | — |

### 祝福（45）

| id | 名称 | 稀有度 | 职业 | 标签 | 原子键 |
| --- | --- | --- | --- | --- | --- |
| ember_blade | 锋刃 | common | 通用 | sharp | offense.damage |
| hunter_heart | 猎心 | common | 通用 | sharp | offense.critChance |
| swift_step | 疾行 | common | 通用 | swift | mobility.moveSpeed |
| iron_bone | 铁骨 | common | 通用 | guard | defense.damageTaken |
| thick_blood | 厚血 | common | 通用 | life | vital.maxLife |
| still_stream | 静流 | common | 通用 | mana | vital.manaRegen |
| ember_regen | 续燃 | common | 通用 | life | vital.lifeRegen |
| sun_pierce | 贯日 | common | 通用 | echo | projectile.pierce |
| scavenger | 拾荒 | common | 通用 | greed | loot.gold |
| lodestone | 磁引 | common | 通用 | swift | loot.pickupRange |
| oath_ward | 守誓 | common | 通用 | guard | defense.allRes |
| quick_learn | 速悟 | common | 通用 | echo | progress.xp |
| potion_guide | 药引 | common | 通用 | guard | vital.potionPower |
| firewood | 焚薪 | common | sorceress | fire | element.fire |
| frostbreath | 霜息 | common | sorceress | cold | element.cold |
| thunder_seal | 雷印 | common | sorceress | storm | element.light |
| bone_rot | 蚀骨 | common | sorceress | blood | element.poison |
| echo_arrow | 回响箭 | rare | 通用 | echo | projectile.count、offense.damage |
| blood_drink | 饮血 | rare | 通用 | blood | offense.lifesteal |
| grey_shield | 灰盾 | rare | 通用 | guard | proc.onHurt:shield |
| thorn_mail | 棘甲 | rare | 通用 | guard | proc.onHurt:thorns |
| quake | 震荡 | rare | 通用 | echo | area.radius |
| greedy_fire | 贪火 | rare | 通用 | greed | loot.gold、loot.magicFind |
| hunt | 猎杀 | rare | 通用 | sharp | offense.critDamage |
| bulwark | 坚壁 | rare | 通用 | guard | defense.blockChance、defense.damageTaken |
| trapward | 机关护符 | rare | 通用 | guard | defense.trapDamage |
| wind_trace | 风痕 | rare | 通用 | swift | offense.attackSpeed |
| relic | 拾遗 | rare | 通用 | greed | loot.quantity |
| breaker | 破军 | rare | 通用 | sharp | offense.bossDamage |
| scholar_path | 治学 | rare | 通用 | echo | progress.xp |
| frost_ring | 霜环 | rare | sorceress | cold | proc.onKill:nova |
| spell_script | 咒文 | rare | sorceress | mana | offense.cooldown |
| blood_repay | 血偿 | rare | berserker | blood | proc.onKill:heal |
| myriad_arrows | 万箭 | epic | 通用 | echo | projectile.count、offense.damage、offense.attackSpeed |
| ember_wall | 余烬壁 | epic | 通用 | guard | proc.onTick:shield |
| greed_pact | 贪契 | epic | 通用 | greed | loot.gold、loot.magicFind、risk.monsterDamage |
| enlightened | 悟道 | epic | 通用 | echo | progress.xp |
| molten_heart | 熔火之心 | epic | sorceress | fire | element.convert、element.fire、element.status |
| thunderstorm | 雷暴 | epic | sorceress | storm | projectile.chain、element.light |
| flame_offering | 献焰 | epic | sorceress | fire | offense.damage、vital.maxLife |
| blood_rage | 血怒 | epic | berserker | blood | offense.damage、offense.attackSpeed |
| wolf_king | 狼王 | epic | druid | summon | summon.damage、summon.duration |
| undying_ember | 不灭余烬 | legendary | 通用 | guard、life | vital.deathPrevent、vital.maxLife |
| echo_tide | 回响潮汐 | legendary | 通用 | echo | proc.onCast:echo、offense.cooldown |
| fate_weaver | 命运织者 | legendary | 通用 | echo、greed | meta.reroll、meta.shrineChance |

### 共鸣（24）

| 标签 | 件数 | 原子键 |
| --- | --- | --- |
| sharp | 3 | offense.damage、offense.critChance |
| sharp | 6 | offense.damage、offense.critChance |
| fire | 3 | element.fire、element.status |
| fire | 6 | element.fire、element.status |
| cold | 3 | element.cold |
| cold | 6 | element.cold |
| storm | 3 | projectile.chain |
| storm | 6 | projectile.chain、element.light |
| blood | 3 | offense.lifesteal |
| blood | 6 | offense.lifesteal |
| guard | 3 | defense.damageTaken |
| guard | 6 | defense.damageTaken |
| summon | 3 | summon.damage |
| summon | 6 | summon.damage |
| greed | 3 | loot.gold |
| greed | 6 | loot.gold、loot.magicFind |
| swift | 3 | mobility.moveSpeed、offense.attackSpeed |
| swift | 6 | mobility.moveSpeed、offense.attackSpeed |
| echo | 3 | offense.cooldown |
| echo | 6 | offense.cooldown、area.radius |
| life | 3 | vital.maxLife |
| life | 6 | vital.maxLife、vital.lifeRegen |
| mana | 3 | vital.manaRegen |
| mana | 6 | vital.manaRegen、offense.castSpeed |

### 祝福原子（56）

| key | 名称 | 属性字段 | 配方与共鸣引用数 |
| --- | --- | --- | --- |
| offense.damage | 锋刃 | — | 7 |
| offense.critChance | 猎心 | critChance | 3 |
| offense.critDamage | 断骨 | critDamage | 1 |
| offense.attackSpeed | 疾风 | attackSpeed | 5 |
| offense.castSpeed | 吟唱 | castSpeed | 1 |
| offense.cooldown | 回转 | — | 4 |
| offense.lifesteal | 饮血 | — | 3 |
| offense.execute | 斩尽 | — | 0 |
| offense.armorPen | 破甲 | — | 0 |
| offense.bossDamage | 破军 | — | 1 |
| defense.damageTaken | 铁壁 | reduceDamage | 4 |
| defense.blockChance | 格挡 | blockChance | 1 |
| defense.dodgeChance | 闪身 | — | 0 |
| defense.allRes | 守誓 | allRes | 1 |
| vital.maxLife | 厚血 | lifePercent | 5 |
| vital.maxMana | 深泉 | manaPercent | 0 |
| vital.lifeRegen | 续燃 | lifeRegen | 2 |
| vital.manaRegen | 静流 | manaRegen | 3 |
| vital.potionPower | 药引 | potionPower | 1 |
| vital.deathPrevent | 不灭 | — | 1 |
| mobility.moveSpeed | 踏影 | moveSpeed | 3 |
| projectile.count | 裂影 | — | 2 |
| projectile.pierce | 贯日 | — | 1 |
| projectile.chain | 雷引 | — | 3 |
| area.radius | 回响 | — | 2 |
| area.damage | 余波 | — | 0 |
| summon.damage | 兽怒 | — | 3 |
| summon.duration | 兽契 | — | 1 |
| loot.gold | 贪火 | goldFind | 5 |
| loot.magicFind | 拾遗 | magicFind | 3 |
| loot.quantity | 丰饶 | — | 1 |
| loot.pickupRange | 磁引 | — | 1 |
| progress.xp | 速悟 | — | 3 |
| element.fire | 烈焰 | — | 4 |
| element.cold | 霜寒 | — | 3 |
| element.light | 雷暴 | — | 3 |
| element.poison | 蚀骨 | — | 1 |
| element.convert | 转相 | — | 1 |
| element.status | 附魔 | — | 3 |
| meta.reroll | 重织 | — | 1 |
| skill.branchDamage | 分支强化 | — | 0 |
| summon.bearLife | 熊躯 | — | 0 |
| summon.bearDamage | 熊爪 | — | 0 |
| summon.bearRecall | 召回 | — | 0 |
| defense.finalDamageReduction | 终减 | reduceDamage | 0 |
| defense.trapDamage | 机关防护 | — | 1 |
| offense.maxLifePhysical | 血刃 | — | 0 |
| vital.percentLifeRemoval | 裁决 | — | 0 |
| mobility.summonMoveSpeed | 奔袭 | — | 0 |
| element.affixResistReduce | 卸御 | — | 0 |
| meta.shrineChance | 寻殿 | — | 1 |
| proc.onKill | 噬魂 | — | 2 |
| proc.onHurt | 灰盾 | — | 2 |
| proc.onTick | 回响 | — | 1 |
| proc.onCast | 暴响 | — | 1 |
| risk.monsterDamage | 代价 | — | 1 |
