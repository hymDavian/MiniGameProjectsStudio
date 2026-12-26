# 14 · 多阵营框架抽象重构方案（2026-12-22）

> 状态：**F1—F5 已落地（2026-12-25）**。五族已登记 `src/config/factions/registry.js`，主菜单内嵌阵营条、阵营层存档与 `validateRegistry` 自检在跑。内容批次与玩法以 `15-version-roadmap-and-content.md` 现行进度为准。
> 下文 **§0.1 为重构前问题快照**（留存对照），勿当作当前源码描述。
> 配套内容规划见 `15-version-roadmap-and-content.md`。旧单族阶段的有效设计已恢复到 `docs/design/01–07、09、10、12`；旧开发计划、单族更新计划与归档快照已按文档清理移除（编号说明见 `docs/README.md`）。
> **2026-12-22 装备系统变更**：新设计 [17 · 装备跨局养成与合成系统](17-equipment-progression.md) 将战役装备/背包改为阵营层持久化，并移除图纸/铭刻/锻造；本文中凡涉及“图纸/铭刻/锻造”的旧描述，以 17 号文档为准（阵营归属仍为阵营层，槽位强化/材料仍为全局层）。

---

## 0. 问题与目标

### 0.1 重构前问题快照（2026-12-22 盘点，已大部分消除）

当前框架是按"玩家主控一定是人类铁冠、只有这一个主城、只有一份战役进度"写死的，耦合点主要在：

| 层 | 现状耦合点 | 位置（现状） |
|---|---|---|
| 配置 | `HERO_ARCHETYPES`（4 名人族英雄）、`UNIT_TYPES`（7 个人族兵种）、`TECH_LINES`、`SETTLEMENT_BUILDINGS`、`LEVELS`（9 关人族战役）全部挂在 `config/campaign.js`，没有阵营归属字段 | `src/config/campaign.js` |
| 存档 | 单键 `campaignSave` 一份进度：出战英雄 `hero`、待命 `standby`、通关 `cleared`、天赋 `talents`、圣物 `relics`、`meta.heroMastery / unitMastery / blueprints / studies / collection` 全混在一个对象里；没有按阵营分槽 | `src/systems/progress.js`、`src/config/campaignExpansion.js`（`freshMeta / normalizeMeta`） |
| 卡池/熟练 | `gacha.js` 的 `UNIT_KINDS` 写死人族兵种清单；`campaignCollection.js` 成就写死 `['guard','ranger','mage']`；`normalizeMeta` 里 `heroes=['guard','ranger','mage','lancer']`、兵种清单写死 7 个 | `src/systems/gacha.js`、`campaignCollection.js`、`campaignExpansion.js` |
| 运行时 | 世界对象 `world` 里主城、兵种、英雄、科技、经济口径默认人族；`campaign.js` / `randomBattle.js` / `randomBattleDevelop.js` 直接 import 人族配置表；英雄回退 `HERO_ARCHETYPES.guard` | `src/systems/campaign.js`、`randomBattle*.js` |
| 入口/界面 | 启动链 `startIronCrown()` 直接建人族世界；主界面没有"选阵营 / 选模式"的决策层，进度面板按人族主城信息呈现 | `src/ironCrown.js`、`src/ui/game/CampaignUi.js`、`RandomBattleUi.js` |
| 云存档 | `CLOUD_KEYS` 写死 `campaignSave / campaignBackup` 两个键 | `src/services/cloudSave.js` |

### 0.2 重构目标

