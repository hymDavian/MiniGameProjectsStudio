-- ============================================================================
-- 战斗胜负状态与结算展示
--
-- 只负责：胜负标志、组装结算数据、交给 AppState 切屏。
-- 局外入库（统计/完成/资格/产出/成长同步/评级）全部在 Game/Meta/Settlement；
-- 视图数据由 ResultView 产出，渲染由 ResultScreen / ReviveScreen 承担（R1）。
-- ============================================================================

local SaveManager = require("Game.App.SaveManager")
local Settlement = require("Game.Meta.Settlement")
local ResultView = require("Game.App.ResultView")

local BattleState = {}

local over_ = false

-- 延迟切屏：失败要等死亡动画播完（3 秒缓冲，UI_DESIGN S26）
local pendingDefeatTimer_ = -1
---@type table|nil
local pendingReviveView_ = nil

-- 广告守门计数（单局激励视频入口合计 ≤3 次，GDD 14.6）
local adsUsed_ = 0
local ADS_LIMIT = 3

---@return boolean
function BattleState.IsOver()
    return over_
end

--- 重置（重开关卡时调用）
---@param keepAdBudget boolean|nil true = 保留本局广告额度（复活流程用）
function BattleState.Reset(keepAdBudget)
    over_ = false
    pendingDefeatTimer_ = -1
    pendingReviveView_ = nil
    if not keepAdBudget then adsUsed_ = 0 end
end

---@class BattleSnapshot
---@field time number
---@field rescued integer
---@field rescueTotal integer
---@field kills integer
---@field level integer
---@field reason string
---@field missionId string|nil
---@field followerDeaths integer|nil  随从倒地次数（混战评级用）
---@field rewardScale number|nil      分支奖励倍率（缺省 1.0）

--- 胜利结算：局外入库 → 构建视图 → 切结算屏
---@param data BattleSnapshot
---@return boolean shown 是否真的展示了（已结算时返回 false）
function BattleState.ShowVictory(data)
    if over_ then return false end
    over_ = true

    local perfect = require("Game.Battle.Quest").IsPerfectEligible()

    -- 局外入库：战绩/完成/完美资格/结算产出/成长同步/混战评级
    local outcome = Settlement.CommitVictory(data, perfect)

    local view = ResultView.Build(data, {
        win = true,
        arena = outcome.arena,
        arenaSummary = outcome.arenaSummary,
        awarded = outcome.awarded,
        firstClear = outcome.firstClear,
    })

    require("Game.App.AppState").ShowResult(view)
    return true
end

--- 失败：先冻结（死亡动画播完 3 秒），再进 Revive 屏
---@param data BattleSnapshot
---@return boolean shown
function BattleState.ShowDefeat(data)
    if over_ then return false end
    over_ = true
    SaveManager.RecordRun(false, data.kills)

    -- 每日任务：失败同样计入对局数与击杀
    local DailyTasks = require("Game.Meta.DailyTasks")
    DailyTasks.Record("battle", 1)
    DailyTasks.Record("kill", data.kills or 0)

    pendingReviveView_ = {
        adsUsed = adsUsed_,
        adAvailable = adsUsed_ < ADS_LIMIT,
    }
    -- 3 秒缓冲（死亡动画播完才进 S26）
    pendingDefeatTimer_ = 3.0
    return true
end

--- 每帧推进延迟切屏（LevelRunner 已结算分支调用）
---@param dt number
---@return boolean switched 本次是否切到了失败屏
function BattleState.UpdateDefeatSwitch(dt)
    if pendingDefeatTimer_ < 0 then return false end
    pendingDefeatTimer_ = pendingDefeatTimer_ - dt
    if pendingDefeatTimer_ > 0 then return false end
    pendingDefeatTimer_ = -1
    local view = pendingReviveView_ or { adsUsed = adsUsed_, adAvailable = adsUsed_ < ADS_LIMIT }
    pendingReviveView_ = nil
    require("Game.App.AppState").ShowRevive(view)
    return true
end

--- 消耗一次广告复活额度
---@return boolean ok
function BattleState.ConsumeAd()
    if adsUsed_ >= ADS_LIMIT then return false end
    adsUsed_ = adsUsed_ + 1
    return true
end

---@return integer
function BattleState.AdsRemaining()
    return math.max(0, ADS_LIMIT - adsUsed_)
end

return BattleState