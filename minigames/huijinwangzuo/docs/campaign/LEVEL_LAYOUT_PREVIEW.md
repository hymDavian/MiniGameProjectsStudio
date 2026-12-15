# 关卡鸟瞰预览（高度 + 通行性 + 数据标点）

当前局内地形是 **程序化噪声高度场**（`Game.Battle.Terrain`），阻挡几乎只靠 **坡度上限**（`NavGrid.SLOPE_LIMIT`），没有关卡数据里的墙体/装饰碰撞。因此会出现「一片可走的白地」——功能验收能过，但缺少 **引导路线、瓶颈、地标**。

本工具用于 **不进游戏** 或 **少进游戏** 地查看每张图的：

| 图层 | 含义 |
|------|------|
| 颜色 | 相对高度（低蓝 → 高褐） |
| 发紫/压暗 | 坡度不可通行（软阻挡） |
| 绿点 | 出生点 `Meta.spawn` |
| 青点 | `escape` 撤离 |
| 黄/蓝/紫等 | 拾取、NPC、商店等 `Interactables` |
| 红点 | `Enemies` |

对应关卡设计流程中的 **阶段 1：鸟瞰图（Player's-eye Map）**——先看整图再走主路径（`level-layout-design` / `spatial-terrain-design`）。

---

## 方式 0：地形预览窗口（推荐 · v0.2）

标准 GUI：**文件 / 视图 / 帮助** 菜单、工具栏、图层面板、标点列表、状态栏（高度 / 坡度探针）。

**Cursor / VS Code**

1. **运行和调试**（`Ctrl+Shift+D`）→ **关卡: 地形预览 (level_preview)** 或 **关卡: 打开 m01 样本**
2. 详见 `tools/level_preview/README.md`

命令行：

```powershell
pip install pillow
python -m tools.level_preview
python -m tools.level_preview tools/level_preview/samples/m01_awakening.terrain.json
python -m tools.level_preview --export-sample m01
```

支持打开：

| 文件 | 说明 |
|------|------|
| `*.terrain.json` | 推荐；可版本管理、可分享 |
| `scripts/Game/Data/M*.lua` | 自动合并 `TerrainCampaign.lua` 的 modifiers |

旧路径 `scripts/tools/level_layout_viewer.py` 仍会转发到本工具。

图层默认组合：**高度渐变 + 等高线 + 紫坡不可走 + 平整圆描边 + path/ridge 示意 + 标点标签**（可在左侧勾选）。

**俯视朝向**（与局内大地图 / `MiniMap` 一致）：**+X→左**、**+Z→下**（-X 右、-Z 上）。详见 `tools/level_preview/README.md`「坐标系」。

---

## 方式 A：Python 离线（推荐，无需 UrhoX）

```powershell
cd g:\MyProjects\taptap\tapzhizao
pip install pillow
python scripts/tools/export_level_layout_preview.py
python scripts/tools/export_level_layout_preview.py --mission m04
```

输出：` .tmp/level_layouts/<missionId>_layout.png `

> 高度算法与 Lua `Terrain.GenerateHeightmap` 对齐；坐标从各 `M*.lua` 正则解析。改完 MapDef 后重新跑脚本即可。

---

## 方式 B：引擎 headless（与运行时完全一致）

1. 安装 Runtime（见 `run-lua-validate` skill 的安装器）。
2. 指定输出目录并跑程序化入口：

```powershell
$env:LEVEL_PREVIEW_OUT = "g:\MyProjects\taptap\tapzhizao\.tmp\level_layouts"
.\.cli\UrhoXRuntime.exe scripts/procedural/export_level_layouts.lua -tapcode_dir=g:\MyProjects\taptap\tapzhizao -tool_mode -graphicsheadless
```

（若你环境的 tool 入口仍固定 `main.lua`，可把 `export_level_layouts.lua` 的 `Start` 临时拷入独立入口，或在本机查 Maker `run-lua-headless` 文档中的 `-script` 参数。）

---

## 方式 C：已在本地预览窗口里

关卡加载后调用（需 `Debug.ENABLED = true`）：

```lua
DebugExportLevelLayout("g:/MyProjects/taptap/tapzhizao/.tmp/level_layouts/current_layout.png")
```

或用 `DebugLoadMission("m04_castle")` 切关后再导出。

---

## 关卡设计下一步（与本项目机制对齐）

1. **为 m01–m03 补 `terrainParams`**（现多为默认噪声）：每章固定 `seed`，并用 `flatten` **沿路压平走廊**（出生 → 第一个目标 → Boss/撤离）。
2. **用陡坡当软墙**：在走廊两侧保留高差 > `3.5m` 的坡，比纯平地更有「只能走这条路」的感觉。
3. **标点拉动线**：在鸟瞰图上连接 spawn → 主线 interact → escape，若有大量可走空白，在中间加 **必经拾取 / 门 / 区域触发**（数据已有 `Interactables` / `Triggers`，缺的是空间约束）。
4. **硬阻挡（后续）**：当前 `MapDef` **没有** 静态碰撞物/场景装饰字段；要真实障碍需新增 schema（例如 `Blockers` 盒体或 `Props`）并在 `LevelSpawner` 实例化——单靠地形噪声不够做「塔、树林、矿道壁」。

迭代节奏建议：**改 M*.lua → 跑 Python 导出 → 在 PNG 上标注主路径 → 再进游戏走一遍**（比每次从战役菜单进图快得多）。