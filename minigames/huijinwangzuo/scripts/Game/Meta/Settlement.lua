-- ============================================================================
-- 局外结算入库（GDD 12.5 / 13.4 / 14.1）
--
-- 一局胜利后的所有存档写入都在这里：战绩统计、地图完成、完美资格、
-- 结算产出、局外英雄成长同步、混战评级产出。
-- BattleState 只负责胜负标志与结算展示，不直接写存档业务。
-- ============================================================================

local SaveManager = require("Game.App.SaveManager")
local Maps = require("Game.Data.Maps")
local HeroesData = require("Game.Data.Heroes")
local RelicData = require("Game.Data.Relics")
local TalentTree = require("Game.Meta.TalentTree")
local ArenaResult = require("Game.App.ArenaResult")
local DailyTasks = require("Game.Meta.DailyTasks")
local PerfectRoute = require("Game.Meta.PerfectRoute")
local Achievements = require("Game.Meta.Achievements")
local SeasonCoda = require("Game.Data.SeasonCoda")
local RNG = require("Game.Core.RNG")

local Settlement = {}

-- 剧情重打产出（设计契约 §2.2）：T1 1 片 + 20% 额外 1 片；星尘 10–20 取中值
local REPLAY_STARDUST = 15
local REPLAY_FRAGMENT_TIER = 1
local REPLAY_EXTRA_CHANCE = 0.2

---@class VictoryReward
---@field stardust integer
---@field fragments table<integer, integer>
---@field relicUnlock string[]

--- 应用分支奖励倍率（0 = 不给任何产出；0.5 = 半额向下取整）
---@param out VictoryReward
---@param scale number
---@return VictoryReward
local function ScaleRewards(out, scale)
    if scale >= 1.0 then return out end
    out.stardust = math.floor((out.stardust or 0) * scale)
    local fragments = {}
    for tier, n in pairs(out.fragments or {}) do
        local q = math.floor(n * scale)
        if q > 0 then fragments[tier] = q end
    end
    out.fragments = fragments
    if scale <= 0 then out.relicUnlock = {} end
    return out
end

--- 剧情图胜利产出：首通发全量，重打发重打档（用于入账与展示共用）
---@param rw table|nil MapMeta.rewards
---@param firstClear boolean
---@param scale number|nil 分支奖励倍率（缺省 1.0）
---@return VictoryReward
local function CalcRewards(rw, firstClear, scale)
    if not rw then return { stardust = 0, fragments = {}, relicUnlock = {} } end

    local out
    if firstClear then
        local fragments = {}
        for key, n in pairs(rw.fragments or {}) do
            local tier = RelicData.FragmentTier(key)
            if tier then fragments[tier] = (fragments[tier] or 0) + n end
        end
        out = {
            stardust = rw.stardust or 0,
            fragments = fragments,
            relicUnlock = rw.relicUnlock or {},
        }
    else
        local fragments = { [REPLAY_FRAGMENT_TIER] = 1 }
        if RNG.Chance(REPLAY_EXTRA_CHANCE) then
            fragments[REPLAY_FRAGMENT_TIER] = fragments[REPLAY_FRAGMENT_TIER] + 1
        end
        out = { stardust = REPLAY_STARDUST, fragments = fragments, relicUnlock = {} }
    end
    return ScaleRewards(out, scale or 1.0)
end

