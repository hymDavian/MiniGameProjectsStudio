# 《暗黑回响》更新设计稿 · 40级后副属性 + 狂战士分支调整 + 主题地形 + 玩家公共库

> 状态：**策划设计 v2 · 已按用户 2026-12-18 拍板定稿，并已完成 D1–D6（阶段 A）代码落地与构建自测**
> 范围：仅 `minigames/anheihuixiang/`（H5）。公共平台、渠道目录、其他子游戏不动。
> 需求来源：用户本轮 6 条方案（原文有两个「③」，本稿重排为 D1–D6）：
> - D1 ① 40 级后升级技能点改为副属性加点（角色面板入口 + 悬浮窗 + 最终 10 项清单 + 余烬币洗点）
> - D2 ② 狂战士「狂战斧」扩大影响范围与角度
> - D3 ③ 狂战士「双刃剑」提高血量消耗（按挥击扣一次）
> - D4 ③ 狂战士「伤害转化」需要消耗蓝量（按普攻命中扣）
> - D5 ④ 场景地形主题视觉差异化（不再都是树林 + 蓝色水域）
> - D6 ⑤ 玩家公共库（跨角色共享仓库，存入方式同角色仓库）

---

## 0.1 用户拍板结论（已锁定）

| # | 决策项 | 拍板结论 |
| --- | --- | --- |
| 1 | 副属性清单与数值 | 选中 **10 项**：`体魄、灵泉、铁壁、抗性、气息、重击、猎首、嗜血、轻身、寻宝`；每点数值/上限按下方 1.2 表执行。上限合计 91 > Lv99 总池 59，后期仍需取舍 |
| 1b | 洗点 | **消耗余烬币**（不走金币、不免费）；全量重置、全额返还，见 1.4.2 |
| 2 | 狂战斧 | 确认按推荐方案：**以玩家为顶点、朝普攻方向张开的 110° 扇形**，半径 = 普攻距离 + 90（+5/级），倍率 55% 不变 |
| 3 | 双刃剑 | 自损按**挥击**结算：每次挥击只扣一次 4% 最大生命（多目标不叠加），其余不变 |
| 4 | 伤害转化 | 蓝耗按**普攻命中**结算：每次挥击命中至少 1 个目标扣 4% 最大法力（最低 1，多目标只扣一次），蓝尽自动关闭；关闭开关不耗蓝 |
| 5 | 地形 | **接受分两步**：阶段 A 纯代码/配置先上线三主题差异，阶段 B 新美术在阶段 A 验收后另排 |
| 6 | 公共库 | **不允许直接出售**（需先取回背包）；**不解除职业限制**（仍走 `canEquip`）；容量固定 60 格，**不吃**角色仓库扩容权益 |

> 未在拍板中提及的细项按本稿既定默认执行（如狂战斧不检查墙体视线）；仍待定的次要事项集中在文末 §10。

---

## 0. 现状核对（以当前源码为准）

| 项 | 现状事实 | 位置 |
| --- | --- | --- |
| 等级与技能点 | `maxLevel = 99`（`game.json` 覆盖了 tuning 回退值 50）；总技能点 = `1 + (level-1) × 1`；四职业技能各 `maxRank = 10`，合计 40 点 | `src/config/game.json` → progression、`src/game/data/classes.js`、`src/game/player.js` |
| 40 级后的溢出 | 40 级恰好可点满 40 个技能等级；41–99 级累计 **59 点**没有任何技能可点，只能躺在 `profile.skillPoints` 里（旧档 `sanitizeProfile` 按 `totalSkillPointsForLevel - spent` 重算） | `player.js:459`、`classes.js:336` |
| 余烬币 | 账号级钱包（`payments.js` `state.wallet`，`currency/ember`）。获取：激励广告 30/次（每日 10 次）、233 内购。价格锚点：余烬祝福 30、额外祝福 20、仓库扩容 120、角色槽 200、随机高阶符文 80、铸造 60、满孔 90、随机打孔 30、固定低阶符文 10。本地渠道目录 `LOCAL_EXCHANGES / LOCAL_SERVICES`；233 渠道目录来自服务器 `GetCatalogAsync`，消费走 `ExchangeAsync(code, requestId)` | `payments.js:28-93, 231-287, 379-410`、`world.js:2691, 3410-3456, 3458-3574` |
| 狂战斧 | 被动分支：近战普攻命中主目标后，对**主目标周围** `半径 = 70 + 4×回旋斩等级`（1 级 74、10 级 110）内全部怪物分裂 55% 物理伤害（无目标上限、可被护甲减免）；实际判定是圆形，无角度；只有表现 `axe_sweep` 用了 `arc: 1.2` 弧度（≈69°） | `world.js:6232-6244`、`tuning.js:296-298` |
| 双刃剑 | 开关 Buff：`+18+2×等级` 增伤；普攻每次命中**每个目标**扣 `2.5% 最大生命`（不致死，最低留 1 HP），并给本次普攻附加 `2.5% 最大生命` 的物理伤害。仅覆盖近战普攻路径 | `world.js:5150-5155, 5176-5183`、`tuning.js:293-294` |
| 伤害转化 | 开关 Buff：开启消耗 `battle_cry` 的 15 法力一次，之后**无任何持续消耗**；防御归零（仅物理承伤按 0 防御算）；普攻物理转目标抗性最低的元素；最终伤害 ×1.9。另有一个小问题：通用施法扣蓝发生在分支判断前，**关闭开关也会扣 15 蓝**，蓝不足时甚至关不掉 | `world.js:5341-5392, 6247-6262, 6616-6714, 6858-6862` |
| 地形主题 | 三个自然风景包都由同一个 `makeForestPack` 生成：共用同一套草地/泥土/湖面贴图、同一份 WC3 绿色草地 atlas、同一套装饰权重（树/灌木/岩/萤火），**只有 palette/fog/glow 颜色不同**；3D 渲染器又把 `deepColor` 统一 lerp 向 `#0a2138`（蓝黑色），fallback 贴图也硬编码为 forest | `dungeonLandscape.js:20-78`、`renderer3d.js:1107-1375` |
| 仓库 | 仓库是**每个角色档案内部**的 `profile.stash`（一般仓库 60 格，余烬扩容 +30 属角色权益）；堆叠材料在角色自己的 `stackInventory` | `player.js:30-32, 864-890`、`world.js:536-541` |

---

## D1. 40 级后副属性加点系统（含余烬币洗点）

### 1.1 目标与规则

- **不改固定设计**：四技能 `maxRank = 10` 不变，不再出现可升的技能。
- 41 级起，每级升级不再发「技能点」，改为 **1 点「副属性点」**；40 级及以前规则完全不变。
- 点数公式（单一真源，不单独存未分配计数，避免漂移）：
  - 技能点总池 = `1 + (min(level, 40) - 1) × skillPointsPerLevel`（Lv40 = 40 点，刚好点满）
  - 副属性总池 = `max(0, level - subAttrStartLevel) × subAttrPointsPerLevel`（`subAttrStartLevel = 40`、`pointsPerLevel = 1`）
  - Lv99 时副属性总池 = **59 点**
  - `已分配 = Σ profile.subAttributes[key]`，`剩余副属性点 = max(0, 总池 - 已分配)`
