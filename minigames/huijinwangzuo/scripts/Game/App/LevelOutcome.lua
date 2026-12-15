-- ============================================================================
-- 关卡产出与战役推进（结算快照 / 跨图继承写回）
--
-- 只接收显式输入，不读关卡运行时状态（R6）：
--   Snapshot       纯数据：把本局统计折成 BattleSnapshot
--   CommitCampaign 业务：判断是否推进战役并写回 carry
-- 由 LevelRunner 从自己的状态表组装输入后调用。
-- ============================================================================

local SaveManager = require("Game.App.SaveManager")
local CampaignRun = require("Game.App.CampaignRun")

local LevelOutcome = {}

---@class LevelSnapshotInput
---@field time number
---@field rescued integer
---@field meta table            MapMeta（读取 rescueTotal / missionId）
---@field kills integer
---@field tempLevelActive boolean
---@field entryLevel integer    进入本局时的真实等级
---@field playerLevel integer   当前等级（临时演练时高于 entryLevel）
---@field reason string
---@field followerDeaths integer|nil
---@field flags table<string, any>|nil
---@field hiddenDone integer|nil

--- 构建结算快照；临时战力演练不计入成长（使用进入本局时的等级）
---@param input LevelSnapshotInput
---@return BattleSnapshot
function LevelOutcome.Snapshot(input)
    local meta = input.meta
    local rewardScale = 1.0
    if meta.rewardScaleFlag then
        local choice = input.flags and input.flags[meta.rewardScaleFlag]
        rewardScale = (meta.rewardScales and meta.rewardScales[choice]) or 1.0
    end
    return {
        time = input.time,
        rescued = input.rescued,
        rescueTotal = meta.rescueTotal or 0,
        kills = input.kills,
        level = (input.tempLevelActive and input.entryLevel) or input.playerLevel or 1,
        reason = input.reason,
        missionId = meta.missionId,
        followerDeaths = input.followerDeaths,
        rewardScale = rewardScale,
        hiddenDone = input.hiddenDone,
    }
end

---@class LevelCampaignInput
---@field meta table                        MapMeta（读取 missionId / nextMission）
---@field player Unit|nil
---@field followers table[]|nil
---@field flags table<string, any>|nil
---@field tempLevelActive boolean
---@field entryLevel integer
---@field itemLib table                     Item 模块（Capture 需要背包快照）
---@field log fun(message: string)

--- 胜利时把本轮可继承数据写回存档（推进到下一张图；分支终点则清除）
---
--- 只有「打的就是当前战役节点」才推进：从章节地图回刷老图时，
--- 不能把战役进度改写到老图的下一张，否则会覆盖玩家真实进度（GDD 12.3 回刷）。
---@param input LevelCampaignInput
function LevelOutcome.CommitCampaign(input)
    local missionId = input.meta.missionId
    local current = SaveManager.GetCurrentMission()

    -- 回刷（非当前节点）只记录本局产出，不动战役链路
    if current and current ~= missionId then
        input.log("回刷老图，不推进战役：" .. missionId .. "（当前 " .. current .. "）")
        return
    end
    -- 已通关图重打（无进行中的 current）：不推进战役链
    if not current and SaveManager.IsMissionCompleted(missionId) then
        input.log("已通关图重打，不推进战役：" .. missionId)
        return
    end

    -- 临时战力演练不把临时等级带进下一图
    local captureLevel = input.tempLevelActive and input.entryLevel or nil
    local carry = CampaignRun.Capture(input.player, input.itemLib, input.followers,
                                      input.flags, captureLevel)
    local nextMission = input.meta.nextMission
    if nextMission then
        CampaignRun.Persist(carry, nextMission)
        input.log("战役推进：" .. missionId .. " → " .. nextMission)
    else
        CampaignRun.Clear()
        input.log("战役分支终点，清除继承快照")
    end
end

return LevelOutcome
