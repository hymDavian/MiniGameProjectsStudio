-- ============================================================================
-- S17 Daily（每日任务与成就，UI_DESIGN S17）
--
-- 页签：每日 / 成就。
-- 每日：3 条任务卡（进度条 + 领取按钮，领取后变勾）+ 次日刷新倒计时。
--   刷新时间来源走 DailyTasks 的可替换时间源接口（方向为服务器时间）。
-- 成就：只读展示 + 跳转说明（TapTap 接入前不给自建奖励 UI，见 setup-achievements）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")
local MetaPage = require("Game.UI.Screens.MetaPage")
local Art = require("Game.Data.Art")

local STRINGS = {
    TITLE = "每日 · 成就",
    TAB_DAILY = "每日任务",
    TAB_ACHIEVE = "成就",
    CLAIM = "领取",
    CLAIMED = "已领取",
    NOT_DONE = "未完成",
    ACHIEVE_NOTE = "成就与 TapTap 账号绑定，解锁后在平台成就页查看。",
    ACHIEVE_TODO = "成就服务尚未开通，当前仅展示本地目录。",
    ACHIEVE_OPEN = "打开平台成就",
    ACHIEVE_COUNT = "共 %d 项成就",
    ACHIEVE_OPEN_FAIL = "无法打开成就页（未开通或网络异常）",
    HIDDEN_TITLE = "未揭晓",
    HIDDEN_DESC = "条件满足后，名字才会写得见。",
    PROGRESS_TAG = "累计 %d",
    CLAIM_OK = "已领取：星尘 +%d",
}

local DailyScreen = {}