- **旧档迁移自动完成**：旧档 41 级以上的 `skillPoints` 按旧公式多出来；新 `sanitizeProfile` 把技能点上限压到 40 级池后，溢出部分自然变成未分配的副属性点（例：Lv50 全技能满级旧档 → `skillPoints = 0`，副属性剩余 10 点）。`profile.version` 5 → 6，`subAttributes` 缺失时默认 `{}`。
- 加点时机：与技能点一致，**营地与地牢内都可分配**；在地牢内分配后立即 `refreshStats(run, true)` 生效（战斗内仅技能分支锁定，副属性不属于分支）。
- **洗点**：消耗**余烬币**，完整规则见 1.4.2「洗点设计」；不提供免费洗点，也不消耗游戏内金币。

### 1.2 副属性最终清单（已定稿，10 项）

> 仅以下 10 项进入实现与配置；上一版未选中的候选（锋刃、鹰眼、回春、疾攻、咏唱、破魔、敛财、博闻、药效、灵视）**全部不上线**：不在 `SUB_ATTRIBUTES` 定义、不在 `game.json` 生成旋钮、不出现在面板。
>
> **容量提示**：10 项上限之和 = 10+10+10+10+5+10+10+6+10+10 = **91 点**，而 Lv99 总共只有 **59 点**，无法全部点满（例如拉满 5 项 10 点类 + 1 项 6 点类 + 3 点余量 = 59，意味着要放弃约 1/3 的项）。这是有意的取舍设计，而不是数值失误：副属性是「选流派」而不是「全都要」。

| 分组 | 候选 ID | 名称 | 每点效果 | 上限 | 满点合计 | 生效属性键 / 实现说明 |
| --- | --- | --- | --- | --- | --- | --- |
| 生存 | `vitality` | 体魄 | 最大生命 **+2%** | 10 | +20% | `lifePercent`，沿用现有百分比汇总与上限 |
| 生存 | `spirit` | 灵泉 | 最大法力 **+3%** | 10 | +30% | `manaPercent`，现有 `maxMana = round((maxMana + mana) × (1 + manaPercent/100))` |
| 生存 | `iron_skin` | 铁壁 | 防御 **+2.5%** | 10 | +25% | `defensePercent`，现有 `defense = round(defense × (1 + enhancedDefense/100 + defensePercent/100))` |
| 生存 | `resilience` | 抗性 | 全元素抗性 **+1%** | 10 | +10% | `allRes`，沿用 75% 上限 |
| 生存 | `breath` | 气息 | 跑动体力上限 **+2% 最大生命** | 5 | +10% 最大生命 | 新统计量 `sprintStaminaLifeRatioBonus`（百分点，累加到体力比例）：体力上限 = `maxLife × (sprintStaminaMaxLifeRatio + bonus/100)`；基础 0.5 → 满点 0.6（体力总量 +20%）。把 `world.js` 4 处 `stats.maxLife * TUNING.player.sprintStaminaMaxLifeRatio`（3695/4413/4926/8432 行）收敛为共享 `sprintStaminaMax(stats)` |
| 进攻 | `brutality` | 重击 | 暴击伤害 **+4%** | 10 | +40% | `critDamage`（基础 50，即 200% → 240% 暴伤倍率） |
| 进攻 | `slayer` | 猎首 | 对首领 / 精英伤害 **+2%** | 10 | +20% | `bossDamage`（现逻辑同时覆盖 Boss/精英/冠军） |
| 进攻 | `bloodthirst` | 嗜血 | 吸血 **+0.5%** | 6 | +3% | `lifesteal`，沿用 25% 上限 |
| 功能 | `agility` | 轻身 | 移动速度 **+0.6%** | 10 | +6% | `moveSpeed`，沿用 90 上限 |
| 功能 | `fortune` | 寻宝 | 魔法装备寻找 **+3%** | 10 | +30% | `magicFind`，无硬顶，仅加词缀掉落 |

**职业倾向建议（仅引导文案，不限制选择）**：
- 狂战士：优先 重击、嗜血、轻身（配合高血自损与近战频率）；
- 法师 / 德鲁伊：优先 灵泉、寻宝；
- 圣骑士：优先 铁壁、抗性、体魄；
- 通用：寻宝、轻身、猎首、体魄。

### 1.3 数据与结算

- 新增模块 `src/game/subAttributes.js`（对齐 `floatingCategories.js` 的独立模块做法）：
  - `SUB_ATTRIBUTES`：上述 10 项定义 `{ id, name, desc, maxPoints, stat, perPoint, format, group }`
  - `SUB_ATTR_RESPEC_CODE = 'subattr_respec'`、`SUB_ATTR_RESPEC_FALLBACK_COST = 50`（仅本地渠道兜底价，见 1.4.2）
  - `totalSubAttrPoints(level)`、`allocatedSubAttrPoints(profile)`、`availableSubAttrPoints(profile)`
  - `sanitizeSubAttributes(raw, level)`：只接受白名单 key，取整、钳到各项 `maxPoints`，总和不超过 `totalSubAttrPoints(level)`；旧档/非法值回退 `{}`
  - `subAttributeMods(profile)` → `[{ stat, value }]`，供 `deriveStats` 统一汇总
  - `spendSubAttrPoint(profile, key)` → `{ ok, reason, value }`，校验：未知项 / 已满 / 无剩余点
  - `respecSubAttributes(profile)` → `{ ok, refunded }`：把 `profile.subAttributes` 置 `{}`，返回返还点数（纯内存操作，扣费在 world 层先完成）
- `deriveStats`：在 `itemCodexMods` / `emberMods` / `weeklyThemeMods` 之后、固定生命/法力与百分比汇总之前，追加 `subAttributeMods(profile)`；自动享受现有全部 clamp 与最终乘区，不需要在 `refreshStats` 里单独维护。
- `tuning.js` / `game.json`：`progression` 增加 `subAttrStartLevel`(40)、`subAttrPointsPerLevel`(1)、`sharedStashBase`(60)；新增 `subAttr` 配置段（每项 `perPoint` / `maxPoints` 可在 `game.json` 暴露为旋钮，缺失回退默认值）。
- `player.js`：`sanitizeProfile` 中 `totalSkillPointsForLevel` 改为按 `min(level, subAttrStartLevel)` 截断；读出/清洗 `subAttributes`；`addExperience` 升级时仅当新等级 ≤ 40 才 `skillPoints += pointsPerLevel`（副属性点是推导值，不加计数器）。
- 角色面板入口条件：`p.level > 40 || totalSubAttrPoints(p.level) > 0`。Lv40 及以下不显示入口，避免 0 点空按钮。

