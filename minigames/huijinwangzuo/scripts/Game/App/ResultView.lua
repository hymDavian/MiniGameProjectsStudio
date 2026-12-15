-- ============================================================================
-- 结算视图构建（UI_CODE_DESIGN §3.6 ResultView）
--
-- 把 BattleSnapshot + 局外入库结果翻译成结算屏需要的纯数据。
-- 不做入账（入账在 Settlement），不做渲染（渲染在 ResultScreen）。
-- ============================================================================

local Quest = require("Game.Battle.Quest")
local Maps = require("Game.Data.Maps")
local RelicData = require("Game.Data.Relics")
local SeasonCoda = require("Game.Data.SeasonCoda")

local ResultView = {}

--- 奖励清单（星尘 / 碎片 / 首通遗物 / 混战评级产出）
--- 剧情图直接使用 Settlement 实际发放的奖励（首通/重打不同），保证展示与入账一致
---@param snapshot table BattleSnapshot
---@param opts { arena: table|nil, awarded: table|nil, firstClear: boolean|nil }
---@return table[]
local function BuildRewards(snapshot, opts)
    local rewards = {}
    local mapDef = Maps.Get(snapshot.missionId)
    local meta = mapDef and mapDef.Meta
    local isArena = meta and meta.mode == "arena"

    if isArena then
        local arena = opts.arena
        if arena then
            rewards[#rewards + 1] = {
                name = "星尘", amount = "+" .. tostring(arena.stardust),
                rarity = "rare", adButton = true, stardust = arena.stardust,
            }
            for tier = 1, 4 do
                local n = arena.fragments and arena.fragments[tier]
                if n and n > 0 then
                    rewards[#rewards + 1] = {
                        name = string.format("T%d 碎片 ×%d", tier, n),
                        amount = "+" .. tostring(n),
                        rarity = RelicData.TierRarity(tier),
                    }
                end
            end
        end
        return rewards
    end

    local awarded = opts.awarded
    if not awarded then
        -- 防御：无结算结果时按地图首通档展示（正常路径不会走到）
        local rw = meta and meta.rewards
        if not rw then return rewards end
        local fragments = {}
        for key, n in pairs(rw.fragments or {}) do
            local tier = RelicData.FragmentTier(key)
            if tier then fragments[tier] = (fragments[tier] or 0) + n end
        end
        awarded = { stardust = rw.stardust or 0, fragments = fragments,
                    relicUnlock = rw.relicUnlock or {} }
    end

    if awarded.stardust and awarded.stardust > 0 then
        rewards[#rewards + 1] = {
            name = "星尘", amount = "+" .. tostring(awarded.stardust),
            rarity = "rare", adButton = true, stardust = awarded.stardust,
        }
    end
    for tier = 1, 4 do
        local n = awarded.fragments and awarded.fragments[tier]
        if n and n > 0 then
            rewards[#rewards + 1] = {
                name = string.format("T%d 碎片", tier), amount = "+" .. tostring(n),
                rarity = RelicData.TierRarity(tier),
            }
        end
    end
    -- 首通遗物（Settlement 已过滤为「本次新解锁」）
    for _, relicId in ipairs(awarded.relicUnlock or {}) do
        local def = RelicData.Get(relicId)
        if def then
            rewards[#rewards + 1] = {
                name = "首通：" .. def.name,
                amount = "获得",
                rarity = RelicData.TierRarity(def.tier),
                tag = opts.firstClear and "NEW" or nil,
            }
        end
    end
    return rewards
end

--- 构建结算视图
---@param snapshot table BattleSnapshot
---@param opts { win: boolean, arena: table|nil, arenaSummary: string|nil, awarded: table|nil, firstClear: boolean|nil }
---@return ResultView
function ResultView.Build(snapshot, opts)
    local mapDef = Maps.Get(snapshot.missionId)
    local meta = mapDef and mapDef.Meta
    local isArena = meta and meta.mode == "arena"

    local hidden = opts.win and Quest.GetRevealableHidden() or {}
    local perfect = opts.win and Quest.IsPerfectEligible() or false

    local rewards = opts.win and BuildRewards(snapshot, opts) or {}
    local adDoubleStardust = 0
    for _, r in ipairs(rewards) do
        if r.stardust then adDoubleStardust = adDoubleStardust + r.stardust end
    end

    local canNext = false
    if opts.win then
        if isArena then
            canNext = true
        elseif meta and meta.nextMission and Maps.Exists(meta.nextMission) then
            canNext = true
        end
    end

    ---@type ResultView
    return {
        win = opts.win,
        rating = opts.arena and opts.arena.rating or nil,
        arenaSummary = opts.arenaSummary,
        time = snapshot.time or 0,
        kills = snapshot.kills or 0,
        rescued = snapshot.rescued or 0,
        rescueTotal = snapshot.rescueTotal or 0,
        level = snapshot.level or 1,
        rewards = rewards,
        adDoubleStardust = adDoubleStardust,
        hidden = hidden,
        perfect = perfect,
        canNext = canNext,
        isArena = isArena or false,
        adAvailable = true,
        aftermath = (opts.win and SeasonCoda.TextForReason(snapshot.reason)) or nil,
    }
end

return ResultView