-- ============================================================================
-- 激励视频广告服务（UI_DESIGN §7 广告位 ×5 的统一入口）
--
-- 封装 sdk:ShowRewardVideoAd 的两条失败路径：
--   1) 返回 false 且回调未同步触发 → 手动合成失败结果
--   2) 回调迟到 → 一次性完成态避免重复发奖/重复恢复 UI
-- 单局次数守门由调用方（BattleState）持有，本模块只管「播放一次」。
--
-- 无 SDK 环境（headless / 预览）时按不可用处理，调用方自行降级提示。
-- ============================================================================

local Ads = {}

---@class AdResult
---@field success boolean
---@field msg string|nil

--- SDK 是否可用（无 sdk 全局或平台不支持时为 false）
---@return boolean
function Ads.IsAvailable()
    if type(sdk) ~= "table" then return false end
    local S = sdk --[[@as table]]
    if type(S.IsAvailable) ~= "function" then return true end
    local ok, ret = pcall(function() return S:IsAvailable() end)
    return ok and ret == true
end

--- 播放一次激励视频
---@param onDone fun(result: AdResult)   必定恰好调用一次
---@return boolean accepted             是否已受理（false = 立即失败，onDone 已同步调用）
function Ads.ShowRewarded(onDone)
    local finished = false

    local function Finish(result)
        if finished then return end
        finished = true
        if onDone then onDone(result) end
    end

    if type(sdk) ~= "table" then
        Finish({ success = false, msg = "当前环境不支持广告" })
        return false
    end

    local callbackFired = false
    local ok, accepted = pcall(function()
        return sdk:ShowRewardVideoAd(function(result)
            callbackFired = true
            Finish({
                success = result ~= nil and result.success == true,
                msg = result and result.msg or nil,
            })
        end)
    end)

    if not ok then
        Finish({ success = false, msg = "广告调用失败" })
        return false
    end

    -- 返回 false 且回调未同步触发：合成失败结果，避免 UI 永久等待
    if accepted == false and not callbackFired then
        Finish({ success = false, msg = "广告未就绪，稍后再试" })
        return false
    end
    return accepted == true
end

return Ads