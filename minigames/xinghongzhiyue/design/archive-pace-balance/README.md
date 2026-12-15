# 归档：节奏 · 数值 · 刷本密度（P0–P3 已实装）

> **已归档（2026-12）**，只读参考。现行权威见 [`../launch-readiness/`](../launch-readiness/)。
>
> 原状态：P0–P3 已实装。调参以 `data/balance.js` 为准；本目录仍为设计权威。

## 玩家目标（验收口径）

1. **开局偏弱**：需要操作与小幅成长才能稳清首波豺狼人，而非无脑碾压。
2. **镇北木门仍要快**：S1（对话村长 → 清村内豺狼 → 开门）保持 **约 1–2 分钟** 可完成，不人为拖。
3. **每后续阶段最少刷战力 5 分钟**：S2 磨坊岸、S3 渡口、S4 北径各自从「进入该阶段」到「解锁下一关卡门」之间，正常清剿/成长节奏 **≥ 5 分钟**（含必要战斗与短移动，不含挂机）。
4. **通关回访**：`instanceCleared` 后逻辑墙全开，**全图怪物明显加密**；空旷区补 **恢复泉水**（程序化模型，交互回血蓝 35%，有 CD，靠近可见剩余冷却）。

## 文档清单

| # | 文档 | 内容 |
|---|------|------|
| 00 | [00-verdict.md](./00-verdict.md) | 现状数值诊断与结论 |
| 01 | [01-pace-rebalance.md](./01-pace-rebalance.md) | 角色/XP/阶段节奏改案 |
| 02 | [02-farm-density.md](./02-farm-density.md) | 通关回访刷怪加密 |
| 03 | [03-healing-springs.md](./03-healing-springs.md) | 恢复泉水规格 |
| 04 | [04-implementation-roadmap.md](./04-implementation-roadmap.md) | 分期实装与验收 |

## 与既有系统关系

| 系统 | 关系 |
|------|------|
| `archive-world-enrichment` W0–W5 | 地图×2 / 流式 / 侧袋已落地；本包在其上调 **密度与数值**，不推翻拓扑 |
| `seedNeutralCamps` pressure | 首通加压保留；**回访弱化要改成回访加密** |
| StreamingKit 预算 | 加密必须同步上调 `enemySoft/Hard` 或分区 hydrate，避免软顶吞怪 |
| Meta / 难度 mul | 普通难度按本包基线调；噩梦/地狱仍走 Diff 乘数 |
