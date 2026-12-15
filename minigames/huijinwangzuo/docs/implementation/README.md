# 程序实现文档（按模块）

> **定位**：描述 `scripts/Game/` 中**已落地**的架构、职责与数据流；规格仍以 [design/](../design/README.md)、[ui/](../ui/README.md)、[GDD](../design/GDD.md) 为准。  
> **速查 API**：[api/](../api/README.md) · **进度**：[STATUS.md](../STATUS.md) · **AI 规则**：[ai/AI_DEV_RULES.md](../ai/AI_DEV_RULES.md)

## 代码根目录

```
scripts/
  main.lua                 # 全局事件订阅入口
  Game/
    App/                   # 状态机、关卡装配、存档、视图数据组装
    Battle/                # 局内战斗、地形、AI、触发器、经济
    Meta/                  # 回廊养成、成就、天赋、遗物收藏
    UI/                    # UIApp、屏幕、控件、主题
    Data/                  # 静态表：地图 M01–M10、技能、敌人…
    Core/                  # 战斗公式、RNG、对象池、表工具
  procedural/              # 离线工具脚本（如关卡布局导出）
```

## 模块索引

| 模块 | 实现说明 | API 速览 | 主要设计依据 |
|---|---|---|---|
| App | [app/OVERVIEW.md](app/OVERVIEW.md) | [api/app.md](../api/app.md) | GDD 16 · UI_CODE §2 |
| Battle | [battle/OVERVIEW.md](battle/OVERVIEW.md) | [api/battle.md](../api/battle.md) | GDD 4–9 · DESIGN_CONTRACTS |
| Meta | [meta/OVERVIEW.md](meta/OVERVIEW.md) | [api/meta.md](../api/meta.md) | GDD 养成 · ACHIEVEMENTS |
| UI | [ui/OVERVIEW.md](ui/OVERVIEW.md) | [api/ui.md](../api/ui.md) | UI_DESIGN · UI_CODE_DESIGN |
| Data | [data/OVERVIEW.md](data/OVERVIEW.md) | [api/data.md](../api/data.md) | campaign M*.md · Maps |
| Core | [core/OVERVIEW.md](core/OVERVIEW.md) | [api/core.md](../api/core.md) | GDD 4.5 战斗公式 |

## 运行时主链路（战役一局）

```mermaid
flowchart LR
  main["main.lua"] --> AppState["App.AppState"]
  AppState --> UIApp["UI.UIApp"]
  AppState --> LevelRunner["App.LevelRunner"]
  LevelRunner --> BattleSys["Battle.*"]
  LevelRunner --> CampaignRun["App.CampaignRun"]
  CampaignRun --> SaveManager["App.SaveManager"]
  LevelRunner --> Data["Data.M* / Maps"]
  UIApp --> Screens["UI.Screens"]
  BattleHud["App.BattleHud"] --> Screens
  BattleView["App.BattleView"] --> UIApp
```

## 与归档的边界

里程碑中的「已实现」断言若与本文冲突，以**当前代码 + STATUS** 为准；历史过程见 [archive/](../archive/README.md)。