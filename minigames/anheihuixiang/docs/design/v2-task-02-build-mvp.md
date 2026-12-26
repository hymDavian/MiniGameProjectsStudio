# V2.0 第二批任务：阶段 B・构筑 MVP（草案）

> 批次编号：
>
> `V2-B / TASK-02`
> 日期：2026-12-25（草案，口径已按推荐默认值拍板）
> 设计依据：
>
> [v2-complete-game-design.md](./v2-complete-game-design.md)
>
>  第 4、5、6、15-B、16、18 节，附录 A
> 现行对照：
>
> [v2-current-baseline.md](./v2-current-baseline.md)
> 阶段 A 记录：
>
> [stage-a-report.md](./stage-a-report.md)
> 状态：
>
> **口径已按推荐默认值拍板（2026-12-25，见第 10 节）。阶段 A 总验收未关单（真机广告 / 支付 / 云端未测、未书面豁免），B0 起的玩法代码按批次先出预案、确认后再落地。**

## 1. 前置条件与启动口径



1. 阶段 A 阻断项已全部关闭；真机广告、支付、云端等未测项按 `stage-a-report.md` 第 4 节条件完成验收或留下书面豁免。

2. 本批只在 `minigames/anheihuixiang/` 内改动；其它子游戏、`shared/platform`、`shared/art`、`pipeline.json`、根目录配置不顺手改。

3. 每一批先给「改动流程 + 美术缺口预案」，素材优先复用 `shared/art` 已入库资源；确认后再写代码；批内自测全绿后跑 `selftest` 全量回归 0 失败，最后才提交。

4. 平台能力（广告、本地 / 云存档、排行、成就、内购）只走 `vendor/platform` 公共接口；既有 `src/services/` 接入是已跑通实现，不新增第三套封装、不迁移已有调用点。激励视频仅在 `ok` / `success` 为 true 才发奖。

## 2. 本批目标（对齐 V2 §15-B、§18、附录 A）



* 四职业各落地 **1 条代表流派原型**：1 个核心机制 + 2 个关键技能 + 3 个可识别装备 / 祝福联动。

* 代表技能的**技能符文三方向**落点：数值强化、机制变化、功能转换，营地免费切换。

* 首批 **12–16 件机制型暗金**：从固定数值词缀升级为可感知玩法机制，每职业至少 3 件支撑不同玩法。

* 套装断点向 **2 / 4 / 6** 靠拢；狂战士补齐独立主题套雏形。

* 配套轻量体验项：装备净变化比较、失败结算回顾（按 P1 / P2 挂批末）。

**验收总口径**：每职业至少 2 种有效装备构筑；技能联动触发条件可读、有内部冷却与每次施法上限，无无限触发链；固定种子模拟下 TTK 与掉落不乘算膨胀。

## 3. 本批明确不做



* 不重做四职业全部技能；其余流派（法师雷霆 / 寒霜、圣骑壁垒 / 圣灵、狂战双持 / 重锤、德鲁伊巨熊 / 自然风暴）留后续版本。

* 不做新主题区域、节点式路线图、新房间与事件（阶段 C）；不做多阶段 Boss 与预警重做、传奇祝福扩池、自愿诅咒构筑（阶段 D）；不做世界之石扩容、轮回、图鉴、无尽深渊、周常体系（阶段 E）；不做赛季、交易、联机、公会、开放世界（首发暂缓）。

* 不提高既有同屏上限（投射物 180、特效 220 沿用）；不丢弃 `lowPower` 降级与 three.js 失败回退 2D 兜底。

* 不改世界之石倍率、不开放交易、不动既有存档稳定 ID。

## 4. 现行落点盘点（以运行时代码为准，2026-12-25）



| 领域      | 现行实现                                                                                                                         | 本批落点                                                                                                      |
| ------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 职业 / 技能 | 四职业 `sorceress / paladin / berserker / druid`，每职业 4 主动技能；每技能 `original` + 1 条 B 路线，配置在 `data/classes.js`                     | B1 定型代表流派；B2 把代表技能的分支扩到三方向符文                                                                              |
| 分支装配    | `skillBranches.js`：档案 `profile.skillBranches[skillId]`，进本快照 `run.skillBranches`，未知 / 缺省兜底 `original`；营地装配 `setProfileBranch` | 复用同一装配 / 快照 / 清洗层扩展三方向，不改主键口径                                                                             |
| 暗金      | `data/items.js` `UNIQUES` 共 33 件，其中 13 件已挂 `uniqueEffectId` 机制钩子，其余仅 `mods` 固定词缀；实例 `uniqueKey` 指模板             | B0 补 `uniqueEffectId` 效果钩子与注册表；B3 挂机制                                                                     |
| 套装      | `SETS` 6 套 24 部件：断点 2/4，含狂战士血掠者套雏形；6 件完整奖励预留未发                                                                      | B4 断点改 2/4/6，补狂战套雏形                                                                                       |
| 祝福      | 45 条（普通 17 / 稀有 16 / 史诗 9 / 传说 3 / 诅咒 0）；stat 原子进 `statMods`，查询原子进 `queries`，触发原子进 `procs`                                   | B1 联动既有祝福池；新机制原子优先复用目录预留键（`offense.execute`、`offense.armorPen`、`summon.bearLife/bearDamage/bearRecall` 等） |
| 装备比较    | `ui.js` `compareHTML` 并列基础属性行                                                                                                | B5 补净增减、套装断点、技能联动提示                                                                                       |
| 失败结算    | `ui.js` `renderDeath` 已有层数 / 来源 / 击杀 / 伤害 / 最佳掉落 / 构筑 / 建议                                                                   | B5 补时长、失败原因细化、掉落与装备摘要                                                                                     |
| 数值配置    | 乘区 / 掉落权重 / 保底计数 / 货币常量集中 `config/tuning.js` + `config/game.json`                                                            | 新数值进配置，不散落渲染逻辑                                                                                            |

