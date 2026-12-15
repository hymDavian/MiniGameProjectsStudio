# 04 · 实装路线图

## Phase P0 — 调参骨架 + 开局/XP nerf

| 任务 | 落点 | 验收 |
|------|------|------|
| 抽出 `BALANCE` 常量 | `data/balance.js` 或 logic 顶 | 单处改 XP/升级加成 |
| 英雄开局缩放 | `units.json` 或 newGame 乘区 | 表或运行时一致 |
| XP / 升级白送属性 | `awardKill` | 自测升级阈值 |
| S1 XP 微调（可选） | flags.gateOpen 前乘区 | 开门仍快 |

## Phase P1 — 阶段密度（首通 S2+）

| 任务 | 落点 | 验收 |
|------|------|------|
| ch1 sidePockets campQuota 上调 | `formal_ch1.js` | 链自测 stream 仍绿 |
| 必要时 S2+ 击杀软门槛 | flags + syncQuest | 不挡 S1 |
| 手测 S2/S3/S4 ≥5 min | 设计验收 | 记录战斗时钟 |

## Phase P2 — 回访加密

| 任务 | 落点 | 验收 |
|------|------|------|
| 删除回访削弱；farmQuota | `seedNeutralCamps` | 回访营数 ×2+ |
| region 空域 farm_roam | seed 辅助函数 | 途经遇敌 |
| stream 预算回访 ×1.35 | StreamingKit / budgetFor | 无硬顶雪崩 |

## Phase P3 — 恢复泉水

| 任务 | 落点 | 验收 |
|------|------|------|
| spring 状态 + useSpring | logic.js | 自测 35% + CD |
| 程序化模型 + CD 文案 | PropKit / client | 靠近可见倒计时 |
| ch1 hints + 自动补点 | map blueprint | 首通 3 / 回访 5 |

## 依赖顺序

```
P0 ─► P1 ─► P2 ─► P3
         └─（P3 可与 P2 并行，若人手够）
```

## 明确不做（本包）

- 推翻 W1 地图尺度或取消流式
- 联网、基地种田
- 为拖时间而加无敌墙 / 强制对话
- 改动 2–4 章叙事文本（数值可复用 BALANCE，蓝图加密可随 P1 后期拷贝公式）

## 文档状态

- 本目录：**已归档（P0–P3 已实装，2026-12 迁入 `archive-pace-balance/`）**
- 现行权威：`design/launch-readiness/`（上线就绪包）
- 数值口径仍以 `data/balance.js` 为唯一真源
