-- ============================================================================
-- 剧情战役运行态（GDD 12.2 跨地图继承）
--
-- 职责单一：局内运行时 ⇄ 可继承快照（carry）之间的转换，以及快照的存取。
-- 不持有关卡状态，不碰表现：物品/随从通过注入的模块与回调操作（显式依赖）。
--
-- 继承规则（GDD 12.2）：
--   保留  英雄等级 / 经验 / 背包（任务物品除外）/ 剧情随从 / 金币 / 剧情 flag
--   清空  地图状态、任务进度、商店购买的随从、地图内掉落
-- ============================================================================

local SaveManager = require("Game.App.SaveManager")
local TableUtil = require("Game.Core.TableUtil")

local CampaignRun = {}

---@class CampaignCarry
---@field missionId string|nil       本快照所属（即将进入）的任务 id
---@field heroLevel integer
---@field heroExp number
---@field gold integer
---@field inventory { defId: string, count: integer, charges: number }[]
---@field followers string[]         剧情随从 defId（仅 persistent）
---@field flags table<string, any>

--- 把 carry 的起始等级合并进单位定义（等级成长在 Unit.new 内按等级计算，必须在创建前注入）
---@param carry CampaignCarry|nil
---@param baseDef table
---@return table def
function CampaignRun.StartDef(carry, baseDef)
    local def = TableUtil.Copy(baseDef)
    if carry and carry.heroLevel and carry.heroLevel > 0 then
        def.level = carry.heroLevel
    end
    return def
end

--- 剧情 flag 副本（关卡持有自己的 flags_，避免共享引用）
---@param carry CampaignCarry|nil
---@return table<string, any>
function CampaignRun.GetFlags(carry)
    return TableUtil.Copy((carry and carry.flags) or {})
end

--- 随从来源：carry 有则用 carry（跨图保留），否则用地图默认
---@param carry CampaignCarry|nil
---@param defaults string[]|nil
---@return string[]
function CampaignRun.FollowerIds(carry, defaults)
    if carry and carry.followers and #carry.followers > 0 then
        return carry.followers
    end
    return defaults or {}
end

--- 应用快照到已创建的单位（等级须已在创建时注入；此处恢复经验/金币/背包/充能）
---@param carry CampaignCarry|nil
---@param unit Unit
---@param itemLib table Item 模块（显式注入，便于测试）
function CampaignRun.Apply(carry, unit, itemLib)
    if not carry or not unit then return end

    unit.exp = carry.heroExp or unit.exp
    unit.gold = carry.gold or 0

    for _, entry in ipairs(carry.inventory or {}) do
        local ok, reason = itemLib.Add(unit, entry.defId)
        if ok then
            if entry.count ~= nil then
                itemLib.SetCount(unit, entry.defId, entry.count)
            end
            if entry.charges ~= nil then
                itemLib.SetCharges(unit, entry.defId, entry.charges)
            end
        else
            print("[Campaign] 继承物品失败: " .. tostring(entry.defId)
                .. " reason=" .. tostring(reason))
        end
    end
end

--- 从运行时抽取可继承快照
---@param unit Unit|nil
---@param itemLib table Item 模块
---@param followers table[]|nil 随从运行时对象列表（persistent 过滤在本函数内统一执行）
---@param flags table<string, any>|nil
---@param levelOverride integer|nil 覆盖继承等级（临时战力演练用；nil = 当前等级）
---@return CampaignCarry
function CampaignRun.Capture(unit, itemLib, followers, flags, levelOverride)
    local inventory = {}
    if unit and itemLib then
        for _, s in ipairs(itemLib.Snapshot(unit)) do
            -- 任务物品不跨图继承（存火石等随本图剧情节点结算）
            if s.discardable ~= false then
                inventory[#inventory + 1] = {
                    defId = s.defId, count = s.count or 1, charges = s.charges,
                }
            end
        end
    end

    local followerIds = {}
    for _, f in ipairs(followers or {}) do
        if f.persistent and f.def and f.def.id then
            followerIds[#followerIds + 1] = f.def.id
        end
    end

    local fl = TableUtil.Copy(flags or {})

    return {
        heroLevel = levelOverride or (unit and unit.level or 1),
        heroExp = unit and unit.exp or 0,
        gold = unit and unit.gold or 0,
        inventory = inventory,
        followers = followerIds,
        flags = fl,
    }
end

--- 读取进入某任务时应继承的快照；无快照或快照属于别的图时返回 nil
---@param missionId string|nil
---@return CampaignCarry|nil
function CampaignRun.Load(missionId)
    local carry = SaveManager.GetCarry()
    if not carry then return nil end
    if missionId and carry.missionId and carry.missionId ~= missionId then
        return nil
    end
    return carry
end

--- 保存快照（胜利后推进到下一任务时调用）
---@param carry CampaignCarry
---@param missionId string|nil 快照所属任务（下一张图的 id）
---@return boolean ok
function CampaignRun.Persist(carry, missionId)
    carry.missionId = missionId
    return SaveManager.SetCarry(carry, missionId)
end

--- 结束进行中的战役（分支终点 / 放弃）
---@return boolean ok
function CampaignRun.Clear()
    return SaveManager.ClearCarry()
end

return CampaignRun
