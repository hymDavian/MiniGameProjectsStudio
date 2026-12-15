# 03 · 恢复泉水（程序化）

## 1. 玩法规格

| 项 | 值 |
|----|----|
| 交互 | 靠近提示 → 确认/自动交互键（与宝箱/NPC 同管道） |
| 效果 | 恢复 **最大生命 35%** + **最大法力 35%**（对全队 joinedHeroes，或仅队长——建议 **全队**） |
| 冷却 | **90 秒**（`meta.tickRate` 换算 tick）；按泉水实例独立 CD |
| 耗尽表现 | 水面消停 / 石座变暗；CD 中不可再次触发 |
| 靠近 UI | 距 ≤ 4.5 显示世界标签或底部提示：`恢复之泉  冷却 0:42` / 可交互时 `按…恢复 35% 血蓝` |
| 首通/回访 | **两模式都生成**；回访可多 1–2 个点 |

## 2. 落点策略（程序化选点，非手摆唯一）

每章在 `MapBlueprint` 增加可选 `springHints: [{ x, z, id }]`，再加自动补点：

1. 优先 hints
2. 不足则在「空旷采样点」中选距营 ≥ 5、距河 ≥ 2、在 region poly 内的点
3. 第 1 章目标数量：**首通 3**、回访 **5**（含 hints）

建议 ch1 hints（缩放前坐标，随 expandS）：

| id | 约位 | 区域 |
|----|------|------|
| sp_village_yard | (9, 7) | 村内偏田，S1 可及但不破坏开门速度 |
| sp_mill_clearing | (20, 18) | 磨坊岸空地 |
| sp_ford_shelf | (38, 16) | 东岸 |
| sp_north_rest | (34, 29) | 北径（可回访才刷或首通锁到 rockCleared） |

## 3. 数据与逻辑

### 状态

```js
state.springs = [{
  id, x, z,
  readyAt: 0,          // tick
  cooldownTicks: 90 * tickRate,
  healRatio: 0.35,
  manaRatio: 0.35,
}];
```

### 交互

- `interactives` 类型：`heal_spring`
- `useSpring(state, springId)`：若 `tick < readyAt` → deny + 剩余秒数；否则按比例 clamp 恢复，写 `readyAt`，`event('heal_spring', …)`，pushLog

### 客户端

- `PropKit` / 小函数 `makeHealSpringMesh()`：石圈 + 水色柱/涟漪（程序化，不依赖外部 GLB）
- CD 中降低水色 emissive；近距更新 `springCdText`
- 不阻挡寻路（无 collision 或仅装饰半径）

## 4. 与药水关系

- 泉水不消耗背包
- CD 长于单瓶药节奏 → 鼓励地图迂回，不替代战斗中爆发喝药

## 5. 验收

1. 交互一次：全队 hp/mp 增加约 35% 上限（满血不溢出）
2. 立即再交互：拒绝并提示剩余 CD
3. 靠近 CD 中泉水可见倒计时
4. 自测：`heal_spring` 冷却与比例