1. **阵营成为一等数据**：所有英雄、兵种、建筑、科技、战役关卡、天赋、圣物、装备都挂在某个阵营定义下；运行时按"所选阵营"读取对应配置表，而不是 import 一张写死的人族表。
2. **存档按阵营隔离**：局外进度拆成"全局共享层 + 阵营独立层"；每个阵营有自己的通关、英雄熟练、兵种熟练、图纸、天赋、圣物、战役进度，互不串档。
3. **主界面决策流前置**：启动后进"主大厅 → 选阵营 → 选模式（战役 / 随机对战 / 演练）→ 选关卡/规则"，阵营选择决定加载哪套配置与哪份存档。
4. **消除人族特判**：凡是写死 `guard/ranger/mage/lancer`、人族兵种 id、人族主城/建筑外观的分支，都改成读阵营配置或走通用抽象；人族只是第一个注册进阵营表的阵营。
5. **保留现有操作口径**：继续指标式指挥（跟随 / 进攻 / 驻守 / 回城 / 分点支援），不引入框选编队、逐兵微操；本次只动框架与数据归属，不扩操作量。

### 0.3 明确不做（框架边界，内容见 15 号）

- 框架层不为某一族写死特判；**新阵营完整内容**按 15 号文档分批落地（荒野/亡骨/林间/熔岩已可玩或部分换皮待迭代），不在 14 号重复排期。
- 不重做战斗循环、寻路、渲染管线；只把配置来源与存档结构从"人族硬编码"改成"阵营抽象"。
- 不动平台接入、存档封装（`core/save.js` 的本地/云桥接能力保留）、APM、安全布局。
- 不做联网对战；随机对战仍是玩家 + AI 盟友 / AI 对手。

---

## 1. 顶层概念与命名

### 1.1 核心实体

| 概念 | 说明 | 现状对应 |
|---|---|---|
| **Faction（阵营）** | 一套可玩势力：英雄池、兵种池、建筑池、科技树、战役章节、招牌机制、配色与美术标识 | 现在默认就是"铁冠人类"，未显式建模 |
| **Hero（英雄）** | 归属某阵营；技能三槽 + 被动/光环 + 大招；熟练与招募记在阵营层 | `HERO_ARCHETYPES` |
| **Unit（兵种）** | 归属某阵营；攻防类型、标签（前排/远程/机动/治疗/攻城/空中/两栖）、成本、训练秒、解锁前置 | `UNIT_TYPES` |
| **Building（建筑）** | 归属某阵营；生产/城防/经济/功能类，体型、血量、落成外观、科技挂接 | `SETTLEMENT_BUILDINGS` |
| **Tech（科技节点）** | 归属某阵营的三线树（军备/城防/民生 或阵营自命名），成本、工期、前置、落成效果 | `TECH_LINES` |
| **Campaign Chapter（战役章节）** | 归属某阵营的关卡序列；关卡目标、波次、地形锚点、解锁条件 | `LEVELS` |
| **Neutral（中立）** | 不归属任何阵营：野怪族群、中立商店/营地/泉水/野怪营地，全阵营共享 | `NEUTRAL_FACTIONS / NEUTRAL_MONSTERS`、`MARKET/MERCENARY/SPRING_RULES` |
| **Meta（局外成长）** | 分全局层与阵营层（见 §3） | `freshMeta / normalizeMeta` |

### 1.2 阵营标识约定

- 每个阵营有稳定 `factionId`（小写蛇形，如 `iron-crown`、`wild-clan`、`bone-legion`…），**上线后不变**，存档与配置都用它索引。
- 英雄 id、兵种 id、建筑 id 在阵营内唯一；跨阵营允许重名 id（取用时始终带 `factionId` 前缀解析，见 §2.3）。
- 中立内容用保留命名空间 `neutral`，不参与阵营存档。

---

## 2. 配置层抽象

### 2.1 目录与文件重组（建议）

现状 `config/campaign.js` 是一张人族大表，重构后拆成"阵营注册表 + 各阵营配置 + 共享规则"：

