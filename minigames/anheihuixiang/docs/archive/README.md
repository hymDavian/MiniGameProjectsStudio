# 文档归档说明

> 归档时间：2026-12-15；2026-12-16 补归档上一批已完成设计与审查。本目录内为已完成 / 定稿的旧设计、进度、诊断与参考资料，**不在本期（20261216）开发第一级清单内**。
> 需要回溯历史结论时再从本目录取回；本期主文档为 `../update-design-20261216-skill-branch-blessing.md`。

## 归档内容

| 类别 | 文件 / 目录 | 说明 |
| --- | --- | --- |
| 早期玩法设计 | `gameplay-guidance-design.md`、`tutorial.md`、`trading-feasibility.md`、`loading.md` | 玩法指引、新手教学、交易可行性、加载页工程记录 |
| 系统迭代进度 | `objective-system-progress.md`、`objective-system-todo.md` | 目标系统迭代交接契约（已完成到 S08） |
| 美术 / 资源记录 | `audio-design.md`、`resource_plan.md`、`resource-audit.md`、`resource-plan.md`、`resource-publishing.md`、`monster-model-upgrade.md`、`wolf-model.md`、`visual-style-reference.json`、`visual-style-references/` | 旧音频 / 资源计划盘点、模型升级、视觉风格参考 |
| 移动端优化 | `mobile-design-optimization.md` | 手游化优化方案（首批已实施） |
| 上一批公告 | `update-notice-20261214.md` | 20261214 批次已发布公告，本期公告需与之合并表述 |
| 项目索引 | `project-index.json` | 2026-12-13 生成的旧索引 |
| 诊断产物 | `diagnostics/`、`reference/` | 模型诊断 JSON/GLB、音频诊断、草地参考图集 |
| 20261215 完成批次 | `completed-20261215/equipment-expansion-design.md`、`completed-20261215/update-audit-20261215.md`、`completed-20261215/update-design-20261215.md` | 装备扩充设计稿、上线前全量审查结论、上一批更新设定与开发任务列表；P0 机制（元素状态、回程卷轴、四职业被动）已落地归档 |

### 20261215 批次遗留待办（设计稿已归档，下列工程跟进项未关闭）

- **T10 模型占位**：8 只新怪 / 2 只新 Boss 数值、抗性、元素与行为已落地；本地绑骨 GLB 为占位件，定稿造型 / 贴图 / 面数以线上美术产线为准。
- **T12 数值复测**：法师回蓝 / 穿透、狂战低血三系与灰血 30% 门槛、狼回血比例、精英控制折算等档位待真机手感微调。
- **T13 模型工程遗留**：怪物模型脚底落地对齐、血蛭群贴图细化、贴近面数上限件复核低配开销、女妖裙摆悬浮高度；女皇骨架-几何错位治本重绑骨待定稿（当前权杖挂胸侧锚点止血）。
- **T14 宣发材料**：本批封面图、三端公告文案、实机截图待素材定稿后归档。
- **T15 TapTap 广告**：奖励视频代码适配完成，待渠道真机自测加载 / 完播发奖 / 降级，正式广告位随版本提审。
- **T16 三端出包**：233 模型白名单已补；待三端出包清单复核与提审更新包。

## 第一级保留文档（`docs/`）

- `update-design-20261216-skill-branch-blessing.md` — 本期技能分支、营地装配与职业祝福池改造主文档（分支 / 祝福池改造尚未落地；同批体验修复、手感修复与云存档已落地，见文档内「已落地」表）
- `game-design.md` — 核心玩法 / 属性 / 元素 / 职业 / 怪物基线
- `roguelike-blessing-design.md` — 祝福系统设计（本期职业池改造复用其原子/生命周期框架）
- `update-notes-20261216-taptap-pack.md` — 20261216 批次提测包更新说明（随本批发布，下一批归档）
