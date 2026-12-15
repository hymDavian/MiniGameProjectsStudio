# 程序化复杂地形系统

> **版本**：v1.0 · 2026-11-27  
> **实现**：`Terrain.GenerateHeightmap` + `TerrainModifiers` + 混战 `TerrainProcedural`  
> **约束**：`NavGrid.SLOPE_LIMIT = 3.5`（米/格）；默认格距 2m  
> **导读**：战役地貌设计稿与本文关系见 [terrain/README.md](README.md)

---

## 1. 设计参考摘要（联网）

| 要点 | 落地方式 | 参考 |
|---|---|---|
| 分带 fBm + **ridged** 增山脊可读性 | `ridge` modifier 沿线隆起 + 沿线噪声 | [Procedural Generation Skill (Codex)](https://codexskills.dev/skills/gamedev/procedural-generation/) |
| **Domain warping** 打破规则噪声、保留可走过渡 | `domain_warp` 轻量叠加细节层 | 同上 · TerrainForge 文档 |
| **Voronoi / 分区** 塑造各异区域 | 混战 archetype 模板（非全图 Voronoi，降低成本） | [Procedural Level Design (bajingus)](https://bajingus.com/portfolio/procedural-level-design/) |
| **走廊路径** 坡度受控连通 | `path_corridor` / `valley` 下切 + flatten 最后压平出生区 | bajingus · 本文 §3 |
| 多 Pass 管线：基底 → 侵蚀/雕刻 → 走廊 | 顺序：FBM → `modifiers[]` → `flatten` | [TerrainForge](https://nexvia-labs.github.io/TerrainForge/) |

战役图 `M01`–`M10` 通过 `TerrainCampaign.Merge` 写入固定 `modifiers[]` + `terrainArchetype`（与混战同一套 `GenerateHeightmap`）；未配置 modifiers 时仍向后兼容。

---

## 2. Schema（`terrainParams`）

```lua
terrainParams = {
    seed = 12345,              -- 必填（混战/章节）；nil/0 = 旧固定地形
    amplitude = 22.0,          -- 可选，缺省 22
    modifiers = {              -- 可选；缺省 = 与旧版逐位一致
        { type = "ridge", seed = 1, x = 0, z = 0, dirX = 1, dirZ = 0,
          length = 80, width = 16, strength = 8 },
        { type = "path_corridor", x = -30, z = 0, x2 = 30, z2 = 0,
          width = 10, depth = 2.5 },
    },
    flatten = { x = 0, z = 20, radius = 10 },  -- 单圆或多圆列表
}
```

**生成顺序**（`Terrain.GenerateHeightmap`）：

1. 三层 FBM 基底（不变）
2. `modifiers` 按数组顺序叠加
3. `flatten` 圆形混合（不变）

---

## 3. Modifier 列表

| `type` | 作用 | 主要字段 |
|---|---|---|
| `ridge` | 定向山脊隆起 | `x,z` 中心 · `dirX,dirZ` · `length,width` · `strength` · `noise?` |
| `valley` | 沟谷下切 | 同向参数 · `depth` |
| `plateau` | 台地抬升 | `x,z` · `radius` · `deltaY` · `rimWidth?` |
| `cliff_band` | 环形/边界崖带 | `x,z` 中心 · `innerRadius,outerRadius` · `rise` · `bandWidth?` |
| `domain_warp` | 域扭曲细节（小幅） | `strength` · `scale?` · `octaves?` |
| `path_corridor` | 折线段低洼廊 | `x,z` → `x2,z2` · `width` · `depth` · `rimBlend?` |

世界坐标与 `flatten` 一致；内部换算为网格索引。

---

## 4. 混战 archetype（`TerrainProcedural`）

`ArenaGenerator` 对每个种子：

1. 加权抽取 archetype：`ring_canyon` · `ridge_valley` · `plateau_arena`
2. 按 archetype 组装 `modifiers` + 固定出生 `flatten`（半径 10m）
3. 连通性失败时 `seed+attempt` 重试（最多 5 次）

| Archetype | 地貌意图 |
|---|---|
| `ring_canyon` | 外环 `cliff_band` + 域扭曲 + 纵向 `path_corridor` |
| `ridge_valley` | 斜向 `ridge` + 平行 `valley` + 横穿走廊 |
| `plateau_arena` | 偏移 `plateau` + 外缘崖带 + 轴向沟谷 |

`Meta.terrainArchetype` 写入 MapDef 便于调试/回放。

---

## 5. 质量守则

- **出生区**：`flatten` 始终最后执行；混战 spawn 半径 10m。
- **陡坡**：单格高差仍受 `NavGrid.SLOPE_LIMIT` 约束；崖靠 `cliff_band` 带宽过渡，不靠尖刺噪声。
- **战役**：`TerrainCampaign.ModifiersFor(missionId)` 确定性参数；`flatten` 仍在各章 `M*.lua` 维护。

---

## 6. 相关文件

| 文件 | 职责 |
|---|---|
| `scripts/Game/Battle/Terrain.lua` | 高度场入口 |
| `scripts/Game/Battle/TerrainModifiers.lua` | modifier 实现 |
| `scripts/Game/Battle/TerrainProcedural.lua` | 混战模板（随机） |
| `scripts/Game/Battle/TerrainCampaign.lua` | 战役固定 archetype |
| `scripts/Game/Battle/ArenaGenerator.lua` | 种子图装配 |
| `docs/campaign/TERRAIN_HEIGHTMAP_LAYOUT.md` | 战役地貌设计稿（modifiers 前瞻） |