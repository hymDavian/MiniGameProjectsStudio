# 10 · 实装路线图（World Enrichment）

## 1. 总原则

- **先流式骨架，后铺内容**：没有预算硬顶就禁止把聚落/建筑×2。
- **主线拓扑冒烟每步必跑**：`formal_quest_chain_reach` + 章门接近垫。
- 文档权威（世界结构）：本目录；下一阶段数值/刷本见 [`../archive-pace-balance/`](../archive-pace-balance/)。

## 2. 分期

### Phase W0 — 流式与预算 ✅ MVP（2026-12）

| 任务 | 文档 | 状态 |
|------|------|------|
| Anchor 表 + hydrate/evict + pinQuestCells | 02 | `StreamingKit` + `tickStreaming` |
| 敌人预算软/硬顶；远营折叠 | 02 | 群落注水/折叠 |
| 建筑 `streamWarm` 客户端可见性 | 02 | client 开关 |
| 自测（并入 `formal_quest_chain_reach`） | 02 | 开章≤软顶、远营可注水 |

### Phase W1 — 地图 ×2 与地貌带 ✅ MVP（2026-12）

| 任务 | 文档 | 状态 |
|------|------|------|
| `expandS` 1.75→3.5；正式章 `168×126` | 01 | `MAP_EXPAND_S` + 四章蓝图 |
| 河宽略加、不跟 S 线性翻倍 | 01 | `carveFormalRiver` half=2.2 |
| 路引装饰（灯/箱/干草等 visualOnly） | 01 | `seedPathDecorProps` |
| 重跑寻路链 / 流式 / 主路长度自测 | — | paths≈181–242；链全绿 |

### Phase W2 — 种族枢纽五交互 MVP ✅ MVP（2026-12）

| 任务 | 文档 | 状态 |
|------|------|------|
| `race_hub` interactive + Hire/Shop/Bless 三槽 | 03 | `RaceHubKit` + panel |
| Passive 进 Meta（2 槽） | 03 | `_metaProfile.passives` |
| 第1章人族+兽族落点 | ch1 | `CH1_HUBS` inject |
| Quest/传闻 stub + 锻台跳转 | 03 | MVP |
| Lab 展示场保留为图鉴 | 03 | 未改 Lab |
| 自测并入 `formal_quest_chain_reach` | — | `race=ok` |

### Phase W3 — 聚落加密 + 引导 ✅ MVP（2026-12）

| 任务 | 文档 | 状态 |
|------|------|------|
| 侧袋配额上调；流式折叠 | 04 / 02 | 四章 pocket 加密；stream 仍绿 |
| 契约板气泡、酒馆传闻、哨塔标记 | 04 | `tickGuideHints` / rumor / `race_scout` |
| 小地图枢纽色点 | 04 | 种族色 + 交战后聚落点 |

### Phase W4 — 主线插入支线 + 种族 Quest ✅ MVP（2026-12）

| 任务 | 文档 | 状态 |
|------|------|------|
| 每章 1–2 条 A 层钩子 | chapters | ch1 门前失踪 / 渡口渔网 |
| 种族 Quest 与契约去重 | 03 / 04 | hub 接取交令；口袋封锁 |
| 任务日志 `side` 区 | 04 | 青色次级标记 + 日志 |
| 软曝光气泡 | 04 | `tickSideQuests` expose |

### Phase W5 — 分章铺满 2–4 ✅ MVP（2026-12）

| 任务 | 文档 | 状态 |
|------|------|------|
| ch2 暗夜、ch3 兽+不死、ch4 混合落点 | chapters | `CH2/3/4_HUBS` inject |
| ch2–4 各 1 条 A 层支线钩子 | chapters | 雾灯 / 锈齿 / 名册 |
| 挑战口袋与枢纽互不打架 | 08(归档) | `hubConflictsChallenge` |
| 契约雾灯与支线去重 | 03 | `suppressContract` |

## 3. 依赖

```
W0 ─► W1 ─► W2 ─┬─► W3
                └─► W4 ─► W5
                         └─► pace-balance P0…（已归档）
```

## 4. 验收清单（摘要）

- [x] 开章活跃敌人 ≤ 软顶（`formal_quest_chain_reach` · stream）
- [x] 主线链自测全绿（c1–c4 + race）
- [x] 第1章至少 3 座可交互种族建筑（`CH1_HUBS`）
- [x] 盲测：契约板气泡 / 酒馆传闻 / 支线曝光（W3–W4）
- [x] 章均主路长度 ≥ 现网 ×2（paths≈181–242）
- [x] 契约/日志区域展示中文地名（非 `R0_village`）

## 5. 仍不做

无边开放世界、种田基地、联网、取消主线黄标、全图永久驻留 AI。

世界结构包到此收口；**开局过强 / 升级过快 / 回访空旷 / 恢复泉** 已移交 [`../archive-pace-balance/`](../archive-pace-balance/)。
