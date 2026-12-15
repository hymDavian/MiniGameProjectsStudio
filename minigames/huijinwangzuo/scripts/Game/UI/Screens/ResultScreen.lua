-- ============================================================================
-- S25 Result（结算，UI_DESIGN S25）
--
-- 演出序列（全部可点击跳过，跳过不影响奖励入账）：
--   胜负标题缩放弹入 → 评级字母 → 统计数字滚动 → 奖励逐条弹出
--   → 隐藏目标揭示（最后，停留最久）
-- 「下一张地图 / 再来一局」允许跳过回廊直接连打（决议 #3）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")

local STRINGS = {
    VICTORY = "胜 利",
    DEFEAT = "失 败",
    TIME = "用时",
    KILLS = "击杀",
    RESCUED = "救出",
    LEVEL = "等级",
    HIDDEN = "未明的债",
    PERFECT_OK = "此章未明的债，都已还清。",
    PERFECT_LOCKED = "尚有未明的债留在此章。（还可以再走一遍）",
    BACK_HUB = "返回回廊",
    NEXT_MAP = "下一张地图 >",
    ARENA_AGAIN = "再来一局",
    RATING = "评级",
    REWARD_DOUBLE = "观看 x2",
    SKIP = "点击任意处跳过",
}

local STEP_INTRO = 1
local STEP_RATING = 2
local STEP_STATS = 3
local STEP_REWARDS = 4
local STEP_HIDDEN = 5
local STEP_DONE = 6

local STEP_DELAY = {
    [STEP_INTRO] = 0.5,
    [STEP_RATING] = 0.55,
    [STEP_STATS] = 0.9,
    [STEP_REWARDS] = 0.9,
    [STEP_HIDDEN] = 0.0,
}

local RATING_COLOR = {
    S = "GOLD_500",
    A = "EMBER_500",
    B = "STEEL_500",
    C = "ASH_300",
}

local ResultScreen = {}

---@class ResultView
---@field win boolean
---@field rating string|nil       "S"|"A"|"B"|"C"
---@field arenaSummary string|nil  混战评级产出摘要（剧情图为 nil）
---@field time number
---@field kills integer
---@field rescued integer
---@field rescueTotal integer
---@field level integer
---@field rewards { name: string, amount: string, rarity: string|nil, tag: string|nil }[]
---@field hidden { name: string, done: boolean, hint: string }[]
---@field perfect boolean
---@field canNext boolean
---@field isArena boolean
---@field adAvailable boolean
---@field aftermath string|nil  终局三条胜利原因才有的回廊余波

---@type ResultView|nil
local pendingView_ = nil
---@type table|nil
local pendingCtx_ = nil

--- 由 App 层在结算时调用：记录数据并请求进入结算屏
---@param ctx table UICtx
---@param view ResultView
function ResultScreen.Show(ctx, view)
    pendingCtx_ = ctx
    pendingView_ = view
    if ScreenManager.Current() ~= "result" then
        ScreenManager.Show("result", ctx)
    end
end

---@return ResultView|nil
function ResultScreen.Pending()
    return pendingView_
end

function ResultScreen.ClearPending()
    pendingView_ = nil
    pendingCtx_ = nil
end