```
src/config/
  factions/
    registry.js              # 阵营注册表：factionId → 阵营定义入口、解锁条件、排序、是否可用
    ironCrown/               # 现有人族（铁冠）原样搬入，字段补 factionId
      heroes.js              #   原 HERO_ARCHETYPES
      units.js               #   原 UNIT_TYPES / MIX_KINDS / 攻防标签
      buildings.js           #   原 SETTLEMENT_BUILDINGS / 聚落环规则
      tech.js                #   原 TECH_LINES / KEEP_UPGRADES / 升级规则
      campaign.js            #   原 LEVELS 九关
      talents.js             #   原 TALENT_TREE
      relics.js              #   原 RELICS（阵营专属圣物部分）
      flavor.js              #   名称、称号、配色、旗帜、简介、默认纲领
  shared/
    combat.js                # 攻防类型克制表、射程/对空判定、野怪数值基线（全阵营共享）
    neutral.js               # 中立野怪、中立建筑规则（现 neutralMonsters / MARKET/MERCENARY/SPRING）
    economy.js               # 金木石粮口径、工人/编制/口粮规则（阵营可覆盖差值）
    ui.js                    # 通用面板文案、布局、通用消耗品
  campaignExpansion.js       # 全局 Meta 结构、槽位强化、军功阶、装备池（全局共享部分）保留在原处
```

> 落地顺序建议：先不动文件物理位置，先在 `registry.js` 里把人族表包一层阵营定义；跑通后再按上面目录拆分，避免一次性大搬家打断可运行版本。

### 2.2 阵营定义结构（数据契约初稿）

```js
// registry.js
export const FACTION_REGISTRY = [
  {
    id: 'iron-crown',
    name: '铁冠人类',
    title: '铁冠之下',
    brief: '均衡稳健的人族城邦，工事与步兵成熟。',
    order: 1,
    playable: true,
    locked: false,                 // 后续阵营可按通关条件/卡池解锁
    unlock: { type: 'default' },   // 或 { type:'campaign-clear', faction:'iron-crown', level:9 }
    palette: { primary: '#3d6ea5', banner: '#c9d6e8', ... },
    config: () => import('./ironCrown/index.js'),
    // 阵营招牌机制标识（机制实现挂在运行时扩展点，见 §5.4）
    signature: { id: 'fortification', name: '工事体系' },
  },
  // { id: 'wild-clan', ... }   // 后续阵营插槽，框架先占位
];
```

每个阵营配置入口聚合本族内容：

```js
// ironCrown/index.js
export default {
  factionId: 'iron-crown',
  heroes: { /* 原 HERO_ARCHETYPES，每条补 factionId */ },
  units: { /* 原 UNIT_TYPES */ },
  unitList: [ /* 原 MIX_KINDS，带解锁前置 */ ],
  buildings: { /* 原 SETTLEMENT_BUILDINGS */ },
  tech: { lines: [/* 原 TECH_LINES */], keepUpgrades: [/* 原 KEEP_UPGRADES */] },
  campaign: { chapters: [/* 原 LEVELS */] },
  talents: [/* 原 TALENT_TREE */],
  relics: [/* 原 RELICS 阵营专属 */],
  defaults: { start: { gold, wood, workers }, plan: 'balanced' },
};
```

### 2.3 解析规则（消除写死 import）

- 运行时持有当前 `factionId`，通过 `getFaction(factionId)` 取阵营定义；英雄/兵种/建筑一律用 `resolveHero(factionId, heroId)`、`resolveUnit(factionId, unitId)` 这类解析器取表，查不到回退到阵营默认值，而不是 `HERO_ARCHETYPES.guard` 写死。
- 全局共享内容（中立野怪、克制表、通用装备、消耗品）从 `shared/` 读，不挂阵营。
- 卡池/成就/熟练里出现的"英雄清单、兵种清单"必须从阵营配置动态枚举（`Object.keys(faction.heroes)`），禁止再写死 `['guard','ranger','mage']`。
- 配置校验启动时跑一遍：阵营内 id 唯一、技能 kind 有实现、建筑有外观回退、关卡引用的兵种/科技存在；缺项在自检里报错，不静默放行。

### 2.4 兵种与战斗字段扩展（为多族留的通用槽位）

现有 `UNIT_TYPES` 字段补通用标签（人族先填，后续族沿用）：

