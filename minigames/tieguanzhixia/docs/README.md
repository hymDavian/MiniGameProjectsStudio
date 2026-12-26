# 《铁冠之下》文档索引

玩法以 `src/config/`、运行时代码与 `tests/` 为准。文档跟代码改。历史实测与旧稿在 `docs/archive/`。

## 设计文档（`design/`）

### 基础设计

| 文档 | 内容 |
|---|---|
| [01-game-design.md](design/01-game-design.md) | 玩法骨架；现行数值只认配置 |
| [02-decision-points.md](design/02-decision-points.md) | D1–D24 决议与现行值 |
| [03-hero-roster.md](design/03-hero-roster.md) | 多英雄轮换；姓名艾琳 / 岚；4 免费 + 3 卡池 |
| [04-art-style.md](design/04-art-style.md) | 美术风格、镜头、色板与单位辨识规范 |
| [05-terrain-system.md](design/05-terrain-system.md) | 地形、迷雾、水域、越崖与可破坏物 |
| [06-meta-progression.md](design/06-meta-progression.md) | 天赋武备/守备/经略/兵法 24 节点、圣物 20 件、洗点 77 |
| [07-monetization.md](design/07-monetization.md) | TapTap 无内购、广告换宝石、本机钱包；券 175 / 洗点 77 |
| [09-pacing.md](design/09-pacing.md) | 现行数值对照表；第 4—9 关待试玩 |
| [10-chapter-content.md](design/10-chapter-content.md) | 九关内容与目标 |
| [12-ads-commerce-design.md](design/12-ads-commerce-design.md) | 商业化、广告位、军需与卡池 |
| [campaign.md](design/campaign.md) | 战役现行规则一页汇总 |

### 多阵营与阶段设计（14–28）

| 文档 | 内容 |
|---|---|
| [14-multifaction-framework.md](design/14-multifaction-framework.md) | 多阵营框架 |
| [15-version-roadmap-and-content.md](design/15-version-roadmap-and-content.md) | 版本节奏与内容方向 |
| [16-faction-onboarding-checklist.md](design/16-faction-onboarding-checklist.md) | 新增阵营接入清单 |
| [17-equipment-progression.md](design/17-equipment-progression.md) | 装备跨局养成、背包与合成 |
| [18-officer-unification.md](design/18-officer-unification.md) | 带队官统一 2A |
| [19-officer-unification-2b.md](design/19-officer-unification-2b.md) | 带队官统一 2B |
| [20-phase3a-battle-membership.md](design/20-phase3a-battle-membership.md) | Phase 3A 战斗成员 |
| [21-phase3b-shared-economy-orders.md](design/21-phase3b-shared-economy-orders.md) | Phase 3B 经济与订单 |
| [22-phase3c-battle-loop-capture.md](design/22-phase3c-battle-loop-capture.md) | Phase 3C 战斗主循环与占点 |
| [23-phase4-player-feedback.md](design/23-phase4-player-feedback.md) | Phase 4/5 技能、交互、教程与 UI |
| [24-fog-xp-pause-settings.md](design/24-fog-xp-pause-settings.md) | Phase 6 经验条、暂停、迷雾 |
| [25-point-menu-build-cards.md](design/25-point-menu-build-cards.md) | Phase 7 分点操作条 |
| [26-city-reserve-and-spend-pause.md](design/26-city-reserve-and-spend-pause.md) | Phase 8 城主储备 |
| [27-context-tips-and-point-build-states.md](design/27-context-tips-and-point-build-states.md) | Phase 9 首局提示与分点工事 |
| [28-battle-hud.md](design/28-battle-hud.md) | 战斗 HUD：资源 4×2、消耗品横向 40px |

### 交接与平台（29–30）

| 文档 | 内容 |
|---|---|
| [29-next-feature-prompt.md](design/29-next-feature-prompt.md) | 后续功能推进提示词（原撞号 16） |
| [30-p1-platform-audit.md](design/30-p1-platform-audit.md) | P1 平台与包体复核（原撞号 24） |
| [31-faction-art-prompts.md](design/31-faction-art-prompts.md) | 阵营换皮与缺图生成提示词（图已接入） |

## 发布材料（`release/`）

| 文档 | 内容 |
|---|---|
| [taptap-submission-checklist.md](release/taptap-submission-checklist.md) | TapTap H5 提审准备清单 |
| [update-notes-2026-12-23.md](release/update-notes-2026-12-23.md) | 更新说明 |
| [store-update-copy.md](release/store-update-copy.md) | 商店 / 社媒更新文案 |

## 归档（`archive/`）

| 文档 | 内容 |
|---|---|
| [2026-12-24-campaign-history.md](archive/2026-12-24-campaign-history.md) | 改写前的 campaign.md 全文 |
| [2026-12-24-09-pacing-history.md](archive/2026-12-24-09-pacing-history.md) | 旧节奏实测与旧数值表 |
| [2026-12-24-01-game-design-history.md](archive/2026-12-24-01-game-design-history.md) | 01 初稿全文 |
| [2026-12-24-05-terrain-history.md](archive/2026-12-24-05-terrain-history.md) | 05 历史实测 |
| [2026-12-24-15-roadmap-history.md](archive/2026-12-24-15-roadmap-history.md) | 15 旧基线 |
| [2026-12-24-16-next-feature-prompt-history.md](archive/2026-12-24-16-next-feature-prompt-history.md) | 原 16 号后续提示词 |

## 机器索引

- [project-index.json](project-index.json)：构建生成，勿手改。

## 编号说明

- `08`、`11`、`13` 已移除，编号留空。
- 原两个 `16`、两个 `24` 已拆开：阵营清单仍为 16，迷雾暂停仍为 24；后续提示词改为 29，平台复核改为 30。
