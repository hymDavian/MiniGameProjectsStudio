# API 速览索引

> 仅列**模块公开函数**（`Module.Name` 或约定入口），便于实施前检索。细节以源码与 `.emmylua` 为准。  
> 架构说明：[implementation/](../implementation/README.md)

| 文档 | 模块前缀 |
|---|---|
| [app.md](app.md) | `Game.App.*` |
| [battle.md](battle.md) | `Game.Battle.*`（含地形/触发器） |
| [meta.md](meta.md) | `Game.Meta.*` |
| [ui.md](ui.md) | `Game.UI.*` |
| [data.md](data.md) | `Game.Data.Maps` 与数据表约定 |
| [core.md](core.md) | `Game.Core.*` |

**require 规则**：游戏模块写作 `require("Game.App.LevelRunner")`，路径相对 `scripts/`。