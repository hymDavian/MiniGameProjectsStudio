-- ============================================================================
-- S12 Relics（遗物装配，UI_DESIGN S12）
--
-- 顶部：出战英雄 + 2 个大槽位（64×64）。
-- 下半：已持有遗物列表（按 tier 分组，品质边框）；每件显示 tier 徽章 + 一句被动。
-- 点击遗物装配到空槽；长按槽位卸下（无消耗）。
-- 超过 maxRelicTier 的遗物不置灰（保探索感），标注小红角标 + 点击时 toast 说明。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")
local MetaPage = require("Game.UI.Screens.MetaPage")
local RelicSlot = require("Game.UI.Widgets.RelicSlot")

local STRINGS = {
    TITLE = "遗物装配",
    SLOTS = "装配槽",
    OWNED = "已拥有",
    EMPTY = "暂无遗物。首次通关任意地图可获得「易碎专注」。",
    TIER_LIMIT = "本图最高允许 T%d 遗物",
    EQUIP_OK = "已装备：%s",
    UNEQUIP_OK = "已卸下：%s",
    UNEQUIP_TIP = "长按槽位可卸下遗物",
    SLOT_LOCKED = "请先选择出战英雄",
}

local RelicsScreen = {}

function RelicsScreen.Register()
    ScreenManager.Register({
        id = "relics",
        Build = function(ctx)
            local meta = ctx.meta or {}
            local view = meta.relics or { hero = {}, slots = {}, owned = {}, maxRelicTier = 1 }
            local cmd = ctx.cmd or {}

            local slotCtrl = RelicSlot.Build(function(slot)
                -- 长按卸下
                local current = view.slots[slot]
                if not current then return end
                if cmd.onUnequipRelic then
                    cmd.onUnequipRelic(view.hero.id, slot)
                    UIApp.Toast(string.format(STRINGS.UNEQUIP_OK, current.name), "info")
                    RelicsScreen.Refresh(ctx)
                end
            end, function()
                UIApp.Toast(STRINGS.UNEQUIP_TIP, "info")
            end)

            local listHolder = UI.Panel {
                width = "100%", flexDirection = "column", gap = 8, alignItems = "center",
            }

            --- 遗物行
            ---@param card table
            ---@return Panel
            local function MakeRelicRow(card)
                local rarity = Ember.RarityColor(card.rarity)
                ---@type Widget[]
                local kids = {
                    UI.Panel {
                        width = 52, height = 52, borderRadius = 8,
                        backgroundColor = Ember.Alpha(Ember.C.INK_900, 215),
                        backgroundImage = card.art,
                        backgroundFit = "cover",
                        backgroundImageOpacity = card.art and 0.92 or 0,
                        borderWidth = 1, borderColor = rarity,
                    },
                    UI.Panel {
                        flexDirection = "column", gap = 2, flexGrow = 1, flexShrink = 1,
                        children = {
                            UI.Panel {
                                flexDirection = "row", alignItems = "center", gap = 6,
                                children = {
                                    UI.Label {
                                        text = card.name, fontSize = Ember.FONT.body,
                                        fontWeight = "bold", fontColor = rarity,
                                    },
                                    UI.Label {
                                        text = "T" .. tostring(card.tier),
                                        fontSize = Ember.FONT.caption, fontWeight = "bold",
                                        fontColor = Ember.Color("INK_900"),
                                        backgroundColor = rarity,
                                        paddingHorizontal = 5, borderRadius = 3,
                                    },
                                },
                            },
                            UI.Label {
                                text = card.description or "", fontSize = Ember.FONT.caption,
                                fontColor = Ember.Color("ASH_300"),
                                whiteSpace = "normal", maxLines = 2,
                            },
                        },
                    },
                }

                if card.exceedsTier then
                    kids[#kids + 1] = UI.Label {
                        text = "门槛外", fontSize = Ember.FONT.caption, fontWeight = "bold",
                        fontColor = Ember.Color("BLOOD_600"),
                        borderWidth = 1, borderColor = Ember.Color("BLOOD_600"),
                        paddingHorizontal = 5, borderRadius = 3,
                    }
                end

                return UI.Panel {
                    id = "relicRow_" .. card.id,
                    width = "100%", maxWidth = 720, flexDirection = "row",
                    alignItems = "center", gap = 10,
                    padding = 10, borderRadius = Ember.SIZE.RADIUS_CARD,
                    backgroundColor = Ember.Alpha(Ember.C.INK_800, 235),
                    borderWidth = 1, borderColor = Ember.Alpha(rarity, 130),
                    pointerEvents = "auto",
                    onClick = UIApp.SafeClick("relic_" .. card.id, function()
                        if card.exceedsTier then
                            UIApp.Toast(string.format(STRINGS.TIER_LIMIT, view.maxRelicTier), "warn")
                        end
                        local slot = 1
                        if view.slots[1] and not view.slots[2] then slot = 2 end
                        if cmd.onEquipRelic then
                            local ok, reason = cmd.onEquipRelic(view.hero.id, slot, card.id)
                            if ok then
                                UIApp.Toast(string.format(STRINGS.EQUIP_OK, card.name), "success")
                                RelicsScreen.Refresh(ctx)
                            elseif reason == "tier" then
                                UIApp.Toast(string.format(STRINGS.TIER_LIMIT, view.maxRelicTier), "warn")
                            else
                                UIApp.Toast("无法装备", "warn")
                            end
                        end
                    end),
                    children = kids,
                }
            end

            --- 列表重建（按 tier 分组）
            local function RebuildList()
                listHolder:ClearChildren()
                if #view.owned == 0 then
                    listHolder:AddChild(UI.Label {
                        text = STRINGS.EMPTY, fontSize = Ember.FONT.sub,
                        fontColor = Ember.Color("ASH_300"),
                    })
                    return
                end
                local lastTier = -1
                for _, card in ipairs(view.owned) do
                    if card.tier ~= lastTier then
                        lastTier = card.tier
                        listHolder:AddChild(UI.Panel {
                            width = "100%", maxWidth = 720,
                            paddingTop = 4,
                            children = { MetaPage.SectionTitle("T" .. tostring(card.tier)) },
                        })
                    end
                    listHolder:AddChild(MakeRelicRow(card))
                end
            end

            local root = MetaPage.Build({
                title = string.format("%s · %s", STRINGS.TITLE,
                    view.missionName or ""),
                stardust = meta.stardust,
                onBack = function()
                    if cmd.onBack then cmd.onBack() end
                end,
                body = {
                    slotCtrl.root,
                    MetaPage.SectionTitle(STRINGS.OWNED),
                    listHolder,
                },
            })

            -- 首次构建
            slotCtrl.SetSlots(view.slots, view.hero)
            RebuildList()

            return root, {
                OnShow = function() UIApp.ToastSetPosition("top") end,
                OnHide = function() UIApp.ToastSetPosition("bottom") end,
            }
        end,
    })
end

--- 数据变更后刷新当前屏（先让 App 层重建视图数据，再重建屏幕）
---@param ctx table UICtx
function RelicsScreen.Refresh(ctx)
    local cmd = ctx.cmd or {}
    if cmd.onRefreshMetaView then cmd.onRefreshMetaView() end
    UIApp.RefreshCurrentScreen(UIApp.GetCtx() or ctx)
end

return RelicsScreen