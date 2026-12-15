-- 灰烬王座及其他 TapTap Maker 子游戏的公共平台入口。
-- 业务只调用这里。发奖只看 success，不看 code。
-- TapTap Maker 没有内购、分享、商店评分。

local Platform = {}

local REWARD_COOLDOWN_SEC = 3
local rewardBusy = false
local rewardAt = 0

local CAP = {
    ["ads.rewarded"] = true,
    ["storage.local"] = true,
    ["cloud.save"] = true,
    leaderboard = true,
    analytics = true,
    achievements = true,
    iap = false,
}

local localStore = {}

local function Now()
    if type(os) == "table" and type(os.clock) == "function" then
        return os.clock()
    end
    return 0
end

local function Unavailable(reason)
    return { ok = false, reason = reason or "capability_unavailable" }
end

function Platform.Id()
    return "taptap"
end

function Platform.Has(name)
    return CAP[name] == true
end

function Platform.StorageGet(key)
    if localStore[key] == nil then return nil end
    return localStore[key]
end

function Platform.StorageSet(key, value)
    localStore[key] = value
    return { ok = true }
end

--- 播放一次激励视频。onDone 恰好调用一次，只有 success==true 才能发奖。
function Platform.ShowRewarded(onDone)
    local function Finish(result)
        if onDone then onDone(result) end
    end

    if not CAP["ads.rewarded"] or type(sdk) ~= "table" or type(sdk.ShowRewardVideoAd) ~= "function" then
        Finish(Unavailable())
        return false
    end

    local now = Now()
    if rewardBusy then
        Finish(Unavailable("busy"))
        return false
    end
    if rewardAt > 0 and (now - rewardAt) < REWARD_COOLDOWN_SEC then
        Finish(Unavailable("cooldown"))
        return false
    end

    rewardBusy = true
    local finished = false
    local callbackFired = false

    local function Complete(result)
        if finished then return end
        finished = true
        rewardBusy = false
        local success = result ~= nil and result.success == true
        if success then rewardAt = Now() end
        Finish({
            ok = success,
            reason = success and "success" or "failed",
            msg = result and result.msg or nil,
            code = result and result.code or nil,
        })
    end

    local ok, accepted = pcall(function()
        return sdk:ShowRewardVideoAd(function(result)
            callbackFired = true
            Complete(result)
        end)
    end)

    if not ok then
        Complete({ success = false, msg = "广告调用失败" })
        return false
    end
    if accepted == false and not callbackFired then
        Complete({ success = false, msg = "广告未就绪" })
        return false
    end
    return accepted == true
end

function Platform.CloudSet(key, value, onDone)
    if type(clientCloud) ~= "table" or type(clientCloud.Set) ~= "function" then
        if onDone then onDone(Unavailable()) end
        return false
    end
    return clientCloud:Set(key, value, {
        ok = function()
            if onDone then onDone({ ok = true }) end
        end,
        error = function(code, reason)
            if onDone then onDone({ ok = false, reason = reason or "failed", code = code }) end
        end,
    })
end

function Platform.CloudGet(key, onDone)
    if type(clientCloud) ~= "table" or type(clientCloud.Get) ~= "function" then
        if onDone then onDone(Unavailable()) end
        return false
    end
    return clientCloud:Get(key, {
        ok = function(values)
            local value = values and values[key] or nil
            if onDone then onDone({ ok = true, value = value }) end
        end,
        error = function(code, reason)
            if onDone then onDone({ ok = false, reason = reason or "failed", code = code }) end
        end,
    })
end

--- 排行榜分数必须是整数，写入 iscores。
function Platform.SubmitScore(key, score, onDone)
    if type(clientCloud) ~= "table" or type(clientCloud.SetInt) ~= "function" then
        if onDone then onDone(Unavailable()) end
        return false
    end
    return clientCloud:SetInt(key, score, {
        ok = function(_, iscores)
            local saved = iscores and iscores[key] or score
            if onDone then onDone({ ok = true, score = saved }) end
        end,
        error = function(code, reason)
            if onDone then onDone({ ok = false, reason = reason or "failed", code = code }) end
        end,
    })
end

function Platform.GetRankList(key, start, count, onDone)
    if type(clientCloud) ~= "table" or type(clientCloud.GetRankList) ~= "function" then
        if onDone then onDone(Unavailable()) end
        return false
    end
    return clientCloud:GetRankList(key, start or 0, count or 10, {
        ok = function(rankList)
            if onDone then onDone({ ok = true, entries = rankList or {} }) end
        end,
        error = function(code, reason)
            if onDone then onDone({ ok = false, reason = reason or "failed", code = code }) end
        end,
    })
end

function Platform.LogEvent(name, properties)
    if type(sdk) ~= "table" or type(sdk.LogEvent) ~= "function" then
        return Unavailable()
    end
    local ok, accepted = pcall(function()
        return sdk:LogEvent(name, properties)
    end)
    if not ok then return { ok = false, reason = "failed" } end
    return { ok = accepted ~= false }
end

function Platform.UnlockAchievement(id)
    if type(sdk) ~= "table" or type(sdk.UnlockAchievement) ~= "function" then
        return Unavailable()
    end
    local ok = pcall(function()
        sdk:UnlockAchievement(id)
    end)
    if not ok then return { ok = false, reason = "failed" } end
    return { ok = true }
end

function Platform.Purchase()
    return Unavailable()
end

return Platform
