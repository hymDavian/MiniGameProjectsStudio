# 开发现状与待办清单

> **更新日期：2026-11-27**  
> **当前阶段：战役 m01–m10 可通；UI 书架章节 + 战斗 HUD 成型；叙事层已收档；§7 差距表已回写（Maker `2a9fc4c`；玩法基线 `c268090`）**  
> 目录：[README.md](README.md)（含 [implementation/](implementation/README.md) · [api/](api/README.md) · [AI 规则](ai/AI_DEV_RULES.md)）  
> 关联：[GDD](design/GDD.md) · [战役总纲](campaign/CAMPAIGN_01.md) · [UI 设计](ui/UI_DESIGN.md) · [设计契约](design/DESIGN_CONTRACTS.md) · [成就](content/ACHIEVEMENTS.md)

---

## 一、一句话现状

- **远端**：`c876cdd` 构建成功（`2a9fc4c` 起：UI_DESIGN §7 回写 + 收档小改；[预览](https://maker.taptap.cn/app/701fe535-fe9a-43c2-9d2a-5300809ec8c9?localDev=1)）。玩法/UI 代码基线仍为 `c268090`。叙事文案基线 `a086df6`。
- **叙事层**：**已收档**（P5+ 不做）；见 [收档索引](archive/milestones/2026-11-27-narrative-layer-closed.md)。
- **平台**：TapTap 成就服务未开通（`sync_achievements` → **403**），游戏内成就调用 offline 降级。

里程碑细则：[叙事文案](archive/milestones/2026-11-27-narrative-pass.md) · [叙事系统/地图](archive/milestones/2026-11-27-narrative-systems-ui-map.md)

---

## 二、工程规模（2026-11-27 实测）

| 类别 | 数量 |
|---|---|
| Lua 文件（`scripts/`） | **129** |
| 代码行数（约） | **26,250** |
| 入口 | `main.lua`（**~37 行**，`Start` + 事件转发 + 成就 Init） |
| Shader / Material | 2 + 2（M0 Toon / 地形迷雾） |

历史逐文件明细（M0–M3 时代）已移出，见 [归档说明](archive/STATUS-superseded-detail-2026-11-27.md)。

---

## 三、玩法与系统（可用）

| 域 | 状态 | 要点 |
|---|---|---|
| 双模式 | ✅ | 回廊 Meta（英雄/遗物/天赋/书架章节/混战/每日页）⇄ 战斗 |
| 战斗核心 | ✅ | 移动、自动普攻/施法、目标选择、减甲流、Buff、物品技能、商店金币 |
| 战役链 | ✅ | `Maps` 注册 m01→m10；`CampaignRun` carry；坐/砸/重燃 + `seasonEnding` |
| 崩塌节奏 | ✅ | 各章 `Meta.collapseTime` + `t_collapse_*` 旁白；取主线余烬 `hastenCollapse`（剩余时间收到约六成） |
| 触发器 / 隐藏 | ✅ | `HiddenTask`、完美路线 flag、成就触发点接线 |
| 混战 | ✅ | `ArenaGenerator` 种子图、S/A/B 评级；**程序化复杂地形**（modifiers + 3 archetype）✅ 本地，见 [PROCEDURAL_TERRAIN_SYSTEM.md](terrain/PROCEDURAL_TERRAIN_SYSTEM.md) |
| 导航 / 碰撞 | ✅ | 地形三角网格碰撞 + 流场；陡坡通行近似 |
| 成就（本地） | ✅ | `Achievements.lua` + 结算/隐藏上报；远端定义缺失 → offline |
| 音效 | ✅ | 程序化 `Sound`；BGM 资源仍缺 |

---

## 四、战役叙事与 UI（对照代码）

> **叙事层已收（2026-11-27）**：十章台词与地图数据按现行版本冻结；优化 backlog 批次 A/B 已落地，P5 追问不上线。下文为**现状对照**，非开放迭代清单。

### 4.1 十章内容

| 图 | 等级上限 | 叙事/机制摘要 |
|---|---|---|
| m01 | 5 | 燃尽村庄、600s 崩塌、存火石、三村民救援 |
| m02 | 6 | 无声林地、林母、**炉边静场**（`hearthInterlude`） |
| m03 | 8 | 矿脉短视野、幽灵/吊坠、熔核兽 |
| m04 | 10 | 白塔防守、霜狼波次、临时 Lv.10 碑（契约已落地） |
| m05 | 11 | 沙海、首领三分支 + 后果 hint |
| m06 | 13 | 三阵营、祭司信物、**炉边静场** |
| m07 | 15 | 虚空防守、难民 |
| m08 | 17 | 记忆三幕探索、雪地余烬 |
| m09 | 19 | 前厅残卫、Boss 停手隐藏 |
| m10 | 21 | 王座双结局 + `SeasonCoda` 回廊余波 |

对话：电影条 + 打字机；**环境句**走右侧 `EnvHint` 色条（不进电影条）。结算隐藏项文案：**「未明的债」**。

### 4.2 章节与战斗 UI

| 能力 | 提交状态 | 说明 |
|---|---|---|
| 书架章节入口 | ✅ `a086df6` | `CampaignMapScreen` / `CampaignBrief` 封面散文 |
| 任务卡（本章/目标/追踪） | ✅ `c268090` | Ember 规范任务卡 + **命运追踪行**（`CastFate`） |
| 小地图 | ✅ | 右上圆形缩略 |
| **大地图** | ✅ `c268090` | 点小地图打开全屏；探索格与 `Fog` 同步 |
| 后果选择提示 | ✅ `c268090` | `ShowActionSheet.hint`；M01 救援一次性提示 |
| 炉边静场 | ✅ `c268090` | M02/M06 首通胜利后、进结算前 |

规格提案（未实现）：[CINEMATIC_TIMELINE_SYSTEM.md](campaign/CINEMATIC_TIMELINE_SYSTEM.md)。

### 4.3 内容量（GDD 目标对照）

| 类型 | 现状（约） | 目标倾向 |
|---|---|---|
| 敌人定义 | 26+（含 m04–m10 角色） | 20+ 种 ✅；美术占位几何仍多 |
| 技能 | 23 | 40+ 待扩 |
| 物品 | 14+ | 60+ 待扩 |
| 遗物 | 17 | 40+ 待扩；tier 经济见 [DESIGN_CONTRACTS](design/DESIGN_CONTRACTS.md) |

---

## 五、阻塞与平台项

| 项 | 状态 | 说明 |
|---|---|---|
| TapTap 成就服务 | ⛔ | 403「未开通」；需开发者中心开通后 `sync_achievements` + 创建 22 项（见 [ACHIEVEMENTS.md](content/ACHIEVEMENTS.md)） |
| 广告 / 内购 | ❌ | UI 框架位预留，未接 SDK |
| 正式动画/模型 | 🔶 | 人形程序化姿态；部分 Boss 球体占位。调试台已配姿态模板/左右镜像/程序化烘焙初稿/动作克隆工具，关键帧在预览验收后导出固化（见 [battle OVERVIEW](implementation/battle/OVERVIEW.md) 提速工具小节） |

---

## 六、开放工作（按优先级）

> 下一焦点：**非叙事**（成就平台、UI 文档对齐、内容/资产）。叙事 P5 已取消，见 [NARRATIVE_OPTIMIZATION_BACKLOG](campaign/NARRATIVE_OPTIMIZATION_BACKLOG.md) 收档声明。

### P0 — 平台与文档对齐

1. **成就服务开通**：平台侧一次性配置；开通后 `sync_achievements` + 创建 22 项（见 [ACHIEVEMENTS.md](content/ACHIEVEMENTS.md)），禁止自动发布。
2. ~~**UI_DESIGN §7 差距表回写**~~ ✅ 2026-11-27 已对齐 `c268090` 实况（见 [UI_DESIGN §7](ui/UI_DESIGN.md#7-功能覆盖差距表)）。

### P1 — 体验与数值

3. **数值/经济实测**：按 DESIGN_CONTRACTS 方案 A 做章节经验/碎片/商店回归（headless + 实机抽测）。

### P2 — 内容与美术

5. **地形关卡设计** 🔶 WIP：十章 `TerrainCampaign` 固定 archetype + modifiers + flatten 链已落地；见 [TERRAIN_LEVEL_DESIGN.md](campaign/TERRAIN_LEVEL_DESIGN.md) 映射表，待 m01/m05 实机 + 鸟瞰 PNG 验收。纹理：[TERRAIN_GROUND_TEXTURE_AUDIT.md](campaign/TERRAIN_GROUND_TEXTURE_AUDIT.md)。
6. **资产替换**：树精/林母/熔核兽等占位模型；正式骨骼动画。
7. **内容放量**：技能/物品/遗物池按 GDD 目标补数据；`m05_share_all` 等成就待玩法验收。
8. **广告位五处**：结算/商店/每日/复活（接 SDK 前仅布局）。

### P3 — 技术债

9. **调试开关收尾**：`Debug.ENABLED` 上线策略；非关键 `DebugTeleport` 等可配置化（非阻塞）。
10. **地图边界**：动态钳制已做；物理围栏/撞墙感待内容标定。

---

## 七、技术债务（活跃）

| # | 项 | 说明 |
|---|---|---|
| 1 | 边界无物理围栏 | 按 `terrainSize` 钳制；无地形栅栏 |
| 2 | Actor 对象池 | 仅导航缓冲池；波次刷怪密集后再评估 |
| ~~3~~ | ~~UI 差距表滞后~~ | ✅ 2026-11-27 §7 已回写 |

已关闭项（main 拆分、RNG、UnitRegistry、地形碰撞、流场导航等）见 [2026-11-26 归档](archive/milestones/2026-11-26-m4-systems-and-achievements.md)。

---

## 八、验证与提交记录

| 项 | 结果 | 备注 |
|---|---|---|
| 叙事层收档 | ✅ | 2026-11-27；[索引](archive/milestones/2026-11-27-narrative-layer-closed.md) |
| 远端构建 | ✅ | `c876cdd`（§7 在 `2a9fc4c`）；玩法 `c268090` |
| 上一档远端 | ✅ | `a086df6` 叙事文案基线 |
| LSP（近期批次） | ✅ | 叙事 B 审核：129 文件 0 语法错误 |
| 成就远端 | ⛔ | 403 offline 降级验证通过 |
| 本地预览验收（2026-11-27） | 🔶 | Lua validate PASS；m02/m06 炉边静场与大地图视觉 **建议人手点验** |

更早逐项断言（M0–P3、M4 前置 14/14 等）见各里程碑归档，本页不再重复。

---

## 九、已完成里程碑（归档索引）

| 归档 | 内容 |
|---|---|
| [M0_REPORT.md](archive/M0_REPORT.md) | Toon / 地形 / 迷雾 |
| [2026-11-25 UI 与 M4 数据](archive/milestones/2026-11-25-ui-and-m4-data.md) | UI B1–B4、遗物/技能首批 |
| [2026-11-26 M4 系统与成就](archive/milestones/2026-11-26-m4-systems-and-achievements.md) | 接入点、m04–m10、成就本地 |
| [2026-11-27 叙事迭代](archive/milestones/2026-11-27-narrative-pass.md) | 地形/对话/书架/去游戏化（`a086df6`） |
| [2026-11-27 叙事系统与地图](archive/milestones/2026-11-27-narrative-systems-ui-map.md) | P1–P4、命运/静场、大地图（已同步 `c268090`） |
| [2026-11-27 叙事层收档](archive/milestones/2026-11-27-narrative-layer-closed.md) | 冻结决策与归档链 |
| [旧 STATUS 明细废止说明](archive/STATUS-superseded-detail-2026-11-27.md) | 过时 §2/§5/§7 指向 |

---

*文档版本 v4.0 · 2026-11-27（实况入口；历史明细已归档）*