## 5. 任务拆解

> 每条任务含：目标、改动文件、存档兼容、验收检查项、回滚方案、优先级。效果数值为草案区间，落地前用固定种子模拟校准。

### B0. 机制效果骨架与数据层（P0・地基）✅ 已落地（2026-12-25）

**目标**：为机制型暗金、套装机制、技能符文提供统一挂载点，避免把触发逻辑散进 `world.js` 战斗循环。

**改动文件（实际落地）**

- 新增 `src/game/itemEffects.js`：效果描述与执行器注册表；触发桶 `onKill / onHurt / onTick / onCast / onAttack`；按装备实例记内部冷却；`collectItemEffects / markItemEffectCooldown / dispatchItemEffects` 分发。注册表本身不持有 world 闭包，避免循环依赖。
- `src/game/itemFactory.js`：`createUniqueItem / createSetItem` 复制 `uniqueEffectId`；`sanitizeItem` 归一空白/未知 ID 为 `null`，注册表查不到即忽略。
- `src/game/world.js`：在击杀 / 受伤 / 施法 / 命中结算点挂 `dispatchItemEffects`，冷却口径对齐祝福 `procs`；骨架阶段注册表为空，分发路径为空操作。
- `src/config/tuning.js`：本批未新增效果常量；首个真实效果落地（B3）时再把冷却 / 上限常量纳入配置，与祝福 proc 现口径一致。

**存档兼容**：`uniqueEffectId` 为运行时派生引用，旧档装备不带该字段时按无效果处理；不改已有稳定 ID；不新增必须迁移的存档字段；`run.itemEffectTimers` 纯运行时数据，不进存档。

**验收结果**

- `selftest` 47/47（新增 4 条 B0 断言：清洗归一、空注册表 no-op、桶匹配+执行器+冷却、未知 ID 忽略）。
- `stage-a-save / input / data / diagnostics / platform` 全过；`npm run build` 通过（125 模块）。
- 空注册表时固定种子伤害 / 掉落序列与现状一致；未知 ID 不抛错、不进存档主键。

**回滚方案**：移除 `itemEffects.js` 及 world.js 分发调用、工厂字段透传；按文件恢复，旧档不受影响。

**优先级**：P0。

### B1. 四职业代表流派原型（P1）

**目标**：每职业 1 条可玩原型，围绕现有技能与装备 / 祝福联动，不新增整套技能树。



| 职业            | 流派原型 | 核心机制                           | 关键技能（现行 ID）                                     | 装备 / 祝福联动（现行落点）                                                                                                |
| ------------- | ---- | ------------------------------ | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| sorceress 法师  | 火焰爆发 | 燃烧叠层引爆；火球命中范围灼烧                | `fireball` 炎爆术、`inferno` 地狱火（分支）                | 套装 `flame_code`；暗金 `flame_hearth / ashen_grip / flame_offering` 方向；祝福池 `fire` 标签、`molten_heart`                |
| paladin 圣骑士   | 神圣审判 | 对亡灵 / 恶魔主题压制，审判命中叠加易伤          | `holy_bolt` 曜光矢、`charge` 破阵冲（`smite_charge` 分支） | 套装 `deathjudge / oath_wall`；暗金 `oathkeeper / aegis_vow / ashbringer` 方向；祝福 `damageVsUndead` 口径                 |
| berserker 狂战士 | 血战嗜杀 | 低血增伤 / 击杀 / 暴击回收生命，受控或脱战重置节奏   | `bloodlust` 饮血、`frenzy` 血怒（`double_edge` 分支）    | 暗金 `bloodroar / butcher_howl / death_roar / crimson_edge` 方向；祝福 `blood_rage / blood_repay / offense.lifesteal` |
| druid 德鲁伊     | 狼群召唤 | 狼群数量 / 继承属性 / 存活协同，召唤物继承部分角色属性 | `summon_wolves` 唤灵狼群、`oak_sage` 古木守望            | 套装 `wolf_pact`；暗金 `wolf_antler / den_grip / verdant_bough` 方向；祝福 `wolf_king / summon.damage / summon.duration` |

**落地状态（2026-12-25）**