--- 注册
function ResultScreen.Register()
    ScreenManager.Register({
        id = "result",
        Build = function(ctx)
            local view = pendingView_
            if not view then
                -- 无数据（异常路径）：给一张可退出的空结算，避免卡死
                view = {
                    win = true, time = 0, kills = 0, rescued = 0, rescueTotal = 0,
                    level = 1, rewards = {}, hidden = {}, perfect = false,
                    canNext = false, isArena = false,
                } --[[@as ResultView]]
            end

            local cmd = ctx.cmd or {}
            local step = 1
            local stepTimer = 0.0
            local statShown = 0
            local finished = false

            -- ------------------------------------------------------------------
            -- 构件
            -- ------------------------------------------------------------------
            local titleLabel = UI.Label {
                id = "resTitle",
                text = view.win and STRINGS.VICTORY or STRINGS.DEFEAT,
                fontSize = Ember.FONT.title + 4, fontWeight = "bold",
                fontColor = view.win and Ember.Color("GOLD_500") or Ember.Color("BLOOD_600"),
                letterSpacing = 6, opacity = 0,
            }

            local ratingLabel = UI.Label {
                id = "resRating",
                text = (view.rating and (STRINGS.RATING .. " " .. view.rating)) or "",
                fontSize = Ember.FONT.title, fontWeight = "bold",
                fontColor = Ember.Color(RATING_COLOR[view.rating or "B"] or "STEEL_500"),
                opacity = 0,
            }

            local statLabel = UI.Label {
                id = "resStats",
                text = "", fontSize = Ember.FONT.body,
                fontColor = Ember.Color("ASH_300"), textAlign = "center",
                lineHeight = 1.7, opacity = 0,
            }

            local rewardBox = UI.Panel {
                flexDirection = "column", gap = 6, alignItems = "center",
            }

            local hiddenLabel = UI.Label {
                id = "resHidden",
                text = "", fontSize = Ember.FONT.sub, lineHeight = 1.6,
                fontColor = Ember.Color("ASH_300"), textAlign = "center",
                whiteSpace = "normal", opacity = 0,
            }

            local codaText = view.aftermath or ""
            ---@type Label|nil
            local codaLabel = nil
            if codaText ~= "" then
                codaLabel = UI.Label {
                    id = "resCoda",
                    text = codaText, width = 520,
                    fontSize = Ember.FONT.sub, lineHeight = 1.55,
                    fontColor = Ember.Color("ASH_100"), textAlign = "center",
                    whiteSpace = "normal", opacity = 0,
                    pointerEvents = "none",
                }
            end

            local backBtn = UI.Button {
                id = "resBack", text = STRINGS.BACK_HUB,
                width = 190, height = 48, variant = "secondary",
                fontSize = Ember.FONT.body,
                opacity = 0,
                onClick = UIApp.SafeClick("result_back", function()
                    ResultScreen.ClearPending()
                    if cmd.onResultBack then cmd.onResultBack() end
                end),
            }
            local nextBtn = UI.Button {
                id = "resNext",
                text = view.isArena and STRINGS.ARENA_AGAIN or STRINGS.NEXT_MAP,
                width = 200, height = 48, variant = "primary",
                fontSize = Ember.FONT.body, fontWeight = "bold",
                opacity = 0,
                visible = view.canNext == true,
                onClick = UIApp.SafeClick("result_next", function()
                    ResultScreen.ClearPending()
                    if cmd.onResultNext then cmd.onResultNext() end
                end),
            }

            local skipLabel = UI.Label {
                id = "resSkipHint", text = STRINGS.SKIP,
                fontSize = Ember.FONT.caption,
                fontColor = Ember.Alpha(Ember.Color("ASH_300"), 150),
            }

            ---@type Widget[]
            local columnKids = {
                titleLabel,
                ratingLabel,
                statLabel,
                rewardBox,
            }
            if codaLabel then columnKids[#columnKids + 1] = codaLabel end
            columnKids[#columnKids + 1] = hiddenLabel
            columnKids[#columnKids + 1] = UI.Panel {
                flexDirection = "row", gap = 14, marginTop = 8,
                children = { backBtn, nextBtn },
            }
            columnKids[#columnKids + 1] = skipLabel

            local root = UI.Panel {
                width = "100%", height = "100%",
                backgroundColor = Ember.Alpha(Ember.C.INK_900, 246),
                justifyContent = "center", alignItems = "center", gap = 12,
                padding = Ember.SIZE.SAFE, pointerEvents = "auto",
                onClick = function()
                    -- L3 可跳过：首个点击立即置终态（奖励入账已由 App 层完成）
                    SkipToEnd()
                end,
                children = columnKids,
            }

            -- ------------------------------------------------------------------
            -- 演出推进
            -- ------------------------------------------------------------------
            ---@param item table
            ---@return Panel
            local function MakeRewardRow(item)
                local color = Ember.RarityColor(item.rarity)
                ---@type Widget[]
                local kids = {
                    UI.Label {
                        text = item.name, fontSize = Ember.FONT.sub,
                        fontColor = color, flexGrow = 1, flexShrink = 1,
                    },
                    UI.Label {
                        text = item.amount or "", fontSize = Ember.FONT.num,
                        fontWeight = "bold", fontColor = Ember.Color("GOLD_500"),
                    },
                }
                if item.tag then
                    kids[#kids + 1] = UI.Label {
                        text = item.tag, fontSize = Ember.FONT.caption, fontWeight = "bold",
                        fontColor = Ember.Color("INK_900"),
                        backgroundColor = color,
                        paddingHorizontal = 5, borderRadius = 3,
                    }
                end
                if item.adButton then
                    kids[#kids + 1] = UI.Button {
                        text = STRINGS.REWARD_DOUBLE, width = 64, height = 28,
                        fontSize = Ember.FONT.caption, variant = "secondary",
                        onClick = UIApp.SafeClick("result_ad", function()
                            if cmd.onResultAdReward then cmd.onResultAdReward() end
                        end),
                    }
                end
                local row = UI.Panel {
                    width = 420, flexDirection = "row", alignItems = "center", gap = 10,
                    paddingHorizontal = 12, paddingVertical = 6, borderRadius = 8,
                    backgroundColor = Ember.Alpha(Ember.C.INK_800, 230),
                    children = kids,
                }
                row:Animate({
                    keyframes = {
                        [0] = { opacity = 0, translateX = -18 },
                        [1] = { opacity = 1, translateX = 0 },
                    },
                    duration = Ember.MOTION.PANEL,
                    easing = Ember.MOTION.EASE_OUT,
                    fillMode = "both",
                })
                return row
            end

            --- 统计数字滚动
            ---@return string
            local function StatsText()
                local t = math.min(1, statShown)
                local function mix(v) return math.floor(v * t + 0.5) end
                local parts = {
                    string.format("%s  %02d:%02d",
                        STRINGS.TIME,
                        math.floor(mix(view.time) / 60), math.floor(mix(view.time) % 60)),
                    string.format("%s  %d", STRINGS.KILLS, mix(view.kills or 0)),
                }
                if (view.rescueTotal or 0) > 0 then
                    parts[#parts + 1] = string.format("%s  %d/%d",
                        STRINGS.RESCUED, mix(view.rescued or 0), view.rescueTotal)
                end
                parts[#parts + 1] = string.format("%s  Lv.%d", STRINGS.LEVEL, view.level or 1)
                if view.arenaSummary and view.arenaSummary ~= "" then
                    parts[#parts + 1] = view.arenaSummary
                end
                return table.concat(parts, "    ")
            end

            --- 隐藏目标揭示文本（截图式组装，两处共用）
            ---@return string
            local function HiddenText()
                local lines = {}
                if #(view.hidden or {}) > 0 then
                    lines[#lines + 1] = "── " .. STRINGS.HIDDEN .. " ──"
                    for _, h in ipairs(view.hidden) do
                        lines[#lines + 1] = string.format("[%s]  %s", h.done and "已了" or "仍欠", h.name)
                        if not h.done and h.hint and h.hint ~= "" then
                            lines[#lines + 1] = "    「" .. h.hint .. "」"
                        end
                    end
                    lines[#lines + 1] = ""
                end
                lines[#lines + 1] = view.perfect and STRINGS.PERFECT_OK
                    or STRINGS.PERFECT_LOCKED
                return table.concat(lines, "\n")
            end

            local rewardsShown = 0
            local hiddenShown = false

            --- 进入下一演出步
            ---@param target integer
            local function AdvanceTo(target)
                if step >= target then return end
                step = target
                stepTimer = 0

                if step == STEP_RATING then
                    ratingLabel:Animate({
                        keyframes = {
                            [0] = { opacity = 0, scale = 1.6 },
                            [1] = { opacity = 1, scale = 1.0 },
                        },
                        duration = Ember.MOTION.SCREEN,
                        easing = Ember.MOTION.POP,
                        fillMode = "both",
                    })
                elseif step == STEP_STATS then
                    statShown = 0
                    statLabel:Animate({
                        keyframes = { [0] = { opacity = 0 }, [1] = { opacity = 1 } },
                        duration = Ember.MOTION.PANEL,
                        easing = Ember.MOTION.EASE_OUT,
                        fillMode = "both",
                    })
                elseif step == STEP_REWARDS then
                    rewardsShown = 0
                elseif step == STEP_HIDDEN then
                    hiddenShown = true
                    hiddenLabel:SetText(HiddenText())
                    hiddenLabel:Animate({
                        keyframes = { [0] = { opacity = 0 }, [1] = { opacity = 1 } },
                        duration = Ember.MOTION.SCREEN,
                        easing = Ember.MOTION.EASE_OUT,
                        fillMode = "both",
                    })
                    if codaLabel then
                        codaLabel:Animate({
                            keyframes = { [0] = { opacity = 0 }, [1] = { opacity = 1 } },
                            duration = Ember.MOTION.SCREEN,
                            easing = Ember.MOTION.EASE_OUT,
                            fillMode = "both",
                        })
                    end
                elseif step == STEP_DONE then
                    backBtn:SetOpacity(1)
                    if view.canNext then nextBtn:SetOpacity(1) end
                    skipLabel:SetVisible(false)
                    finished = true
                end
            end

            --- 首个点击：直接置终态（H7）
            function SkipToEnd()
                if finished then return end
                titleLabel:StopAnimation()
                ratingLabel:StopAnimation()
                statLabel:StopAnimation()
                hiddenLabel:StopAnimation()
                if codaLabel then
                    codaLabel:StopAnimation()
                    codaLabel:SetOpacity(1)
                end
                titleLabel:SetOpacity(1)
                titleLabel:SetStyle({})
                ratingLabel:SetOpacity(1)
                statShown = 1
                statLabel:SetText(StatsText())
                statLabel:SetOpacity(1)
                rewardBox:ClearChildren()
                for _, item in ipairs(view.rewards or {}) do
                    rewardBox:AddChild(MakeRewardRow(item --[[@as table]]))
                end
                rewardsShown = #(view.rewards or {})
                hiddenShown = true
                hiddenLabel:SetText(HiddenText())
                hiddenLabel:SetOpacity(1)
                backBtn:SetOpacity(1)
                if view.canNext then nextBtn:SetOpacity(1) end
                skipLabel:SetVisible(false)
                step = STEP_DONE
                finished = true
            end

            -- 开场标题弹入
            titleLabel:Animate({
                keyframes = {
                    [0] = { opacity = 0, scale = 0.7 },
                    [1] = { opacity = 1, scale = 1.0 },
                },
                duration = Ember.MOTION.SCREEN,
                easing = Ember.MOTION.POP,
                fillMode = "both",
            })

            local ctrl = {
                Update = function(dt)
                    if finished then return end
                    stepTimer = stepTimer + dt

                    -- 统计滚动
                    if step == STEP_STATS then
                        statShown = math.min(1, statShown + dt / 0.7)
                        statLabel:SetText(StatsText())
                    end

                    -- 奖励逐条弹出（每条 250ms 间隔）
                    if step >= STEP_REWARDS and rewardsShown < #(view.rewards or {}) then
                        if stepTimer >= 0.25 then
                            stepTimer = 0
                            rewardsShown = rewardsShown + 1
                            rewardBox:AddChild(MakeRewardRow(
                                view.rewards[rewardsShown] --[[@as table]]))
                        end
                        return
                    end

                    local delay = STEP_DELAY[step] or 0.4
                    if stepTimer >= delay then
                        AdvanceTo(step + 1)
                    end
                end,

                Skip = SkipToEnd,

                OnHide = function()
                    titleLabel:StopAnimation()
                    ratingLabel:StopAnimation()
                    statLabel:StopAnimation()
                    hiddenLabel:StopAnimation()
                    if codaLabel then codaLabel:StopAnimation() end
                end,
            }

            return root, ctrl
        end,
    })
end

return ResultScreen