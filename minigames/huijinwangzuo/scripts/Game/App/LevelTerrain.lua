-- ============================================================================
-- 关卡地形装配
--
-- 把 MapMeta 的尺寸/噪声参数落成高度场、导航网格与场景网格：
--   Prepare  玩家/敌人创建前：配置尺寸 → 生成高度场 → 重建共享导航
--   Build    场景清空后：可见网格 + 三角碰撞 + 兜底地板
--
-- 只依赖 Terrain / NavGrid，不读关卡运行时状态（R1 / R6）。
-- 注意：NavGrid 依赖 Terrain，导航重建只能由本层编排，
-- 不能让 Terrain 反向依赖 NavGrid（否则形成循环）。
-- ============================================================================

local Terrain = require("Game.Battle.Terrain")
local NavGrid = require("Game.Battle.NavGrid")

local LevelTerrain = {}

--- 应用地图尺寸并生成高度场与导航网格（玩家/敌人创建前调用）
---@param meta table MapMeta（读取 terrainSize / terrainParams；缺省 48×48 / 2m）
function LevelTerrain.Prepare(meta)
    Terrain.Configure(meta.terrainSize)
    Terrain.GenerateHeightmap(meta.terrainParams)
    NavGrid.Build()   -- 通行性/流场与高度场同源，生成后立即重建
end

--- 构建地形网格、三角碰撞与兜底地板（场景清空后调用）
---@param scene Scene
function LevelTerrain.Build(scene)
    Terrain.Build(scene)
    Terrain.AddCollision(scene)
    Terrain.BuildCollision(scene)
end

return LevelTerrain