- **B1a 已落地**：法师燃烧引爆、圣骑审判标记。常量在 `tuning.js` 的 `status.fire.*` / `status.holyMark.*`；结算在 `world.js`（燃烧叠层、到期引爆 `detonateBurn`、审判标记 `applyHolyMark / holyMarkBurst`、标记易伤乘区）。新字段 `burnStacks / holyMark` 为运行时临时态，不进 `profile`。核心自测 52/52，阶段 A 全套脚本通过，生产构建通过。浏览器抽检仍卡在既有冷启动卡点（errors 为空、无 pageerror，与阶段 A 记录一致），本批浏览器运行态记为未测，待干净环境复验。
- **B1b 已落地**：狂战血怒层（击杀/暴击叠层、独立增伤、击杀按层回血、窗口过期归零，仅狂战）；德鲁伊狼群协同（狼生命继承、存活狼协同回复、残血回撤；攻速协同预留 tuning 位、暂不挂派生）。运行时字段 `rageStacks / rageUntil / wolfCount` 不进 `profile`。核心自测 55/55，阶段 A 全套脚本通过，生产构建通过；浏览器运行态仍受既有冷启动卡点限制，记为未测。



#### B1 现状核对（以 `src/` 运行时代码为准，2026-12-25）

| 职业 | 已落地（核对源码） | 本批缺口 |
| --- | --- | --- |
| 法师 | `fireball` 范围爆炸；`inferno` 引导锥已落地（world.js 5488/5949）；怪物已有单段 fire DoT（`m.burn{dps,until,element}`，7352 起按 tick 跳伤） | 燃烧无叠层、无引爆；命中不累积层数 |
| 圣骑 | `holy_bolt` 穿透、对亡灵 2.8×；`smite_charge` 惩戒冲锋已落地（5529/6216）；`holy_ward` 已落地（5516/8318）；怪物有 `weakenUntil/weakenAmount` 易伤字段（5756 写入） | 无「审判标记」叠层；神圣命中不叠加独立易伤 |
| 狂战 | 残血被动 `berserkerLowHp`（6688，pen/damage/lifesteal 按血量比线性）；`bloodlust` 暴击+伤害；`double_edge` 开关已落地（6289）；击杀涨生命上限 `bloodbathHpPct`（7150/7320）；击杀回血走祝福 `onKill` proc（7177） | 无连续「血怒层」计数与脱战重置；回收节奏未串成可读循环 |
| 德鲁伊 | 狼 2→3 只（6513），hp/damage 吃 rank/level/`summonPower`/`damagePercent`；`oak_sage` 生命上限/回复 | 狼无存活协同增益；属性继承未比例化；低血狼无回撤行为 |

> 注：`classes.js` 技能当前无 `tags[]` 字段；标签属展示用途，本批不参与结算，可整体延后到 B2 分支改造时再补。

#### B1 本批新增范围（纯运行时，常量集中 tuning）

1. **法师 · 燃烧叠层引爆**：怪物加运行时 `burnStacks / burnMaxStackTime`；火焰命中（fireball/inferno/现有 fire burn 写入点 6895）叠一层并刷新时间；叠满阈值或 DoT 到期引爆为范围火焰伤（半径/倍率 tuning），引爆清层。Boss 叠层上限减半、引爆倍率打折（递减口径）。层数沿用现有 burn 浮字提示，不新增图标。
2. **圣骑 · 审判标记**：怪物加运行时 `holyMark{stacks,until}`，独立字段不覆盖现有 `weaken`；`holy_bolt / smite_charge` 命中叠层，叠满触发一次圣光爆发（对亡灵/恶魔额外倍率），标记期间神圣/物理易伤 +X%。对亡灵沿用现有 `undeadMultiplier`，不重复乘算。
3. **狂战 · 血怒层回收**：run 加运行时 `rageStacks / rageUntil`；击杀或暴击叠层，每层小幅回血/增伤（tuning），脱战 N 秒或血量回满重置。复用 `berserkerLowHp` 既有低血乘区，不再加第二套残血被动，不新增冷却表。
4. **德鲁伊 · 狼群协同**：狼生成时按 tuning 系数继承角色百分比增伤/生命；每只存活狼给玩家小幅协同（攻速/回复，上限 tuning）；低血狼回撤跟随。狼数量仍 2→3，不突破既有同屏盟友上限。

#### B1 延后项（不在本批）

- 把上述钩子接进机制型暗金 → **B3**；套装断点 2/4/6、狂战独立套雏形 → **B4**；第三符文分支 → **B2**；新图标/立绘素材 → B3 素材缺口统一评估。

#### 改动文件（草案）

- `src/config/tuning.js`：新增 archetype 段常量（叠层上限、引爆半径/倍率、易伤比例、继承系数、协同上限、重置时长、Boss 递减系数），集中可调，不散落渲染逻辑。
- `src/game/world.js`：四个机制结算点 + 怪物/盟友/run 初始化新运行时字段；不改既有技能数值骨架。
- `src/game/data/classes.js`：本批默认不改；若 B1 面板需要展示标签再补 `tags[]`，不参与结算。
- `src/game/data/blessings.js`：本批不新增祝福原子；联动沿用 fire/holy/blood/summon 现有池，预留键留 B3。