### 1.4 界面与交互

#### 1.4.1 入口与副属性悬浮窗（参考技能详情悬浮窗）

- **入口**：角色面板头部右侧按钮组（现有「图鉴 / 背包 / ×」一行）最前加一枚按钮：
  - 文案 `副属性加点` + 徽标：`剩余 > 0` 时显示金色数字 `剩余 N`（高亮）；`剩余 = 0` 时显示 `已分配 M/总` 的次要样式。
  - `data-action="openSubAttr"`、`data-ui-id="character.subAttrBtn"`，徽标 `character.subAttrBadge`。
  - 属性区顶部加一行摘要「副属性点：剩余 N · 已分配 M/总」（`character.subAttrSummary`）。
- **悬浮窗**（独立层 `#de-attr-pop`，与 `#de-skill-pop` 同级、挂在 `#de-panel-layer` 之外）：
  - 结构复用技能弹窗视觉规范：全屏 scrim + 居中卡片（最大宽 460px、`max-height: 84vh` 可滚动、暗金描边、入场 0.14s）+ 右上 `×`。
  - 标题「副属性加点」；副标题「Lv.X · 剩余副属性点 N · 40 级后每级 +1（技能点不再溢出）」。
  - 列表：10 项按 生存 / 进攻 / 功能 分组展示（或单列全量，窄屏单列）；每行显示 `名称`、`每点效果`、`已投入 n/上限`、`当前加成`、右侧 `+` 按钮。
  - `+` 按钮：`data-action="spendSubAttr" data-attr-key="<id>"`；无剩余点或已满时 `disabled` 并带原因 title；**点击 `+` 只加点、不关闭浮窗**，点数与当前加成原地刷新。
  - **关闭方式与技能悬浮窗一致**：点遮罩、点卡片空白处（非按钮区域）、点 `×`、按 Esc、或收到 `ui:attrPopClose` 都关闭；面板因其它原因整页重绘时也自动关闭防展示过期数据。
  - 弹窗底部固定「洗点」条（见 1.4.2）。
- **必须记住的工程约束（来自既有踩坑记录）**：
  1. `#de-root` 是 `pointer-events: none`，挂在 `#de-panel-layer` 外的新增交互层必须在 `.de-attr-pop` 上显式 `pointer-events: auto`，否则点击穿透、点空白关不掉。
  2. 所有点击先过 `isGhostClick()`（移动端 pointerup 关面板后的幽灵 click 去重），事件绑定模式照抄 `skillPop`（`this.refs.attrPop.addEventListener('click', ...)`）。
  3. 加点后不重建整页浮窗：更新档案 → 刷新面板 → 原地重建浮窗内容并保持 `display:flex`；避免触发 `renderPanel` 的「自动关闭浮窗」逻辑把用户踢出去。
- **事件 / 测试钩子**：`game:allocateSubAttr`（UI → world）→ `world.allocateSubAttr(key)`：校验 → `refreshStats(run, true)`（地牢内）→ toast `副属性点已分配：体魄 +2%` → `sfx.play('levelup')` → `queueSave()` → `refreshUI()` → `emitTest('game.subattrallocated', { key, points, available })`。
- `panelSignature` 追加 `JSON.stringify(p.subAttributes || {})` 与 `p.level`，否则加点后角色面板不刷新。
- 样式新增到 `styles.js`：`.de-attr-pop`、`.de-attr-pop__scrim/__card/__close/__head/__title/__sub`、`.de-attr-row/__info/__effect/__plus`、`.de-attr-badge`、`.de-attr-respec` 系列；窄屏（≤720px）列表单列、卡片内边距收紧。

#### 1.4.2 洗点设计（消耗余烬币）

> 决策：洗点**只收余烬币**，全量重置并全额返还已分配副属性点；不走游戏金币、不免费、不做单项洗点。

- **规则**：
  - 一次洗点清空 `profile.subAttributes = {}`，已分配的 M 点全部回到「剩余副属性点」（点数池由等级推导，自动恢复为 `总池 - 0`）。
  - 无已分配点（M = 0）时洗点按钮禁用（避免白扣费）。
  - 可在地点：与副属性浮窗一致，营地/地牢内均可发起（不依赖场景的纯钱包兑换，不走营地商店页）。
  - 无冷却、可重复洗点，每次均按目录价扣余烬币。
- **价格（默认 50 余烬币/次）**：
  - 新增余烬兑换 code `subattr_respec`（名称「副属性洗点」），本地渠道在 `payments.js` 的 `LOCAL_EXCHANGES` 登记：
    ```js
    { kind: 'exchange', code: 'subattr_respec', name: '副属性洗点', version: 1,
      costs: [{ kind: 'currency', key: 'ember', amount: 50 }], rewards: [], localService: true }
    ```
  - **价格不写死在业务代码里**：优先读当前目录中 `subattr_respec` 的 ember 成本（233 渠道由服务器目录下发，可随时调价）；仅本地兜底常量 `SUB_ATTR_RESPEC_FALLBACK_COST = 50`。
  - 相对现有价格锚点（铸造 60 / 高阶符文 80 / 仓库扩容 120 / 角色槽 200 / 余烬祝福 30 / 额外祝福 20），50/次属于中低档、可反复消费的定位；如运营要调价只改目录。
  - **233 渠道前置依赖**：`subattr_respec` 必须在 233 余烬服务目录后台配置为可用兑换项；若当前目录中找不到该 code，浮窗洗点按钮禁用并显示提示「当前渠道暂未开放余烬洗点」，**绝不在 233 渠道走任何本地钱包扣费或伪造扣费**（守住「付费货币只走平台 ExchangeAsync」约束）。
- **界面**（副属性浮窗底部固定条 `.de-attr-respec`）：
  - 左侧：`洗点返还已分配的 M 点` + 当前余烬币余额 `持有 X`（读 `w.ui.paid.wallet` 的 `walletAmount(wallet, 'currency', 'ember')`）。
  - 右侧按钮：`洗点（50 余烬币）`，`data-action="respecSubAttr" data-ui-id="character.subAttrRespec"`。价格文案取目录价（本地/服务器一致时显示同一数字）。
  - 禁用条件（按钮 disabled + 原因 title / 下方小字提示）：`M = 0`（无可洗点）/ `未开放`（目录无 `subattr_respec`）/ `未就绪`（支付服务未就绪）/ `余烬币不足`（余额 < 价格）。点击被允许但仍不足时给出明确 warn toast（`余烬币不足，需要 50`）作为兜底。
