# 归档：内容扩充包（Phase E0–E7 MVP）

本目录为 **2026-12 已实装并验收** 的内容扩充设计稿快照，**只读参考**，不再作为现行权威。

现行方向见：[`../launch-readiness/`](../launch-readiness/)；世界结构后续包见 [`../archive-world-enrichment/`](../archive-world-enrichment/)。

## 已交付摘要

| Phase | 主题 | 状态 |
|-------|------|------|
| E0 | MetaSave v4、誓石复活、已通关离开 | 已交付 |
| E1 | `expandS≈1.75` 拉宽、cliffBands、侧袋锚点 | 已交付 |
| E2 | 中立群落配额/刷新、主线压力 | 已交付 |
| E3 | 词条装备管道 MVP | 已交付 |
| E4 | 普通/噩梦/地狱三难度 | 已交付 |
| E5 | 契约板 + 模板支线 MVP | 已交付 |
| E6 | 每章挑战 BOSS + 记事增量 | 已交付 |
| E7 | 成就徽章墙 MVP | 已交付 |

附带落地修复（通关体验）：过河软墙、落石接近垫、雾墙接近垫、坠崖误触、敌人朝向、回访凯恩出生等。

## 文档清单（快照）

| # | 文档 |
|---|------|
| 00 | [00-vision-overview.md](./00-vision-overview.md) |
| 01 | [01-map-scale-terrain.md](./01-map-scale-terrain.md) |
| 02 | [02-combat-camps-revive.md](./02-combat-camps-revive.md) |
| 03 | [03-side-quests-random.md](./03-side-quests-random.md) |
| 04 | [04-meta-save-instance.md](./04-meta-save-instance.md) |
| 05 | [05-difficulty-ng.md](./05-difficulty-ng.md) |
| 06 | [06-equipment-affixes.md](./06-equipment-affixes.md) |
| 07 | [07-narrative-audio-journal.md](./07-narrative-audio-journal.md) |
| 08 | [08-challenge-bosses.md](./08-challenge-bosses.md) |
| 09 | [09-achievements.md](./09-achievements.md) |
| 10 | [10-combat-enemies-vfx.md](./10-combat-enemies-vfx.md) |
| 11 | [11-implementation-roadmap.md](./11-implementation-roadmap.md) |

## 已知缺口（已由 archive-world-enrichment 承接）

- 主线仍偏短；侧内容弱引导，冲黄标易错过。
- 程序化建筑大多仅 Lab 展示场 / 装饰 `hut`，未进正式章交互。
- 地图再放大后需**动态流式加载**，不可全量驻留。
- 设计稿中的签名叙事支线、偶发契约等未做满。
