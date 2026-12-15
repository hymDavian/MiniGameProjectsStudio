-- ============================================================================
-- 战役章节：固定 archetype 地貌修饰（非随机；参数取自混战 TerrainProcedural 中位比例）
-- ============================================================================

local TerrainCampaign = {}

---@param missionId string
---@param halfExtent number 地图半边（米）= width * cell * 0.5
---@param seed integer
---@return string archetype, table modifiers
function TerrainCampaign.ModifiersFor(missionId, halfExtent, seed)
    local he = halfExtent or 48.0
    local s = seed or 0

    if missionId == "m01_awakening" then
        -- 村庄盆地：外缘崖 + 盆心沟谷主街 + 存火石台地 + 北侧山脊
        return "plateau_arena", {
            {
                type = "cliff_band",
                seed = s + 11,
                x = 0, z = 0,
                innerRadius = he * 0.58,
                outerRadius = he * 0.92,
                rise = 8.0,
                bandWidth = 4.5,
            },
            {
                type = "valley",
                seed = s + 17,
                x = 12, z = 20,
                dirX = 0.35, dirZ = -0.94,
                length = he * 1.05,
                width = 11,
                depth = 2.8,
            },
            {
                type = "plateau",
                seed = s + 21,
                x = 16, z = 14,
                radius = 11,
                deltaY = 2.2,
                rimWidth = 7.0,
            },
            {
                type = "ridge",
                seed = s + 25,
                x = 0, z = 30,
                dirX = 1, dirZ = 0,
                length = he * 1.15,
                width = 13,
                strength = 7.5,
            },
            {
                type = "path_corridor",
                seed = s + 29,
                x = 8, z = 22,
                x2 = 16, z2 = 14,
                width = 8,
                depth = 1.8,
            },
            {
                type = "path_corridor",
                seed = s + 31,
                x = 18, z = 18,
                x2 = 30, z2 = 30,
                width = 7,
                depth = 2.0,
            },
            {
                type = "domain_warp",
                seed = s + 33,
                strength = 2.8,
                scale = 0.055,
                octaves = 2,
            },
        }
    end

    if missionId == "m02_silent_wood" then
        return "ridge_valley", {
            {
                type = "ridge",
                seed = s + 31,
                x = -he * 0.32, z = 0,
                dirX = 0.12, dirZ = 0.99,
                length = he * 1.35,
                width = 16,
                strength = 9.0,
            },
            {
                type = "valley",
                seed = s + 37,
                x = he * 0.05, z = 8,
                dirX = 0.92, dirZ = -0.38,
                length = he * 1.2,
                width = 13,
                depth = 3.2,
            },
            {
                type = "path_corridor",
                seed = s + 41,
                x = 0, z = 20,
                x2 = 28, z2 = -14,
                width = 10,
                depth = 2.2,
            },
            {
                type = "cliff_band",
                seed = s + 43,
                x = 0, z = 0,
                innerRadius = he * 0.82,
                outerRadius = he * 0.96,
                rise = 5.5,
                bandWidth = 3.5,
            },
            {
                type = "domain_warp",
                seed = s + 45,
                strength = 2.2,
                scale = 0.05,
            },
        }
    end

    if missionId == "m03_deep_mine" then
        return "ridge_valley", {
            {
                type = "plateau",
                seed = s + 51,
                x = 0, z = 30,
                radius = 14,
                deltaY = 2.8,
                rimWidth = 8.0,
            },
            {
                type = "valley",
                seed = s + 55,
                x = 0, z = 10,
                dirX = 0, dirZ = -1,
                length = he * 1.25,
                width = 12,
                depth = 3.8,
            },
            {
                type = "ridge",
                seed = s + 59,
                x = he * 0.28, z = -5,
                dirX = -0.2, dirZ = 0.98,
                length = he * 0.95,
                width = 14,
                strength = 7.0,
            },
            {
                type = "ridge",
                seed = s + 61,
                x = -he * 0.3, z = 0,
                dirX = 0.15, dirZ = 0.99,
                length = he * 1.0,
                width = 12,
                strength = 6.0,
            },
            {
                type = "path_corridor",
                seed = s + 63,
                x = 2, z = 28,
                x2 = 0, z2 = -22,
                width = 9,
                depth = 2.5,
            },
            {
                type = "domain_warp",
                seed = s + 65,
                strength = 2.0,
            },
        }
    end

    if missionId == "m04_castle" then
        return "ring_canyon", {
            {
                type = "cliff_band",
                seed = s + 11,
                x = 0, z = 0,
                innerRadius = he * 0.52,
                outerRadius = he * 0.9,
                rise = 9.0,
                bandWidth = 5.0,
            },
            {
                type = "valley",
                seed = s + 17,
                x = 0, z = 16,
                dirX = 0, dirZ = -1,
                length = he * 0.95,
                width = 16,
                depth = 2.5,
            },
            {
                type = "path_corridor",
                seed = s + 23,
                x = 0, z = 22,
                x2 = 0, z2 = -16,
                width = 11,
                depth = 2.2,
            },
            {
                type = "domain_warp",
                seed = s + 27,
                strength = 2.5,
                scale = 0.048,
                octaves = 2,
            },
        }
    end

    if missionId == "m05_dune_caravan" then
        return "ring_canyon", {
            {
                type = "cliff_band",
                seed = s + 11,
                x = 0, z = 0,
                innerRadius = he * 0.48,
                outerRadius = he * 0.88,
                rise = 6.5,
                bandWidth = 5.5,
            },
            {
                type = "path_corridor",
                seed = s + 23,
                x = 0, z = he * 0.42,
                x2 = 0, z2 = -he * 0.42,
                width = 12,
                depth = 2.4,
            },
            {
                type = "valley",
                seed = s + 29,
                x = 0, z = 0,
                dirX = 1, dirZ = 0.15,
                length = he * 0.85,
                width = 18,
                depth = 1.8,
            },
            {
                type = "domain_warp",
                seed = s + 33,
                strength = 2.2,
                scale = 0.04,
                octaves = 2,
            },
        }
    end

    if missionId == "m06_forge_heart" then
        return "plateau_arena", {
            {
                type = "cliff_band",
                seed = s + 53,
                x = 0, z = 0,
                innerRadius = he * 0.5,
                outerRadius = he * 0.93,
                rise = 10.0,
                bandWidth = 4.5,
            },
            {
                type = "plateau",
                seed = s + 51,
                x = 0, z = 4,
                radius = 18,
                deltaY = 3.5,
                rimWidth = 8.0,
            },
            {
                type = "valley",
                seed = s + 57,
                x = 0, z = 8,
                dirX = 0, dirZ = -1,
                length = he * 0.85,
                width = 11,
                depth = 3.0,
            },
            {
                type = "domain_warp",
                seed = s + 59,
                strength = 3.2,
                octaves = 2,
            },
        }
    end

    if missionId == "m07_corridor_rift" then
        return "ridge_valley", {
            {
                type = "path_corridor",
                seed = s + 41,
                x = 0, z = 14,
                x2 = 0, z2 = -16,
                width = 10,
                depth = 2.0,
            },
            {
                type = "path_corridor",
                seed = s + 43,
                x = -14, z = 4,
                x2 = 14, z2 = -6,
                width = 9,
                depth = 1.8,
            },
            {
                type = "valley",
                seed = s + 37,
                x = 0, z = -8,
                dirX = 0.2, dirZ = -1,
                length = he * 0.55,
                width = 14,
                depth = 3.0,
            },
            {
                type = "cliff_band",
                seed = s + 45,
                x = 0, z = 0,
                innerRadius = he * 0.78,
                outerRadius = he * 0.95,
                rise = 6.0,
                bandWidth = 3.5,
            },
            {
                type = "domain_warp",
                seed = s + 47,
                strength = 2.0,
            },
        }
    end

    if missionId == "m08_memory_sea" then
        return "plateau_arena", {
            {
                type = "plateau",
                seed = s + 51,
                x = -8, z = 8,
                radius = 9,
                deltaY = 1.6,
                rimWidth = 6.0,
            },
            {
                type = "plateau",
                seed = s + 53,
                x = 8, z = 6,
                radius = 9,
                deltaY = 1.6,
                rimWidth = 6.0,
            },
            {
                type = "valley",
                seed = s + 57,
                x = 0, z = 6,
                dirX = 0, dirZ = -1,
                length = he * 0.75,
                width = 12,
                depth = 1.5,
            },
            {
                type = "domain_warp",
                seed = s + 59,
                strength = 1.5,
                scale = 0.06,
            },
        }
    end

    if missionId == "m09_throne_antec" then
        return "ridge_valley", {
            {
                type = "ridge",
                seed = s + 31,
                x = -he * 0.38, z = -2,
                dirX = 0.08, dirZ = 0.997,
                length = he * 1.1,
                width = 12,
                strength = 8.5,
            },
            {
                type = "ridge",
                seed = s + 33,
                x = he * 0.38, z = -2,
                dirX = 0.08, dirZ = 0.997,
                length = he * 1.1,
                width = 12,
                strength = 8.5,
            },
            {
                type = "path_corridor",
                seed = s + 41,
                x = 0, z = 14,
                x2 = 0, z2 = -12,
                width = 10,
                depth = 2.2,
            },
            {
                type = "plateau",
                seed = s + 51,
                x = 0, z = -10,
                radius = 12,
                deltaY = 2.0,
                rimWidth = 7.0,
            },
            {
                type = "domain_warp",
                seed = s + 43,
                strength = 2.2,
            },
        }
    end

    if missionId == "m10_ashen_throne" then
        return "ridge_valley", {
            {
                type = "path_corridor",
                seed = s + 41,
                x = 0, z = 10,
                x2 = 0, z2 = -8,
                width = 9,
                depth = 2.8,
            },
            {
                type = "plateau",
                seed = s + 51,
                x = 0, z = -10,
                radius = 11,
                deltaY = 2.5,
                rimWidth = 7.0,
            },
            {
                type = "cliff_band",
                seed = s + 53,
                x = 0, z = 0,
                innerRadius = he * 0.72,
                outerRadius = he * 0.94,
                rise = 5.0,
                bandWidth = 3.5,
            },
            {
                type = "ridge",
                seed = s + 55,
                x = 0, z = -6,
                dirX = 1, dirZ = 0,
                length = he * 0.65,
                width = 10,
                strength = 4.5,
            },
        }
    end

    return "ridge_valley", {}
end

--- 合并章节 modifiers 与 Meta 上的 seed / amplitude / flatten
---@param missionId string
---@param halfExtent number
---@param base table
---@return table
function TerrainCampaign.Merge(missionId, halfExtent, base)
    base = base or {}
    local seed = base.seed or 0
    local archetype, modifiers = TerrainCampaign.ModifiersFor(missionId, halfExtent, seed)
    local out = {
        seed = seed,
        amplitude = base.amplitude,
        modifiers = modifiers,
        terrainArchetype = base.terrainArchetype or archetype,
        flatten = base.flatten,
    }
    return out
end

---@param terrainSize table|nil
---@return number halfExtent
function TerrainCampaign.HalfExtentFromSize(terrainSize)
    local w, cell = 48, 2.0
    if terrainSize then
        w = terrainSize.width or w
        cell = terrainSize.cell or cell
    end
    return w * cell * 0.5
end

return TerrainCampaign