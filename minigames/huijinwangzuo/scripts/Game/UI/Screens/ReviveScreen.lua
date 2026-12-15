-- ============================================================================
-- S26 Revive（失败复活，UI_DESIGN S26）
--
-- 半暗遮罩 + 面板：英雄倒地图（程序化剪影）+「你在灰烬中倒下」。
-- 三选一：原地复活（广告样式 + ▶）/ 重试本图（→ O03）/ 放弃（危险 → O02）。
-- 单局激励视频入口合计 ≤3 次（GDD 14.6）；用尽后复活项置灰。
-- 英雄死亡 → 3 秒缓冲后才进本屏（由 App 层计时后调用 Show）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local NvgLayout = require("Game.UI.NvgLayout")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")

local STRINGS = {
    TITLE = "你在灰烬中倒下",
    REVIVE = "原地复活",
    REVIVE_HINT = "恢复 50% 生命，地图不重开",
    RETRY = "重试本图",
    RETRY_HINT = "保留遗物与等级，重置局内进度",
    GIVE_UP = "放弃",
    AD_EXHAUSTED = "今日广告次数已用完",
    GIVEUP_TITLE = "放弃本局",
    GIVEUP_BODY = "当前地图进度将丢失，确认放弃？",
}

local MAX_ADS = 3

local ReviveScreen = {}

---@class ReviveView
---@field adsUsed integer
---@field adAvailable boolean

---@type ReviveView|nil
local pendingView_ = nil

--- 由 App 层调用
---@param ctx table UICtx
---@param view ReviveView
function ReviveScreen.Show(ctx, view)
    pendingView_ = view
    if ScreenManager.Current() ~= "revive" then
        ScreenManager.Show("revive", ctx)
    end
end

function ReviveScreen.ClearPending()
    pendingView_ = nil
end

--- 注册
function ReviveScreen.Register()
    ScreenManager.Register({
        id = "revive",
        Build = function(ctx)
            local view = pendingView_ or { adsUsed = 0, adAvailable = true }
            local cmd = ctx.cmd or {}

            --- 英雄倒影剪影（程序化）
            local portrait = UI.Panel {
                width = 200, height = 96, borderRadius = 10,
                backgroundColor = Ember.Alpha(Ember.C.INK_700, 235),
                borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 190),
                pointerEvents = "none",
            }
            ---@param _self Panel
            ---@param nvg NVGContextWrapper
            portrait.Render = function(_self, nvg)
                local ink7 = Ember.Color("INK_700")
                local l = NvgLayout.Abs(portrait)
                local cx = l.x + l.w * 0.5
                local baseY = l.y + l.h * 0.84
                -- 倒地的人形（头 + 躯干横卧）
                nvgBeginPath(nvg)
                nvgCircle(nvg, cx - 34, baseY - 10, 13)
                nvgFillColor(nvg, nvgRGBA(ink7[1], ink7[2], ink7[3], 255))
                nvgFill(nvg)
                nvgBeginPath(nvg)
                nvgRoundedRect(nvg, cx - 22, baseY - 20, 66, 20, 9)
                nvgFillColor(nvg, nvgRGBA(ink7[1], ink7[2], ink7[3], 255))
                nvgFill(nvg)
                -- 地面余烬微光
                local emb = Ember.Color("EMBER_600")
                local grad = nvgRadialGradient(nvg, cx, baseY + 6, 4, l.w * 0.4,
                    nvgRGBA(emb[1], emb[2], emb[3], 90), nvgRGBA(emb[1], emb[2], emb[3], 0))
                nvgBeginPath(nvg)
                nvgRect(nvg, l.x, baseY, l.w, l.h - (baseY - l.y))
                nvgFillPaint(nvg, grad)
                nvgFill(nvg)
            end

            local adsLeft = math.max(0, MAX_ADS - (view.adsUsed or 0))
            local canRevive = view.adAvailable ~= false and adsLeft > 0

            -- 先声明再赋值：闭包里引用自身时，local 作用域从声明之后才生效
            ---@type Button
            local reviveBtn
            reviveBtn = UI.Button {
                id = "reviveAd",
                text = STRINGS.REVIVE .. "（广告）",
                width = 320, height = 56, variant = "primary",
                fontSize = Ember.FONT.body, fontWeight = "bold",
                disabled = not canRevive,
                onClick = UIApp.SafeClick("revive_ad", function()
                    if not canRevive then return end
                    -- 点击后立即锁按钮直至回调返回（防重复领取）；
                    -- 广告失败时恢复按钮，成功由 App 层直接切回战斗
                    reviveBtn:SetDisabled(true)
                    if cmd.onReviveAd then
                        cmd.onReviveAd(function(success)
                            if not success then reviveBtn:SetDisabled(false) end
                        end)
                    end
                end),
            }

            local root = UI.Panel {
                width = "100%", height = "100%",
                backgroundColor = Ember.Alpha(Ember.C.INK_900, 214),
                justifyContent = "center", alignItems = "center", gap = 10,
                padding = Ember.SIZE.SAFE,
                children = {
                    UI.Label {
                        text = STRINGS.TITLE, fontSize = Ember.FONT.title,
                        fontWeight = "bold", fontColor = Ember.Color("ASH_100"),
                        letterSpacing = 2,
                    },
                    portrait,
                    UI.Label {
                        text = canRevive and STRINGS.REVIVE_HINT or STRINGS.AD_EXHAUSTED,
                        fontSize = Ember.FONT.caption,
                        fontColor = canRevive and Ember.Color("MOSS_500") or Ember.Color("BLOOD_600"),
                    },
                    reviveBtn,
                    UI.Panel {
                        flexDirection = "row", gap = 14,
                        children = {
                            UI.Button {
                                id = "reviveRetry",
                                text = STRINGS.RETRY, width = 190, height = 48,
                                variant = "secondary", fontSize = Ember.FONT.body,
                                onClick = UIApp.SafeClick("revive_retry", function()
                                    ReviveScreen.ClearPending()
                                    if cmd.onRetry then cmd.onRetry() end
                                end),
                            },
                            UI.Button {
                                id = "reviveGiveUp",
                                text = STRINGS.GIVE_UP, width = 190, height = 48,
                                variant = "danger", fontSize = Ember.FONT.body,
                                onClick = UIApp.SafeClick("revive_giveup", function()
                                    UIApp.Confirm({
                                        title = STRINGS.GIVEUP_TITLE,
                                        body = STRINGS.GIVEUP_BODY,
                                        danger = true,
                                        okText = STRINGS.GIVE_UP,
                                        onOk = function()
                                            ReviveScreen.ClearPending()
                                            if cmd.onGiveUp then cmd.onGiveUp() end
                                        end,
                                    })
                                end),
                            },
                        },
                    },
                    UI.Label {
                        text = string.format("%s  %d/%d", STRINGS.RETRY_HINT, adsLeft, MAX_ADS),
                        fontSize = Ember.FONT.caption,
                        fontColor = Ember.Alpha(Ember.Color("ASH_300"), 160),
                    },
                },
            }

            return root, {
                OnHide = function() end,
            }
        end,
    })
end

return ReviveScreen