#### 存档兼容

- 新字段全部为运行时临时态（怪物/盟友/run 内），不写 `profile` 持久化；技能/祝福/装备沿用稳定 ID；不改 `profile.version`，旧档进本批流程无需迁移。
- 自测需断言：存档序列化 JSON 不含新增运行时字段，无旧主键改动。

#### 验收检查项

- 离线自测：四条机制各加断言（叠层上限、引爆/爆发触发与清层、脱战/回满重置、继承系数与协同上限、Boss 递减）；固定种子下 TTK 不翻倍。
- 四职业走通「营地装配 → 进本 → 机制生效 → 回营地」；warm 浏览器页面无 console 错误；冷启动首例卡点沿用阶段 A「未测」口径，不记为本批失败。
- 数值：普通怪 TTK 2–5 秒、强化 5–10 秒；不提高既有同屏上限（投射物 180、特效 220、盟友上限既有值）。

#### 回滚方案

移除新运行时字段与四个结算分支；删除 tuning 新常量；`classes.js` 无改动则无需回退。旧档无残留字段，按文件 revert 即可，无存档迁移需回退。

#### 优先级与批次拆分建议

- 优先级 **P1**（B0 完成后）。
- 建议拆两小批，每批自测全绿再全量回归：
  - **B1a**：法师燃烧引爆 + 圣骑审判标记（远程/命中易伤类，共用命中结算点）。
  - **B1b**：狂战血怒层 + 德鲁伊狼群协同（近战回收/召唤协同类）。

#### 美术缺口预案

- B1 纯程序化：层数/标记复用现有浮字、burn/holy 粒子与敌人描边，不新增立绘或图标。
- 缺口登记：燃烧层火苗、审判标记若需常驻徽记图标，到 B3 机制暗金批次统一从 `shared/art/icons` 选取，或先放本子游戏 `art/incoming/` 再走 pipeline 入库；本批不阻塞。

### B2. 技能符文三方向（P1）✅ 已落地（2026-12-25）

**目标**：代表技能在 `original` 与既有 B 路线之外，补一条互斥强化方向；三方向对应数值强化、机制变化、功能转换。

**落地状态（2026-12-25）**：四条第三分支已落地——`fireball/flame_core`（numeric，伤害 ×1.2、半径 ×1.15）、`holy_bolt/holy_judge`（mechanic，命中挂 holy 残焰 DoT，复用 `m.burn`，不叠审判标记层）、`bloodlust/blood_bargain`（conversion，一半暴击转生命偷取）、`summon_wolves/wolf_pack`（mechanic，狼额外继承生命/伤害，不加数量）。装配层 `skillBranches.js` 与营地 UI 为泛型，未改；结算在 `world.js`（`effectiveCastSkill` 数值倍率、弹道段 holy 残焰 DoT、`buffMods` 转化词条、`summon` 狼群继承）。新常量在 `tuning.js` 的 `status.holyJudge.*` 与 `passive.druidWolfPack*`；分支方向标注 `direction`。核心自测 60/60，阶段 A 全套脚本通过，生产构建通过；浏览器运行态仍受既有冷启动卡点限制，记为未测。



* **现行落点**：`branches[]` 数组、`profile.skillBranches[skillId]`、快照 `run.skillBranches`、`sanitizeSkillBranches` 兜底 `original`；营地技能面板分支卡片（`ui.js` `skillPopupHTML`）。

#### B2 现状核对（以 `src/` 运行时代码为准，2026-12-25）

- 分支装配层 `skillBranches.js` 已是泛型：`branches[]` 数组、`resolveBranchId / getBranchDef / setProfileBranch / snapshotBranchesToRun / sanitizeSkillBranches` 均不限制分支条数，第三分支可直接被解析与清洗，**本批无需改装配层**。
- 营地 UI `skillPopupHTML / branchChips` 按 `branches.map` 通用渲染与点击，第三分支自动出现卡片与切换，**本批预计不改 UI 骨架**。
- 现行每个代表技能为 `original + 1 条 B 路线`；`activeBranchForSkill(skill)` 取当前分支定义，`effectiveCastSkill` 负责把分支改写为有效技能，`buffMods` 派生 Buff 词条，`skillDamageParts` 派生技能伤害。

#### B2 第三分支草案（4 条，互斥，营地可免费切换、进本锁定）

