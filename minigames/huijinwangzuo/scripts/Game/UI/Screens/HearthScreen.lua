-- ============================================================================
-- S10 Hearth（回廊主界面，UI_DESIGN S10）
--
-- 顶栏三常驻（星尘 / 余烬 / 设置）；中央英雄区；六宫格入口（3×2），
-- 主 CTA「剧情出击」最大并占视觉焦点；卡片上显示续接图名与门槛。
-- 数据全部来自 ctx.meta（MetaView，纯数据），本屏不读业务模块。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")
local CurrencyBar = require("Game.UI.Widgets.CurrencyBar")
local Art = require("Game.Data.Art")

local HERO_ROLE = {
    tank = "坦克", dps = "输出", mage = "法师", support = "辅助",
}

local STRINGS = {
    TITLE = "余 烬 回 廊",
    CAMPAIGN = "剧情出击",
    ARENA = "自由混战",
    HEROES = "英雄",
    RELICS = "遗物装配",
    CODEX = "遗物图鉴",
    DAILY = "每日 · 成就",
    TALENTS = "天赋",
    SETTINGS = "设置",
    LOCKED_TIER = "本图遗物上限 T%d",
    NEED_RELIC = "门槛未满足",
    ARENA_WEEKLY = "本周词条：%s",
    DAILY_BADGE = "●",
}

---@class HearthScreen
local HearthScreen = {}

--- 入口卡片
---@param spec table { id, title, subtitle, wide, primary, locked, lockedText, badge, icon, onPress }
---@return Panel
local function EntryCard(spec)
    local titleColor = spec.locked and Ember.Color("ASH_300") or Ember.Color("ASH_100")
    local textKids = {
        UI.Label {
            text = spec.title, fontSize = spec.primary and Ember.FONT.h1 or Ember.FONT.body,
            fontWeight = "bold", fontColor = titleColor,
        },
    }
    if spec.subtitle and spec.subtitle ~= "" then
        textKids[#textKids + 1] = UI.Label {
            text = spec.subtitle, fontSize = Ember.FONT.caption,
            fontColor = Ember.Alpha(Ember.Color("ASH_300"), 230),
            maxLines = 1, whiteSpace = "nowrap",
        }
    end
    if spec.locked and spec.lockedText then
        textKids[#textKids + 1] = UI.Label {
            text = spec.lockedText, fontSize = Ember.FONT.caption,
            fontColor = Ember.Color("BLOOD_600"),
        }
    end

    local iconSize = spec.primary and 44 or 36
    local kids
    if spec.icon then
        kids = {
            UI.Panel {
                flexDirection = "row", gap = 10, alignItems = "center", width = "100%",
                children = {
                    UI.Panel {
                        width = iconSize, height = iconSize, flexShrink = 0,
                        backgroundImage = spec.icon, backgroundFit = "contain",
                        backgroundImageOpacity = 0.95,
                    },
                    UI.Panel {
                        flexDirection = "column", gap = 3, flexGrow = 1, flexShrink = 1,
                        children = textKids,
                    },
                },
            },
        }
    else
        kids = textKids
    end

    if spec.badge then
        kids[#kids + 1] = UI.Label {
            text = STRINGS.DAILY_BADGE, fontSize = Ember.FONT.caption,
            fontColor = Ember.Color("EMBER_500"),
            position = "absolute", right = 8, top = 6,
        }
    end

    local bg = spec.primary
        and Ember.Alpha(Ember.Color("EMBER_600"), 210)
        or Ember.Alpha(Ember.C.INK_800, 240)

    return UI.Panel {
        id = spec.id,
        width = spec.primary and 232 or 150,
        height = spec.primary and 116 or 84,
        padding = 12, borderRadius = Ember.SIZE.RADIUS_CARD,
        backgroundColor = bg,
        borderWidth = 1,
        borderColor = spec.primary and Ember.Alpha(Ember.Color("EMBER_500"), 200)
            or Ember.Alpha(Ember.Color("ASH_600"), 180),
        justifyContent = "center", gap = 3,
        pointerEvents = "auto",
        onClick = spec.onPress,
        children = kids,
    }
end

