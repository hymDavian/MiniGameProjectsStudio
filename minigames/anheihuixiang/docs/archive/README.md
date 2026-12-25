# 文档归档说明

> 最近归档：2026-12-24。V2.0 开工时，把当时仍放在 `docs/` 第一级的 V1 长文基线和 2026-12-23 表现/机关批次移入本目录。  
> 现行入口：[`../README.md`](../README.md)。当前设计基线是 [`../design/v2-complete-game-design.md`](../design/v2-complete-game-design.md)。

本目录内为已完成 / 定稿的旧设计、进度、诊断与参考资料，不在当前开发第一级清单内。需要回溯历史结论时再取回。

## 2026-12-24 新归档

| 类别 | 路径 | 说明 |
| --- | --- | --- |
| V1 长文基线 | `v1-live-baseline/` | 原 `docs/game-design.md`。部分边界已过时，对照现行基线阅读 |
| 20261223 表现与机关 | `completed-20261223/` | 手感特效环境音频、素材盘点、机关设计与交接提示词 |

## 既有归档内容

| 类别 | 文件 / 目录 | 说明 |
| --- | --- | --- |
| 早期玩法设计 | `gameplay-guidance-design.md`、`tutorial.md`、`trading-feasibility.md`、`loading.md` | 玩法指引、新手教学、交易可行性、加载页工程记录 |
| 系统迭代进度 | `objective-system-progress.md`、`objective-system-todo.md` | 目标系统迭代交接契约（已完成到 S08） |
| 美术 / 资源记录 | `audio-design.md`、`resource_plan.md`、`resource-audit.md`、`resource-plan.md`、`resource-publishing.md`、`monster-model-upgrade.md`、`wolf-model.md`、`visual-style-reference.json`、`visual-style-references/` | 旧音频 / 资源计划盘点、模型升级、视觉风格参考 |
| 移动端优化 | `mobile-design-optimization.md` | 手游化优化方案（首批已实施） |
| 上一批公告 | `update-notice-20261214.md`、`update-notes-20261216-taptap-pack.md` | 已发布或已提测公告 |
| 20261218 设计 | `update-design-20261218-post40-subattr-terrain-sharedstash.md`、`update-design-20261218-worldstone-shard-forge.md` | 副属性/地形/公共库、世界之石 |
| 项目索引 | `project-index.json` | 2026-12-13 生成的旧索引 |
| 诊断产物 | `diagnostics/`、`reference/` | 模型诊断 JSON/GLB、音频诊断、草地参考图集 |
| 20261215 完成批次 | `completed-20261215/` | 装备扩充、上线前审查、上一批更新设定 |
| 20261217 完成批次 | `completed-20261217/` | 技能分支、职业祝福池、代码审查 |

### 20261217 批次已落地清单（对应 `completed-20261217/`）

- **技能分支**：四职业 16 技能各新增 B 路线；营地角色面板分支标签装配，进本快照锁定，旧档兜底原路线。
- **祝福分流**：抽取池 = 通用池 ∪ 当前职业池。
- **模型与表现**：巨熊 / 狼人 3D 与分支特效。
- **体验与手感**：移速、跑动体力、任务卡折叠、余烬之声节流。
- **存档与云存档**：旧 key 迁移、损坏备份、存储失败可见；TapTap 登录 / 云存档桥。
- **界面与移动端**：技能数值明细、设置中心、飘字开关、存档管理。

### 归档时未关闭、转入 V2 阶段 A 核对的遗留

- 分支、祝福与数值仍待真机手感复测。
- 云端与本地存档冲突选择、清空角色后的云同步，仍按阶段 A 的 A2 / A8 核对。
- 调试入口 `?gm=1` 仅供测试，发布包不得依赖。
- 20261215 的模型占位、广告真机、三端出包等工程项，不在本次文档整理范围内，需要时从旧审查稿回溯。

## 现行第一级（`docs/`）

- `README.md` — 文档索引
- `design/` — V2.0 设计稿、现行基线、第一批任务书
- `game-design.md` — 旧路径跳转
- `project-index.json` — 工程索引（构建时生成）
- 当前批次公告与包装材料在 `更新材料/`