| 职业 | 技能 | 第三分支 ID | 方向 | 机制草案（复用既有系统，不新增模型） |
| --- | --- | --- | --- | --- |
| sorceress 法师 | `fireball` | `flame_core` 炽炎核心 | numeric 数值强化 | 火球基础伤害 +20%、爆炸半径 +15%；行为、弹道、灼烧均不变。 |
| paladin 圣骑士 | `holy_bolt` | `holy_judge` 圣光裁断 | mechanic 机制变化 | 曜光矢命中后在目标留下 2.5s 圣光残焰（复用 `m.burn` 字段、`holy` 元素），持续造成圣光伤害；不额外叠层。 |
| berserker 狂战士 | `bloodlust` | `blood_bargain` 嗜血转化 | conversion 功能转换 | 饮血 Buff 一半暴击几率转化为生命偷取（暴击词条减半，等量转 `lifesteal`），持续时长与其它词条不变。 |
| druid 德鲁伊 | `summon_wolves` | `wolf_pack` 群居凶牙 | mechanic 机制强化 | 召唤狼额外继承更高生命/伤害比例；**不增加召唤数量**，不突破既有同屏盟友上限。 |

> 说明：三方向（numeric / mechanic / conversion）为分支上的 `direction` 标注字段，供面板展示与后续图鉴归类；本批 4 条先覆盖 numeric×1、mechanic×2、conversion×1，其余技能的第三方向后续批次再补。

#### 改动文件（草案）

- `src/game/data/classes.js`：4 条第三分支定义（`id / name / direction / desc / 参数`），不改既有技能数值骨架。
- `src/game/world.js`：`effectiveCastSkill` 应用 numeric 分支伤害/半径；弹道命中处挂 holy 残焰；`buffMods` 落地转化分支词条；召唤段落地狼继承加成。
- `src/config/tuning.js`：跨分支共用的比例/时长阈值集中于此（分支个体倍率随分支定义，沿用现有技能配置习惯）。
- `skillBranches.js` / `ui.js`：预计不改；落地前复核泛型链路确可容纳第三分支。

#### 存档兼容

- 沿用 `profile.skillBranches[skillId]`，新分支 ID 为稳定字符串；旧档未选/缺省仍为 `original`，`sanitizeSkillBranches` 遇未知 ID 回退 original，不抛错；不改 `profile.version`。

* **验收检查项**


  * 三方向互斥，营地免费切换；进本后锁定，战斗内不可改。

  * 每个方向在技能详情面板有可读文案与数值对比；未知 / 旧档分支回退 original。

  * 功能转换方向不与既有开关 / 通道技能抢输入；触控 / 键鼠布局不冲突。

* **回滚方案**：删除第三分支定义与 UI 卡片；装配层回退，旧档分支字段被清洗回 original。

* **优先级**：P1（与 B1 同批或紧随其后）。

### B3. 机制型暗金 12–16 件（P1）

**目标**：从「固定数值词缀」升级为可感知玩法机制；每件注明适用流派、触发条件、内部冷却、不适用边界。

**落地状态（2026-12-25）**：**B3 全部 13 件已落地**。B3a 法师+圣骑 6 件 `ember_reaper / chain_relic / ash_veil / judge_circlet / retort_grip / sanctuary_signet`；B3b 狂战+德鲁伊+通用 7 件 `blood_ring / skull_splitter / giant_bane / pack_call / moss_carapace / spring_root / grab_line`。描述登记在 `itemEffects.js`，执行器在 `world.js`（对应 `fx*` 方法），数值/冷却/概率/半径集中在 `tuning.js` 的 `itemEffect.*`；燃烧叠层抽成 `applyBurnStack` 与火焰命中复用；`onAttack` 分发新增 `crit` 上下文与 `noItemEffect` 防递归开关；破甲层 `armorBreak`、狼临时强化 `packBoost*` 均为 run 内临时态，不进存档。核心自测 81/81，阶段 A 全套脚本通过，生产构建通过；浏览器运行态仍受既有冷启动卡点限制，记为未测。



* **结构要求**：挂 B0 注册表 `uniqueEffectId`；保留少量底材词缀作为底材强度；机制效果优先复用既有触发时机（击杀 / 受击 / 施法 / 攻击）与预留原子。

* **分布草案（每职业 ≥3 件，共 12 件 + 通用 1 件）**：机制全部复用既有触发桶（`onKill / onHurt / onCast / onAttack`）与既有状态/召唤系统；`onTick` 桶本轮不接线。

