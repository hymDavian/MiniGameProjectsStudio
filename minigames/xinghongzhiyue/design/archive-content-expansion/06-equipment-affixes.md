# 06 · 装备词条随机与编辑器配置

## 1. 目标

- 装备从「固定属性 + 固定技能效果」转为：**底材基线 + 随机词条**。
- 对象编辑器可为每件底材配置：**允许随机的词条池、条数、数值范围、基线属性**。
- 升级一眼可读（参考 D4「少而强」）；Unique 保留固定传奇效果。

## 2. 物品结构

```js
ItemInstance = {
  uid,
  baseId,          // 编辑器底材
  rarity,          // normal | magic | rare | legendary | unique
  itemLevel,       // 由怪/区域等级生成
  baseline: { ... }, // 底材固有（武器伤害区间、护甲基线）
  affixes: [       // 随机词条
    { affixId, roll, tier }
  ],
  uniquePower: null | "fixed_id",
  bindState: "meta"
}
```

### 2.1 稀有度与词条数

| 稀有度 | 词条数 | 说明 |
|--------|--------|------|
| 普通 white | 0 | 仅基线；分解材料 |
| 魔法 blue | 1 | 单强词条 |
| 稀有 yellow | 2 | 主流升级装 |
| 传奇 orange | 2 + 1 传奇词缀 | 传奇词缀来自池或底材限定 |
| 暗金 unique | 固定词条表 | 构筑核心，不随机主效果 |

原则：**稀有不要堆 5+ 微词条**；避免鉴定疲劳。

## 3. 词条池设计

### 3.1 分类

| 类 | 例 | 槽位限制 |
|----|----|----------|
| 进攻 | 攻击、暴击、技能增强 | 武器/饰品权重高 |
| 防御 | 最大生命、减伤、抗性 | 护甲 |
| 机动 | 移速、技冷却 | 靴/饰品 |
| 资源 | 能量回复、杀回 | 全 |
| 战术（RTS 向） | 召唤物耐久、控制时长、对精英伤害 | 本游戏特色 |

### 3.2 数值：基线 × 范围

编辑器字段：

```json
{
  "baseId": "blade_rust_01",
  "baseline": { "dmgMin": 8, "dmgMax": 12, "slot": "weapon" },
  "affixRules": {
    "allowedGroups": ["offense", "tactical"],
    "blockedAffixes": ["move_speed"],
    "magic": { "count": 1, "tierRange": [1, 3] },
    "rare": { "count": 2, "tierRange": [2, 4] },
    "legendary": { "count": 2, "legendaryPool": "blade_leg_A", "tierRange": [3, 5] }
  }
}
```

词条定义：

```json
{
  "affixId": "crit_chance",
  "group": "offense",
  "tiers": [
    { "t": 1, "min": 0.02, "max": 0.04 },
    { "t": 5, "min": 0.08, "max": 0.12 }
  ],
  "display": "+{pct} 暴击率"
}
```

生成时：`roll = lerp(min,max,rng)`，展示四舍五入到可读精度。

### 3.3 馅饼切片（SOP）

掉落流程：

1. 是否掉装（含 no-drop 切片）。
2. 选 TC → 底材。
3. 选稀有度（权重受难度、精英、MF 影响）。
4. 按 `affixRules` 抽组 → 抽具体词条（不重复组，可选）。
5. 按 tierRange 与 itemLevel 钳制。

高难度 = 更高 tier 切片变大，而非只加绝对数值。

## 4. 与旧固定装迁移

| 旧内容 | 迁移 |
|--------|------|
| 固定数值装 | 变为「基线 + 预置稀有展示用 roll」或 Unique |
| 固定技能特效装 | Unique 或传奇词缀 |
| 商店货 | 刷新时现场 roll；可显示「今日货」 |

## 5. 编辑器 UX 需求

在现有 object-editor 上扩展面板：

1. **基线属性**编辑（数值、槽位、图标）。
2. **允许随机性**：勾选词条组、黑名单、每稀有度条数与 tier 上下限。
3. **预览**：按钮「随机 10 次」列出结果，方便手感。
4. **校验**：空池、tier 颠倒、Unique 却开随机 → 报错。

权威细则可回链归档：`archive-phase-ab/object-editor.md`，但以本文件为词条系统权威。

## 6. 对比与分解

- 对比：高亮优于当前装备的词条。
- 分解：得 scrap / bloodSeal，供后期（可选）重铸单条——**重铸可二期**，一期只随机掉落。

## 7. 验收

- [ ] 同底材两件稀有装属性可不同。
- [ ] 编辑器改范围后新掉落服从新范围。
- [ ] Unique 效果仍固定可辨。
- [ ] 玩家能在 2 秒内判断「要不要换上」。
