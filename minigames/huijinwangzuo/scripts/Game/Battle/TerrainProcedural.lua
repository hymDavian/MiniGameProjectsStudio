-- ============================================================================
-- 混战 / 种子图：按 archetype 加权随机组合 terrain modifiers
-- 出生区 flatten 由 ArenaGenerator 保留；此处只塑形外围复杂地貌
-- ============================================================================

local RNG = require("Game.Core.RNG")
local Terrain = require("Game.Battle.Terrain")

local TerrainProcedural = {}

-- archetype 权重（可扩展）
local ARCHETYPE_WEIGHTS = {
    ring_canyon = 1.0,
    ridge_valley = 1.2,
    plateau_arena = 1.0,
}

local ARCHETYPES = { "ring_canyon", "ridge_valley", "plateau_arena" }

---@return string
local function PickArchetype()
    local total = 0.0
    for _, id in ipairs(ARCHETYPES) do
        total = total + (ARCHETYPE_WEIGHTS[id] or 1.0)
    end
    local roll = RNG.Next() * total
    for _, id in ipairs(ARCHETYPES) do
        roll = roll - (ARCHETYPE_WEIGHTS[id] or 1.0)
        if roll <= 0 then return id end
    end
    return ARCHETYPES[1]
end

---@param seed integer
---@param halfExtent number 地图半边（米）
---@return string archetype, table modifiers
function TerrainProcedural.BuildArenaModifiers(seed, halfExtent)
    local archetype = PickArchetype()
    local he = halfExtent or 46.0
    local inner = he * (0.55 + RNG.Next() * 0.12)
    local outer = he * (0.88 + RNG.Next() * 0.06)
    local angle = RNG.Next() * math.pi * 2
    local dirX, dirZ = math.cos(angle), math.sin(angle)
    local perpX, perpZ = -dirZ, dirX
    local mods = {}

    if archetype == "ring_canyon" then
        mods[#mods + 1] = {
            type = "cliff_band",
            seed = seed + 11,
            x = 0, z = 0,
            innerRadius = inner,
            outerRadius = outer,
            rise = 7.0 + RNG.Next() * 5.0,
            bandWidth = 4.0 + RNG.Next() * 2.0,
        }
        mods[#mods + 1] = {
            type = "domain_warp",
            seed = seed + 17,
            strength = 2.5 + RNG.Next() * 2.0,
            scale = 0.05 + RNG.Next() * 0.02,
            octaves = 2,
        }
        -- 子午向低廊连通外环营区
        mods[#mods + 1] = {
            type = "path_corridor",
            seed = seed + 23,
            x = 0, z = -he * 0.55,
            x2 = 0, z2 = he * 0.5,
            width = 10 + RNG.Next() * 4,
            depth = 2.0 + RNG.Next() * 1.5,
        }
    elseif archetype == "ridge_valley" then
        mods[#mods + 1] = {
            type = "ridge",
            seed = seed + 31,
            x = perpX * he * 0.15, z = perpZ * he * 0.15,
            dirX = dirX, dirZ = dirZ,
            length = he * 1.4,
            width = 14 + RNG.Next() * 6,
            strength = 6.0 + RNG.Next() * 5.0,
        }
        mods[#mods + 1] = {
            type = "valley",
            seed = seed + 37,
            x = -perpX * he * 0.1, z = -perpZ * he * 0.1,
            dirX = dirX, dirZ = dirZ,
            length = he * 1.2,
            width = 12 + RNG.Next() * 5,
            depth = 3.0 + RNG.Next() * 2.0,
        }
        mods[#mods + 1] = {
            type = "path_corridor",
            seed = seed + 41,
            x = dirX * he * 0.5, z = dirZ * he * 0.5,
            x2 = -dirX * he * 0.45, z2 = -dirZ * he * 0.45,
            width = 9 + RNG.Next() * 3,
            depth = 2.0 + RNG.Next() * 1.0,
        }
        mods[#mods + 1] = {
            type = "domain_warp",
            seed = seed + 43,
            strength = 2.0 + RNG.Next() * 1.5,
        }
    else -- plateau_arena
        local ox = (RNG.Next() - 0.5) * he * 0.35
        local oz = (RNG.Next() - 0.5) * he * 0.35
        mods[#mods + 1] = {
            type = "plateau",
            seed = seed + 51,
            x = ox, z = oz,
            radius = 16 + RNG.Next() * 10,
            deltaY = 4.0 + RNG.Next() * 4.0,
            rimWidth = 8.0,
        }
        mods[#mods + 1] = {
            type = "cliff_band",
            seed = seed + 53,
            x = 0, z = 0,
            innerRadius = outer * 0.92,
            outerRadius = he * 0.98,
            rise = 5.0 + RNG.Next() * 4.0,
            bandWidth = 3.5,
        }
        mods[#mods + 1] = {
            type = "valley",
            seed = seed + 57,
            x = 0, z = 0,
            dirX = perpX, dirZ = perpZ,
            length = he * 0.9,
            width = 10 + RNG.Next() * 4,
            depth = 2.5 + RNG.Next() * 1.5,
        }
        mods[#mods + 1] = {
            type = "domain_warp",
            seed = seed + 59,
            strength = 3.0 + RNG.Next() * 2.0,
            octaves = 2,
        }
    end

    return archetype, mods
end

--- 为混战生成完整 terrainParams（含 modifiers + spawn flatten）
---@param seed integer
---@param spawnW Vector3
---@return table terrainParams, string archetype
function TerrainProcedural.ArenaTerrainParams(seed, spawnW)
    local halfW = Terrain.WIDTH * Terrain.CELL * 0.5
    local archetype, modifiers = TerrainProcedural.BuildArenaModifiers(seed, halfW)
    return {
        seed = seed,
        amplitude = 18.0 + RNG.Next() * 8.0,
        modifiers = modifiers,
        terrainArchetype = archetype,
        flatten = { x = spawnW.x, z = spawnW.z, radius = 10.0 },
    }, archetype
end

return TerrainProcedural