| 职业 | uniqueKey | 名称 | 底材 | 触发桶 | 机制草案 | 内部冷却 | 边界 / 复用 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 法师 | `ember_reaper` | 烬镰杖 | staff2 | onAttack | 火焰命中给目标叠 1 层燃烧（复用 `burnStacks`） | 400ms | 不追加直伤；Boss 叠层折算走 B1a 既有规则 |
| 法师 | `chain_relic` | 索魂法典 | staff1 | onKill | 击杀概率对周围敌人放一次小范围闪电伤（光元素 AoE） | 1500ms | 不串击杀链；半径/概率进 tuning |
| 法师 | `ash_veil` | 灰幕甲 | armor1 | onHurt | 受伤后短时全抗 + 移速（临时 Buff，复用 `addBuff`） | 6s | 脱战不叠加；数值有上限 |
| 圣骑 | `judge_circlet` | 裁断盔 | helm2 | onAttack | 神圣命中概率额外叠 1 层审判标记 | 500ms | 不制造标记外的额外爆发；复用 `applyHolyMark` |
| 圣骑 | `retort_grip` | 反伤护手 | gloves2 | onHurt | 受击反弹神圣伤害给周围近身怪（holy AoE） | 800ms | 不触发反伤击杀链 |
| 圣骑 | `sanctuary_signet` | 圣域戒 | ring0 | onCast | 施法后短时提升圣火/光环伤害（临时增伤 Buff） | 3s | 只增伤不改技能形态 |
| 狂战 | `blood_ring` | 嗜血战戒 | ring0 | onKill | 击杀叠 1 层血怒（复用 `addRage`） | 1s | 仅狂战生效；非狂战不叠层 |
| 狂战 | `skull_splitter` | 碎颅巨斧 | axe2 | onAttack | 暴击时附加按本次伤害比例的物理小伤 | 600ms | 非暴击不触发；比例进 tuning |
| 狂战 | `giant_bane` | 诛将战镰 | polearm2 | onAttack | 对 Boss/精英叠破甲层（独立运行时字段，减伤） | 1s | 普通怪不叠；层数/减伤有上限 |
| 德鲁伊 | `pack_call` | 群嚎鹿角杖 | staff2 | onKill | 击杀后存活狼获得临时攻击/生命强化 | 2s | 不加召唤数量；盟友上限不变 |
| 德鲁伊 | `moss_carapace` | 苔甲 | armor2 | onHurt | 按存活狼数回复主人生命（复用狼群协同口径） | 4s | 无狼不触发；回复有上限 |
| 德鲁伊 | `spring_root` | 春根靴 | boots2 | onKill | 击杀回复少量生命与法力 | 2s | 回复量进 tuning，不顶满 |
| 通用 | `grab_line` | 拾攫腰带 | belt1 | onKill | 击杀短暂提升寻宝/金币（临时 Buff） | 5s | 不与战力强绑定 |

* **改动文件（草案）**

  * `src/game/data/items.js`：13 条新暗金模板（稳定 `key`、`baseKey`、`ilvl`、底材词缀 `mods`、`uniqueEffectId`、`flavor`）；职业随底材 `classes` 限定，不另加字段。
  * `src/game/itemEffects.js`：`registerItemEffect` 登记各效果描述（桶、冷却、概率、半径、元素、标签）；执行器 handler 由 world 层注册。
  * `src/game/world.js`：`registerItemEffectHandler` 注册 13 个执行器，复用 `applyHolyMark / addRage / applyAoE / damageMonster / addBuff / addFloating / effect` 与盟友表；不新增第三套封装。
  * `src/config/tuning.js`：各效果冷却、概率、比例、数值上限集中放置。
  * `src/game/itemFactory.js`：无需改结构（已透传 `uniqueEffectId`、清洗未知 ID 为 null）；落地前复核图鉴/往返。
  * 掉落：新暗金自动进入 `UNIQUES` 按物等权重轮选，不新增保底计数；权重/掉落表不另抽随机数。

* **存档兼容**：新暗金以稳定 `uniqueKey` / `uniqueEffectId` 字符串存档；旧档不受影响；未知 `uniqueEffectId` 清洗为 null 并忽略，不报错；不新增数组下标主键，不改 `profile.version`。运行时破甲层/临时强化为 run 内临时态，不持久化。

* **验收检查项**

  * 每件暗金机制在自测桩上可触发并观测到明确反馈；数值有上下限与内部冷却；冷却未到期不重复触发。
  * 图鉴、对比、出售/熔炼、公共库往返正常；无缺失引用（底材、职业限制、效果注册）。
  * 固定种子掉落模拟：新暗金可被权重抽到、不长期不可见；不额外抽随机数。
  * 非对应职业/无召唤物/非暴击等边界按上表口径静默不触发。

* **回滚方案**：摘除新模板与效果注册、执行器映射；掉落池回退；已入旧档的新暗金由 `sanitizeItem` 保留底材、不报错。

* **优先级**：P1（B0 之后）。建议拆两批：**B3a** 法师+圣骑 6 件，**B3b** 狂战+德鲁伊 6 件（+通用腰带随 B3b）。

### B4. 套装断点 2 / 4 / 6 与狂战主题套（P1 / P2）

**目标**：套装断点向 2 / 4 / 6 靠拢：2 件建立方向，4 件形成机制，6 件完整流派奖励；部件不足不硬凑。

**落地状态（2026-12-25）**：**B4 第一批已落地**。四套 3 件雏形各补到 4 件（灰烬行者补 `ember_gloves`、亡灵审判补 `judge_boots`、狼主契约补 `wolf_pact_gloves`、烈焰法典补 `flame_code_ring`）；坚誓壁垒维持 4 件、断点由 2/3/4 改为 2/4；新增狂战 4 件雏形套 `blood_reaver`（血掠者：`reaver_axe / reaver_helm / reaver_armor / reaver_gloves`，2 件伤害%+吸血、4 件全技能+暴伤+生命%）。全部套装断点统一为 **2/4**，6 件完整奖励预留未发、不显示空奖励；断点结算与掉落池均为数据驱动，未改工厂/掉落结构。自测新增 4 条（6 套 24 件、2/4 逐级生效与脱件失效、狂战斧底材职业限定），核心自测 85/85，阶段 A 全套脚本通过，生产构建通过；浏览器运行态仍记未测。6 件完整奖励、套装专属机制、装备净变化比较留后续批次。

