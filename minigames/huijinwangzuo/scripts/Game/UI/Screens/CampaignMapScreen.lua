-- ============================================================================
-- S15 CampaignMap（剧情出击入口）
--
-- 同一屏两层，不新开 UI 框架：
--   书架：左侧竖排剧本包书脊；点中后右侧是封面（剧情 / 主角 / 规则）和「进入故事」。
--   已写下本季句点时，推进散文前多一段再入，按钮改为「再走进去」；章节书逻辑不变。
--   章节书：进入后摊开。底层用该包印象图。左页竖排章节（解锁与四态沿用视图数据），
--           右页是选中章的图、简介和「出击」。出击仍走 onStartCampaign。
-- 今天的剧本包列表只有已有的这一部。章节数据仍是 MetaView.BuildCampaign。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")
local MetaPage = require("Game.UI.Screens.MetaPage")

local STRINGS = {
    SHELF_TITLE = "剧本",
    BACK = "‹ 返回",
    BACK_SHELF = "‹ 书架",
    LEVEL_CAP = "本卷修为止于 Lv.%d",
    RELIC_TIER = "可携遗物不过 T%d",
    DURATION = "约莫 %d 分钟",
    HIDDEN = "未明的债 %d",
    HIDDEN_DONE = "未明的债 %d/%d",
    LAUNCH = "出击",
    ENTER = "进入故事",
    REENTER = "再走进去",
    REPLAY = "再走一遍",
    REPLAY_TIP = "再走进这一章时，修为会被压回这里容得下的程度。",
    LOCKED = "通关前一章解锁",
    PICK_SPINE = "书脊立在左侧。看中哪一本，封面就摊在右边。",
    PICK_CHAPTER = "选择一章。",
    HERO_LEVEL = "当前英雄 Lv.%d",
    CHAPTERS = "章节",
    COVER_PLOT = "剧情",
    COVER_HERO = "主角",
    COVER_PROGRESS = "这一部怎么推进",
    COVER_REENTRY = "合上之后",
    COVER_RULES = "规则",
    STATUS = {
        cleared = "已通关",
        current = "进行中",
        unlocked = "已解锁",
        locked = "未解锁",
    },
}

local NODE_SIZE = 48
local SHELF_OPACITY = 0.5
local BOOK_OPACITY = 1

local Art = require("Game.Data.Art")
local MAP_ART = Art.Maps
local CampaignBrief = require("Game.Data.CampaignBrief")

local CampaignMapScreen = {}

---@param text string
---@return string
local function VerticalGlyphs(text)
    local parts = {}
    for _, cp in utf8.codes(text) do
        parts[#parts + 1] = utf8.char(cp)
    end
    return table.concat(parts, "\n")
end

---@param grow number
---@param children Widget[]|nil
---@return Panel
local function Page(grow, children)
    return UI.Panel {
        flexGrow = grow, flexShrink = 1, flexBasis = 0,
        flexDirection = "column",
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 196),
        borderRadius = Ember.SIZE.RADIUS_PANEL,
        borderWidth = 1,
        borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
        overflow = "hidden",
        children = children,
    }
end

