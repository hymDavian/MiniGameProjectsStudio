# 04 · 单一 Meta 存档与章节副本化

## 1. 目标

- 玩家成长数据维护为**单一存档（Meta Save）**，**不再按章节各存一套战力**。
- 可用**后续章节战力**进入前面章节。
- 已通关章节：无强制主线；地图变为**可重复刷的副本实例**；界面提供**离开章节**按钮。

## 2. 存档结构

### 2.1 拆分

```js
MetaSave v4 = {
  v: 4,
  profile: {
    party: [/* 英雄等级、技能、装备实例 */],
    inventory: [],
    stash: [],
    currencies: { scrap, bloodSeal, ... },
    unlockedDifficulties: ["normal"], // + nightmare, hell
    highestClear: { 1: "normal", 2: "normal", ... },
    achievements: {},
    badges: [],
    journalFlags: {},
    settings: {}
  },
  campaign: {
    ch1Done: true,
    ch2Done: true,
    ch3Done: false,
    ch4Done: false,
    // 首通进度仅用于未通关章的 Stage 旗帜；通关后可归档
    inProgress: null | { chapterId, stageFlags, optionalFlags }
  }
}
```

章内临时状态（群落冷却、地面物、当前契约 seed）**不进 Meta**，只在实例内存；离开即丢（或可选「快速再进」保留 seed）。

### 2.2 迁移

- 旧 `v:3` 分章 checkpoint：合并为取**最高进度英雄**与并集 `chNDone`。
- 继续 dual-write：`OpenDesignGameSDK.storage` + `localStorage`（`scarlet-oath-meta`）。

### 2.3 单一存档原则

- 禁止「第 2 章存档角色」与「第 1 章存档角色」分裂。
- Lab 共用同一 Meta 队伍，可单独记 Lab 最佳。

## 3. 章节实例生命周期

```
Lobby.选章(chapterId, difficulty)
  → 创建 ChapterInstance
  → 若 !chNDone：加载主线 Stage 状态（来自 campaign.inProgress 或新开）
  → 若 chNDone：主线标记为 cleared；显示「残留战场」；生成群落/契约/挑战入口
  → 玩
  → Leave / 通关结算 / （无失败）
  → 写回 Meta.profile；更新 chNDone / highestClear
  → 回 Lobby
```

### 3.1 已通关章行为

| 系统 | 行为 |
|------|------|
| 主线任务 | 不强制；日志显示「本章已平定」 |
| 门禁 | 默认**全开**（方便刷）；可选「回忆模式」锁回首通门禁（成就向） |
| 头目 | 变为「回响头目」可选再战（掉落降或周目表） |
| 离开按钮 | 始终显示于暂停菜单与 HUD 角落 |
| 战力 | 带入当前 Meta 全装 |

### 3.2 未通关章

- 仍按 Stage 解锁 Region。
- 允许带「超前战力」？**允许**（单一存档自然结果）；若担心碾压，可用最低推荐提示，不强制。
- 通关后写入 `chNDone`，解锁 Lobby 下一章，并弹出难度提升提示（见 05）。

## 4. 「离开章节」按钮（脱离）

### 4.1 位置

- HUD：已通关章常驻「脱离」图标。
- 暂停菜单：所有章都有「返回战役大厅」。
- 誓石旁：对话「结束本次出征」。

### 4.2 确认

- 未通关且有未保存 Stage：二次确认「进度已写入，确定返回？」。
- 已通关：一次性确认即可。
- 战斗中可离开（清理实例）；不惩罚装备。

### 4.3 与誓石区别

| | 誓石复活 | 离开章节 |
|--|----------|----------|
| 位置 | 仍在章内 | 回 Lobby |
| 目的 | 继续打 | 结束本次实例 |

## 5. Lobby 呈现

- 章卡片状态：锁定 / 进行中 / **已平定（可刷）**。
- 已平定显示：当前难度、历史最高难度、挑战 BOSS 是否击杀。
- 难度下拉：仅已解锁档。

## 6. 验收

- [ ] 刷新页面后 Meta 成长不丢；章通关标记正确。
- [ ] 用第 4 章装进入第 1 章可正常游玩。
- [ ] 已通关章无强制主线且有脱离按钮。
- [ ] 离开后再进，队伍仍是同一套装备。
