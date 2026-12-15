# 02 · 通关回访刷怪加密

## 1. 问题

`instanceCleared === true` 时：

- 软墙/逻辑墙解除 → 玩家可进整张放大地图
- 但 `seedNeutralCamps` **削弱**主线怪，侧袋配额仍按首通稀疏表
- 结果：大片空地 + 怪更弱 = 「没事干」

## 2. 目标

回访模式 = **自由清剿战场**：

- 怪 **更多**（优先），强度 **不低于首通杂兵**（可略低精英率，但禁止现状 0.72 削弱）
- 仍受 StreamingKit 预算约束，远距折叠，近处注水
- 与契约板 / 支线 / 挑战 BOSS 共存，不抢主线黄标（回访本来就是 `q_farm`）

## 3. 方案

### 3.1 反转回访乘区

```
首通 pressure：保留（或略降，因全局已 nerf 玩家）
回访：删除 HP×0.72 / ATK×0.75
改：
  - 主线残留怪：HP×1.0 / ATK×1.0（或 ×0.95）
  - 额外刷「farmPack」漫游：HP×1.05 / ATK×1.0，xp 用群落曲线
```

### 3.2 双配额口袋

蓝图 `sidePockets[]` 扩展可选字段：

```js
campQuota: { min, max },           // 首通
farmQuota: { min, max },           // 回访；缺省 = campQuota 各 ×2
spawnPoints: [...],                // 回访可复用；点不够则在 pocket 半径内抖动生成
```

`seedNeutralCamps`：

```
if (state.instanceCleared) use farmQuota else campQuota
```

第 1 章建议回访总量：**首通营数 ×2.0 ~ 2.5**（约 20–28 营锚点级，靠流式折叠）。

### 3.3 空域补点（fill densify）

对每个 `regions[].poly`：

1. 在多边形内按网格（如 8×8 世界单位）采样
2. 剔除：河/桥/建筑占位/悬崖带/距已有 camp < 6 的点
3. 回访时把采样点注册为 `kind: 'farm_roam'` 轻量营（roster 2–3，tier 按章）

首通 **不**注入 farm_roam，避免 S1 被淹没。

### 3.4 流式预算

| 模式 | enemySoft | enemyHard |
|------|-----------|-----------|
| 首通 | 现行 | 现行 |
| 回访 | **×1.35** | **×1.35** |

`Stream.budgetFor(state)` 读 `instanceCleared` 分支。

### 3.5 刷新

- 回访营 `cooldownMin/Max` 可略缩短（×0.85），提高刷战力密度
- 战斗中禁止 fold（已有 `campInCombat`）保持不变

## 4. 验收

1. 通关后重进 ch1：`state.camps.length` ≥ 首通 ×2
2. 队长周围 hydrate 后可见敌人数明显高于首通同位置
3. `formal_quest_chain_reach` 回访分支：stream 预算不爆硬顶连环报错
4. 主观：从村心跑到北径，途经空地应 **多次遇敌**，而非长距离真空
