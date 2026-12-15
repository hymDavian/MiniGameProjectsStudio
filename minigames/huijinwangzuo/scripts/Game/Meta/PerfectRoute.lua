-- ============================================================================
-- 完美路线资格
--
-- 条件：m01–m09 每张图的全部隐藏目标都达成（per-mission perfectFlags）。
-- m10 本身无隐藏目标；仅当本模块返回 true 时，m10 才解锁「重燃」。
-- ============================================================================

local SaveManager = require("Game.App.SaveManager")

local PerfectRoute = {}

PerfectRoute.REQUIRED = {
    "m01_awakening", "m02_silent_wood", "m03_deep_mine", "m04_castle",
    "m05_dune_caravan", "m06_forge_heart", "m07_corridor_rift",
    "m08_memory_sea", "m09_throne_antec",
}

---@return boolean
function PerfectRoute.IsEligible()
    for _, id in ipairs(PerfectRoute.REQUIRED) do
        if not SaveManager.IsMissionPerfect(id) then return false end
    end
    return true
end

---@return string[]
function PerfectRoute.Missing()
    local out = {}
    for _, id in ipairs(PerfectRoute.REQUIRED) do
        if not SaveManager.IsMissionPerfect(id) then out[#out + 1] = id end
    end
    return out
end

---@return integer done, integer total
function PerfectRoute.Progress()
    local done = 0
    for _, id in ipairs(PerfectRoute.REQUIRED) do
        if SaveManager.IsMissionPerfect(id) then done = done + 1 end
    end
    return done, #PerfectRoute.REQUIRED
end

return PerfectRoute
