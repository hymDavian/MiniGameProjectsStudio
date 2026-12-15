# 《猩红誓约》世界富化设计包（World Enrichment）

> 在 **E0–E7 已交付** 基础上：地图场景宽高再翻倍、主线走廊拉长并可插入支线、散落更多野怪聚落、丰富地貌，并把 Lab 中已有的**程序化种族建筑**做成可交互枢纽；大地图必须用**运行时动态驻留**，禁止全量铺满。

## 文档清单

| # | 文档 | 主题 |
|---|------|------|
| 00 | [00-vision.md](./00-vision.md) | 愿景、支柱、与归档关系、不做清单 |
| 01 | [01-map-double-terrain.md](./01-map-double-terrain.md) | 宽高×2、主路加长、地貌语言 |
| 02 | [02-streaming-budget.md](./02-streaming-budget.md) | 动态分区加载 / 对象预算 / 卸载规则 |
| 03 | [03-race-hubs-buildings.md](./03-race-hubs-buildings.md) | 程序化建筑 → 雇佣/商店/增益/任务/被动 |
| 04 | [04-side-quests-camps.md](./04-side-quests-camps.md) | 主线插入支线、聚落密度、引导 |
| 10 | [10-roadmap.md](./10-roadmap.md) | 分期实装与验收 |

### 分章富化

| 章 | 文档 |
|----|------|
| 1 暮村血契 | [chapters/ch1-dusk-village.md](./chapters/ch1-dusk-village.md) |
| 2 断桥夜戍 | [chapters/ch2-canyon-night.md](./chapters/ch2-canyon-night.md) |
| 3 锈蚀矿脉 | [chapters/ch3-rust-mine.md](./chapters/ch3-rust-mine.md) |
| 4 猩红祭坛 | [chapters/ch4-scarlet-altar.md](./chapters/ch4-scarlet-altar.md) |

## 设计支柱（一句话）

1. **拓扑可认**：Region / Barrier / Stage 顺序保留，只把区间「撑长、撑开」。
2. **主线够长，支线可插**：黄标主路 8–15 分钟级；侧翼枢纽与支线可选但不藏死。
3. **建筑有用途**：`BUILDING_SPECS` 各族建筑进正式章，对应雇佣兵 / 特货 / 增益 / 种族任务 / 被动。
4. **流式优先**：逻辑格可大，**活跃实体与 mesh 按流式单元驻留**；远距只留锚点。
5. **可重复刷**：契约板、群落、挑战门、种族枢纽在通关回访仍有内容。

## 归档索引

- Phase A/B 主线骨架：[`../archive-phase-ab/`](../archive-phase-ab/)
- Phase E0–E7 内容扩充 MVP：[`../archive-content-expansion/`](../archive-content-expansion/)