| 字段 | 用途 | 现状 |
|---|---|---|
| `factionId` | 归属阵营 | 缺，补 |
| `role` | 前排 / 远程 / 机动 / 治疗 / 攻城 / 空中 / 两栖 / 工人 | 部分行为散落在 flying/swim/healer 标记，显式化 |
| `attackType` | 普通 / 穿刺 / 破甲 / 攻城 / 魔法 | 缺，补克制表键位 |
| `armorType` | 轻甲 / 重甲 / 无甲 / 建筑 / 空中 | 缺，补 |
| `antiAir` / `flying` / `swim` / `heal` | 现有能力标记保留 | 已有 |
| `unlock` | 科技前置（建筑/科技 id） | 现有 MIX_KINDS 口径并入兵种定义 |

攻防克制系数表放 `shared/combat.js`，全阵营共用；阵营可在自己配置里覆写个别系数（如亡灵对甲类加成）。

---

## 3. 存档层抽象（按阵营隔离）

### 3.1 存档结构重构

现状单键 `campaignSave` 混装。重构为 **全局层 + 阵营层** 两段，本地键命名空间区分：

```
localStorage
  pm:<project>:metaGlobal          # 全局共享层（跨阵营通用）
  pm:<project>:faction:<factionId>  # 阵营独立层（每族一份）
  pm:<project>:audioSettings       # 系统设置，保持现状
```

#### 全局层 `metaGlobal`（跨阵营共享，不随阵营清空）

```js
{
  version: 3,
  selectedFaction: 'iron-crown',      // 上次选用阵营
  materials: 0,                      // 强化材料（通用货币，或按阵营拆分时再定）
  rank: 0,                            // 军功阶（全局 or 阵营，评审定，建议阵营层）
  slotUpgrades: { weapon:0, armor:0, trinket:0 },  // 装备槽位强化（全局共享 or 阵营，评审定）
  collection: { title, totals, levels, history },    // 战史/称号（可全局汇总各阵营）
  settings: { tutorialDone },
  gacha: { pity, total, history, ops },             // 卡池保底（全局 or 阵营，评审定）
}
```

#### 阵营层 `faction:<factionId>`（每族独立，互不串档）

```js
{
  version: 3,
  factionId: 'iron-crown',
  hero: 'guard',                      // 出战英雄
  standby: '',                        // 待命英雄
  officerRole: 'guard',
  medals: 0,                          // 本族战勋
  cleared: [],                        // 本族已通关关卡 id
  unlocked: 1,                        // 本族战役解锁进度
  talents: [],                        // 本族天赋
  relics: [],                         // 本族圣物
  threat: 0, runs: 0, bestTime: 0, lastLevel: 1,
  meta: {
    heroMastery: { /* 仅本族英雄 id → 熟练 */ },
    unitMastery: { /* 仅本族兵种 id → 熟练 */ },
    recruited: [/* 本族已招募英雄 */],
    blueprints: [/* 本族图纸 */],
    studies: { /* 本族英雄进修 */ },
    highestThreat: 0,
  },
}
```

### 3.2 迁移与兼容（旧档不丢）

- 首启检测旧 `campaignSave`：存在则整体迁入 `faction:iron-crown` 阵营层，全局层取走通用字段；迁完保留旧键只读备份（沿用现有 `campaignBackup` 健康备份口径），不删玩家数据。
- `normalizeMeta` / `sanitize` 改为接收 `factionId`：熟练、招募、进修、图纸按阵营清单白名单过滤，旧档里不属于本族的 id 丢弃或挂到全局未归属区，不写进阵营层。
- 存档版本号 `version` 递增；缺字段按默认补，新旧档可读，不因结构差异清档。

### 3.3 存档访问接口（替换现状 `progress.js` 单例）

现状 `getSharedProgress()` 全局一份。重构为：

```js
// 新 progress 服务（建议 systems/progressService.js 或 config 层）
loadGlobalMeta() / saveGlobalMeta(meta)
loadFactionMeta(factionId) / saveFactionMeta(factionId, data)
getFactionProgress(factionId)      // 全局 + 本族层合并后的只读视图
switchFaction(factionId)           // 切阵营：换出战英雄/战役进度/熟练上下文
resetFaction(factionId)            // 谨慎：清空某族进度（二次确认，仅本地）
```

