# 猩红誓约 · 物体编辑器 & 触发器设计说明

> 决议：**技能/物品采用效果管线（1A）**；**触发器覆盖战斗 + 战役（2B）**。  
> 范围：单位 / 物品 / 技能 / 魔法效果 / 触发器。不做可破坏物、装饰物、科技、地形布置。  
> **实现状态**：`data/gameData.js` + `data/*.json`；效果管线 + 触发器已接入。  
> **编辑器存盘**：打开 `object-editor/` 自动加载 `data/*.json`；点「保存」覆盖全部 JSON 并同步生成 `gameData.js`（需 Chrome/Edge，首次绑定游戏的 `data` 目录）。

---

## 1. 目标与非目标

### 1.1 目标

- 在游戏工程内提供类似 War3「物体编辑器 + 触发编辑器」的本地 Web 工具。
- 用 **JSON** 配置战斗数值、技能逻辑与表现、物品（主动放技能 / 装配被动）、Buff，以及战役相关简单业务逻辑。
- 运行时由 `logic.js` 加载数据驱动；客户端根据效果/事件挂表现（VFX/音效/日志）。

### 1.2 非目标（明确不做）

- 场景摆放、地形、装饰物、可破坏物模型编辑。
- 完整 JASS / Lua 脚本语言。
- 多人同步物编、云端协作。
- 一比一复刻 War3 全部字段与全部 GUI 函数。

---

## 2. 目录与工具形态

```
4b56ae3b-23d5-4585-9345-29b338b49074/
  object-editor/           # 独立静态页（浏览器打开）
    index.html
    editor.css
    editor.js
    schema/                # 字段元数据（驱动属性表 UI）
      units.fields.json
      items.fields.json
      abilities.fields.json
      buffs.fields.json
      triggers.catalog.json # 事件/条件/动作目录
  data/                    # 游戏与编辑器共用的权威数据
    meta.json              # 版本、tickRate 等
    units.json
    items.json
    abilities.json
    buffs.json
    triggers.json
    recipes.json           # 合成（可后续并入物编扩展页；一期保留文件）
    shop.json
  design/
    object-editor.md       # 本文档
  logic.js                 # 运行时：加载 data + 效果执行器 + 触发器引擎
  client.js
```

- **打开方式**：本地打开 `object-editor/index.html`（或开发时同源挂载）。  
- **存盘**：编辑器读/写 `../data/*.json`（浏览器需 File System Access API 或「导出 JSON / 粘贴导入」双通道；实现阶段优先 **导出下载 + 拖入加载**，可选目录授权）。  
- **ID 策略**：沿用现有字符串 ID（如 `slash`、`rusty_sword`），不用 War3 四字符码。

---

## 3. 总体架构

```mermaid
flowchart TB
  subgraph editor [ObjectEditor]
    Tabs[Units_Items_Abilities_Buffs_Triggers]
    PropGrid[PropertyGrid]
    ECA[TriggerECAList]
  end
  subgraph data [JSON_data]
    U[units.json]
    I[items.json]
    A[abilities.json]
    B[buffs.json]
    T[triggers.json]
  end
  subgraph runtime [GameRuntime]
    Loader[DataLoader]
    Effect[EffectPipeline]
    Trig[TriggerEngine]
    Logic[logic.js_core]
    Client[client.js_VFX]
  end
  Tabs --> PropGrid
  Tabs --> ECA
  editor -->|save_load| data
  data --> Loader
  Loader --> Logic
  Logic --> Effect
  Logic --> Trig
  Effect --> Client
  Trig --> Effect
  Trig --> Logic
```

### 3.1 运行时职责拆分

| 模块 | 职责 |
|------|------|
| `DataLoader` | 启动时 `fetch('./data/*.json')`，校验后挂到 `state.db` |
| `EffectPipeline` | 执行技能/物品/触发器产生的效果数组 |
| `TriggerEngine` | 监听运行时事件 → 检查条件 → 执行动作 |
| `logic.js` | 移动、AI、伤害公式、任务/章节状态机骨架；战斗与战役钩子改为抛事件 |
| `client.js` | 消费 `state.fx` / `state.events` 做表现 |

---

## 4. 页签与数据模型

### 4.1 公共对象头

所有可编辑对象共享：

```json
{
  "id": "slash",
  "name": "斩空波",
  "editorSuffix": "",
  "tips": "直线物理斩击",
  "tipsExt": "对一条直线上的敌人造成物理伤害。",
  "icon": "slash",
  "category": "hero/agi",
  "enabled": true
}
```