--- 注册
function HearthScreen.Register()
    ScreenManager.Register({
        id = "hearth",
        IsRoot = true,
        Build = function(ctx)
            local meta = ctx.meta or {}
            local cmd = ctx.cmd or {}

            local currency = CurrencyBar.Build({
                stardust = meta.stardust or 0,
                embers = meta.embers or 0,
                showSettings = true,
                onSettings = function()
                    if cmd.onOpenSettings then cmd.onOpenSettings() end
                end,
            })

            local hero = meta.hero or { name = "—", level = 1, role = "" }
            local loadout = meta.loadout or { slots = {} }
            local campaign = meta.campaign or {}

            local heroName = UI.Label {
                text = string.format("%s   Lv.%d", hero.name or "—", hero.level or 1),
                fontSize = Ember.FONT.title, fontWeight = "bold",
                fontColor = Ember.Color("ASH_100"),
            }
            local heroRole = UI.Label {
                text = hero.role or "", fontSize = Ember.FONT.sub,
                fontColor = Ember.Color("ASH_300"),
            }
            local relicSlots = UI.Panel { flexDirection = "row", gap = 6 }
            for i = 1, 2 do
                local relic = (loadout.slots or {})[i]
                relicSlots:AddChild(UI.Panel {
                    width = 34, height = 34, borderRadius = 6,
                    backgroundColor = Ember.Alpha(Ember.C.INK_700, 235),
                    backgroundImage = relic and relic.art or nil,
                    backgroundFit = "cover",
                    backgroundImageOpacity = relic and relic.art and 0.9 or 0,
                    borderWidth = relic and 2 or 1,
                    borderColor = relic and Ember.RarityColor(relic.rarity)
                        or Ember.Alpha(Ember.Color("ASH_600"), 190),
                    justifyContent = "center", alignItems = "center",
                    pointerEvents = "auto",
                    onClick = function()
                        if cmd.onOpenRelics then cmd.onOpenRelics() end
                    end,
                    children = {
                        UI.Label {
                            text = (relic and relic.art) and "" or (relic and string.sub(relic.name or "?", 1, 3) or "＋"),
                            fontSize = Ember.FONT.caption,
                            fontColor = relic and Ember.Color("ASH_100")
                                or Ember.Alpha(Ember.Color("ASH_300"), 170),
                        },
                    },
                })
            end

            local heroCard = UI.Panel {
                flexDirection = "row", alignItems = "center", gap = 16,
                padding = 16, borderRadius = Ember.SIZE.RADIUS_PANEL,
                backgroundColor = Ember.Alpha(Ember.C.INK_800, 245),
                borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
                pointerEvents = "auto",
                onClick = function()
                    if cmd.onOpenHeroes then cmd.onOpenHeroes() end
                end,
                children = {
                    UI.Panel {
                        width = 88, height = 88, borderRadius = 10,
                        backgroundColor = Ember.Alpha(Ember.Color("EMBER_600"), 70),
                        backgroundImage = hero.art or Art.Heroes[hero.id],
                        backgroundFit = "cover", backgroundImageOpacity = 0.9,
                        borderWidth = 2, borderColor = Ember.Color("EMBER_600"),
                        justifyContent = "flex-end", alignItems = "center",
                        paddingBottom = 3,
                        children = {
                            UI.Label {
                                text = HERO_ROLE[hero.role] or hero.role or "",
                                fontSize = Ember.FONT.caption, fontWeight = "bold",
                                fontColor = Ember.Color("ASH_100"),
                                backgroundColor = Ember.Alpha(Ember.C.INK_900, 220),
                                paddingHorizontal = 5, paddingVertical = 1,
                            },
                        },
                    },
                    UI.Panel {
                        flexDirection = "column", gap = 4,
                        children = { heroName, heroRole, relicSlots },
                    },
                },
            }

            local seasonCoda = meta.seasonCoda
            ---@type Panel|nil
            local codaPanel = nil
            if type(seasonCoda) == "string" and seasonCoda ~= "" then
                codaPanel = UI.Panel {
                    id = "hearthCoda",
                    width = 552,
                    paddingHorizontal = 16, paddingVertical = 10,
                    borderRadius = Ember.SIZE.RADIUS_CARD,
                    backgroundColor = Ember.Alpha(Ember.C.INK_800, 220),
                    borderWidth = 1,
                    borderColor = Ember.Alpha(Ember.Color("ASH_600"), 140),
                    children = {
                        UI.Label {
                            text = seasonCoda, width = 520,
                            fontSize = Ember.FONT.sub, lineHeight = 1.55,
                            fontColor = Ember.Color("ASH_100"),
                            textAlign = "left", whiteSpace = "normal",
                        },
                    },
                }
            end

            local campaignLocked = campaign.canEnter == false
            local campaignSub = campaign.missionName
                and string.format("%s · 上限 Lv%d · 遗物 T%d",
                    campaign.missionName, campaign.levelCap or 1, campaign.maxRelicTier or 1)
                or ""

            local entryRow = UI.Panel {
                flexDirection = "row", gap = 10, alignItems = "stretch",
                children = {
                    EntryCard {
                        id = "cardCampaign",
                        title = STRINGS.CAMPAIGN,
                        icon = Art.UIIcon("campaign"),
                        subtitle = campaignSub,
                        primary = true,
                        locked = campaignLocked,
                        lockedText = campaignLocked and STRINGS.NEED_RELIC or nil,
                        onPress = UIApp.SafeClick("hearth_campaign", function()
                            if cmd.onOpenCampaignMap then cmd.onOpenCampaignMap() end
                        end),
                    },
                    EntryCard {
                        id = "cardArena",
                        title = STRINGS.ARENA,
                        icon = Art.UIIcon("arena"),
                        subtitle = meta.arenaWeekly
                            and string.format(STRINGS.ARENA_WEEKLY, meta.arenaWeekly) or "",
                        onPress = UIApp.SafeClick("hearth_arena", function()
                            if cmd.onOpenArenaParams then cmd.onOpenArenaParams() end
                        end),
                    },
                    EntryCard {
                        id = "cardHeroes",
                        title = STRINGS.HEROES,
                        icon = Art.UIIcon("heroes"),
                        subtitle = "更换 / 养成",
                        onPress = UIApp.SafeClick("hearth_heroes", function()
                            if cmd.onOpenHeroes then cmd.onOpenHeroes() end
                        end),
                    },
                },
            }

            local entryRow2 = UI.Panel {
                flexDirection = "row", gap = 10,
                children = {
                    EntryCard {
                        id = "cardRelics",
                        title = STRINGS.RELICS,
                        icon = Art.UIIcon("relics"),
                        subtitle = "2 槽装配",
                        onPress = UIApp.SafeClick("hearth_relics", function()
                            if cmd.onOpenRelics then cmd.onOpenRelics() end
                        end),
                    },
                    EntryCard {
                        id = "cardCodex",
                        title = STRINGS.CODEX,
                        icon = Art.UIIcon("codex"),
                        subtitle = "收集 / 合成",
                        onPress = UIApp.SafeClick("hearth_codex", function()
                            if cmd.onOpenCodex then cmd.onOpenCodex() end
                        end),
                    },
                    EntryCard {
                        id = "cardTalents",
                        title = STRINGS.TALENTS,
                        icon = Art.UIIcon("talents"),
                        subtitle = "点数 / 洗点",
                        onPress = UIApp.SafeClick("hearth_talents", function()
                            if cmd.onOpenTalents then cmd.onOpenTalents() end
                        end),
                    },
                    EntryCard {
                        id = "cardDaily",
                        title = STRINGS.DAILY,
                        icon = Art.UIIcon("daily"),
                        subtitle = "任务 / 成就",
                        badge = meta.dailyClaimable == true,
                        onPress = UIApp.SafeClick("hearth_daily", function()
                            if cmd.onOpenDaily then cmd.onOpenDaily() end
                        end),
                    },
                },
            }

            local topBar = UI.Panel {
                width = "100%", flexDirection = "row",
                justifyContent = "space-between", alignItems = "center",
                children = {
                    UI.Label {
                        text = STRINGS.TITLE, fontSize = Ember.FONT.h2,
                        fontWeight = "bold", fontColor = Ember.Color("ASH_100"),
                        letterSpacing = 2,
                    },
                    currency.root,
                },
            }
            local entryGrid = UI.Panel {
                flexDirection = "column", gap = 10, alignItems = "center",
                children = { entryRow, entryRow2 },
            }
            ---@type Widget[]
            local hearthKids = { topBar, heroCard }
            if codaPanel then hearthKids[#hearthKids + 1] = codaPanel end
            hearthKids[#hearthKids + 1] = entryGrid

            local root = UI.Panel {
                width = "100%", height = "100%",
                backgroundColor = Ember.Color("INK_900"),
                flexDirection = "column", alignItems = "center",
                padding = Ember.SIZE.SAFE, gap = 14,
                children = hearthKids,
            }

            return root, {
                OnShow = function()
                    -- 回廊里 toast 走顶部（UI_DESIGN Overlay 位置规范）
                    local app = UIApp --[[@as table]]
                    app.ToastSetPosition("top")
                end,
                OnHide = function()
                    local app = UIApp --[[@as table]]
                    app.ToastSetPosition("bottom")
                end,
            }
        end,
    })
end

return HearthScreen