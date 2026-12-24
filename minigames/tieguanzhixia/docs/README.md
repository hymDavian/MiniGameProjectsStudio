# 《铁冠之下》文档索引

本目录只保留**具体设计文档**、**平台发布材料**与构建产出的模块索引。历史验证记录、审核/修复报告、测试日志、截图证据与历史归档快照已按文档清理移除；回归入口为 `tests/self-test-*.mjs` 与 `tests/run-self-tests.mjs`。

设计文档只描述规则、接口与行为；构建、测试与界面实测记录不再附在设计文档中，验证由 `tests/` 承担。

## 设计文档（`design/`）

### 基础设计（恢复自旧核心设计稿，仍作现行基础）

| 文档 | 内容 |
|---|---|
| [01-game-design.md](design/01-game-design.md) | 完整目标稿：玩法循环、英雄/兵种、关卡、成长、美术与商业化总览 |
| [02-decision-points.md](design/02-decision-points.md) | D1–D24 设计决议记录（历史决策，冲突时以现行设计/代码为准） |
| [03-hero-roster.md](design/03-hero-roster.md) | 多英雄轮换、待命带队官、等级共享与装备独立 |
| [04-art-style.md](design/04-art-style.md) | 美术风格、镜头、色板与单位辨识规范 |
| [05-terrain-system.md](design/05-terrain-system.md) | 地形/高度/迷雾/水域/可破坏物规则 |
| [06-meta-progression.md](design/06-meta-progression.md) | 天赋、圣物、熟练、大厅与周目成长 |
| [07-monetization.md](design/07-monetization.md) | 英雄抽卡与混合变现结构 |
| [09-pacing.md](design/09-pacing.md) | 首章节奏与数值冻结（含 2026-12-25 难度调整，当前调参对照表） |
| [10-chapter-content.md](design/10-chapter-content.md) | 九关内容、目标与数据执行口径 |
| [12-ads-commerce-design.md](design/12-ads-commerce-design.md) | 商业化、消耗体系、广告位、军需与卡池设计 |
| [campaign.md](design/campaign.md) | 战役玩法：一局怎么打（玩家向规则汇总） |

### 多阵营与阶段设计（14–27）

| 文档 | 内容 |
|---|---|
| [14-multifaction-framework.md](design/14-multifaction-framework.md) | 多阵营框架抽象重构方案（总骨架） |
| [15-version-roadmap-and-content.md](design/15-version-roadmap-and-content.md) | 版本节奏与内容方向（阵营/兵种/建筑/战役/地图/UI） |
| [16-faction-onboarding-checklist.md](design/16-faction-onboarding-checklist.md) | 新增阵营接入清单 |
| [17-equipment-progression.md](design/17-equipment-progression.md) | 装备跨局养成、背包与合成 |
| [18-officer-unification.md](design/18-officer-unification.md) | 带队官统一 2A：真实待命英雄与共享模型 |
| [19-officer-unification-2b.md](design/19-officer-unification-2b.md) | 带队官统一 2B：装备/基础值/复活/光环/目标-治疗 |
| [20-phase3a-battle-membership.md](design/20-phase3a-battle-membership.md) | Phase 3A：带队官成员方案与共享战斗成员规则 |
| [21-phase3b-shared-economy-orders.md](design/21-phase3b-shared-economy-orders.md) | Phase 3B：经济/工人、生产/订单、发展队列与目标适配器 |
| [22-phase3c-battle-loop-capture.md](design/22-phase3c-battle-loop-capture.md) | Phase 3C：战斗主循环、治疗、占点与遗迹共享 |
| [23-phase4-player-feedback.md](design/23-phase4-player-feedback.md) | Phase 4/5：技能、交互、镜头、金库、教程与 UI 信息架构 |
| [24-fog-xp-pause-settings.md](design/24-fog-xp-pause-settings.md) | Phase 6：经验条等宽、暂停设置、战争迷雾过渡 |
| [25-point-menu-build-cards.md](design/25-point-menu-build-cards.md) | Phase 7：分点操作条工事卡、选中框与反馈 |
| [26-city-reserve-and-spend-pause.md](design/26-city-reserve-and-spend-pause.md) | Phase 8：城主储备线与暂停城主自动花费（局内） |
| [27-context-tips-and-point-build-states.md](design/27-context-tips-and-point-build-states.md) | Phase 9：首局情境提示与分点工事施工/建成态 |

### 现行 HUD（28）

| 文档 | 内容 |
|---|---|
| [28-battle-hud.md](design/28-battle-hud.md) | 战斗 HUD 与背包版式的现行实现：资源 4×2、英雄卡+等级合并、44px 单竖列消耗品、左棋盘右详情背包 |

## 发布材料（`release/`）

| 文档 | 内容 |
|---|---|
| [taptap-submission-checklist.md](release/taptap-submission-checklist.md) | TapTap H5 提审准备清单：当前 zip 事实、适配/包体、提审素材、后台步骤与待办 |
| [update-notes-2026-12-23.md](release/update-notes-2026-12-23.md) | 更新说明（V0.5，TapTap H5 渠道包） |
| [store-update-copy.md](release/store-update-copy.md) | 商店 / 社媒更新文案：短标题、完整公告与精简版要点 |

## 机器索引

- [project-index.json](project-index.json)：由 `scripts/gen-project-index.mjs` 在构建时生成（模块、uiId、配置键、assetIds）。`index.html`、`src/main.js` 与自测会读取它；**保持原位，勿手动编辑**。

## 编号与清理说明

- 编号 `08`（旧开发计划）、`11`（旧 UI 版式方案）、`13`（单族向 WC3 靠拢更新计划）**已移除**，其仍有效的现行内容由 14/15/23/28 与 `campaign.md` 承接；编号留空以免破坏既有引用。
- 旧调研（00）、开发计划（08）、单族更新计划（13）、美术生产方案与全部历史归档快照、阶段验证/审核/修复报告、过程截图均已删除。
- 恢复的 01–07、09、10、12 与 `campaign.md` 是**基础设计/玩法规则**，部分细节（英雄数量、装备/锻造、UI/商业化）已被 17–28 更新；**冲突时以较新的设计文档与当前代码/配置为准**。
- 历史验证不再以 docs 记录；回归入口见 `tests/` 与根 `README.md`。发布事实以当前 zip 与 `release/taptap-submission-checklist.md` 为准。