左侧树按 `category`（如 `hero` / `enemy` / `equip` / `consumable` / `passive`）分组，可文件夹整理。

---

### 4.2 单位（Units）

覆盖：英雄模板 + 敌人模板（含 Boss）。不负责场景坐标摆放；章节刷怪仍可引用单位 ID。

**核心字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `kind` | `hero` \| `enemy` | 单位大类 |
| `role` | `str` \| `agi` \| `int` \| `none` | 英雄定位（影响仇恨等） |
| `color` | string | HUD/模型色 |
| `maxHp` / `maxMana` | number | |
| `atk` / `def` / `asp` | number | 基础攻防攻速 |
| `str` / `agi` / `int` | number | 英雄三维 |
| `moveSpeed` | number | 覆盖全局默认 |
| `armor` | `heavy` \| `medium` \| `unarmored` | 装甲类型 |
| `attackRange` | number | |
| `skills` | string[4] | 技能栏 0–3 → ability id（英雄） |
| `passives` | string[] | 天生被动技能 id |
| `gold` / `xp` | number | 敌人掉落 |
| `boss` | bool | |
| `ai` | object | 可选：`aggro`、`preferSkillSlot` 等 |

**示例（节选）：**

```json
{
  "id": "lin",
  "name": "林川",
  "kind": "hero",
  "role": "agi",
  "maxHp": 220,
  "maxMana": 100,
  "atk": 14,
  "def": 4,
  "asp": 22,
  "str": 8,
  "agi": 14,
  "int": 7,
  "armor": "medium",
  "skills": ["slash", "dance", "riposte", "moon"],
  "passives": []
}
```

---

### 4.3 物品（Items）

物品**不直接写死 heal/atk 分支**；效果统一为：

- **主动**：`onUseAbility` → 引用技能 id（消耗品、主动装备技）
- **被动**：`passiveAbilities` → 装备时生效的被动技能 id 列表（属性、光环等）
- 可选：`statMods` 作为被动技能的快捷写法（编辑器可自动折叠成被动技能）

**核心字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `slot` | `weapon`…`relic` \| `null` | 空=不可装备（材料/消耗品） |
| `consumable` | bool | 使用后是否消耗 |
| `infinite` | bool | 无限次数（如营地火把） |
| `stackMax` | number | 背包叠加上限，0=不叠 |
| `goldCost` / `sellPrice` | number | 商店相关 |
| `mat` | bool | 合成材料标记 |
| `onUseAbility` | string \| null | 使用时释放的技能 |
| `passiveAbilities` | string[] | 穿戴时挂上的被动技能 |
| `statMods` | object | 可选快捷：`{ atk, def, spd, armor }` |

**示例：**

```json
{
  "id": "potion",
  "name": "治疗药水",
  "slot": null,
  "consumable": true,
  "onUseAbility": "item_heal_80",
  "passiveAbilities": []
}
```

```json
{
  "id": "courage_ring",
  "name": "勇气戒指",
  "slot": "ring",
  "consumable": false,
  "onUseAbility": null,
  "passiveAbilities": ["pass_courage_ring"],
  "statMods": { "atk": 3, "def": 2 }
}
```

---

### 4.4 技能（Abilities）— 效果管线

技能是**效果列表 + 目标选取 + 消耗/冷却**。等级缩放用 `levels[]` 或字段级 `scalePerLevel`。

**核心字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `kind` | `active` \| `passive` \| `item` | |
| `ult` | bool | 大招（学习等级限制等） |
| `mana` / `cd` | number | tick 为单位（与现网 `tickRate=20` 一致） |
| `cast` | object | 施法设置 |
| `levels` | array | 每级覆盖/倍率 |
| `effects` | Effect[] | **核心：效果管线** |

**`cast`（施法/索敌）：**

```json
{
  "target": "none" | "unit" | "point" | "self",
  "shape": "none" | "line" | "circle" | "ally_circle",
  "range": 3.2,
  "width": 0.9,
  "radius": 2.4,
  "affects": "enemy" | "ally" | "all"
}
```

**等级：**

```json
"levels": [
  { "mana": 18, "cd": 90, "dmgMul": 1.0 },
  { "mana": 18, "cd": 90, "dmgMul": 1.25 },
  { "mana": 18, "cd": 85, "dmgMul": 1.5 }
]
```