- **确认与扣费流程**（复用现有 `showConfirm` 与 `exchangeProduct`，不要另写支付/钱包逻辑）：
  1. 点击「洗点」→ `showConfirm({ title: '洗点确认', message: '将清空全部已分配副属性点（共 M 点）并全额返还，消耗 50 余烬币。确认洗点？', confirmLabel: '确认洗点', onConfirm: () => emit('game:respecSubAttr') })`（付费操作必须二次确认，防误触）。
  2. UI → world：`game:respecSubAttr` → `world.respecSubAttr()`：
     - 前置校验：`paid.ready`、`paid.busy` 防重入、`M > 0`、目录存在 `subattr_respec`、`walletAmount(paid.wallet,'currency','ember') >= cost`；任一不过直接 toast warn，不扣费不改进度。
     - `paid.busy = true; refreshUI(); const result = await exchangeProduct(SUB_ATTR_RESPEC_CODE);`
     - 失败：`paid.busy = false`，toast `result.error || '洗点扣费失败，未返还点数'`，**不修改 `subAttributes`**；`refreshUI()`。
     - 成功：`paid.wallet = result.wallet || paid.wallet; this.applyPaidWallet(paid.wallet)`（刷新 `w.ui.paid.wallet`）→ `respecSubAttributes(profile)`（清空并得到 `refunded`）→ 若在地牢 `refreshStats(run, true)` → `queueSave()` → toast `洗点完成：返还 ${refunded} 点副属性点` → `sfx.play('levelup')`（或商店成功音效）→ `refreshUI()` → 原地重建浮窗保持打开，显示 `剩余 N` 与 `已分配 0/总` → `emitTest('game.subattrrespec', { ok: true, refunded, cost })`。
     - 扣费成功但本地返还失败（理论不会，纯内存操作）时：保留异常日志并发出 warn，禁止二次扣费重试。
  - `paid.busy` 期间重复点击被忽略（与 `exchangePaid` 一致）；洗点不改变 `profile.level` / 技能点 / 仓库 / 公共库。
- **必须避免的坑**：
  - 不能先清空再扣费（扣费失败会白送洗点）；顺序必须是「校验 → 扣费成功 → 清空 → 存档」。
  - 不在 233 渠道调用本地 `spendLocalEmber`；只走 `exchangeProduct(code)` 的统一分支（内部自动区分本地/平台）。
  - 洗点成功后 `panelSignature` 必须变化（已含 `subAttributes`）以驱动面板重绘。
  - 浮窗打开时若支付钱包刷新或服务重连，按钮状态以最新 `paid.ready / paid.catalog / paid.wallet` 为准，重建浮窗内容即可。

### 1.5 边界与验收

- 旧档：Lv45 满技能、`skillPoints=5` 的旧档读入后 → `skillPoints=0`、`subAttributes={}`、剩余副属性 5 点；Lv45 技能未满（如 spent=38）→ `skillPoints=2`、剩余副属性 5 点（两套池独立）。
- 非法 `subAttributes`（负数/小数/超上限/未知 key/总和超池）清洗后不回滚已合法部分、不产生负剩余点。
- 上限约束仍生效：暴击伤害≥50、全抗 75%、移速 90%、吸血 25%、MF 无硬顶但仅加词缀掉落；气息满点后体力上限 = 最大生命×0.6。
- 地牢内加点/洗点立即刷新 `run.stats` 并保持当前 HP/MP 不超新上限（现有 `refreshStats` 逻辑已钳制，需回归确认）。
- 洗点：`M=0` 禁用；余额不足拒绝且属性不变；扣费失败属性不变；成功后 `subAttributes={}`、剩余=总池、余烬币准确减少 price、`paid.wallet` 与界面余额同步；本地渠道与 233 目录分支各验证；重复快速点击只扣一次。

---

## D2. 狂战士「狂战斧」：扩大范围与角度（已拍板）

### 2.1 现状问题

- 判定是「主目标周围圆形」：`radius = axeSplitRadius(70) + rank × axeSplitRadiusPerRank(4)`，无角度概念；面板写「周围范围内敌人」，表现 `axe_sweep` 才画了 `arc=1.2`（≈69°）的扇形，表现与判定不一致。
- 10 级主目标周围 110，从玩家视角最远够到约 `普攻距离 74 + 110 = 184`。

### 2.2 新设计（已确认：玩家为顶点、朝普攻方向 110° 扇形）

- 触发条件不变：装配 `battle_axe_split` 分支，近战普攻命中至少 1 个主目标后，对**其他敌人**分裂伤害。
- 判定几何改为扇形：
  - **顶点**：玩家当前位置（非主目标位置），中轴为本次普攻方向 `atan2(dir.y, dir.x)`。
  - **扇形半径**：`R = 普攻距离(basic.range) + 分裂附加半径`，其中 `分裂附加半径 = axeSplitRadius + rank × axeSplitRadiusPerRank`；命中判断 `dist(player, m) ≤ R + m.radius`（沿用怪物半径宽限），并按怪物中心相对中轴角 `|angleDiff| ≤ 半角 + asin(min(1, m.radius / dist))` 给贴边敌人角度宽限，避免「擦边不算」的手感问题。
  - **角度**：新增 `axeSplitArcDeg = 110`（约 1.92 弧度；原表现 69°）。范围 60–160° 可调。
  - **排除**：主目标本身已结算过，不重复吃分裂；无目标上限、可被护甲减免、伤害倍率 `axeSplitDamageMult = 0.55` 保持不变（本次只调范围与角度）。
  - **穿墙**：沿用现行「不检查墙体视线」语义（只看距离/角度），避免改变既有清怪手感。
- 数值（`tuning.js` + `game.json`）：

| 旋钮 | 现值 | 定稿值 | 说明 |
| --- | --- | --- | --- |
| `axeSplitRadius` | 70 | **90** | 分裂附加半径基础值（加到普攻距离上） |
| `axeSplitRadiusPerRank` | 4 | **5** | 每技能等级成长 |
| `axeSplitArcDeg`（新增） | —（表现 1.2 rad ≈ 69°） | **110** | 扇形张角（度），上限 160° |
| `axeSplitDamageMult` | 0.55 | 0.55（不变） | 分裂倍率 |

  - 生效结果：1 级 `R = 74 + 90 + 5 = 169`（旧判定最远 184 但仅圆半径 74）；10 级 `R = 74 + 90 + 50 = 214`（旧 184），张角 69° → 110°；1 级附加半径 95、10 级 140。
- 表现同步：`world.js` 的 `effect('axe_sweep', x, y, color, ttl, radius, sweepAngle, { length, arc })` 改为 **起点在玩家**、`sweepAngle = 普攻方向`、`length = R`、`arc = axeSplitArcDeg` 的弧度；`renderer.js` 与 `renderer3d.js` 两侧的 `axe_sweep` 绘制共用同一参数，避免 2D/3D 不一致。技能面板 `skillDetail.js` 的 `battle_axe_split` 行改为：
  - `分裂伤害 55% 主目标伤害`
  - `分裂扇角 110°`
  - `分裂范围 普攻距离 + 90(+5/级)`（或直接展示当前 `R` 数值）
