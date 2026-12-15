# 战役地形关卡设计（首版）

> **版本**：v1.1 · 2026-11-27  
> **高度图布局**：十章已接 `TerrainCampaign` 固定 `modifiers` + 分章 `flatten` 链（详设见 [`TERRAIN_HEIGHTMAP_LAYOUT.md`](TERRAIN_HEIGHTMAP_LAYOUT.md)）；地表纹理见 [`TERRAIN_GROUND_TEXTURE_AUDIT.md`](TERRAIN_GROUND_TEXTURE_AUDIT.md)。  
> 机制源：`scripts/Game/Battle/Terrain.lua`（FBM 噪声 + `flatten` 走廊）· `NavGrid.SLOPE_LIMIT = 3.5m`  
> 空间叙事上级：[`CAMPAIGN_SPATIAL_NARRATIVE.md`](CAMPAIGN_SPATIAL_NARRATIVE.md) · m01–m03 细纲：[`CAMPAIGN_M01_M03_BEATS.md`](CAMPAIGN_M01_M03_BEATS.md)  
> 鸟瞰工具：[`LEVEL_LAYOUT_PREVIEW.md`](LEVEL_LAYOUT_PREVIEW.md)

---

## 设计原则

1. **交互坐标不动**：出生、撤离、拾取、NPC、Boss 的 `Vector3` 世界坐标不改；只调 `terrainParams`（`seed` / `amplitude` / `flatten` 圆心与半径）。
2. **走廊 + 野地**：主路用 **半径 3–4m** 的多段 `flatten` 链压出可走路；圆与圆之间保留噪声，形成侧翼高差与软墙（坡度 &gt; 3.5m 时导航不可走，但视觉仍可用陡坡表达边界）。
3. **振幅分章**：沙海/记忆章偏低振幅（柔纹）；矿脉/熔炉/前厅偏高振幅（硬起伏、台阶感）；村庄/林地居中。
4. **禁止「单圆吞图」**：不再使用 `radius ≥ 8` 的单一出生平整；大地图（m05 64×64）用 **分段走廊** 代替整块平原。
5. **兴趣点微台地**：商店、祭坛、Boss 前、撤离点各一枚小 flatten，形成「盆地中的台地」可读性，而非全图同一高度。
6. **种子稳定**：每章 `seed = 章节号 × 100 + 序号`，重进图地形一致，便于 QA 与 PNG 对比。

---

## 十章地貌意图（一句）

| 章 | 地貌意图 | amplitude（首版） | 主路 / 压迫方向 |
|---|---|---|---|
| m01 | 灰村 **盆地**：外围丘陵包村，主廊凹平，北侧山脊软墙 | 17 | spawn 南 → 存火石 → 东北撤离灯塔 |
| m02 | 林缘 **缓丘**：西侧树精高地，东侧猎人营口袋平原，林心洼地 | 16 | spawn 北缘向东 → 营 → 根脉廊 → 林心 |
| m03 | 矿道 **台阶感**：洞口台地—巷道—塌方岔—Boss 深坑 | 20 | spawn 洞口向南下切，左支塌方、右支 Boss |
| m04 | 雪原 **坡向塔顶**：塔下聚居洼地，狼潮来自四周高坡 | 18 | spawn 塔门 → 难民层 → 塔顶取烬 |
| m05 | **沙丘缓纹**：宽沙海，主路微凹 Oasis 链，沙丘棱侧翼抬高 | 13 | spawn 北 → 商队营地 → 首领抉择点 |
| m06 | **炉口火山阶**：外环起伏大，炉心前最后一段较平 | 22 | spawn 炉口 → 祭司两翼 → 炉心核心 |
| m07 | **裂隙街口**：三向街平整口袋，深处核心下凹 | 17 | spawn 入口 → 北/东/西街口 → 虚空之核 |
| m08 | **记忆浅滩**：低振幅波纹，三幕残影各一小台地 | 11 | spawn 海岸 → 三幕点 → 海心 |
| m09 | **前厅阶庭**：卫列两侧抬高，审判庭扁平台 | 19 | spawn → 卫阵廊 → 主脑庭 |
| m10 | **王座阶梯**：入口甬道—观火台—中央王座平台 | 15 | spawn → 阶梯 → 王座交互区 |