function CampaignMapScreen.Register()
    ScreenManager.Register({
        id = "campaign_map",
        Build = function(ctx)
            local meta = ctx.meta or {}
            local view = meta.campaignMap or { nodes = {}, selectedId = nil, heroLevel = 1 }
            local cmd = ctx.cmd or {}

            local layer = "shelf"
            ---@type string|nil
            local selectedPackId = nil
            local selected = view.selectedId
            local breatheNodes = {}
            ---@type table<string, Panel>
            local nodeWidgets = {}
            ---@type table<string, Panel>
            local rowBgs = {}

            local stage = UI.Panel {
                width = "100%", flexGrow = 1, flexShrink = 1, flexBasis = 0,
                flexDirection = "row", alignItems = "stretch", gap = 12,
            }
            local bind = {}
            ---@type Panel|nil
            local rootRef
            local Rebuild
            local RebuildDetail
            local detailHolder
            local actionHolder

            ---@param id string|nil
            ---@return table|nil
            local function PackById(id)
                if not id then return nil end
                for _, pack in ipairs(CampaignBrief.PACKS) do
                    if pack.id == id then return pack end
                end
                return nil
            end

            ---@param id string
            ---@return table|nil
            local function Node(id)
                for _, n in ipairs(view.nodes) do
                    if n.id == id then return n end
                end
                return nil
            end

            ---@param node table
            ---@return RGBAColor
            local function StatusBorder(node)
                if node.status == "cleared" then return Ember.Color("MOSS_500") end
                if node.status == "current" then return Ember.Color("EMBER_200") end
                if node.status == "unlocked" then return Ember.Color("ASH_300") end
                return Ember.Alpha(Ember.Color("ASH_600"), 200)
            end

            ---@param node table
            ---@return RGBAColor
            ---@return string
            local function StatusFill(node)
                if node.status == "cleared" then
                    return Ember.Alpha(Ember.Color("MOSS_500"), 160), "通"
                elseif node.status == "current" then
                    return Ember.Alpha(Ember.Color("EMBER_600"), 200), "战"
                elseif node.status == "unlocked" then
                    return Ember.Alpha(Ember.C.INK_700, 240), "-"
                end
                return Ember.Alpha(Ember.C.INK_900, 240), "锁"
            end

            local function ApplyChrome()
                local pack = PackById(selectedPackId) or CampaignBrief.PACKS[1]
                local onBook = layer == "book"
                local impression = (pack and pack.impression) or Art.Title
                if bind.title then
                    bind.title:SetText(onBook and (pack and pack.title or STRINGS.SHELF_TITLE)
                        or STRINGS.SHELF_TITLE)
                end
                if bind.back then
                    bind.back:SetText(onBook and STRINGS.BACK_SHELF or STRINGS.BACK)
                end
                if rootRef and impression then
                    rootRef:SetBackgroundImage(impression)
                    rootRef:SetStyle({
                        backgroundImageOpacity = onBook and BOOK_OPACITY or SHELF_OPACITY,
                    })
                end
            end

            ---@param node table
            ---@return Panel
            local function MakeNode(node)
                local fill, text = StatusFill(node)
                local badge = node.badge
                local isSelected = node.id == selected
                local p = UI.Panel {
                    id = "mapNode_" .. node.id,
                    width = NODE_SIZE, height = NODE_SIZE,
                    borderRadius = NODE_SIZE * 0.5,
                    backgroundColor = fill,
                    backgroundImage = badge,
                    backgroundFit = "cover",
                    backgroundImageOpacity = badge and (node.status == "locked" and 0.35 or 0.88) or 0,
                    borderWidth = isSelected and 3 or 2,
                    borderColor = isSelected and Ember.Color("ASH_100") or StatusBorder(node),
                    justifyContent = "center", alignItems = "center",
                    pointerEvents = "none",
                    children = {
                        UI.Label {
                            text = badge and "" or text,
                            fontSize = Ember.FONT.sub, fontWeight = "bold",
                            fontColor = Ember.Color("ASH_100"), textAlign = "center",
                        },
                    },
                }
                nodeWidgets[node.id] = p
                if node.status == "current" then breatheNodes[node.id] = p end
                return p
            end

            local function PaintRows()
                for _, node in ipairs(view.nodes) do
                    local row = rowBgs[node.id]
                    if row then
                        row:SetBackgroundColor(node.id == selected
                            and Ember.Alpha(Ember.Color("EMBER_600"), 70)
                            or { 0, 0, 0, 0 })
                    end
                    local circle = nodeWidgets[node.id]
                    if circle and node.status ~= "current" then
                        circle:SetBorderColor(node.id == selected
                            and Ember.Color("ASH_100") or StatusBorder(node))
                    end
                end
            end

            ---@param nodeId string
            local function SelectNode(nodeId)
                selected = nodeId
                if cmd.onSelectCampaignNode then
                    cmd.onSelectCampaignNode(nodeId)
                end
                PaintRows()
                if RebuildDetail then RebuildDetail() end
            end

            --- 右页：图案、简介、出击。进图函数与锁定规则保持原样。
            RebuildDetail = function()
                if not detailHolder then return end
                detailHolder:ClearChildren()
                if actionHolder then actionHolder:ClearChildren() end
                local node = selected and Node(selected) or nil
                if not node then
                    detailHolder:AddChild(UI.Label {
                        text = STRINGS.PICK_CHAPTER,
                        fontSize = Ember.FONT.body,
                        fontColor = Ember.Color("ASH_300"),
                        textAlign = "center",
                    })
                    return
                end

                local hiddenText
                if node.hiddenTotal > 0 then
                    hiddenText = node.status == "cleared"
                        and string.format(STRINGS.HIDDEN_DONE, node.hiddenDone, node.hiddenTotal)
                        or string.format(STRINGS.HIDDEN, node.hiddenTotal)
                end
                local infoParts = {
                    string.format(STRINGS.LEVEL_CAP, node.levelCap),
                    string.format(STRINGS.RELIC_TIER, math.min(node.maxRelicTier, 9)),
                    string.format(STRINGS.DURATION, node.estMinutes),
                }
                if hiddenText then infoParts[#infoParts + 1] = hiddenText end

                local locked = node.status == "locked"
                local canLaunch = not locked
                local pitch = ""
                if not locked then
                    if node.pitch and node.pitch ~= "" then
                        pitch = node.pitch
                    else
                        pitch = node.questBrief or ""
                    end
                end

                detailHolder:AddChild(UI.Panel {
                    width = "100%", height = 132,
                    backgroundImage = node.art or MAP_ART[node.id],
                    backgroundFit = "cover",
                    backgroundImageOpacity = locked and 0.35 or 1,
                    backgroundColor = Ember.Alpha(Ember.C.INK_800, 255),
                })
                detailHolder:AddChild(UI.Panel {
                    width = "100%", flexDirection = "column", gap = 8,
                    padding = 12,
                    children = {
                        UI.Panel {
                            width = "100%", flexDirection = "row",
                            alignItems = "center", gap = 8,
                            children = {
                                UI.Label {
                                    text = node.name, fontSize = Ember.FONT.h1,
                                    fontWeight = "bold", flexShrink = 1,
                                    fontColor = locked and Ember.Color("ASH_300")
                                        or Ember.Color("ASH_100"),
                                    maxLines = 1,
                                },
                                UI.Label {
                                    text = STRINGS.STATUS[node.status] or "",
                                    fontSize = Ember.FONT.caption,
                                    fontColor = node.status == "cleared" and Ember.Color("MOSS_500")
                                        or node.status == "current" and Ember.Color("EMBER_200")
                                        or Ember.Color("ASH_300"),
                                    backgroundColor = Ember.Alpha(Ember.C.INK_700, 220),
                                    paddingHorizontal = 8, paddingVertical = 2,
                                    borderRadius = 4,
                                },
                            },
                        },
                        UI.Label {
                            text = table.concat(infoParts, "   ·   "),
                            width = "100%",
                            fontSize = Ember.FONT.caption,
                            fontColor = Ember.Color("ASH_300"),
                            whiteSpace = "normal",
                        },
                        UI.Label {
                            text = pitch,
                            width = "100%",
                            fontSize = Ember.FONT.sub,
                            fontColor = Ember.Color("ASH_100"),
                            whiteSpace = "normal",
                            maxLines = 10,
                            lineHeight = 1.45,
                        },
                        UI.Label {
                            text = locked and STRINGS.LOCKED or "",
                            fontSize = Ember.FONT.caption,
                            fontColor = Ember.Color("BLOOD_600"),
                        },
                    },
                })

                local actions = actionHolder or detailHolder
                actions:AddChild(UI.Button {
                    id = "mapLaunch",
                    text = STRINGS.LAUNCH,
                    width = "100%", height = Ember.SIZE.CTA_H_META,
                    variant = canLaunch and "primary" or "secondary",
                    fontSize = Ember.FONT.body, fontWeight = "bold",
                    disabled = not canLaunch,
                    onClick = UIApp.SafeClick("map_launch", function()
                        if not canLaunch then
                            UIApp.Toast(STRINGS.LOCKED, "warn")
                            return
                        end
                        if cmd.onStartCampaign then cmd.onStartCampaign(node.id) end
                    end),
                })
                if node.status == "cleared" then
                    actions:AddChild(UI.Button {
                        id = "mapReplay",
                        text = STRINGS.REPLAY,
                        width = "100%", height = Ember.SIZE.CTA_H_META,
                        variant = "secondary",
                        fontSize = Ember.FONT.body,
                        onClick = UIApp.SafeClick("map_replay", function()
                            UIApp.Toast(STRINGS.REPLAY_TIP, "info")
                            if cmd.onStartCampaign then cmd.onStartCampaign(node.id) end
                        end),
                    })
                end
            end

            ---@param title string
            ---@param text string
            ---@param maxLines integer|nil
            ---@return Panel
            local function CoverSection(title, text, maxLines)
                return UI.Panel {
                    width = "100%", flexDirection = "column", gap = 4,
                    children = {
                        MetaPage.SectionTitle(title),
                        UI.Label {
                            text = text, width = "100%",
                            fontSize = Ember.FONT.sub,
                            fontColor = Ember.Color("ASH_100"),
                            whiteSpace = "normal",
                            lineHeight = 1.45,
                            maxLines = maxLines or 6,
                        },
                    },
                }
            end

            local function BuildShelf()
                breatheNodes = {}
                local rail = UI.Panel {
                    width = 108, flexDirection = "column", alignItems = "center",
                    gap = 10, padding = 10,
                    backgroundColor = Ember.Alpha(Ember.C.INK_700, 235),
                    borderRadius = Ember.SIZE.RADIUS_PANEL,
                    borderWidth = 1,
                    borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
                }
                for _, pack in ipairs(CampaignBrief.PACKS) do
                    local packId = pack.id
                    local on = packId == selectedPackId
                    rail:AddChild(UI.Panel {
                        id = "bookSpine_" .. packId,
                        width = 64, height = 196,
                        flexDirection = "row",
                        backgroundColor = on
                            and Ember.Alpha(Ember.Color("EMBER_600"), 110)
                            or Ember.Alpha(Ember.C.INK_800, 250),
                        borderWidth = on and 2 or 1,
                        borderColor = on and Ember.Color("EMBER_500") or Ember.Color("ASH_600"),
                        borderRadius = 4,
                        overflow = "hidden",
                        pointerEvents = "auto",
                        onClick = function()
                            selectedPackId = packId
                            Rebuild()
                        end,
                        children = {
                            UI.Panel {
                                width = 6, height = "100%",
                                backgroundColor = Ember.Color("EMBER_600"),
                            },
                            UI.Panel {
                                flexGrow = 1, justifyContent = "center", alignItems = "center",
                                children = {
                                    UI.Label {
                                        text = VerticalGlyphs(pack.spine),
                                        fontSize = Ember.FONT.sub, fontWeight = "bold",
                                        fontColor = Ember.Color("ASH_100"),
                                        textAlign = "center", lineHeight = 1.15,
                                    },
                                },
                            },
                        },
                    })
                end
                -- 书脊下面留空，书架能再排下一本，而不是整屏一个标题
                rail:AddChild(UI.Panel { width = "100%", flexGrow = 1 })

                local pack = PackById(selectedPackId)
                local coverPage = Page(1)
                if not pack then
                    coverPage:AddChild(UI.Panel {
                        flexGrow = 1, justifyContent = "center", alignItems = "center",
                        padding = 20,
                        children = {
                            UI.Label {
                                text = STRINGS.PICK_SPINE,
                                width = "80%",
                                fontSize = Ember.FONT.body,
                                fontColor = Ember.Color("ASH_300"),
                                textAlign = "center", whiteSpace = "normal",
                            },
                        },
                    })
                else
                    local scroll = UI.ScrollView {
                        width = "100%", flexGrow = 1, flexShrink = 1, flexBasis = 0,
                        scrollY = true, showScrollbar = true,
                        flexDirection = "column", gap = 12,
                        padding = 16,
                    }
                    scroll:AddChild(UI.Label {
                        text = pack.title,
                        fontSize = Ember.FONT.h1, fontWeight = "bold",
                        fontColor = Ember.Color("ASH_100"),
                    })
                    scroll:AddChild(CoverSection(STRINGS.COVER_PLOT, pack.cover.plot))
                    scroll:AddChild(CoverSection(STRINGS.COVER_HERO, pack.cover.protagonist))
                    local reentry = CampaignBrief.CoverReentry(view.seasonEnding)
                    if reentry then
                        scroll:AddChild(CoverSection(STRINGS.COVER_REENTRY, reentry, 12))
                    end
                    if pack.cover.progress and pack.cover.progress ~= "" then
                        scroll:AddChild(CoverSection(STRINGS.COVER_PROGRESS, pack.cover.progress))
                    end
                    scroll:AddChild(CoverSection(STRINGS.COVER_RULES, pack.cover.rules))
                    coverPage:AddChild(scroll)
                    coverPage:AddChild(UI.Panel {
                        width = "100%", padding = 16,
                        children = {
                            UI.Button {
                                id = "mapEnterStory",
                                text = reentry and STRINGS.REENTER or STRINGS.ENTER,
                                width = 220, height = Ember.SIZE.CTA_H_META,
                                variant = "primary",
                                fontSize = Ember.FONT.body, fontWeight = "bold",
                                onClick = UIApp.SafeClick("map_enter_story", function()
                                    selectedPackId = pack.id
                                    layer = "book"
                                    Rebuild()
                                end),
                            },
                        },
                    })
                end

                stage:AddChild(rail)
                stage:AddChild(coverPage)
            end

            local function BuildBook()
                breatheNodes = {}
                nodeWidgets = {}
                rowBgs = {}

                local list = UI.ScrollView {
                    width = "100%", flexGrow = 1, flexShrink = 1, flexBasis = 0,
                    scrollY = true, showScrollbar = true,
                    flexDirection = "column", gap = 0,
                    padding = 10,
                }
                list:AddChild(UI.Label {
                    text = STRINGS.CHAPTERS,
                    fontSize = Ember.FONT.sub, fontWeight = "bold",
                    fontColor = Ember.Color("ASH_100"),
                    marginBottom = 2,
                })
                list:AddChild(UI.Label {
                    text = string.format(STRINGS.HERO_LEVEL, view.heroLevel or 1),
                    fontSize = Ember.FONT.caption,
                    fontColor = Ember.Color("ASH_300"),
                    marginBottom = 8,
                })
                local prevCleared = false
                for i, node in ipairs(view.nodes) do
                    if i > 1 then
                        list:AddChild(UI.Panel {
                            width = "100%", height = 12,
                            flexDirection = "row", alignItems = "center",
                            children = {
                                UI.Panel {
                                    width = 8 + NODE_SIZE * 0.5 - 1,
                                    height = 1,
                                },
                                UI.Panel {
                                    width = 2, height = 12, borderRadius = 1,
                                    backgroundColor = prevCleared and Ember.Color("MOSS_500")
                                        or Ember.Alpha(Ember.Color("ASH_600"), 190),
                                },
                            },
                        })
                    end
                    local row = UI.Panel {
                        id = "mapRow_" .. node.id,
                        width = "100%",
                        flexDirection = "row", alignItems = "center", gap = 10,
                        paddingVertical = 4, paddingHorizontal = 8,
                        borderRadius = Ember.SIZE.RADIUS_CARD,
                        pointerEvents = "auto",
                        onClick = function()
                            SelectNode(node.id)
                        end,
                    }
                    rowBgs[node.id] = row
                    row:AddChild(MakeNode(node))
                    row:AddChild(UI.Panel {
                        flexDirection = "column", flexGrow = 1, flexShrink = 1, gap = 2,
                        children = {
                            UI.Label {
                                text = node.name,
                                fontSize = Ember.FONT.body, fontWeight = "bold",
                                fontColor = node.status == "locked"
                                    and Ember.Alpha(Ember.Color("ASH_300"), 170)
                                    or Ember.Color("ASH_100"),
                                maxLines = 1,
                            },
                            UI.Label {
                                text = STRINGS.STATUS[node.status] or "",
                                fontSize = Ember.FONT.caption,
                                fontColor = node.status == "cleared" and Ember.Color("MOSS_500")
                                    or node.status == "current" and Ember.Color("EMBER_200")
                                    or Ember.Color("ASH_300"),
                            },
                        },
                    })
                    list:AddChild(row)
                    prevCleared = node.status == "cleared"
                end

                local leftPage = Page(3, {
                    list,
                })

                detailHolder = UI.ScrollView {
                    width = "100%", flexGrow = 1, flexShrink = 1, flexBasis = 0,
                    scrollY = true, showScrollbar = true,
                    flexDirection = "column",
                }
                actionHolder = UI.Panel {
                    width = "100%", flexDirection = "column", gap = 8,
                    padding = 12,
                }
                local rightPage = Page(2, { detailHolder, actionHolder })
                stage:AddChild(leftPage)
                stage:AddChild(rightPage)
                PaintRows()
                RebuildDetail()
            end

            Rebuild = function()
                detailHolder = nil
                actionHolder = nil
                stage:ClearChildren()
                if layer == "book" then
                    BuildBook()
                else
                    BuildShelf()
                end
                ApplyChrome()
            end

            local firstPack = CampaignBrief.PACKS[1]
            local root = MetaPage.Build({
                title = STRINGS.SHELF_TITLE,
                stardust = meta.stardust,
                fragments = meta.fragmentTotals,
                backgroundColor = Ember.Color("INK_800"),
                backgroundImage = (firstPack and firstPack.impression) or Art.Title,
                backgroundImageOpacity = SHELF_OPACITY,
                headerBackdrop = true,
                bind = bind,
                onBack = function()
                    if layer == "book" then
                        layer = "shelf"
                        Rebuild()
                    elseif cmd.onBack then
                        cmd.onBack()
                    end
                end,
                body = { stage },
            })
            rootRef = root
            Rebuild()

            local t = 0.0
            return root, {
                OnShow = function() UIApp.ToastSetPosition("top") end,
                OnHide = function() UIApp.ToastSetPosition("bottom") end,
                Update = function(dt)
                    t = t + dt
                    local base = Ember.Color("EMBER_200")
                    local alpha = math.floor(140 + ((math.sin(t * 2.4) + 1) * 0.5) * 110)
                    for _, w in pairs(breatheNodes) do
                        w:SetBorderColor({ base[1], base[2], base[3], alpha })
                    end
                end,
            }
        end,
    })
end

return CampaignMapScreen
