# Data API 速览

## Maps

```lua
Maps.Register(missionId, mapDef)  -- mapDef 含 Meta + 实体列表
Maps.Get(missionId)  --> table|nil
Maps.Exists(missionId)  --> boolean
Maps.RemoveByPrefix(prefix)
Maps.Default()  --> missionId
```

## 章节文件（M01–M10）

每章 `return` 前调用 `Maps.Register`，结构通常包含：

| 段 | 内容 |
|---|---|
| `Meta` | `missionId`, `title`, `collapseTime`, `clearExp`, `maxLevel`, `maxRelicTier`, `terrainParams`, … |
| `spawns` / `waves` | 敌人与刷怪 |
| `interacts` | 可交互物 |
| `triggers` | 触发器数组 |
| `shops` | 商店 id |
| `hiddenTasks` | 隐藏目标 |

**勿**在 Data 模块写运行时状态；carry 由 `CampaignRun` + `SaveManager` 持有。

## 静态表

`Heroes`, `Skills`, `Items`, `Relics`, `Enemies`, `Followers`, `Shops`, `Weapons` — 以表索引 id，导出查询函数见各文件末尾 `return` 表。

`Weapons.Register(def)` / `Weapons.Get(id)`：武器挂点定义（见 [bone-socket-weapon.md](../architecture/bone-socket-weapon.md)）。`source` 为 `procedural` 或 `model`，`attachBone` 为骨骼真名（当前 `R_Hand`），`socket` 为 bone-local 偏移。`ash_sword` 与 `knight_sword_hd` 当前使用 `rotDeg=100, rotAxis=(0.406,0,0.914)`，使剑朝角色前方斜上翘约 22°。

## AnimKeyframes / AnimKeyframesPreset（关键帧固定资产，ENG-025-final）

```lua
AnimKeyframes.For(heroId)            --> table|nil  内部可编辑表（ById 引用）
AnimKeyframes.EnsureFor(heroId)      --> table      取/建 ById[heroId] 引用（调试台工作副本）
AnimKeyframes.MergePreset()          -- 幂等合并 AnimKeyframesPreset 到 ById（不覆盖已有 action）
AnimKeyframes.ExportLua(heroIds)     --> string     导出完整 Lua 模块文本（nil=全部；也可传单个 id 或数组）
AnimKeyframes.Register / Clear       -- 运行时写入/清空（Register 会按 k 排序）
```

`AnimKeyframesPreset.lua` 是开发产出固定资产（Lua 静态表），与 `ById` 同构：
`{[heroId]={[action]={keys={...}}}}`。模块加载时合并进 `ById` 作为内置默认；
调试台存帧只改内存副本，需通过「导出固定资产(复制Lua)」人工粘贴回该文件固化。
**不进玩家存档**，运行时不写文件。

## AnimPosePresets（姿态模板库，调试台提速工具）

```lua
AnimPosePresets.List()        --> [{ value, label }]  模板下拉数据
AnimPosePresets.Get(id)       --> { label, bones }|nil  bones 与关键帧同构（绝对 local 变换）
```

模板 bones 与关键帧帧 bones 同构：`{[canonicalName]={rot={w,x,y,z}, pos={x,y,z}?}}`。
第一版模板从已验收的 `hero_knight.attack` 三帧派生（起手戒备 / 蓄力后拉 / 劈砍收势），
另含 `reset_bind`（空 bones，套用时复位到绑定姿态）。模板只写调试台当前定格 node、不自动存帧；
新姿态模板在本地预览验收后补进本模块。

## 工具脚本

`scripts/procedural/export_level_layouts.lua` — 离线导出布局 JSON（非运行时）。