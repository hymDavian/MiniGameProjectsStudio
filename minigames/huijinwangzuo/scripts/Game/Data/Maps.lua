-- ============================================================================
-- 关卡注册表
--
-- 剧情节点的 missionId → MapDef 模块。新增地图只需在此登记一行。
-- ============================================================================

local Maps = {}

Maps.DEFAULT_ID = "m01_awakening"

---@type table<string, table>
local registry_ = {
    m01_awakening     = require("Game.Data.M01"),
    m02_silent_wood   = require("Game.Data.M02"),
    m03_deep_mine     = require("Game.Data.M03"),
    m04_castle        = require("Game.Data.M04"),
    m05_dune_caravan  = require("Game.Data.M05"),
    m06_forge_heart   = require("Game.Data.M06"),
    m07_corridor_rift = require("Game.Data.M07"),
    m08_memory_sea    = require("Game.Data.M08"),
    m09_throne_antec  = require("Game.Data.M09"),
    m10_ashen_throne  = require("Game.Data.M10"),
}

--- 动态注册一张图（自由混战生成结果）
---@param missionId string
---@param mapDef table
function Maps.Register(missionId, mapDef)
    registry_[missionId] = mapDef
end

--- 删除某前缀的全部动态地图（自由混战每局生成，避免注册表无限增长）
---@param prefix string
function Maps.RemoveByPrefix(prefix)
    for id in pairs(registry_) do
        if id:sub(1, #prefix) == prefix then
            registry_[id] = nil
        end
    end
end

---@param missionId string|nil
---@return table|nil
function Maps.Get(missionId)
    if not missionId then return nil end
    return registry_[missionId]
end

---@param missionId string|nil
---@return boolean
function Maps.Exists(missionId)
    return missionId ~= nil and registry_[missionId] ~= nil
end

--- 默认关卡
---@return table
function Maps.Default()
    return registry_[Maps.DEFAULT_ID]
end

return Maps