- 文案同步：`classes.js` 中 `battle_axe_split.desc` 从「周围范围内敌人」改为「前方扇形范围内的敌人」。

---

## D3. 狂战士「双刃剑」：提高血量消耗（已拍板：按挥击）

- 现状：`doubleEdgeSelfLossRatio = 0.025`（每次普攻命中**每个目标**各扣 2.5% 最大生命，最低留 1 HP）；附加伤害 `doubleEdgeLifeRatio = 0.025`（每次普攻附加 2.5% 最大生命的物理伤害）；Buff 增伤 `+18 + 2×等级`%。
- 定稿方案：
  - `doubleEdgeSelfLossRatio`: 0.025 → **0.04（4% 最大生命）**；`tuning.js` 范围从 `0.01–0.06` 放宽到 `0.02–0.08`。
  - **按挥击结算**：每次普攻挥击（无论命中 1 个还是多个目标）**只扣一次** 4% 最大生命；在该次挥击**首次命中任一目标**时结算；同一挥击后续目标不再扣，挥空/miss 不扣。需要在该次挥击/攻击上下文上记一次性标记（如 `doubleEdgeCharged`，每次起手挥击重置），而不是在逐目标伤害循环里各自扣。
  - 保留「不致死」：`p.hp = max(1, p.hp - loss)`；最低留 1 HP，不触发死亡/不屈/复活。
  - 附加伤害 `doubleEdgeLifeRatio = 0.025` 与 Buff 增伤 `+18+2×等级`% **不变**；仅覆盖近战普攻路径（技能不扣）。
  - 自损不走受伤减伤/护盾/格挡/闪避（沿用当前直接扣 `hp` 的生命消耗语义），面板/说明明确这是「生命消耗」而非「受到伤害」。
  - 数值体感参考：最大生命 2000 时每次挥击 50 → 80；最大生命 4000 时 100 → 160；多目标不再线性加倍自损，只承受一次。
- 同步改动：`skillDetail.js` 的「双刃剑」行读取 `P.doubleEdgeSelfLossRatio` 显示 `4.0%`；文案明确 `每次普攻挥击自损 4% 最大生命（不致死）`。`classes.js` 的 `double_edge.desc` 同步。

---

## D4. 狂战士「伤害转化」：加入蓝量消耗（已拍板：按普攻命中）

- 现状：开关 Buff；开启一次性扣 15 蓝（`battle_cry.mana`），之后永久持续不耗蓝；防御归零（仅物理承伤）；普攻转最优元素；最终伤害 ×1.9。**附带问题**：关闭开关也走通用扣蓝，低蓝时可能关不掉。
- 定稿方案（按普攻命中扣蓝，与圣骑士「祝福之剑」同款节奏）：
  - 新增 `damageConvertManaPerHitRatio = 0.04`：每次普攻挥击**命中至少 1 个目标**时，消耗 `max(1, round(最大法力 × 4%))` 法力；一次挥击命中多目标只扣一次。范围 0.01–0.15 可调。
  - 当本次应扣蓝而 `p.mana < cost` 时：**自动关闭** Buff，`p.mana = 0`（若已不足则归零），toast「伤害转化因法力不足自动关闭」，`refreshStats(run)`。
  - **关闭开关不再耗蓝、不做蓝量检查**：在 `castSkill` 的通用扣蓝前判断 `isToggle && 当前已激活` 时直接走关闭分支（返回成功），修复低蓝关不掉的体验；开启仍保留 15 蓝一次性成本（走原有缺蓝自动喝药/提示逻辑）。
  - 不自动喝蓝药（与祝福之剑、地狱火引导一致；玩家可用 X 手动补蓝）。
  - 面板 `skillDetail.js` 增加两行：`开启耗蓝 15`、`每次普攻命中耗蓝 4% 最大法力（蓝尽自动关闭）`。
  - `classes.js` 分支 desc 更新为「开关 Buff：期间防御归零，普攻按目标抗性转为减伤最低的元素，最终伤害翻倍；每次普攻命中消耗法力，蓝尽自动关闭。」
- **待定（未在拍板中提及，默认不动）**：`damageMonster` 里 `if (damageConvert) total *= 1.9` 当前对**所有伤害来源**生效（包括主动技能与大规模 DoT），而元素转化与本次扣蓝只挂在普攻路径。首版**保持现状不改结算结构**；是否把 1.9× 收紧为仅普攻转载见 §10 R1。

---

## D5. 场景地形主题视觉差异化（已拍板：先阶段 A 后阶段 B）

### 5.1 现状根因

1. `dungeonLandscape.js`：`LANDSCAPE_PACKS` 的 `crypt / ember / abyss` 全部由同一个 `makeForestPack()` 生成，`groundTextures / waterTextures / edgeTextures / propTextures / grassTilePaths / decorModels` 全部引用同一份 `FOREST_TEXTURES` 与同一套 32 格绿色 WC3 草地 atlas，只有 `palette`、`fog`、`glow` 不同。
2. `renderer3d.js` 的自然地形建造：
   - 地面 fallback 与水体贴图硬编码为森林草地/泥土；草地层固定加载 `pack.grassTilePaths` 的绿色 atlas；
   - 深水色写死 `cssColor(pack.blockedRenderer.baseColor).lerp(new THREE.Color('#0a2138'), 0.55).multiplyScalar(0.5)`——**把任何主题的水都压成深蓝**；
   - 装饰只有 `tree / bush / rock / firefly(光点)` 四类，树冠/树干材质固定为橡树绿 + 森林树皮贴图；
   - `blockedRenderer.kind` 全部是 `'lake'`；火把 fallback 写死 `forest_firefly`。
3. `dungeon.js` 里另存一份 `THEMES` 调色板（给 2D 回退与旧方块渲染用），与 `dungeonLandscape.js` 的 `palette` 双份维护，容易继续漂移。

### 5.2 三主题视觉定位

| 主题（层数） | 定位一句话 | 地表 | 水体 / 岸线 | 植被与装饰 | 光 / 氛围 |
| --- | --- | --- | --- | --- | --- |
| **暮林湖岸** `crypt`（1–2 层） | 绿意湖畔的暮色森林（保留现状基准并统一调色） | 柔绿草地斑块 + 压实泥土路 + 苔藓落叶变体 | 青绿湖岸：深青 `#1c4f58`、浅滩青绿、暖白岸线 | 阔叶树、灌木、苔岩、萤火虫；少量倒木 | 暖光火把、青绿雾 `#101a16`、薄荷萤光 |
| **秋林湿地** `ember`（3–4 层） | 金红落叶与赭褐沼泽 | 赭黄/枯褐落叶层为主，泥土路偏灰黄，**草地层降权或换秋色** | 橄榄褐沼泽水 `#3f3a28`，浅滩浑浊黄绿，岸边金褐芦苇 | 红/橙冠枫树、枯枝树、芦苇丛、倒木、少量红灌木；火星/余烬粒子 | 暖橙火盆、琥珀雾 `#1c1712`、金色余晖 |
| **月影林泽** `abyss`（5+ 层） | 月夜靛紫幽泽与银蓝剪影林 | 冷靛青苔地 + 湿岩 + 银蓝月草（不用绿色草地层） | 靛紫深潭 `#241a44`，浅滩淡紫蓝、银白月光碎边 | 枯树剪影、发光蘑菇、睡莲/蓝芦苇、冷灰岩；蓝白魂火 | 冷青火把、深蓝雾 `#0a1020`、月蓝微光 |