- UI 与系统只通过上述接口读写，不再直接 `loadJson('campaignSave')`。
- 云存档键列表改为动态：`metaGlobal` + 每个已存在的 `faction:<id>` 键 + 系统设置；`cloudSave.js` 的 `CLOUD_KEYS` 从枚举写死改为读取当前本地存档键集合。

### 3.4 哪些成长归全局、哪些归阵营（待评审拍板）

| 成长项 | 建议归属 | 理由 |
|---|---|---|
| 战役通关、出战/待命英雄、英雄熟练、兵种熟练、天赋、圣物、图纸、进修、威胁等级 | **阵营层** | 不同族玩法不同，熟练不该跨族继承 |
| 强化材料、军功阶、槽位强化、卡池保底 | **评审定**：建议材料/保底全局，军功阶与槽位强化阵营层 | 材料是通用货币；数值强化若全局会让新族起步过强 |
| 战史、累计战绩、称号、近 N 场记录 | **全局汇总**，明细按阵营留存 | 称号是跨族展示 |
| 教程完成度、音频设置 | 全局 | 系统偏好 |

---

## 4. 入口与主界面决策流

### 4.1 现状

`main.js → startIronCrown()` 直接建人族世界，界面进入即人族战役/随机对战，没有阵营与模式选择层。

### 4.2 新启动流

```
启动 → 加载全局 Meta → 主大厅（最后选用阵营 + 模式入口）
        │
        ├─ 阵营选择页：阵营卡片（立绘/配色/简介/解锁状态/出战英雄/战役进度）
        │     选中 → 读该族阵营层存档 → 进入该族上下文
        │
        ├─ 模式选择：
        │     ├─ 战役（该族章节关卡列表，按 unlocked/cleared 置灰）
        │     ├─ 随机对战（选阵营 + 对手/盟友数量/地图规则，见 §6）
        │     └─ 演练/试练场（当前 drillSystem，用所选阵营配置）
        │
        └─ 局外大厅：英雄/熟练/天赋/圣物/装备/图纸/卡池（按当前阵营层呈现）
```

### 4.3 界面要点

- **阵营卡片**：阵营名、称号、招牌机制一句话、出战英雄头像、战役通关进度、解锁条件；未解锁阵营灰显并标注条件。
- **模式与阵营解耦**：战役强绑定所属阵营；随机对战允许"选任意已解锁阵营出战"，AI 盟友/对手阵营由规则配置（可同族人族镜像，或后续族）。
- **大厅数据随阵营切换刷新**：英雄名册、兵种图鉴、天赋/圣物页、卡池招募都读当前阵营层；切阵营不丢全局层。
- **返回链路**：对局结束 → 结算（写入当前阵营层）→ 回大厅（可换阵营/换模式）。
- 现有 `CampaignUi / RandomBattleUi / DrillUi` 保留为各模式的局内界面；新增一层"大厅 + 阵营选择"壳，模式界面从壳接收 `factionId` 与规则参数。

### 4.4 启动链改造（对应现状代码）

- `ironCrown.js` 的 `startIronCrown()` 拆为：`bootShell()`（主大厅/阵营/模式路由）+ `startCampaign(factionId, levelId)` + `startRandomBattle(factionId, options)` + `startDrill(factionId)`。
- `GameApp` 组装时注入当前阵营定义与合并后的进度视图，而不是 import 人族配置直接建世界。

---

## 5. 运行时抽象（world / 系统 / AI）

### 5.1 世界对象带阵营上下文

`world` 初始化时写入：

```js
world.faction = { id: 'iron-crown', config: <阵营定义> }
world.neutral = <中立规则引用>
world.progress = <本族阵营层只读视图>
```

兵种生成、英雄生成、建筑落成、科技排程、经济产出都从 `world.faction.config` 取表；中立单位从 `world.neutral` 取。

