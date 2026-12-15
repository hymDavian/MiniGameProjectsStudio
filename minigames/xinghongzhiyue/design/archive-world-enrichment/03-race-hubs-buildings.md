# 03 · 种族建筑枢纽与五类交互

## 1. 目标

把 `data/buildingSpecs.js` + `VoxelBuildingKit` 中已有建筑，从 Lab 展示场迁入正式章，并绑定可玩交互：

| 交互槽 | 玩家得到什么 | 主要建筑角色 |
|--------|--------------|--------------|
| **Hire** 临时雇佣兵 | 本章内 1 名助战单位（章末或死亡解雇） | 营房 / 佣兵营 / 酒馆 |
| **Shop** 种族特货 | 限定商品（消耗品/材料/外观无关的功能货） | 市集 / 农舍 / 地穴 / 工棚 |
| **Bless** 种族增益 | 短时或本章 Buff | 圣堂 / 月井 / 灵鼓 / 生命·魔力泉 |
| **Quest** 种族任务 | 1 条签名或模板支线（改路线） | 议厅 / 会堂 / 生命树 / 霜骨主城 |
| **Passive** 种族被动 | 解锁 1 个可装备/可开关的被动技能（进 Meta） | 锻火 / 祭屋 / 古树 / 咒霜神殿 / 机巧工棚 |

装饰类 `decor_*`：默认无强交互（可开箱/回血井例外），用于地貌与路引。

## 2. 种族与建筑映射（权威表）

### 2.1 人族 `human`（暖石猩红）

| kitId | 标签 | 交互 |
|-------|------|------|
| `hu_barracks` | 征募营房 | **Hire**：誓约民兵 / 弩手（二选一，章限 1） |
| `hu_farm` / `nu_market` | 粮仓·市集 | **Shop**：干粮包、加固木、人族特制绷带 |
| `hu_sanctum` | 星辉圣堂 | **Bless**：本章护甲+或受疗+（互斥短 CD） |
| `hu_hall` | 誓约议厅 | **Quest**：人族任务（寻人/护民/清村外） |
| `hu_forge` | 锻火工坊 | **Passive**：学习「锻火专注」（技能伤小幅↑，占被动槽） |
| `hu_tower` | 铜徽哨塔 | 侦察：短暂揭示迷雾 / 标记最近聚落（弱交互） |

### 2.2 兽族 `orc`（赭石橄榄）

| kitId | 交互 |
|-------|------|
| `or_barracks` | **Hire**：战牙狂战士（高攻短耐） |
| `or_burrow` | **Shop**：战牙药膏、投矛捆 |
| `or_lodge` | **Bless**：战吼（短时攻速）或 **Passive**：「血怒余烬」 |
| `or_hall` | **Quest**：兽族荣誉猎（精英标记） |
| `or_tower` | 警报：拉附近中立营（慎用） |

### 2.3 暗夜 `nightelf`（青苔紫辉）

| kitId | 交互 |
|-------|------|
| `ne_ancient` | **Hire**：守枝卫士（偏坦） |
| `ne_moonwell` | **Bless**：回蓝/回能泉（站立回复） |
| `ne_tree` / `ne_hall` | **Quest**：狩月（毁图腾/护灯） |
| `ne_tree` | **Passive**：「月影步伐」（移速或闪避向） |

### 2.4 不死 `undead`（骨白霜青）

| kitId | 交互 |
|-------|------|
| `ud_crypt` | **Hire**：霜骨尸卫（慢、嘲讽向） |
| `ud_grave` / `ud_zig` | **Shop**：霜瓶、诅咒符纸 |
| `ud_temple` | **Bless**：霜甲 或 **Passive**：「寒骸韧性」 |
| `ud_necro` | **Quest**：招魂残页（收集/镇压） |

### 2.5 中立 `neutral`（章间通用）

| kitId | 交互 |
|-------|------|
| `nu_merc` | **Hire**：随机种族佣兵池（贵、强） |
| `nu_tavern` | **Hire** 弱池 + 传闻（指向最近未接种族 Quest） |
| `nu_market` | **Shop**：杂货 + 低权重特货 |
| `nu_fountain_hp` / `mp` | **Bless**：站立回复（有 CD/日限） |
| `nu_lab` | **Passive**：机巧小技（陷阱伤/互动加速） |
| `nu_gate` | 回出生枢纽或已解锁 Region 锚点（限次） |

## 3. 交互统一数据形

```js
{
  id: 'hub_hu_barracks_r0',
  type: 'race_hub',
  kitId: 'hu_barracks',
  faction: 'human',
  services: ['hire'],          // hire|shop|bless|quest|passive|scout
  regionId: 'R0_village',
  streamPin: false,            // 主路旁可 false；关键枢纽 true
  stockSeed: 41001,            // 商店/佣兵池
  questTemplateId: null,       // 或指向签名任务
  passiveId: null,
}
```

- `props` 仍用 `type:'building', kitId` 出视觉；同坐标挂 `interactive` `race_hub` 或建筑自带 `services`。
- UI：沿用 panel 模式（`hire` / `race_shop` / `bless` / `passive_learn`），文案中文。

## 4. 规则与平衡

| 规则 | 说明 |
|------|------|
| 雇佣 | 每章同时最多 **1** 名临时兵；占队但不进 Meta 永久；撤离/通关清空 |
| 特货 | 只卖功能货；价格锚在章金掉落；噩梦/地狱加税 |
| 增益 | 同 faction Bless 本章可重复但共享 CD；不与药水无限叠（有衰减） |
| 种族任务 | 每章每种族 **1** 条；与契约板互不阻塞；完成后记事 + 小额词条/材料 |
| 被动 | 全局槽位 **2**（可调）；重复学习同被动只升 1 级至上限；进 `_metaProfile.passives` |
| 流式 | 枢纽锚点进 L1；玩家进入 cell 才可交互 |

## 5. 章内种族布局原则

- **每章 2 个主力种族主题** + **1 组中立**（酒馆/佣兵/市集/泉）。
- 开局 Region：放「温和」人族或中立，降低教学成本。
- 中后 Region：放冲突感种族（兽/暗夜/不死）形成风景切换。
- 枢纽放在**主路视线内或支路 ≤8 秒绕行**，禁止纯藏图。

具体落点见 `chapters/ch*.md`。

## 6. Lab 展示场

Lab 建筑网格保留为**图鉴/调试**；正式章不再依赖 Lab 才能见到建筑。可选：图鉴中标注「已在第 N 章出现」。