> 关键：三套主题的**地表色、水深浅色、岸线色、树冠色、装饰种类、粒子色**都要不同，而不是同一片绿林换滤镜；验收标准是截图去掉文字也能一眼分辨。

### 5.3 实现分层

**阶段 A：纯代码/配置可上线（本次实施范围，不依赖新图）**

- `dungeonLandscape.js`：把 `makeForestPack` 重构为通用 `makeLandscapePack(def)`，三套主题各自声明：
  - `groundTextures[0..2]`（底色 / 变体 / 泥土路；可复用现有贴图但用 `tint` 乘色区分冷暖）；
  - `grass: { enabled, tilePaths?, tint?, density? }`：crypt 用现有绿草 atlas；ember 换秋色 tint 或落叶层；abyss 关闭草皮，改「苔藓/湿石」叠加层（现有贴图或程序化纹理）；
  - `blockedRenderer`: `kind: 'lake' | 'marsh' | 'moon_bog'`，新增独立色字段 `waterDeep`、`waterShallow`、`shoreFoam`（不再共用蓝色 lerp）；
  - `propTextures` 由主题指定；`decor`: 新的权重表（`tree / maple / dead_tree / bush / rock / reed / mushroom / lily / log / firefly / ember_mote / wisp`）与密度；
  - `torchModels` 每主题自定义（crypt 萤火/火把、ember 火盆/余烬、abyss 青灯/魂火）；
  - `palette` 扩为完整色板（land / landAlt / dirt / shore / waterDeep / waterShallow / leaf / leafAlt / bark / rock / fog / glow / particle）。
- `renderer3d.js`：
  - `buildNaturalLandscape(run, pack)` 所有颜色/贴图/装饰从 `pack` 读取，删除硬编码 `#0a2138` 深水与 `forest-*` fallback 命名；深水色直接取 `pack.blockedRenderer.waterDeep` 并只做明暗乘法，不再统一 lerp 蓝；
  - 装饰工厂新增程序化低模：`reed`（细圆锥簇）、`dead_tree`（无冠枯干）、`mushroom`（伞帽 + 自发光）、`lily`（贴水圆片）、`log`（横卧圆柱）、`maple`（红/橙冠阔叶）；继续用共享几何 + 合并/实例化控制 draw call；
  - 草地层按 `pack.grass.enabled` 决定是否生成；关闭时对应地面直接走土地/苔藓材质，不出现绿色方格；
  - 雾色、环境光、火把火焰色、萤光精灵色从 `pack` 读取，`updateNaturalLandscape` 明暗逻辑保持不变（迷雾/已探索/可见三级明暗仍走实例色）。
- `renderer.js`（2D 降级）：把 `theme.key` 特判扩展为从统一主题配置读地表/水/植被色与粒子，保持降级画面同样三主题可辨。
- `dungeon.js`：`THEMES` 改为从 `landscapePackForDepth(depth)` 派生（单一真源），不再手写第二份色板；`floorA/floorB/torch/fog` 等映射到 pack 字段，避免漂移。
- 不改任何 `map.tiles`、碰撞、刷怪、层数主题映射；只动视觉表现。

**阶段 B：美术资源替换（不在本次实施范围，阶段 A 验收后另排）**

- 每主题新增无缝资产建议（1024²）：
  - 地表：底色 1 + 变体 1 + 道路/苔藓 1；
  - 水体：1 张深水/浅水反照率 + 1 张岸线泡沫/反光蒙版；
  - 装饰：树（秋枫 / 枯树剪影）、芦苇/蘑菇、倒木/睡莲，各 2–3 个变体。
- 约 15–18 张图；先进子游戏 `art/incoming/` 验证，确认可跨游戏复用再按 `promote-art` 入公共库，专属主题图留在子游戏内（遵守 AGENTS 美术入库规则）。
- 阶段 B 落地前，阶段 A 用现有贴图 + tint + 程序化装饰先满足「三主题明显不同」。

### 5.4 验收

- 深度 1（暮林湖岸）、3（秋林湿地）、5（月影林泽）各截一张可见战斗区图：不看名字也能分辨；水体颜色分别为青绿 / 橄榄褐 / 靛紫，不再一律蓝色。
- 迷雾、已探索暗化、火把照明、玩家暖光仍正常；未探索区域不穿帮；性能不劣化（新增装饰用共享几何/实例化，不逐格建材质）。
- 旧存档、主题按层数映射、地图碰撞与怪物分布完全不变。

---

## D6. 玩家公共库（跨角色共享仓库）

### 6.1 定位

- 新账号级容器「公共库」：**全角色槽共享**，任意角色都可查看并取回使用；存入方式与角色「一般仓库」一致（营地背包详情点按钮存入；营地仓库页查看取回）。
- 与角色仓库的区别：角色仓库 `profile.stash` 属于单个角色；公共库 `sharedStash` 属于存档账号（`SAVE_SLOTS_KEY` 负载），不随角色切换/删除而丢失。

### 6.2 存档与数据结构

- `savedProfiles` 所在负载升级：`{ version: 3, savedAt, activeSlot, slots: [...], sharedStash: [...] }`。
  - `loadSavedProfile`：读 `stored.data.sharedStash` → `sanitizeSharedStash`；旧版 `version:2` 无字段 → `[]`，下次保存自动写回。
  - `saveSlots` / `serializeCloudPayload` 同步带上 `sharedStash`；`applyCloudPayload` 读取并清洗（旧云端无字段 → 空数组）；`SAVE_KEY` 旧当前角色别名仍只存单个 profile，不含公共库。
  - `parseCloudPayload` 兼容 v2/v3；`refreshSlotMeta` 不需要变。
