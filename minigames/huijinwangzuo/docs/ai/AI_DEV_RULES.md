# 《灰烬王座》AI 开发规则（项目层）

> **适用范围**：在本仓库内由 AI 或协作者实施的**玩法、UI、数据、战役逻辑**等任务。  
> **默认生效入口**：[AGENTS.md](../../AGENTS.md) 中 **「《灰烬王座》项目开发规则（默认生效）」**（客户端/Agent 通常只注入 AGENTS.md；本节为详版与维护副本）。  
> **引擎与 Maker**：AGENTS.md 托管段 + [engine-docs/](../../engine-docs/index.md)。  
> **更新**：2026-11-27

---

## 一、任务开始前（强制）

在编写或修改 `scripts/` 内逻辑之前，按顺序完成：

### 1. 确认是否已有系统设计

| 步骤 | 动作 |
|---|---|
| A | 读 [docs/README.md](../README.md) 定位领域（design / campaign / ui / terrain / content） |
| B | 读 [STATUS.md](../STATUS.md) §三–§六，确认该能力**已实现 / WIP / 未做 / 已收档** |
| C | 若涉及数值、经济、触发器契约 → [DESIGN_CONTRACTS.md](../design/DESIGN_CONTRACTS.md) |
| D | 若涉及界面 → [UI_DESIGN.md](../ui/UI_DESIGN.md)（视觉与交互）+ [UI_CODE_DESIGN.md](../ui/UI_CODE_DESIGN.md)（代码分层） |
| E | 若涉及关卡地貌 → [terrain/README.md](../terrain/README.md) 导读链（实现 vs 设计稿） |
| F | 若涉及台词/空间叙事 → `campaign/` 活文档；**勿**用 [NARRATIVE_OPTIMIZATION_BACKLOG.md](../campaign/NARRATIVE_OPTIMIZATION_BACKLOG.md) 继续迭代（已收档） |
| G | **禁止**将 `docs/archive/` 当作当前规格（见 [archive/README.md](../archive/README.md)） |

若设计文档与 STATUS 冲突：**以 STATUS + 较新日期的活文档为准**；无法判断时先向用户确认，勿臆造机制。

### 2. 确认是否已有代码实现

| 步骤 | 动作 |
|---|---|
| A | 读对应模块 [implementation/](../implementation/README.md) 总览，确认职责边界与主文件 |
| B | 在 `scripts/Game/` 下 `grep` 模块名 / 能力关键词，避免重复造轮子 |
| C | 读 [api/](../api/README.md) 速览，优先**扩展现有公开 API**，而非平行新模块 |
| D | 地图与章节数据：`Game.Data.Maps` + `Game.Data.M01`…`M10`；入口装配：`Game.App.LevelRunner` |
| E | 改 UI 时确认是否应走 `UICtx` 注入（见 UI_CODE_DESIGN §3），禁止 UI 直接 `require` 业务层 |

### 3. 输出实施意图（建议）

动手前用一两句话写明：**依据哪份设计 §、改哪些 `require` 路径、是否纯数据变更**。纯文档任务跳过代码检查。

---

## 二、文档类型对照

| 类型 | 路径 | 何时读 |
|---|---|---|
| 策划总案 | [design/GDD.md](../design/GDD.md) | 机制定义、阵营 AI、成长公式概念 |
| 设计契约 | [design/DESIGN_CONTRACTS.md](../design/DESIGN_CONTRACTS.md) | 数值/经济/触发器已定口径 |
| 程序实现说明 | [implementation/](../implementation/README.md) | 模块划分、数据流、已实现边界 |
| API 速览 | [api/](../api/README.md) | 函数签名与调用关系速查 |
| 战役/叙事设计 | [campaign/](../campaign/README.md) | 文案、空间、地形意图（非 Lua API） |
| 现状与待办 | [STATUS.md](../STATUS.md) | 唯一「项目进度」入口 |

---

## 三、按任务类型的最短路径

| 任务 | 设计 | 实现 | API |
|---|---|---|---|
| 新触发器 / 关卡事件 | DESIGN_CONTRACTS · GDD 触发器章 · M*.lua 示例 | [implementation/battle/OVERVIEW.md](../implementation/battle/OVERVIEW.md) | [api/battle.md](../api/battle.md) |
| 战役 carry / 存档 | GDD 进度 · DESIGN_CONTRACTS 成长 | [implementation/app/OVERVIEW.md](../implementation/app/OVERVIEW.md) | [api/app.md](../api/app.md) |
| 回廊 Meta / 成就 | ACHIEVEMENTS · GDD | [implementation/meta/OVERVIEW.md](../implementation/meta/OVERVIEW.md) | [api/meta.md](../api/meta.md) |
| 战斗 HUD / 屏幕 | UI_DESIGN · UI_CODE_DESIGN | [implementation/ui/OVERVIEW.md](../implementation/ui/OVERVIEW.md) | [api/ui.md](../api/ui.md) |
| 敌人/技能/遗物数据 | GDD · M4 缺口文 | [implementation/data/OVERVIEW.md](../implementation/data/OVERVIEW.md) | [api/data.md](../api/data.md) |
| 地形 / 混战图 | PROCEDURAL_TERRAIN · campaign 地貌链 | battle 地形小节 | [api/battle.md](../api/battle.md) |

---

## 四、编码原则（本项目摘要）

1. **入口事件**：全局 `SubscribeToEvent` 仅在 [main.lua](../../scripts/main.lua)；业务 Update 由 `AppState` / `LevelRunner` 分发（GDD 16.2）。
2. **逻辑与表现**：`Unit` 等逻辑实体与 `*View` 分离；结算与存档用 `CampaignRun.Capture` + `entryLevel`，尊重 `tempLevel` 契约。
3. **UI**：`UIApp` 单入口刷新；视图数据为纯表，命令走 `ctx.cmd`。
4. **数据**：章节图注册 `Maps.Register`；勿在 Trigger 内直接改存档。
5. **最小 diff**：只改完成任务所需的文件；除非用户要求，不顺手重构。

---

## 五、文档维护

- 新增**跨模块公开 API** 或 **新子系统**：同步更新 `docs/implementation/<域>/OVERVIEW.md` 与 `docs/api/<域>.md`。
- 设计决策变更：改活设计文档 + STATUS；历史说明移入 `archive/` 而非删改旧里程碑正文。
- 仅文档整理任务：**不得**修改 `scripts/` 逻辑（与用户约定一致）。

---

*维护约定：增删强制步骤时同时改 AGENTS.md 同名章节与本文。`.cursor/rules/tapzhizao-doc-first.mdc` 仅指向 AGENTS.md。*