* **现行**：`emberwalker / deathjudge / wolf_pact / flame_code` 为 3 件 2/3；`oath_wall` 为 4 件 2/3/4；无狂战士独立套。

* **改动文件（草案）**


  * `src/game/data/items.js`：现有套装部件与断点奖励重排；缺部件套装补到 4 件（6 件奖励可先留预留位）；新增狂战主题套雏形（2 件方向 + 4 件机制，6 件预留）。

  * `src/game/itemFactory.js` / 套装结算：按 `bonuses[].pieces` 累计，支持 2 / 4 / 6 断点；部件键全局唯一。

  * `src/game/dropPolicy.js`：新部件进掉落池；图鉴按 `套装:部件` 记录。

* **存档兼容**：套装键与部件键保持稳定；旧档已穿戴部件在新断点下按件数重新计算奖励，不丢装备；不写新主键。

* **验收检查项**


  * 2 / 4 / 6 断点奖励逐级生效，脱件即失效；跨职业误用不生效。

  * 狂战套雏形可凑 2 件、4 件；6 件预留位不显示空奖励。

  * 套装对比在装备比较中提示当前断点与下一件进度。

* **回滚方案**：套装配置与断点结算回退；旧档部件保留，奖励按旧规则重算。

* **优先级**：P1（现有套装断点改造）；P2（狂战套 6 件完整奖励）。

### B5. 配套体验项（P1 / P2）

**B5-a 装备净变化比较（P1）**

**落地状态（2026-12-25）**：**B5-a 已落地**。`itemFactory.js` 新增只读派生 `diffItemStats(candidate, current)`（词条并集、涨/跌/持平/单边、剔除 reqReduction）；`ui.js` 装备详情对比块在原汇总行之外补充词条级净增减（↑ 绿 / ↓ 红 / 持平 灰，主属性不重复占行）；套装件显示"穿上后 a/b"推演与各断点"已激活 / 未激活（差 n 件）"；带全技能/职业技能或已注册专属机制的装备给出可读提示；无已装备或缺字段时安全回退。纯展示派生，无存档字段、不改装备写入与数值。自测新增 3 条纯函数断言，核心自测 88/88，阶段 A 全套通过，生产构建通过；浏览器对比块在 2026-12-25 无头复测中随装备详情正常渲染（净增减词条可见），无控制台报错。

* **目标**：在现行并列基础属性行之外，给出单件词缀净增减（↑ / ↓ / 持平）、套装断点进度、技能联动提示。

* **改动文件**：`src/game/ui.js`（比较行与提示）、`src/game/itemFactory.js`（汇总字段只读派生）；不改装备写入。

* **存档兼容**：纯展示派生，无存档字段。

* **验收**：待装备与已装备逐属性显示净变化；套装 / 技能联动有可读提示；面板缺字段安全降级。

* **回滚**：恢复现行并列行。

**B5-b 失败结算回顾（P2）**

**落地状态（2026-12-25）**：**B5-b 已落地**。`world.js` 运行时在三条致死/命中路径（不灭余烬前、狂战灰血前、普通命中）记录 `lastDamageElement` / `lastDamageAction`；当局 `run` 初始化 `lastDamageElement/Action` 与 `runDrops`（暗金/套装去重、上限 12）；死亡快照在既有 `source` 之外新增 `durationSec`（累计 `run.elapsed`）、`cause:{source,element,action}`、`drops`、`loadout`（已装备件名只读摘要）。`worldUtils.js` 新增纯函数 `formatDeathDuration(sec)`（分:秒，非数值/负数降级 0）与 `describeDeathCause(cause)`（来源 · 动作类型 · 元素，physical 不重复元素、缺字段安全降级；动作内部代码经标签映射为中文，未登记代码不在玩家文案外露，快照仍保留原值）；`ui.js` `renderDeath` 消费上述字段：统计行补"本局时长"，副标题按原因文案改写，新增"本局掉落"（按品质着色）与"本局装备"摘要块，无掉落/无装备时整块省略。全部为当局内存快照，不写长期存档、不改装备写入与数值。自测新增 4 条纯函数断言，核心自测 92/92，阶段 A 全套通过，生产构建通过；浏览器运行态 2026-12-25 无头七用例复测 `errors:[]` 通过（含死亡回营 / 刷新同槽，死亡屏渲染无报错），真机广告/支付/云端仍未测。

* **目标**：死亡屏补本局时长、失败原因细化（击倒来源 / 危险技能类型）、掉落清单回顾、装备构筑摘要；文案非羞辱性。

