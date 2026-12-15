-- ============================================================================
-- 单位注册表（技术债 #7：统一实体注册）
--
-- 所有逻辑实体（玩家 / 敌人 / 随从）在这里登记；跨系统查询（索敌候选、
-- 胜利判定、未来的联网同步）从注册表取，不再各自持有散装数组。
-- 表现层包装（EnemyUnit / FollowerUnit 的 view 状态）仍由关卡层持有。
-- ============================================================================

local Faction = require("Game.Battle.Faction")

local UnitRegistry = {}

---@class RegistryEntry
---@field unit Unit
---@field kind string   player / enemy / follower

---@type RegistryEntry[]
local entries_ = {}

--- 清空（每局开始调用）
function UnitRegistry.Clear()
    entries_ = {}
end

--- 登记一个单位
---@param unit Unit
---@param kind string
function UnitRegistry.Add(unit, kind)
    table.insert(entries_, { unit = unit, kind = kind })
end

--- 全部存活单位（含玩家与随从；关系过滤交给 Targeting）
---@return Unit[]
function UnitRegistry.Alive()
    local out = {}
    for _, e in ipairs(entries_) do
        if e.unit.alive then out[#out + 1] = e.unit end
    end
    return out
end

--- 全部登记单位（含已死亡；清理模块级状态用，调用后通常紧接 Clear）
---@return Unit[]
function UnitRegistry.Units()
    local out = {}
    for _, e in ipairs(entries_) do out[#out + 1] = e.unit end
    return out
end

--- 与 faction 敌对的存活单位数（kill_all 胜利判定用）
---@param faction string
---@return integer
function UnitRegistry.CountAliveHostileTo(faction)
    local n = 0
    for _, e in ipairs(entries_) do
        if e.unit.alive and Faction.CanAutoTarget(faction, e.unit.faction) then
            n = n + 1
        end
    end
    return n
end

return UnitRegistry