---

## 战役章节 ↔ archetype 映射（固定 modifiers）

实现：`scripts/Game/Battle/TerrainCampaign.lua` · 各章 `M*.Meta.terrainParams = TerrainCampaign.Merge(...)`。

| missionId | terrainArchetype | 主要 modifiers（摘要） | 坡陡风险 |
|---|---|---|---|
| `m01_awakening` | `plateau_arena` | `cliff_band` 盆缘 · 主街 `valley`+双 `path_corridor` · 存火石 `plateau` · 北侧 `ridge` | 北侧脊线邻格需 PNG/实机看紫区 |
| `m02_silent_wood` | `ridge_valley` | 西侧 `ridge` · 林廊 `valley` · 斜穿 `path_corridor` · 外缘轻 `cliff_band` | 西高地→主路过渡 |
| `m03_deep_mine` | `ridge_valley` | 洞口 `plateau` · 南向主 `valley` · 左右 `ridge` · 巷道 `path_corridor` | **高**：amp 20 + 深谷；Boss 腔 flatten 已加宽 |
| `m04_castle` | `ring_canyon` | 外环 `cliff_band` · 塔轴 `path_corridor` · 聚居 `valley` | 四向高坡围塔 |
| `m05_dune_caravan` | `ring_canyon` | 沙丘外环 `cliff_band` · 纵轴绿洲 `path_corridor` · 浅 `valley` 横槽 | 棱背少 flatten，侧翼可能紫区 |
| `m06_forge_heart` | `plateau_arena` | 高 `cliff_band` · 炉口 `plateau` · 炉心 `valley` | **中高**：外环 amp 22 |
| `m07_corridor_rift` | `ridge_valley` | 十字 `path_corridor` · 核心 `valley` · 外缘 `cliff_band` | 低（多 flatten 口袋） |
| `m08_memory_sea` | `plateau_arena` | 双台地 `plateau` · 浅 `valley` 入海心 | 低 |
| `m09_throne_antec` | `ridge_valley` | 双侧卫列 `ridge` · 中轴 `path_corridor` · 审判 `plateau` | 夹道坡略陡 |
| `m10_ashen_throne` | `ridge_valley` | 阶梯 `path_corridor` · 王座 `plateau` · 轻 `cliff_band` | 阶梯廊 depth 2.8，看中段 |

---

## `flatten` 落地约定

- 圆心 **对齐** 已有标点或主路折点；新增圆只为补足链，不挪交互物。
- 半径 **3.0–4.0m** 为主；Boss/撤离可用 **4.0–4.5m**。
- 调参后流程：**改 `M*.lua` → `export_level_layout_preview.py` → 肉眼看高度色带与紫坡区 → 本地预览走主路**。

---

## 与引擎现状的边界

- 当前 **无** 隆起/峡谷专用 API；侧翼「墙」靠 **高振幅 + 少 flatten** 实现。
- **无** 静态场景碰撞物；真实围墙需后续 `Blockers` / Props schema（见 `LEVEL_LAYOUT_PREVIEW.md` § 关卡设计下一步）。

---

## 验收清单

- [ ] 走进场景能感到边界抬高、主路相对平整、兴趣点有台地/盆地差。
- [ ] 主路径坡度多数 ≤ 3.5m/格，无 birth/任务点明显陷地或浮空（三角网格碰撞已贴地，极端坑需报地图 id）。
- [ ] 十章 `seed` 固定；同章重进地形一致。

---

*v1.1 实装：`TerrainCampaign` + `M01.lua`–`M10.lua` `terrainParams`（modifiers + flatten 链，2026-11-27）。*