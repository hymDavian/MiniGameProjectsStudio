# 02 · 运行时动态驻留（Streaming）

## 1. 原则

- **逻辑地形网格**可以整张存在（或按大区块分页），但 **敌人 / 可交互 / 建筑 mesh / 装饰** 不得开局全量激活。
- 世界拆成 **Stream Cell（流式单元）**；只对「玩家邻域 + 任务相关」做 hydrate（注水/激活）。
- 远距只保留 **Anchor（锚点）**：坐标、类型、seed、所属 Region；不进 `enemies[]` 活跃 AI，不建 Three 网格。

## 2. Stream Cell 划分

```
cellId = `${cx},${cz}`
cx = floor(x / CELL)
cz = floor(z / CELL)
```

| 参数 | 建议（缩放后世界） |
|------|-------------------|
| `CELL` | 24～32 世界单位（约一屏多一点） |
| 激活环 | 玩家所在 cell + Chebyshev 半径 **1**（共 ≤9 cells） |
| 预热环 | 半径 **2** 只加载「静态 mesh / 装饰」，不刷 AI |
| 卸载 | 离开半径 **2** 后：AI 回收为锚点；mesh dispose/回池 |

主线当前目标、契约目标、挑战 BOSS 所在 cell **强制常驻**（即使玩家折返）。

## 3. 内容分层

| 层 | 内容 | 驻留策略 |
|----|------|----------|
| L0 Terrain | type/elev/cliffFall | 整图或大块；优先整图若内存允许 |
| L1 Landmark | 种族枢纽、契约板、门/桥/闸、誓石 | 开章注入锚点；进环才建 mesh+interactive |
| L2 Camp | 野怪聚落 | 锚点表；进环 hydrate roster；出环若未交战则折叠 |
| L3 Decor | decor_*、墙段、草垛 | 仅预热环 mesh；可更激进裁剪 |
| L4 VFX/Audio | 环境音、雾 | 按 Region mood 切换，不跟每个 cell |

## 4. 预算（硬顶，可配置）

| 资源 | 软顶 | 硬顶 | 超限时 |
|------|------|------|--------|
| 活跃敌人（含群落） | 20 | 28 | 远距未交战群落优先卸载 |
| 活跃 interactives | 24 | 36 | 装饰交互延后 |
| 建筑 mesh 实例 | 18 | 28 | L3 先砍；同屏合并实例 |
| 寻路请求/帧 | 8 | 12 | 远距怪改直走/休眠 |
| 契约图腾+增援 | 计入敌人预算 | — | 接取时挤掉最远中立营 |

通关刷本（`instanceCleared`）预算可 +25%，但仍有硬顶。

## 5. 生命周期 API（逻辑层草案）

```
worldAnchors[]        // 序列化进 checkpoint 的轻量表
hydrateCell(cellId)
evictCell(cellId)
pinQuestCells(state)  // 主线/契约/挑战
tickStreaming(state)  // 每 N tick 根据队长位置调环
```

规则：

- **交战中**的群落不卸载（`camp.inCombat`）。
- 雇佣兵（临时队友）始终 pin，直到章末或解雇。
- 建筑交互状态（已买被动、已接种族任务）写在 `flags` / `meta.profile`，与 mesh 无关。

## 6. 客户端

- `client.js` 按 `view.streamCells` 或实体 `active` 位创建/销毁 `buildVoxelBuilding`。
- 卸载时 mesh 回 `VisualKit`/`对象池`；禁止每帧 new Material。
- 小地图：未 hydrate 的锚点可显示「淡色感叹号/烟」类提示（可选），避免空白感。

## 7. 验收

| 测项 | 通过条件 |
|------|----------|
| 开章瞬间敌人数 | ≤ 预算软顶 |
| 跑图穿越全章 | 峰值敌人 ≤ 硬顶；无泄漏（unload 后 enemies 无幽灵） |
| 接契约/开战 | 目标 cell 强制驻留 |
| 自测 | 新增 `streaming_budget_cap`；主线链自测仍过 |