- 结构：`sharedStash: Item[]`（仅装备；一个物品一格，物品保留原 `id`、耐久、孔、词缀、符文之语等全部字段，用既有 `sanitizeItem` 清洗，非法项丢弃）。
- **堆叠材料（符文/宝石）不入公共库**：仍走角色自己的 `stackInventory`（不占格位、现有熔炉/镶嵌流程不变）。`moveToSharedStash` 若收到 `materialKey(item)` 直接拒绝并提示「堆叠材料自动进入角色堆叠库存，不占公共库」，避免把材料变共享破坏角色独立材料设计。
- 容量（已拍板）：新增 `tuning.progression.sharedStashBase = 60`，**固定 60 格，不享受**角色「仓库扩容 +30」余烬权益（`stashCapacity(profile)` 仍只用于角色仓库，公共库固定读 `sharedStashBase`）。
- 新增模块 `src/game/sharedStash.js`：`SHARED_STASH_SIZE`、`sanitizeSharedStash(raw)`、`moveToSharedStash(profile, sharedStash, itemId)`、`takeFromSharedStash(profile, sharedStash, itemId)`，内部复用 `findItemById / addItemToList / addToInventory / removeItemById` 等现有工具，不复制物品逻辑。
- 写入权限/流程：`moveToSharedStash` 先校验背包中存在 itemId、非材料、公共库未满；成功后加入公共库并从 `inventory` 移除；`takeFromSharedStash` 先校验背包有空位（沿用 `addToInventory` 的 50 格与堆叠逻辑）、目标存在；失败不产生半成品。放入调用方 `stashSharedItem` 前复用 `this.tutorial.protect(itemId)` 教学保护，并从 `world.ui.cube` 预留中移除该物品 id（与 `stashItem` 相同）。
- 删除/重置语义：
  - `deleteSlot(slot)` 只清角色槽，**公共库保留**；
  - 「清空全部 / 重置存档」等全清操作需明确二次确认，并同时清空 `sharedStash`（写入设计备注；若现有入口没有全清，仅保证单槽删除不碰公共库）。

### 6.3 可用性规则（「任何角色看到并使用」，已拍板不解除职业限制）

- **看到**：公共库列表全局共享，任何角色槽进入营地仓库都能看到同一份内容与数量。格子上带当前角色的可用性提示（`canEquip(item, p.classId, p.level)`）：
  - 可用 → 正常显示；
  - 不可用 → 标题/角标提示原因（`需要等级 X` / `该职业无法使用这种武器` / `只有圣骑士可以装备盾牌`）。
- **使用**：点击取回到**当前角色背包**，随后按既有 `canEquip` 穿戴。**保留既有职业武器与等级门槛**（公共库解决的是「角色间不能转移」，不是「取消装备职业限制」）；取回动作本身不拦截（背包有空即可取），装备时才拦截并给出原因。
- **出售（已拍板：不允许）**：公共库格子**不提供出售入口**，不能直接出售公共库内物品；要出售必须先用「取回到背包」，回包后按普通背包物品的既有规则处理。
- 物品取出后即离开公共库进入当前角色背包；存档、耐久、词缀状态原样保留；不能凭空复制（先移除再入背包，失败不扣）。

### 6.4 界面与交互

- **入口 A（存入）**：营地背包装备详情操作栏（现有「存入仓库」旁）新增按钮 `存入公共库`：
  - `data-action="stashShared" data-item-id="${item.id}" data-ui-id="inventory.stashShared"`；
  - 显示条件与「存入仓库」一致（`w.ui.campAccess || w.screen === 'camp'`，且非装备栏物品）；教学保护物品点击给出与仓库相同的提示。
- **入口 B（查看/取回）**：营地 → 仓库页签从 2 个变 3 个：`一般仓库 | 堆叠物 | 公共库`（`.de-tabs--inner`），默认仍为一般仓库，`stashTab` 增加 `'shared'`：
  - 区块标题 `公共库 12/60 · 所有角色共享`；
  - 提示文案「存入方式与仓库一致；点击物品取回到当前角色背包。职业与等级限制在装备时生效；公共库内不可直接出售。」；
  - 网格复用 `.de-inv-scroll--stash` / `.de-stash-grid` / `.de-inv-cell` 样式，格子 `data-action="takeShared" data-item-id="${item.id}" data-ui-id="sharedStash.cell.${i}"`；空格保持空 div；不可用物品加 `.is-restricted` 角标；
  - 底部保留「打开背包」按钮。
- **事件与 handler**：`game:stashShared` → `world.stashSharedItem(itemId)`；`game:takeShared` → `world.takeSharedItem(itemId)`。成功 toast：`已存入公共库` / `已从公共库取回背包`；失败用现有 warn toast（`公共库已满`、`背包已满` 等）；均 `queueSave()` + `refreshUI()`。
- `panelSignature` 需纳入公共库变化（如 `sharedStash.map(i => i.id).join(',')`），否则在仓库页签内操作后不重绘；`this.local.stashTab` 增加 `'shared'` 默认兜底回 `'general'`（旧 session 值兼容）。
- 云端：公共库随 `SAVE_SLOTS_KEY` 负载上传/恢复，与角色槽保持一致；上传失败沿用现有存档失败提示。

### 6.5 验收

- 角色 A 存入公共库 → 切换到角色 B（另一槽位）仓库-公共库可见 → 取回到 B 背包并可装备（满足等级/武器类型）。
- 两个角色之间转移唯一物品不复制：A 背包减少 1，公共库 +1；B 取出后公共库 -1，B 背包 +1。
- 新角色槽立即看到已有公共库；删除一个角色槽后公共库仍在。
- 旧存档 v2 读入：公共库为空、不报错、不丢角色槽；云存档往返后公共库保持一致。
- 边界：公共库满拒绝并提示；背包满时取回被拒且公共库不丢物品；教学保护物品不可存入；堆叠材料提示不进公共库；关闭/重开面板后页签与数量正确；公共库格无出售入口；不同职业取回后装备仍受职业/等级限制。

---

## 7. 预估改动文件清单

| 文件 | 改动 |
| --- | --- |
| `src/game/data/classes.js` | 狂战三分支 desc 文案更新；`totalSkillPointsForLevel` 上限到 40 级 |
| `src/game/subAttributes.js`（新增） | 副属性 10 项定义、点数公式、清洗、mods 推导、加点校验、洗点重置与 `SUB_ATTR_RESPEC_CODE` 常量 |
| `src/game/sharedStash.js`（新增） | 公共库容量、清洗、存入/取回纯逻辑 |
| `src/game/player.js` | `sanitizeProfile` 增加 `subAttributes`、版本 6、技能点按 40 级封顶、`subAttributes` 清洗；引用新模块 |
| `src/game/world.js` | 升级发放/提示按 40 级分流；`allocateSubAttr`；`respecSubAttr`（扣余烬币后清空返还，复用 `exchangeProduct`）；`damage_convert` 按命中耗蓝与关闭免耗蓝；狂战斧扇形判定；公共库存取/保存负载/云负载/加载；事件注册；`sprintStaminaMax` 统一体力上限 |
| `src/game/skillDetail.js` | 狂战三个分支明细行（扇角/半径公式、自损 4% 按挥击、伤害转化耗蓝） |
| `src/game/ui.js` | 角色面板入口 + 副属性悬浮窗（DOM、事件、缓存/刷新、Esc/空白关闭/幽灵点击保护）；洗点按钮与 `showConfirm` 确认；营地仓库第三页签与公共库网格；背包详情「存入公共库」；`panelSignature` |
| `src/game/styles.js` | `.de-attr-pop` 系列 + 徽标 + 洗点条 + 公共库格子限制提示样式 |
| `src/game/payments.js` | `LOCAL_EXCHANGES` 增加 `subattr_respec`（副属性洗点，50 余烬币，无 rewards）；不改平台 SDK/钱包核心 |
| `src/game/dungeonLandscape.js` | `makeLandscapePack` 通用化 + 三主题独立地表/水/草/装饰/粒子/火把配置 |
| `src/game/dungeon.js` | `THEMES` 从 landscape pack 派生，单一真源 |
| `src/game/renderer3d.js` | 自然地形按 pack 全量驱动（去硬编码森林/蓝色水体）；新增装饰类型；草地层开关 |
| `src/game/renderer.js` | 2D 回退同步主题色/装饰（如涉及） |
| `src/config/tuning.js` / `src/config/game.json` | 新增副属性/公共库/狂战/共享库旋钮；`doubleEdgeSelfLossRatio` 范围更新；`subAttr` 配置段 |
| `docs/game-design.md` | 落地后补「40 级后副属性」「洗点」「公共库」「主题地形」基线说明 |

