# 战役地形 · 地面纹理能力审计

> **版本**：v0.1 · 2026-11-27  
> **状态**：设计支撑文档；**未**新增资产、**未**改 shader。  
> **关联**：[TERRAIN_HEIGHTMAP_LAYOUT.md](TERRAIN_HEIGHTMAP_LAYOUT.md)

---

## 1. 「刷地面图案」在本项目中的含义

| 策划口语 | 技术含义 | 现行是否可行 |
|---|---|---|
| 泥路 / 主街 | 地表局部换 albedo（重复 UV 或 splat） | ❌ |
| 草地 / 农田 / 林地 | 生物群系分区材质 | ❌（仅高度渐变近似草/岩） |
| 灰烬 / 焦土（m01） | 村内 burnout 带 | ❌ |
| 雪 / 沙（m04/m05） | 章节地表主色 | ⚠️ 仅改 `albedo_tint` 全图单色 |
| 石砖广场 / 矿道轨 | 硬表面图案 | ❌ |
| 运行时贴花（警示线、血迹） | `runtime-decals` 类能力 | ⚠️ 引擎有 recipe，**未接地形** |

**一句话结论**：当前战役地形是 **单材质 + 按世界高度 tint + 战争迷雾 UV**；**不支持** splat 刷地、不支持地形顶点色分区、**不支持**按路径刷图案；「刷地面图案」在战役里**现阶段做不到**，须用 **高度塑形 + 全图 tint 降级**，或 **扩展 Terrain/Shader**（及补资产）。

---

## 2. 工程内资源清点（`assets/`）

| 路径 | 类型 | 用途 | 备注 |
|---|---|---|---|
| `Materials/M0/ToonFogGround.xml` | Material | **唯一**局内地形材质 | 指向 `ToonFogGround.shader` |
| `Shaders/M0/ToonFogGround.shader` | SurfaceShader | 地形着色 | 见 §3 |
| `Textures/FogTest.png` | Texture2D | `fog_map` + `albedo_map` 槽位 | 迷雾/占位；**fragment 未采样 albedo_map 做地表图案** |
| （无） | 泥/草/雪/沙/灰烬/石砖 diffuse | 地表 splat | **缺口** |
| （无） | 地形 splat 控制图 | R/G/B/A 通道 mix | **缺口** |

其他 `assets/` 内容与角色/特效/UI 相关，**无**战役用地表贴图库。

---

## 3. 引擎 / 运行时行为（代码级）

### 3.1 网格构建（`scripts/Game/Battle/Terrain.lua`）

- `DefineVertex` / `DefineNormal` / `DefineTexCoord`：**无** `DefineColor` 或第二 UV。  
- UV：`(x-1)/(W-1), (z-1)/(H-1)` —— 整图 0–1，适合**全局**雾图，不适合重复 tiling 泥路。  
- 材质固定：`Materials/M0/ToonFogGround.xml`。

### 3.2 着色器（`assets/Shaders/M0/ToonFogGround.shader`）

- **迷雾**：`fog_map` + `fog_sources[]`（`Fog.lua` 写 UV 空间半径）。  
- **地表色**：`mix(albedo_tint, rock_tint, heightMapped)` —— **纯高度梯度**，与路径无关。  
- `albedo_map` uniform **已声明未用于地表**；`debug_mode` 可输出 UV/高度调试色。  
- 无 splat 权重、无 biome ID、无 per-chapter 多 pass。

### 3.3 关卡装配（`scripts/Game/App/LevelTerrain.lua`）

- 不换章材质；`MapMeta` **无** `groundMaterial` / `surfaceTint` 字段。  
- 迷雾半径来自 `MapMeta.fogRadius`，与地表图案无关。

### 3.4 引擎通用能力（未接入战役地形）

| 能力 | 文档路由 | 战役地形 |
|---|---|---|
| 运行时 NanoVG 贴花 | `engine-docs/recipes/runtime-decals.md` | 未用于 `CustomGeometry` 地表 |
| 程序化 PBR 烘焙 | `engine-docs/recipes/texture-baking.md` | 可做**新**地表贴图资产，但需 shader 读入 |
| 顶点色分区 | 需 `DefineColor` + shader | **未实现** |

