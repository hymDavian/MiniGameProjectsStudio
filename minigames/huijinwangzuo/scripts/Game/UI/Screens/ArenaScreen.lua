-- ============================================================================
-- S16 Arena（自由混战参数，UI_DESIGN S16）
--
-- 参数卡：起始等级（=局外英雄等级，GDD 13.1）、本周词条、遗物槽沿用出战配置。
-- 「出战」直接生成（seed 自动随机；seed 不暴露给玩家）。
-- 评级规则说明：S/A/B 条件表（GDD 13.4）+ 碎片掉率，写清楚避免误解效率。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")
local MetaPage = require("Game.UI.Screens.MetaPage")

local STRINGS = {
    TITLE = "自由混战",
    INTRO = "在随机生成的废土中清空所有敌人。",
    START_LEVEL = "起始等级",
    WEEKLY = "本周词条",
    RELICS = "携带遗物",
    CAMPS = "营地数量",
    CAMPS_VALUE = "约 %d 处",
    RATING = "评级规则",
    FRAGMENT_RATE = "碎片掉落：S 级 T3 3% / T4 0.5%，A 级 T3 1% / T4 0.1%",
    ENTER = "出 战",
    NO_RELIC = "未携带",
}

local ArenaScreen = {}

function ArenaScreen.Register()
    ScreenManager.Register({
        id = "arena",
        Build = function(ctx)
            local meta = ctx.meta or {}
            local view = meta.arena or { heroLevel = 1, relicSlots = {}, ratings = {} }
            local cmd = ctx.cmd or {}

            ---@type Widget[]
            local relicChips = {}
            for i = 1, 2 do
                local card = view.relicSlots[i]
                relicChips[#relicChips + 1] = UI.Panel {
                    width = 44, height = 44, borderRadius = 6,
                    backgroundColor = Ember.Alpha(Ember.C.INK_700, 235),
                    borderWidth = card and 2 or 1,
                    borderColor = card and Ember.RarityColor(card.rarity)
                        or Ember.Alpha(Ember.Color("ASH_600"), 190),
                    justifyContent = "center", alignItems = "center",
                    children = {
                        UI.Label {
                            text = card and string.sub(card.name, 1, 2) or "+",
                            fontSize = Ember.FONT.caption, fontWeight = "bold",
                            fontColor = card and Ember.Color("ASH_100")
                                or Ember.Alpha(Ember.Color("ASH_300"), 170),
                        },
                    },
                }
            end
            if #relicChips == 0 then
                relicChips[1] = UI.Label {
                    text = STRINGS.NO_RELIC, fontSize = Ember.FONT.caption,
                    fontColor = Ember.Color("ASH_300"),
                }
            end

            ---@param label string
            ---@param valueWidget Widget
            ---@return Panel
            local function Row(label, valueWidget)
                return UI.Panel {
                    width = "100%", flexDirection = "row", alignItems = "center",
                    gap = 12, paddingVertical = 5,
                    children = {
                        UI.Label {
                            text = label, fontSize = Ember.FONT.sub, width = 110,
                            fontColor = Ember.Color("ASH_300"),
                        },
                        UI.Panel {
                            flexGrow = 1, flexShrink = 1,
                            flexDirection = "column", alignItems = "flex-end",
                            children = { valueWidget },
                        },
                    },
                }
            end

            local ratingRows = {}
            for _, r in ipairs(view.ratings or {}) do
                ratingRows[#ratingRows + 1] = UI.Panel {
                    width = "100%", flexDirection = "row", alignItems = "center", gap = 10,
                    children = {
                        UI.Label {
                            text = r.grade, fontSize = Ember.FONT.h2, fontWeight = "bold",
                            fontColor = Ember.Color(r.grade == "S" and "GOLD_500"
                                or r.grade == "A" and "EMBER_500" or "STEEL_500"),
                            width = 24,
                        },
                        UI.Label {
                            text = r.cond, fontSize = Ember.FONT.caption,
                            fontColor = Ember.Color("ASH_300"), flexGrow = 1, flexShrink = 1,
                            whiteSpace = "normal",
                        },
                        UI.Label {
                            text = r.stardust, fontSize = Ember.FONT.caption,
                            fontColor = Ember.Color("STAR_400"),
                        },
                    },
                }
            end

            local root = MetaPage.Build({
                title = STRINGS.TITLE,
                stardust = meta.stardust,
                fragments = meta.fragmentTotals,
                onBack = function()
                    if cmd.onBack then cmd.onBack() end
                end,
                body = {
                    UI.Panel {
                        width = "100%", maxWidth = 760, padding = 16,
                        borderRadius = Ember.SIZE.RADIUS_PANEL,
                        backgroundColor = Ember.Alpha(Ember.C.INK_800, 245),
                        borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
                        flexDirection = "column", gap = 6,
                        children = {
                            UI.Label {
                                text = STRINGS.INTRO, fontSize = Ember.FONT.caption,
                                fontColor = Ember.Alpha(Ember.Color("ASH_300"), 210),
                            },
                            UI.Divider { color = Ember.Alpha(Ember.Color("ASH_600"), 150) },
                            Row(STRINGS.START_LEVEL, UI.Label {
                                text = "Lv." .. tostring(view.heroLevel),
                                fontSize = Ember.FONT.num, fontWeight = "bold",
                                fontColor = Ember.Color("EMBER_200"),
                            }),
                            Row(STRINGS.WEEKLY, UI.Panel {
                                flexDirection = "column", alignItems = "flex-end", gap = 1,
                                flexShrink = 1,
                                children = {
                                    UI.Label {
                                        text = view.weekly or "—", fontSize = Ember.FONT.sub,
                                        fontWeight = "bold",
                                        fontColor = Ember.Color("EMBER_200"),
                                    },
                                    UI.Label {
                                        text = view.weeklyDesc or "",
                                        fontSize = Ember.FONT.caption,
                                        fontColor = Ember.Alpha(Ember.Color("ASH_300"), 190),
                                        maxLines = 2, whiteSpace = "normal",
                                        textAlign = "right",
                                    },
                                },
                            }),
                            Row(STRINGS.RELICS, UI.Panel {
                                flexDirection = "row", gap = 6, children = relicChips,
                            }),
                            Row(STRINGS.CAMPS, UI.Label {
                                text = string.format(STRINGS.CAMPS_VALUE, view.campCount or 4),
                                fontSize = Ember.FONT.sub,
                                fontColor = Ember.Color("ASH_100"),
                            }),
                        },
                    },
                    MetaPage.SectionTitle(STRINGS.RATING),
                    UI.Panel {
                        width = "100%", maxWidth = 760, padding = 14,
                        borderRadius = Ember.SIZE.RADIUS_CARD,
                        backgroundColor = Ember.Alpha(Ember.C.INK_800, 220),
                        flexDirection = "column", gap = 6,
                        children = ratingRows,
                    },
                    UI.Label {
                        text = STRINGS.FRAGMENT_RATE, fontSize = Ember.FONT.caption,
                        fontColor = Ember.Alpha(Ember.Color("ASH_300"), 190),
                        textAlign = "center", whiteSpace = "normal",
                    },
                    UI.Button {
                        id = "arenaEnter",
                        text = STRINGS.ENTER,
                        width = 300, height = Ember.SIZE.CTA_H_META + 8,
                        variant = "primary",
                        fontSize = Ember.FONT.body, fontWeight = "bold",
                        onClick = UIApp.SafeClick("arena_enter", function()
                            if cmd.onStartArena then cmd.onStartArena() end
                        end),
                    },
                },
            })

            return root, {
                OnShow = function() UIApp.ToastSetPosition("top") end,
                OnHide = function() UIApp.ToastSetPosition("bottom") end,
            }
        end,
    })
end

return ArenaScreen