**不动**：`shared/platform/`、渠道目录（233/TapTap/Hupu）、其他子游戏、平台桥接与广告/内购/云存档服务核心（只让云存档负载多带 `sharedStash` 字段，不改服务）。

## 8. 新增配置旋钮（汇总）

| 配置路径 | 默认 | 范围 | 用途 |
| --- | --- | --- | --- |
| `progression.subAttrStartLevel` | 40 | 1–99 | 副属性点起始等级 |
| `progression.subAttrPointsPerLevel` | 1 | 0–5 | 每级副属性点 |
| `progression.sharedStashBase` | 60 | 0–600 | 公共库固定格数 |
| `subAttr.<id>.perPoint` / `maxPoints` | 见 1.2 十项表 | 按项 | 各副属性每点收益与上限（`game.json` 可调） |
| 余烬目录 `subattr_respec` 价格（`LOCAL_EXCHANGES` / 233 服务端目录） | 50 余烬币 | ≥1 | 洗点单次价格；业务代码读目录不写死，缺省本地常量 50 |
| `passive.axeSplitRadius` | 90（原 70） | 40–160 | 狂战斧分裂附加半径基础 |
| `passive.axeSplitRadiusPerRank` | 5（原 4） | 0–12 | 每级成长 |
| `passive.axeSplitArcDeg`（新增） | 110 | 60–160 | 扇形张角（度） |
| `passive.axeSplitDamageMult` | 0.55 | 0.3–0.8 | 不变 |
| `passive.doubleEdgeSelfLossRatio` | 0.04（原 0.025） | 0.02–0.08 | 双刃剑每次挥击自损比例（仅扣一次） |
| `passive.doubleEdgeLifeRatio` | 0.025 | 0.005–0.06 | 不变（附加伤害） |
| `passive.damageConvertManaPerHitRatio`（新增） | 0.04 | 0.01–0.15 | 伤害转化每次普攻命中耗蓝（最大法力比例，最低 1） |
| `passive.damageConvertMult` | 1.9 | 1.5–2.2 | 不变 |
| 地形参数 | 三套 `makeLandscapePack` 配置 | — | 见 D5（阶段 A 纯配置） |

## 9. 验证清单（落地时执行）

- `npm run build` 通过；构建产物包含新函数名（`allocateSubAttr` / `respecSubAttr` / `sharedStash` / `makeLandscapePack` 等），确认改动进了主 chunk（注意 Vite code splitting，入口壳不含业务字符串）。
- 数值/逻辑自检脚本（node）：
  - 副属性：Lv40/41/45/50/99 点数公式；旧档迁移（有/无溢出技能点两种）；非法分配清洗；上限不越界；`deriveStats` 加点前后数值差异与预期一致；气息使体力上限 0.5 → 0.6 最大生命；10 项上限合计 91 而 Lv99 仅 59 点（不能全满）。
  - 洗点：本地目录含 `subattr_respec`（50）；`M=0` 禁用；余额不足拒绝且属性不变；`exchangeProduct` 失败不清空；成功后返还全部点、余额扣 50、`subAttributes={}`；233 目录无该 code 时按钮禁用且不走本地扣费；快速双击只扣一次。
  - 狂战斧：扇形内/外、贴边半径宽限、主目标排除、多目标、背向不命中；rank 1/10 半径（169/214）与旧值对比。
  - 双刃剑：4% 每次挥击只扣一次（1 目标与 3 目标自损相同）、最低 1 HP、不触发死亡/不屈。
  - 伤害转化：命中扣 4% 蓝不去重目标、蓝尽自动关闭、关闭开关不扣蓝/低蓝可关；开启 15 蓝成本保留。
  - 公共库：存入/取回守恒不复制、容量 60 固定（吃不到 +30 扩容）、容量满、背包满、教学保护、材料拒绝、删除角色不丢、旧档 v2 迁移、云负载往返、两个角色槽可见同一份、公共库不可直接出售、职业限制仍在装备时校验。
- 地形：三主题各一帧截图对比（阶段 A 验收）；碰撞/迷雾/性能回归。
- 真机视觉验证仍待补（当前环境无浏览器自动化，延续既有备注）。

## 10. 已拍板 & 仍待定事项

**已拍板（不再询问，按本稿执行）**：副属性 10 项清单与数值（1.2）；洗点消耗余烬币（1.4.2）；狂战斧扇形方案（D2）；双刃剑按挥击（D3）；伤害转化按命中（D4）；地形先阶段 A 后阶段 B（D5）；公共库不可直接出售 / 不解除职业限制 / 固定 60 格不吃扩容（D6）。

**仍待定（已按默认执行，可随时改口）**：
1. **R1 · 伤害转化 1.9× 的作用范围**：现状 `total *= 1.9` 对主动技能/DoT 同样生效，但元素转化与蓝耗只挂普攻。默认**保持现状不动结算结构**（避免误伤技能流）；若要收紧为「仅普攻吃 1.9×」，需同时改 `damageMonster`，请明确告知。
2. **R2 · 洗点价格 50 余烬币**：默认 50/次（全量洗点）；觉得偏高/偏低可直接调 `subattr_respec` 目录价（本地 `payments.js`，233 需后台目录同步）。
3. **R3 · 阶段 B 地形美术**：阶段 A 验收后再安排新贴图/模型（约 15–18 张，先入 `art/incoming/`）。
4. **上线前置（运营/后台，不是代码）**：233 渠道余烬服务目录需配置 `subattr_respec` 兑换项，否则 233 渠道洗点按钮会按设计禁用并提示「当前渠道暂未开放余烬洗点」。