---

## 4. 分章地表分区 vs 资源 vs 缺口

| 章 | 推荐地表分区（设计） | 现有资源 | 缺口 | 降级方案（现阶段） |
|---|---|---|---|---|
| m01 村庄 | 灰泥主路、焦土院、矮草田埂、锻渣灰烬带 | 仅高度草/岩渐变 | 泥路/灰烬/砖 **贴图** + 分区 | 盆地主路靠**低凹高度**；村 tint 偏灰绿 `albedo_tint`；灰烬区待 tint 或贴花 |
| m02 林地 | 腐叶土、苔藓、裸根 | 同上 | 林地 splat | 深绿 tint；林心略暗 |
| m03 矿脉 | 矿渣路、轨枕石、湿暗壁 | 同上 | 石/煤 blot | 低 `rock_tint` 权重；巷道靠阴影与 fog |
| m04 雪原 | 踩实雪、冰壳、裸露岩 | 同上 | 雪 **albdeo** | 浅蓝灰全局 tint；塔区少调高 `rock` |
| m05 沙海 | 干沙、盐碱、绿洲泥 | 同上 | 沙纹 **normal/albedo** | 暖黄 tint；绿洲需 splat 或 decal |
| m06 炉心 | 熔渣、裂纹玄武岩、灰烬平原 | 同上 | 热源变色 | 橙灰 tint；核心区 fog 色偏暖 |
| m07 裂隙 | 石砖街、虚侵蚀边缘 | 同上 | 砖纹 | 冷灰 tint；街口靠 flatten 读形 |
| m08 记忆海 | 湿沙滩、浅水、残影区 | 同上 | 水体/滩涂 | 低 amp + 蓝灰 tint |
| m09 前厅 | 黑石砖、烛火油烟 | 同上 | 室内石砖 | 低饱和 tint |
| m10 王座 | 阶梯玄武岩、王座平台金属蚀 | 同上 | 阶砖 pattern | 高 `rock_tint`；阶梯靠高度 |

---

## 5. 实施路线（纹理侧，与高度图并行）

### 阶段 A — 零资产（可立即）

- 每章 `Material` 参数表：`albedo_tint` / `rock_tint` / `height_scale` 设计稿（需 **MapMeta 或装载层传参**，当前无字段）。  
- `debug_mode` PNG 验证 UV 覆盖。

### 阶段 B — 轻量「伪刷地」

- `DefineColor` 写入 biome ID（0 路 / 1 草 / 2 岩 / 3 灰烬）；shader 按 ID mix 2–3 种 **纯色或简单噪声**。  
- 仍无真实图案，但可画主路/院内对比。

### 阶段 C — 真刷地

- **方案 C1**：2–4 层 splat + `Textures/Terrain/*.png` + shader mix。  
- **方案 C2**：章节级 **单张 ground atlas** + UV 与世界 XZ 缩放 tiling 泥路。  
- **方案 C3**：`runtime-decals` 仅做标点/箭头，不作全图刷地。

**资产生产**：缺口贴图可用 Maker `generate_image` / 程序化 `texture-baking`（实施阶段再开工单，**本文不生成**）。

---

## 6. 缺口清单（汇总）

1. 无 splat / 无 biome 顶点色 / 无 per-chapter 材质参数通道。  
2. `albedo_map` 未参与地表着色；无泥/雪/沙/灰烬专项贴图。  
3. UV 不 tiling，不适合重复路面纹理。  
4. 战役未接运行时贴花于地形。  
5. 「刷地面图案」= **需阶段 B 或 C**；仅 flatten/amplitude **不能**表达路面图案。

---

## 7. 交叉引用

- 高度可读性优先：[TERRAIN_HEIGHTMAP_LAYOUT.md](TERRAIN_HEIGHTMAP_LAYOUT.md) §1–§3。  
- 首版 flatten 参数：[TERRAIN_LEVEL_DESIGN.md](TERRAIN_LEVEL_DESIGN.md)（待按高度图重制）。