未写 `levels` 时用顶层字段，并用 `1 + (lv-1)*0.25` 作为默认伤害缩放（兼容现状）。

---

### 4.5 效果（Effect）类型目录 — 一期

每个效果：`{ "type": "...", ...params, "vfx"?: "...", "sfx"?: "..." }`

| type | 主要参数 | 用途 |
|------|----------|------|
| `damage` | `amount`, `school`(`phys`/`magic`/`pierce`), `scaleStat?` | 对命中目标伤害 |
| `heal` | `amount` | 治疗 |
| `applyBuff` | `buffId`, `duration?` | 上魔法效果 |
| `removeBuff` | `buffId` | 驱散 |
| `stun` | `duration` | 眩晕 tick |
| `slow` | `mul`, `duration` | 减速 |
| `statMod` | `atk`/`def`/`spd`/`asp`… | 瞬时改属性（少用；优先 Buff） |
| `addResource` | `gold`/`wood`/`mana`/`hp` | 加资源 |
| `dash` | `distance` | 简易位移（可选一期） |
| `summon` | `unitId`, `count`, `offset` | 刷怪（Boss 阶段可复用） |
| `castAbility` | `abilityId` | 连锁释放另一技能 |
| `vfx` | `id`, `at`(`caster`/`target`/`point`) | 纯表现 |
| `log` | `text` | 战斗日志 |
| `setFlag` | `key`, `value` | 写 `state.flags`（战役） |

**目标解析顺序：** 技能 `cast.shape` 选出目标列表 → 对每个目标依次跑 `effects`（可用 `effect.scope: "once"` 只对施法者执行一次，如自身 Buff）。

**示例：斩空波**

```json
{
  "id": "slash",
  "name": "斩空波",
  "kind": "active",
  "mana": 18,
  "cd": 90,
  "cast": { "target": "point", "shape": "line", "range": 3.2, "width": 0.9, "affects": "enemy" },
  "effects": [
    { "type": "damage", "amount": 28, "school": "phys", "scaleStat": "int", "scaleFactor": 0.4, "vfx": "slash_line" }
  ]
}
```

**示例：音速剑（自身 Buff）**

```json
{
  "id": "dance",
  "name": "音速剑",
  "kind": "active",
  "mana": 22,
  "cd": 160,
  "cast": { "target": "self", "shape": "none" },
  "effects": [
    { "type": "applyBuff", "buffId": "buff_dance", "scope": "once" },
    { "type": "log", "text": "{caster} 开启音速剑", "scope": "once" }
  ]
}
```

---

### 4.6 魔法效果（Buffs）

| 字段 | 类型 | 说明 |
|------|------|------|
| `duration` | number | 默认持续 tick；0=永久直到驱散 |
| `stack` | `refresh` \| `stack` \| `ignore` | 叠层规则 |
| `maxStacks` | number | |
| `mods` | object | `{ atk, def, spd, aspMul, ... }` |
| `period` | object | 可选周期：`{ every, effects: Effect[] }` |
| `onApply` / `onExpire` | Effect[] | |
| `icon` / `art` | string | 表现 |
| `hostile` | bool | Debuff 标记 |

**示例：**

```json
{
  "id": "buff_dance",
  "name": "音速剑",
  "duration": 80,
  "stack": "refresh",
  "mods": { "aspMul": 2.0 },
  "hostile": false
}
```

```json
{
  "id": "buff_haste",
  "name": "疾行",
  "duration": 160,
  "mods": { "spd": 0.08 }
}
```

运行时 `unit.buffs` 改为 `{ [buffId]: { until, stacks, mods } }`，`unitPower` 统一从 Buff + 装备被动汇总（替代现散落的 `dance`/`haste`/`ward`/`rally` 特判）。

---

## 5. 触发器（ECA）— 战斗 + 战役

### 5.1 触发器对象结构

```json
{
  "id": "trg_boss1_drop_book",
  "name": "头目掉落智力之书",
  "comment": "第一章 Boss 死亡时给背包智力之书",
  "enabled": true,
  "initiallyOn": true,
  "folder": "战役/第一章",
  "events": [
    { "type": "unitDeath", "filter": { "unitId": "boss1" } }
  ],
  "conditions": [
    { "type": "compare", "left": { "var": "chapter" }, "op": "==", "right": 1 }
  ],
  "actions": [
    { "type": "giveItem", "itemId": "int_book", "count": 1, "to": "partyBag" },
    { "type": "setFlag", "key": "boss1", "value": true },
    { "type": "log", "text": "头目倒下，获得智力之书" }
  ]
}
```