### 5.2 系统改造清单（去掉人族直连）

| 现状系统 | 改造点 |
|---|---|
| `campaign.js`（战役主控） | 去掉直 import `HERO_ARCHETYPES/UNIT_TYPES/TECH_LINES/SETTLEMENT_BUILDINGS`；改读 `world.faction.config`；关卡序列从阵营 `campaign.chapters` 取 |
| `campaignRoster.js`（英雄名册/切换/熟练） | 英雄清单动态枚举；熟练按阵营层 `meta.heroMastery`；招募试炼对象从本族未招募英雄取 |
| `gacha.js`（卡池） | `UNIT_KINDS` 从本族兵种清单生成；卡池英雄从本族可招募英雄取；保底写入全局或阵营层（按 §3.4 结论） |
| `campaignCollection.js`（成就/称号） | 成就条件按阵营配置声明，不写死英雄 id；跨族称号汇总全局战史 |
| `randomBattle.js / randomBattleDevelop.js / randomBattleEconomy.js / randomBattleHeroes.js / randomBattleOrders.js` | 玩家方配置读所选阵营；敌方/盟友兵种表从阵营或中立敌方模板解析；科技线复用所选阵营 `tech` |
| `workerEconomy.js` | 经济口径走 `shared/economy.js`，阵营覆盖差值；工人/口粮规则不写死人族数值 |
| `heroCombat.js / projectiles.js / drillSystem.js` | 技能 kind 实现保持通用；技能表来自阵营英雄定义；去掉通用突进等残留人族特判（如有） |
| 渲染/美术（`world/unitArt.js`、`heroArt.js`、`structureArt.js`、`adapters/*`） | 外观解析带阵营标识；缺阵营资产时回退程序化/共享兜底，不再绑死人族贴图名 |

### 5.3 敌方与 AI 阵营化

- 战役敌方：现状是人族敌军模板（步卒/弓手/重卒/医疗/飞行）。抽象为"敌方阵营模板"，可挂在关卡配置上；首版敌方仍用人族敌对配色，但数据走独立模板表，便于后续出新族敌方。
- 随机对战 AI：盟友/对手各自有 `factionId`（或镜像模板），出兵、科技、守备按各自配置；AI 性格（莽推/龟守/运营/侦察）作为独立维度，不与阵营绑定。

### 5.4 阵营招牌机制扩展点（插槽先行）

每族一条招牌机制，用统一扩展点挂接，避免新族改主循环：

- 机制声明在阵营 `signature`（id/名/参数）。
- 运行时按 `signature.id` 注册钩子：经济结算、单位生成、攻击受击、光环、技能施放、建筑落成等节点留 `hooks` 调用位。
- 人族首版机制 `fortification`（工事体系）；后续如氏族"血怒/图腾"、亡灵"尸体池/瘟疫"、森林"隐身/扎根"、熔岩"攻城器械"都以钩子接入，不改通用战斗循环。

### 5.5 配置驱动的 UI 文案

- 面板里"兵营/马廐/船坞"等阵营建筑名、兵种名、技能名、纲领名全部读阵营配置；界面组件不写死人族名词。
- 阵营配色（旗帜、主色、血条/选中圈）从 `palette` 取，CSS 变量按阵营注入。

---

## 6. 随机对战的阵营化预留

- 开局选项增加：**出战阵营**（已解锁列表）、盟友阵营/数量、对手阵营/数量、地图类型、资源档、胜负条件。
- 玩家方世界按所选阵营建主城、兵种、科技；AI 方按其模板配置。
- 中立点位（矿/林/关隘/商店/营地/泉水/遗迹/野怪）全阵营共享，规则不变。
- 对战存档只写结算结果（胜场、战绩、熟练增减）进对应阵营层，不存整局世界（沿用现状局内局外分离）。

---

## 7. 重构阶段拆分（框架先行，不排具体日期）

> 原则：每阶段结束都保持一个可运行版本，`project.check(fast)` + 真实启动链自测通过。

