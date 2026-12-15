# 00 · 交付快照（UI / 成长 / 视觉）

## 1. 成长与面板

### 属性点

- 升级时：`skillPts +1`，**`attrPts +3`**，另有 `maxHp +18` / `atk +2`（当前公式，待节奏包重估）。
- 动作：`alloc_attr` → `allocateAttr(state, attr, heroId)`，消耗 1 点到 `str|agi|int`。
- 面板入口：左下「角」→ `#hero-panel`；可分配时显示 **+** 角标。

### 经验条

- 升级阈值：**`level * 40` XP**（`awardKill` while 循环）。
- 击杀经验对 **joinedHeroes 全队** 叠加同一份 `enemy.xp`。
- HUD：队伍列表 + 英雄面板双处展示 XP 进度。

### tipboard

- 与 `#hero-panel` **兄弟节点**，`position: fixed`，避免父级 `transform` 裁切战斗飘字。

## 2. 视觉

- **地形除外** 的体素套件提高饱和与边缘对比（punch / flat / edges）。
- 夜间：英雄与关键实体补本地光，保证轮廓可读；地貌光照曲线单独保持。
- 宝箱：开启后金色材质 + 轻微抖动（`chestBob`）；掉落文案进 tip / lootText。

## 3. 自测锚点（逻辑）

`runSelfTests` 中含：

- `alloc_attr` 白名单与点数扣减
- 升级发放 `attrPts +3`

## 4. 与节奏问题的关系（诊断入口）

本包 **强化了成长反馈可见性**，但未下调开局面板与 XP 曲线，因此玩家体感「一出来就很强、升得很快」会更明显。数值修正见 `archive-pace-balance/`。