- **允许多事件**：任一事件命中即进入条件检查（OR）。  
- **条件**：全部满足（AND）；支持条件组 `Or`/`And`（二期可做；一期扁平 AND + `orGroup` 可选）。  
- **动作**：顺序执行；支持 `wait`（按 tick 排队，需运行时队列）。  
- **开关**：`TurnOn`/`TurnOff` 触发器自身。

### 5.2 运行时事件总线

`logic.js` 在关键节点调用：

```js
emit(state, 'unitDeath', { unit, killer, ... });
```

`TriggerEngine` 订阅并匹配。

### 5.3 一期事件目录

| 事件 type | 参数 | 说明 |
|-----------|------|------|
| `mapInit` | — | 开局 / setup 完成 |
| `chapterStart` | `chapter` | 进入章节 |
| `unitDeath` | `unitId?`, `kind?`, `boss?` | 单位死亡 |
| `unitDamaged` | `unitId?`, `minDmg?` | 受伤 |
| `abilityCast` | `abilityId?`, `unitId?` | 施放技能 |
| `itemUsed` | `itemId?` | 使用物品 |
| `itemEquipped` | `itemId?`, `slot?` | 装备 |
| `enterRange` | `point`/`unitId`, `radius`, `who` | 靠近交互点/单位 |
| `interact` | `interactiveId?`, `type?` | 点「互」成功 |
| `questFlag` | `key`, `value` | flags 变化 |
| `questComplete` | `questId?` | 当前目标完成 |
| `dialogueChoice` | `dialogueId`, `choiceId` | 对话选项 |
| `goldChanged` | `min?` | 金币变化 |
| `timerElapsed` | `timerId` | 计时器 |
| `periodic` | `everyTicks` | 周期（慎用） |

### 5.4 一期条件目录

| 条件 type | 参数 |
|-----------|------|
| `compare` | `left`, `op`(`== != > >= < <=`), `right`（支持变量/常量） |
| `unitAlive` | `unitId` / `heroId` |
| `hasItem` | `itemId`, `count?`, `where`(`bag`/`equipped`/`any`) |
| `hasBuff` | `unit`, `buffId` |
| `flagIs` | `key`, `value` |
| `chapterIs` | `chapter` |
| `selectedIs` | `heroId` |
| `chance` | `percent` | 随机（用 `state.seed`） |

**变量来源（left/right）：**  
`chapter`, `gold`, `wood`, `score`, `flag.<key>`, `hero.<id>.hp`, `event.unitId`, `event.dmg` 等。

### 5.5 一期动作目录（战斗 + 战役）

| 动作 type | 参数 | 说明 |
|-----------|------|------|
| `log` | `text` | |
| `dealDamage` | `target`, `amount`, `school` | |
| `heal` | `target`, `amount` | |
| `applyBuff` / `removeBuff` | `target`, `buffId` | |
| `castAbility` | `caster`, `abilityId` | |
| `giveItem` / `removeItem` | `itemId`, `count`, `to` | |
| `addGold` / `addWood` | `amount` | |
| `setFlag` | `key`, `value` | |
| `setQuest` | `questId` 或重建当前目标 | 轻量接入现有 `syncQuest` |
| `openDialogue` | `title`, `choices[]` | |
| `openPanel` | `forge` \| `shop` \| `bag` | |
| `startChapter` | `chapter` | |
| `spawnUnit` | `unitId`, `x`, `z`, `count` | |
| `teleport` | `unit`, `x`, `z` | 召回可数据化 |
| `revive` | `heroId`, `ratio` | |
| `joinHero` | `heroId` | 招募 |
| `setTimer` | `timerId`, `ticks` | |
| `enableTrigger` / `disableTrigger` | `triggerId` | |
| `runTrigger` | `triggerId` | 立即跑（忽略事件） |
| `markCheckpoint` | — | 存档点 |
| `setResult` | `win` \| `loss` | |
| `fx` | `vfxId`, `x`, `z` | |
| `wait` | `ticks` | 动作队列延迟 |

---

## 6. 编辑器 UI（对齐参考图）

### 6.1 物体编辑器

