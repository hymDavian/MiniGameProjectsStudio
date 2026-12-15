# 归档：UI · 成长 · 视觉打磨（2026-12）

本目录为 **已实装并验收** 的会话交付快照，**只读参考**，不再作为现行权威。

- 世界/分章权威仍见：[`../archive-world-enrichment/`](../archive-world-enrichment/)
- 数值节奏 / 刷本密度 / 恢复泉：[`../archive-pace-balance/`](../archive-pace-balance/)
- **现行权威**（上线就绪）：[`../launch-readiness/`](../launch-readiness/)

## 已交付摘要

| 包 | 主题 | 关键落点 | 状态 |
|----|------|----------|------|
| U1 | 过场与底栏叠层 | `client.js` 过场层 / HUD z-index | 已交付 |
| U2 | 队伍与角色卡 | 左栏 party HUD、「角」面板、程序化头像 | 已交付 |
| U3 | 成长属性点 | 升级 `+3 attrPts`、`alloc_attr`、属性分配 | 已交付 |
| U4 | RPG 英雄面板 | HP/MP/XP 条与数字、战斗格、程序化技能图标 | 已交付 |
| U5 | 战斗提示板 tipboard | 固定层飘字，避免被面板 transform 裁切 | 已交付 |
| U6 | 物资栏滚动条隐藏 | `#bag` / 左栏 CSS | 已交付 |
| V1 | 非地形饱和度与描边 | VoxelChibi / Building / Item / Prop punch+flat+edges | 已交付 |
| V2 | 夜间可读性 | 实体补光、`TerrainKit.lightingForDay` 不改地貌 | 已交付 |
| V3 | 金色抖动宝箱 + 掉落提示 | 开启态金箱、`chestBob`、lootText | 已交付 |

## 文档清单

| # | 文档 |
|---|------|
| 00 | [00-delivered-snapshot.md](./00-delivered-snapshot.md) |

## 明确未做（已由 archive-pace-balance 承接）

- 开局过强 / 升级过快的数值下调
- 每阶段 ≥5 分钟刷战力节奏（镇门除外）
- 通关回访加密刷怪
- 场景空旷区恢复泉水