* **改动文件**：`src/game/ui.js` `renderDeath`、`src/game/world.js`（当局时长 / 掉落记录只读汇总）、`src/game/worldUtils.js`（时长 / 原因纯函数）。

* **存档兼容**：结算数据为当局内存，不写长期存档；快照字段均为新增，旧档读取时缺省安全回退。

* **验收**：死亡屏信息完整；回营地 / 再来一局不卡死；记录不进角色档。

* **回滚**：恢复现行死亡屏；删除快照新字段与两个纯函数即可。

## 6. 分批落地建议



1. **批 B0**：机制效果骨架与数据层（含自测）。

2. **批 B1+B2**：四职业流派原型与代表技能三方向符文。

3. **批 B3**：机制型暗金 12–16 件（可按职业拆两小批）。

4. **批 B4**：套装断点改造 + 狂战套雏形。

5. **批 B5**：装备比较与结算回顾（体验项收尾）。

每批开工前出美术缺口预案：优先复用 `shared/art` 的 `icons / vfx / characters / ui` 已入库资源，业务代码用稳定资源 ID 取图；新素材先放本子游戏 `art/incoming/`，再按 `tools/pipeline.mjs promote-art` 入库；未接线、未被 manifest / 代码引用的候选图不进版本库。本批流派 / 暗金若需新图标，清单随批次预案单列，确认后再生成。

## 7. 数值、性能与存档硬约束



* **数值**：伤害乘区、掉落权重、保底计数、货币常量集中 `config/tuning.js` / `config/game.json`；新效果先固定种子模拟，避免乘算膨胀；暴击 / 冷却 / 减伤 / 移速 / 召唤数量沿用既有软 / 硬上限。

* **性能**：不提高投射物（180）、特效（220）、同屏怪与召唤物既有上限；`lowPower` 降级策略保留；three.js 初始化失败回退 2D 兜底保留。

* **存档**：可持久化对象一律稳定 ID，禁止数组下标当主键；新字段只带默认值，不改已有稳定 ID；存档变更配套版本化迁移、迁移前备份与失败回滚。

* **工程**：保留既有输入层（键鼠 / 横屏触控）；新技能 / 效果不穿透暂停、面板、竖屏与加载拦截。

## 8. 总验收



* [ ] 四职业各 1 条流派原型可完整游玩，每职业 ≥2 种有效构筑。

* [ ] 代表技能三方向符文互斥、可营地切换、战斗内锁定。

* [ ] 12–16 件机制暗金可触发、有冷却上限与边界，图鉴 / 掉落 / 清洗往返正常。

* [x] 套装断点 2 / 4 逐级生效，狂战套雏形可凑 2 / 4 件；6 件奖励预留未发。

* [ ] 固定种子模拟下伤害 / 掉落 / 保底序列可复核，无乘算膨胀与无限触发链。

* [x] 全量 `selftest` 0 失败；四职业浏览器抽检无控制台错误（2026-12-25 无头七用例复测 `errors:[]`）；低性能降级与 2D 回退仍有效。

* [ ] 提交仅含本子游戏必要源码、配置、运行时素材、文档与自测脚本；`node_modules`、`dist/dist-zip`、打包产物、临时缓存、成片视频、凭证、未接线素材不入库。

## 9. 风险与回滚总览



| 风险                   | 缓解                                    |
| -------------------- | ------------------------------------- |
| 数值膨胀（装备 / 祝福 / 乘区叠加） | 效果常量进配置；固定种子模拟；沿用既有上限与钳制              |
| 机制效果散落战斗循环           | 统一走 B0 注册表分发，冷却 / 上限口径对齐祝福 procs      |
| 存档兼容破坏               | 新字段带默认值；稳定 ID；迁移前备份、失败回滚；旧档清洗不报错      |
| 内容量过大                | 代表流派先行，其余流派与新区域 / Boss / 祝福留 C / D 阶段 |
| 移动端性能                | 不提高同屏上限；保留降级策略；新特效走对象池与既有预算           |

## 10. 拍板口径（2026-12-25 按推荐默认值确认）

1. **流派选型**：认可 B1 表 —— 法师火焰爆发、圣骑神圣审判、狂战血战嗜杀、德鲁伊狼群召唤。
2. **三方向符文首批范围**：每职业 1 个代表技能（B1 核心技能），其余关键技能留后续版本。
3. **机制暗金分布**：法师 3–4、圣骑 3、狂战 3–4、德鲁伊 3、通用 0–1，总数 12–16；具体清单在 B3 批次预案中单列。
4. **套装断点**：现有套装断点改 2 / 4 / 6；6 件奖励本批只留预留位不显示空奖励；狂战主题套首批上 2 / 4 件雏形。
5. **B5 体验项**：装备净变化比较（P1）、失败结算回顾（P2）均已并入本批落地（见 B5-a / B5-b 状态）。
6. **前置遗留**：药引祝福结算缺陷已按方案 A 修复（见 `stage-a-report.md` 第 1 节）；`nature` 元素标签、首领冲锋与扇形弹幕预警已补入元素表与 Boss 前摇，不在 B0 夹带。