- 顶栏模块页签：**单位 | 物品 | 技能 | 魔法效果 | 触发器**
- 左：分类树 + 搜索 + 新建/复制/删除
- 右：两列属性表（名 | 值）；复杂字段弹窗（效果列表、技能多级）
- 效果列表：有序表，每行 type 下拉 + 参数表 + 上移下移
- 工具栏：加载 JSON、导出 JSON、校验、从当前游戏数据重置

### 6.2 触发器页签

- 左：文件夹树（触发器列表）
- 右上：允许 / 初始打开 / 注释
- 右下：事件 / 条件 / 动作三段列表；双击用函数选择器（分类目录来自 `triggers.catalog.json`）
- 参数用下拉（单位/技能/物品 ID 来自其它 JSON）

### 6.3 语言与风格

- 中文标签；深色桌面风，参考 War3 物编信息密度，但控件触控友好可略放大。

---

## 7. 与现有游戏接入

### 7.1 迁移映射（硬编码 → 数据）

| 现状 | 迁移后 |
|------|--------|
| `ITEMS` | `data/items.json` + 主动/被动技能 |
| `SKILLS` + `castSkill` 分支 | `abilities.json` + EffectPipeline |
| `buffs.dance/haste/...` 特判 | `buffs.json` + 通用 mods |
| `baseHeroes` / `makeEnemy` 数值 | `units.json` |
| Boss 掉落、金币达标、招募等 | 尽量改为 `triggers.json` |
| `RECIPES` / `SHOP_GOODS` | 暂保留独立 JSON；二期可加页签 |

### 7.2 兼容策略

1. 一期：`logic.js` 优先读 `data/*.json`；失败则回退内置表（保证 playtest 不挂）。  
2. 自测用同一套 JSON fixture。  
3. 存档 `exportCheckpoint` **不**内嵌整份物编；只存进度。物编版本号写入 `data/meta.json` 的 `dataVersion`。

### 7.3 表现接入

- 效果上的 `vfx`/`sfx` → `event(state,'fx',…)` / `state.fx.push`  
- `client.js` 维护 `vfx` id → Three/VfxKit 映射表（缺省用现有通用特效）

---

## 8. 实现分期建议

### P0 — 数据骨架 + 文档落地（本文）

- 目录约定、字段与 ECA 目录定稿。

### P1 — 运行时效果管线

- Loader + EffectPipeline + Buff 通用化  
- 把现有 12 个英雄技能 + 消耗品迁成 JSON 且自测通过  

### P2 — 物编 UI 四页签

- 单位/物品/技能/魔法效果 属性表 CRUD + 导入导出  

### P3 — 触发器引擎 + 编辑器

- 事件总线 + ECA 执行  
- 战役逻辑（Boss 掉落、招募、章节、对话）逐步从代码挪到触发器  

### P4 — 打磨

- 校验器、引用完整性（删技能时检查物品引用）、复制对象、撤销  

---

## 9. 校验规则（编辑器 + 运行时）

- ID 唯一、非空、`^[a-z][a-z0-9_]*$`
- 技能 `effects[].type` ∈ 目录；Buff/Ability 交叉引用存在
- 物品 `onUseAbility` / `passiveAbilities` 必须存在
- 单位 `skills[]` 长度 ≤ 4，id 有效
- 触发器引用的 trigger/unit/item/ability/buff id 有效
- 导出前跑一次校验，错误列表可点击定位

---

## 10. 已锁定决议 & 默认定稿

| 项 | 决议 |
|----|------|
| 技能/物品 | **效果管线（1A）** |
| 触发器范围 | **战斗 + 战役（2B）** |
| 页签 | 单位 / 物品 / 技能 / 魔法效果 / 触发器 |
| 场景物编 | 不做 |
| ID | 字符串，兼容现有 |
| 时间单位 | tick（20 tick/s） |
| 编辑器形态 | 工程内静态 Web 页 + JSON 文件 |
| 存盘 | 导出/导入 JSON 为主（可选目录 API） |

---

## 11. 待你确认后即可开工的点

请审阅本文后回复是否认可；若认可，实现顺序建议：**P1 运行时效果管线 → P2 物编四页签 → P3 触发器**。

若需改动，优先指出：

1. 效果类型是否要增删（如表中的 `dash`/`summon`）  
2. 战役动作是否要在一期就覆盖「开铁匠/商店/对话/章节」全套  
3. 编辑器存盘是否必须上 File System Access（直接写回 `data/`），还是导出下载即可  

确认后按你的反馈微调本文，再开始写代码。