--- 提交一局胜利的局外入库
---@param data table BattleSnapshot（missionId/kills/level/time/followerDeaths）
---@param perfect boolean 完美结局资格（胜利时刻 Quest.IsPerfectEligible 的结果）
---@return { arena: table|nil, arenaSummary: string|nil, awarded: VictoryReward|nil, firstClear: boolean }
function Settlement.CommitVictory(data, perfect)
    SaveManager.RecordRun(true, data.kills)

    -- 每日任务进度（battle / win / kill）
    DailyTasks.Record("battle", 1)
    DailyTasks.Record("win", 1)
    DailyTasks.Record("kill", data.kills or 0)

    -- 成就：首胜 / 累计击杀（重复上报由 SDK 与本地 sent_ 去重）
    Achievements.Unlock("first_victory")
    Achievements.Increment("kills_100", data.kills or 0)

    local mapDef = Maps.Get(data.missionId)
    local mapMeta = mapDef and mapDef.Meta
    local isArena = mapMeta and mapMeta.mode == "arena"

    -- 剧情图：完成记录 + 完美资格 + 结算产出（GDD 14.1）
    local awarded, firstClear = nil, false
    if data.missionId and not isArena then
        -- 首通判定必须在标记完成之前（否则重打会被当成首通）
        firstClear = not SaveManager.IsMissionCompleted(data.missionId)
        SaveManager.MarkMissionCompleted(data.missionId)
        if data.hiddenDone ~= nil then
            SaveManager.SetHiddenProgress(data.missionId, data.hiddenDone)
        end
        -- 成就不依赖首通标记：SDK 缺失/上报失败时，重打仍能补报
        if data.missionId == "m01_awakening" then
            Achievements.Unlock("m01_clear")
        end
        if data.missionId == "m10_ashen_throne" then
            Achievements.Unlock("all_clear")
        end
        if perfect then
            SaveManager.SetPerfectFlag(data.missionId, true)
            if PerfectRoute.IsEligible() then
                Achievements.Unlock("perfect_route")
            end
        end
        if data.reason == "rebirth" then
            Achievements.Unlock("ending_rebirth")
        end
        -- 终局句点：只记下坐 / 砸 / 重燃，不改胜负与完美门闩
        if data.missionId == "m10_ashen_throne" then
            local endingId = SeasonCoda.IdFromReason(data.reason)
            if endingId then SaveManager.SetSeasonEnding(endingId) end
        end

        -- 分支奖励缩放：零奖励分支首次由 metaFlag 一次性补偿全额
        local scale = data.rewardScale or 1.0
        if mapMeta and mapMeta.zeroRewardCompensation and scale <= 0
            and not SaveManager.HasMetaFlag(mapMeta.zeroRewardCompensation) then
            scale = 1.0
            SaveManager.SetMetaFlag(mapMeta.zeroRewardCompensation)
        end
        awarded = CalcRewards(mapMeta and mapMeta.rewards, firstClear, scale)
        if awarded.stardust > 0 then SaveManager.AddStardust(awarded.stardust) end
        for tier, n in pairs(awarded.fragments) do
            SaveManager.AddFragments(tier, n)
        end
        -- 只把「本次新解锁」的遗物交给结算视图（重打或已拥有不显示）
        local unlocked = {}
        for _, relicId in ipairs(awarded.relicUnlock) do
            if not SaveManager.HasRelic(relicId) then
                SaveManager.AddRelic(relicId)
                unlocked[#unlocked + 1] = relicId
                Achievements.Increment("relic_ten", 1)
            end
        end
        awarded.relicUnlock = unlocked
        if #SaveManager.GetRelicsOwned() >= 1 then
            Achievements.Unlock("first_relic")
        end
    end

    -- 局外英雄成长同步（首版：局外等级 = 局内等级；混战同样计入，GDD 13.1）
    local heroId = SaveManager.GetCurrentHero() or HeroesData.DEFAULT_HERO
    SaveManager.PatchHeroState(heroId, { level = data.level or 1, unlocked = true })
    TalentTree.SyncPoints(heroId)
    if (data.level or 1) >= 21 then
        Achievements.Unlock("level_21")
    end

    -- 混战（GDD 13.4）：评级 + 倍率产出 + 碎片概率；不写战役进度
    -- 只评估一次：返回给结算视图复用，避免 RNG 二次抽取导致展示与入账不一致
    local arena, arenaSummary = nil, nil
    if isArena then
        arena = ArenaResult.Evaluate(data)
        SaveManager.AddStardust(arena.stardust)
        for tier, n in pairs(arena.fragments or {}) do
            SaveManager.AddFragments(tier, n)
        end
        arenaSummary = ArenaResult.SummaryText(arena)
        if arena.rating == "S" then
            Achievements.Unlock("arena_s")
        end
    end

    return {
        arena = arena,
        arenaSummary = arenaSummary,
        awarded = awarded,
        firstClear = firstClear,
    }
end

return Settlement