### 阶段 F1：配置注册表与解析器（不动存档与界面）

- 建 `factions/registry.js`，把现有人族表包成第一个阵营定义。
- 实现 `getFaction / resolveHero / resolveUnit / resolveBuilding / resolveTech` 解析器。
- 系统侧把最直接的直 import 改为走解析器；自检枚举阵营内容完整性。

### 阶段 F2：存档分层与迁移

- 拆全局层 / 阵营层结构，新存档服务接口落地。
- 旧 `campaignSave` 迁移到 `faction:iron-crown`，云存档键动态化。
- 熟练/招募/图纸按阵营白名单过滤。

### 阶段 F3：原主界面内嵌阵营切换（已落地，不另起独立模式页）

- 保留原有主菜单与战役/随机/演练三条入口逻辑不变；在主菜单按钮区上方内嵌阵营选择条。
- 切阵营发 `faction:select` 事件，重取该阵营进度视图并写回应用上下文；战役/对战/演练按原有流程进入各自大厅或开局。
- 不新增覆盖主菜单的独立模式选择页。

### 阶段 F4：运行时去人族特判

- world 带阵营上下文；兵种/英雄/建筑/科技/经济/外观全部走阵营配置。
- 敌方模板表抽象；AI 性格与阵营解耦；招牌机制钩子位落地。
- 渲染外观解析带阵营标识与兜底。

### 阶段 F5：校验、回退与文档对齐（已落地）

- 启动配置校验：`registry.js` 的 `validateRegistry()` 汇总阵营/英雄/兵种 id 重复、缺名、缺成本、缺技能槽；自检观察项 `faction.registry` 暴露结果。
- 缺资产兜底：解析器查不到时回退默认阵营/首名免费英雄，不写死人族 id；旧档 sanitize 缺字段补默认。
- `project-index.json` 由 `scripts/gen-project-index.mjs` 重新生成，新模块已登记。
- 新增阵营接入清单见 `16-faction-onboarding-checklist.md`。

> 现行：`resolveBuilding / resolveTech` 已在 `registry.js` 落地；随机战招兵按阵营配置枚举；**五族**战役/随机共用解析链。仍留作后续迭代：敌方模板表与 AI 性格彻底解耦；阵营专属外观/程序化兜底。

---

## 8. 风险与取舍

| 风险 | 应对 |
|---|---|
| 一次性大搬配置容易打断可运行版本 | F1 先包注册表不改物理位置；拆分后置；每阶段保可运行 |
| 旧存档迁移丢进度 | 迁入前保留旧键只读备份；sanitize 缺字段补默认；迁移有自检读数核对 |
| 外观绑死人族贴图，新族无素材 | 渲染解析带阵营标识 + 程序化/共享兜底；新族资产缺口单列（见 15 号文档） |
| 全局/阵营成长归属拍板影响存档结构 | §3.4 列建议项，评审先定归属再落 F2，避免二次改存档 |
| 招牌机制钩子过度设计 | 先只留经济/生成/受击/光环/技能几个确定节点，后续族按需加钩子 |

---

## 9. 决策点结论（按文档推荐默认推进）

1. **全局归属**：材料、军功阶、槽位强化、卡池保底、战史称号归全局层；出战英雄、通关、天赋、圣物、战勋、本族熟练、图纸、进修归阵营层。已在 `progressService.js` 落地。
2. **配置拆分节奏**：先包注册表不搬物理位置；人族英雄/兵种迁入 `factions/ironCrown/`，`config/campaign.js` 保留兼容再导出；后续族再按同一目录拆。
3. **敌方模板**：本轮未独立抽象敌方模板表，敌方仍沿用现有中立怪/敌对配色；数据读取已走阵营解析，下一轮再拆敌方模板。
4. **招牌机制钩子**：本轮只留配置位（`signature`），运行时钩子位随新族玩法再挂；不提前过度设计。
5. **解锁方式**：`unlock` 字段预留 `default / campaign / gacha` 三种；现有人族默认解锁，新族按后续版本规划选择。