function DailyScreen.Register()
    ScreenManager.Register({
        id = "daily",
        Build = function(ctx)
            local meta = ctx.meta or {}
            local view = meta.daily or { tasks = {}, refreshText = "", claimable = false }
            local cmd = ctx.cmd or {}

            local tab = "daily"
            local content = UI.ScrollView {
                width = "100%", flexGrow = 1, flexBasis = 0,
                scrollY = true, showScrollbar = true,
                flexDirection = "column", alignItems = "center", gap = 10,
            }
            ---@type Button
            local dailyTabBtn
            ---@type Button
            local achieveTabBtn

            ----------------------------------------------------------------------
            -- 每日任务页
            ----------------------------------------------------------------------
            local function BuildDaily()
                dailyTabBtn:SetVariant("primary")
                achieveTabBtn:SetVariant("secondary")
                content:ClearChildren()
                content:ScrollToTop()

                content:AddChild(UI.Panel {
                    width = "100%", flexDirection = "row", justifyContent = "center",
                    children = {
                        UI.Label {
                            text = view.refreshText or "", fontSize = Ember.FONT.caption,
                            fontColor = Ember.Color("ASH_300"),
                        },
                    },
                })

                for _, task in ipairs(view.tasks or {}) do
                    local ratio = task.target > 0 and math.min(1, task.progress / task.target) or 0
                    local canClaim = task.canClaim == true
                    local ctaText = task.claimed and STRINGS.CLAIMED
                        or (canClaim and STRINGS.CLAIM or STRINGS.NOT_DONE)

                    content:AddChild(UI.Panel {
                        id = "dailyTask_" .. task.id,
                        width = "100%", maxWidth = 760, padding = 14,
                        borderRadius = Ember.SIZE.RADIUS_CARD,
                        backgroundColor = Ember.Alpha(Ember.C.INK_800, 240),
                        borderWidth = 1,
                        borderColor = task.claimed
                            and Ember.Alpha(Ember.Color("MOSS_500"), 150)
                            or Ember.Alpha(Ember.Color("ASH_600"), 175),
                        flexDirection = "row", alignItems = "center", gap = 14,
                        children = {
                            UI.Panel {
                                flexDirection = "column", gap = 6,
                                flexGrow = 1, flexShrink = 1,
                                children = {
                                    UI.Panel {
                                        flexDirection = "row", justifyContent = "space-between",
                                        alignItems = "center", gap = 8,
                                        children = {
                                            UI.Label {
                                                text = task.name, fontSize = Ember.FONT.body,
                                                fontWeight = "bold",
                                                fontColor = task.claimed
                                                    and Ember.Color("ASH_300")
                                                    or Ember.Color("ASH_100"),
                                            },
                                            UI.Label {
                                                text = string.format("%d / %d",
                                                    task.progress, task.target),
                                                fontSize = Ember.FONT.caption,
                                                fontWeight = "bold",
                                                fontColor = Ember.Color("EMBER_200"),
                                            },
                                        },
                                    },
                                    UI.ProgressBar {
                                        width = "100%", height = 6, value = ratio, borderRadius = 3,
                                        trackBgColor = Ember.Alpha(Ember.Color("ASH_600"), 170),
                                        fillColor = task.claimed and Ember.Color("MOSS_500")
                                            or Ember.Color("EMBER_500"),
                                    },
                                    UI.Panel {
                                        flexDirection = "row", gap = 10, alignItems = "center",
                                        children = {
                                            UI.Label {
                                                text = string.format("星尘 +%d", task.stardust),
                                                fontSize = Ember.FONT.caption,
                                                fontColor = Ember.Color("STAR_400"),
                                            },
                                            UI.Label {
                                                text = task.fragmentText or "",
                                                fontSize = Ember.FONT.caption,
                                                fontColor = Ember.Color("GOLD_500"),
                                            },
                                        },
                                    },
                                },
                            },
                            UI.Button {
                                id = "dailyClaim_" .. task.id,
                                text = ctaText, width = 104, height = 42,
                                variant = canClaim and "primary" or "secondary",
                                fontSize = Ember.FONT.sub,
                                disabled = not canClaim,
                                onClick = UIApp.SafeClick("daily_claim_" .. task.id, function()
                                    if not canClaim then return end
                                    if cmd.onClaimDaily then
                                        local ok, reason, reward = cmd.onClaimDaily(task.id)
                                        if ok then
                                            UIApp.Toast(string.format(STRINGS.CLAIM_OK,
                                                reward and reward.stardust or 0), "success")
                                            DailyScreen.Refresh(ctx)
                                        elseif reason == "claimed" then
                                            UIApp.Toast(STRINGS.CLAIMED, "info")
                                        else
                                            UIApp.Toast(STRINGS.NOT_DONE, "warn")
                                        end
                                    end
                                end),
                            },
                        },
                    })
                end
            end

            ----------------------------------------------------------------------
            -- 成就页（本地目录 + 打开平台成就）
            ----------------------------------------------------------------------
            local function BuildAchieve()
                dailyTabBtn:SetVariant("secondary")
                achieveTabBtn:SetVariant("primary")
                content:ClearChildren()
                content:ScrollToTop()

                local achievements = view.achievements or {}
                local available = view.achievementsAvailable == true

                local head = UI.Panel {
                    width = "100%", maxWidth = 760, padding = 14,
                    borderRadius = Ember.SIZE.RADIUS_PANEL,
                    backgroundColor = Ember.Alpha(Ember.C.INK_800, 240),
                    borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 175),
                    flexDirection = "row", alignItems = "center", gap = 10,
                    children = {
                        UI.Panel {
                            flexDirection = "column", gap = 4,
                            flexGrow = 1, flexShrink = 1,
                            children = {
                                UI.Label {
                                    text = "成就", fontSize = Ember.FONT.h2,
                                    fontWeight = "bold", fontColor = Ember.Color("GOLD_500"),
                                },
                                UI.Label {
                                    text = STRINGS.ACHIEVE_NOTE, fontSize = Ember.FONT.caption,
                                    fontColor = Ember.Alpha(Ember.Color("ASH_300"), 220),
                                    whiteSpace = "normal", maxLines = 2,
                                },
                                UI.Label {
                                    text = available and string.format(STRINGS.ACHIEVE_COUNT, #achievements)
                                        or STRINGS.ACHIEVE_TODO,
                                    fontSize = Ember.FONT.caption,
                                    fontColor = available and Ember.Color("EMBER_200")
                                        or Ember.Alpha(Ember.Color("ASH_300"), 170),
                                    whiteSpace = "normal", maxLines = 2,
                                },
                            },
                        },
                        UI.Button {
                            id = "openAchievements",
                            text = STRINGS.ACHIEVE_OPEN, width = 150, height = 40,
                            variant = available and "primary" or "secondary",
                            fontSize = Ember.FONT.sub, fontWeight = "bold",
                            onClick = UIApp.SafeClick("open_achievements", function()
                                if cmd.onOpenAchievements then
                                    if not cmd.onOpenAchievements() then
                                        UIApp.Toast(STRINGS.ACHIEVE_OPEN_FAIL, "warn")
                                    end
                                end
                            end),
                        },
                    },
                }
                content:AddChild(head)

                local list = UI.Panel {
                    width = "100%", flexDirection = "column",
                    alignItems = "center", gap = 6,
                }
                for _, a in ipairs(achievements) do
                    local hidden = a.hidden == true
                    local title = hidden and STRINGS.HIDDEN_TITLE or a.title
                    local desc = hidden and STRINGS.HIDDEN_DESC or a.desc
                    local tag = ((a.totalSteps or 1) > 1)
                        and string.format(STRINGS.PROGRESS_TAG, a.totalSteps) or ""

                    local achIcon = Art.AchievementIcon(a.id)
                    list:AddChild(UI.Panel {
                        id = "achievement_" .. a.id,
                        width = "100%", maxWidth = 760, padding = 10,
                        borderRadius = 10,
                        backgroundColor = Ember.Alpha(Ember.C.INK_800, 215),
                        borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 150),
                        flexDirection = "row", alignItems = "flex-start", gap = 12,
                        children = {
                            UI.Panel {
                                width = 52, height = 52, flexShrink = 0,
                                borderRadius = 8,
                                backgroundColor = Ember.Alpha(Ember.C.INK_700, 200),
                                backgroundImage = achIcon,
                                backgroundFit = "contain",
                                backgroundImageOpacity = achIcon and (hidden and 0.35 or 0.95) or 0,
                                justifyContent = "center", alignItems = "center",
                                children = achIcon and {} or {
                                    UI.Label {
                                        text = hidden and "?" or "★",
                                        fontSize = Ember.FONT.h2,
                                        fontColor = Ember.Alpha(Ember.Color("ASH_300"), 160),
                                    },
                                },
                            },
                            UI.Panel {
                                flexDirection = "column", gap = 3,
                                flexGrow = 1, flexShrink = 1,
                                children = {
                                    UI.Panel {
                                        flexDirection = "row", justifyContent = "space-between",
                                        alignItems = "center", gap = 8,
                                        children = {
                                            UI.Label {
                                                text = title, fontSize = Ember.FONT.body,
                                                fontWeight = "bold",
                                                fontColor = hidden and Ember.Color("ASH_300")
                                                    or Ember.Color("ASH_100"),
                                                flexGrow = 1, flexShrink = 1, maxLines = 1,
                                            },
                                            UI.Label {
                                                text = tag, fontSize = Ember.FONT.caption,
                                                fontColor = Ember.Color("EMBER_200"),
                                            },
                                        },
                                    },
                                    UI.Label {
                                        text = desc, fontSize = Ember.FONT.caption,
                                        fontColor = Ember.Alpha(Ember.Color("ASH_300"), 220),
                                        whiteSpace = "normal", maxLines = 2,
                                    },
                                },
                            },
                        },
                    })
                end

                content:AddChild(list)
            end

            dailyTabBtn = UI.Button {
                id = "dailyTabDaily", text = STRINGS.TAB_DAILY,
                width = 132, height = 38, variant = "primary",
                fontSize = Ember.FONT.sub,
                onClick = function()
                    if tab == "daily" then return end
                    tab = "daily"
                    BuildDaily()
                end,
            }
            achieveTabBtn = UI.Button {
                id = "dailyTabAchieve", text = STRINGS.TAB_ACHIEVE,
                width = 132, height = 38, variant = "secondary",
                fontSize = Ember.FONT.sub,
                onClick = function()
                    if tab == "achieve" then return end
                    tab = "achieve"
                    BuildAchieve()
                end,
            }

            local root = MetaPage.Build({
                title = STRINGS.TITLE,
                stardust = meta.stardust,
                fragments = meta.fragmentTotals,
                onBack = function()
                    if cmd.onBack then cmd.onBack() end
                end,
                body = {
                    UI.Panel {
                        flexDirection = "row", gap = 10, justifyContent = "center",
                        children = { dailyTabBtn, achieveTabBtn },
                    },
                    content,
                },
            })

            BuildDaily()

            return root, {
                OnShow = function() UIApp.ToastSetPosition("top") end,
                OnHide = function() UIApp.ToastSetPosition("bottom") end,
            }
        end,
    })
end

--- 数据变更后刷新当前屏
---@param ctx table UICtx
function DailyScreen.Refresh(ctx)
    local cmd = ctx.cmd or {}
    if cmd.onRefreshMetaView then cmd.onRefreshMetaView() end
    UIApp.RefreshCurrentScreen(UIApp.GetCtx() or ctx)
end

return DailyScreen