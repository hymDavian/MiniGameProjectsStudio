-- ============================================================================
-- 遗物收集与装配（GDD 14.4 / 14.5）
--
-- 碎片按 tier 通用；合成不设随机；装配每英雄 2 槽。
-- 装备门槛：本图 maxRelicTier（GDD 14.5 等级门槛，代替战力预算）。
-- ============================================================================

local SaveManager = require("Game.App.SaveManager")
local RelicData = require("Game.Data.Relics")
local Maps = require("Game.Data.Maps")

local RelicCollection = {}

---@param missionId string|nil
---@return integer 本图允许的遗物最高 tier（99 = 不限制）
function RelicCollection.MaxRelicTier(missionId)
    local map = Maps.Get(missionId)
    return (map and map.Meta and map.Meta.maxRelicTier) or 99
end

--- 校验能否把遗物装进某英雄的槽位
---@param heroId string
---@param slot integer 1 | 2
---@param relicId string
---@param missionId string|nil 出击目标（门槛按它算）
---@return boolean ok
---@return string|nil reason  not_owned / unknown / tier / slot
function RelicCollection.CanEquip(heroId, slot, relicId, missionId)
    local def = RelicData.Get(relicId)
    if not def then return false, "unknown" end
    if not SaveManager.HasRelic(relicId) then return false, "not_owned" end
    if slot ~= 1 and slot ~= 2 then return false, "slot" end
    if def.tier > RelicCollection.MaxRelicTier(missionId) then return false, "tier" end
    return true, nil
end

--- 装备（覆盖槽位；原槽位遗物被替换）
---@return boolean ok
---@return string|nil reason
function RelicCollection.Equip(heroId, slot, relicId, missionId)
    local ok, reason = RelicCollection.CanEquip(heroId, slot, relicId, missionId)
    if not ok then return false, reason end
    SaveManager.SetLoadoutSlot(heroId, slot, relicId)
    return true, nil
end

--- 卸下
---@param heroId string
---@param slot integer
function RelicCollection.Unequip(heroId, slot)
    SaveManager.SetLoadoutSlot(heroId, slot, nil)
end

--- 首个可用槽位（槽 1 优先；两槽全满时返回 1 作覆盖位）
---@param heroId string
---@return integer
function RelicCollection.FirstFreeSlot(heroId)
    local relics = SaveManager.GetLoadout(heroId).relics or {}
    if not relics[1] then return 1 end
    if not relics[2] then return 2 end
    return 1
end

--- 当前装配的遗物 id 列表（过滤未知 id）
---@param heroId string
---@return string[]
function RelicCollection.GetEquippedIds(heroId)
    local lo = SaveManager.GetLoadout(heroId)
    local out = {}
    for _, id in ipairs(lo.relics or {}) do
        if id and RelicData.Get(id) then out[#out + 1] = id end
    end
    return out
end

--- 碎片合成一件遗物（已拥有不可重复合成）
---@param relicId string
---@return boolean ok
---@return string|nil reason  unknown / owned / fragments
function RelicCollection.Synthesize(relicId)
    local def = RelicData.Get(relicId)
    if not def then return false, "unknown" end
    if SaveManager.HasRelic(relicId) then return false, "owned" end

    local cost = RelicData.FRAGMENT_COST[def.tier] or 999999
    if SaveManager.GetFragments(def.tier) < cost then return false, "fragments" end

    SaveManager.AddFragments(def.tier, -cost)
    SaveManager.AddRelic(relicId)
    return true, nil
end

return RelicCollection
