-- ============================================================================
-- 遗物槽（UI_DESIGN S12「遗物装配」）
--
-- 顶部英雄头像 + 2 个大槽位（64×64）。
-- 点击装配到空槽；长按卸下（无消耗，直接卸，配首次教学 toast）。
-- 超过 maxRelicTier 的遗物不置灰（保探索感），标注小红角标。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local Art = require("Game.Data.Art")

local RelicSlot = {}

local HERO_AVATAR = 72

--- 首字（UTF-8 安全）
---@param s string
---@return string
local function FirstChar(s)
    if not s or s == "" then return "?" end
    local off = utf8.offset(s, 2)
    return off and string.sub(s, 1, off - 1) or s
end

---@class RelicSlotCtrl
---@field root Panel
---@field SetSlots fun(slots: (table|nil)[], hero: table)

---@param onUnequip fun(slot: integer)   长按卸下
---@param onFirstLongPress fun()|nil
---@return RelicSlotCtrl
function RelicSlot.Build(onUnequip, onFirstLongPress)
    local tutorialShown = false
    ---@type (table|nil)[]
    local currentSlots = { nil, nil }

    local heroName = UI.Label {
        text = "", fontSize = Ember.FONT.h1, fontWeight = "bold",
        fontColor = Ember.Color("ASH_100"),
    }
    local heroRole = UI.Label {
        text = "", fontSize = Ember.FONT.caption,
        fontColor = Ember.Color("ASH_300"),
    }
    local heroAvatar = UI.Panel {
        width = HERO_AVATAR, height = HERO_AVATAR, borderRadius = HERO_AVATAR * 0.5,
        backgroundColor = Ember.Alpha(Ember.Color("EMBER_600"), 60),
        borderWidth = 2, borderColor = Ember.Color("EMBER_600"),
        justifyContent = "center", alignItems = "center",
        children = {
            UI.Label {
                id = "heroGlyph", text = "首", fontSize = Ember.FONT.title,
                fontWeight = "bold", fontColor = Ember.Color("EMBER_200"),
            },
        },
    }

    local slotRow = UI.Panel { flexDirection = "row", gap = 10, alignItems = "center" }

    ---@param index integer
    ---@param def table|nil
    ---@return Panel
    local function MakeSlot(index, def)
        local size = Ember.SIZE.SLOT_HUD
        local kids = {}
        if def then
            local relicArt = def.art or Art.RelicIcon(def.id)
            if relicArt and relicArt ~= "" then
                kids[#kids + 1] = UI.Panel {
                    width = size - 8, height = size - 8, borderRadius = 6,
                    backgroundImage = relicArt, backgroundFit = "cover",
                    backgroundImageOpacity = 0.92,
                }
            else
                kids[#kids + 1] = UI.Label {
                    text = FirstChar(def.name), fontSize = Ember.FONT.h1, fontWeight = "bold",
                    fontColor = Ember.Color("ASH_100"),
                }
            end
            kids[#kids + 1] = UI.Label {
                text = "T" .. tostring(def.tier), fontSize = Ember.FONT.caption,
                fontWeight = "bold", fontColor = Ember.Color("INK_900"),
                position = "absolute", left = 2, top = 1,
                backgroundColor = Ember.RarityColor(def.rarity),
                paddingHorizontal = 4, borderRadius = 3,
            }
        else
            kids[#kids + 1] = UI.Label {
                text = "＋", fontSize = Ember.FONT.h1,
                fontColor = Ember.Alpha(Ember.Color("ASH_300"), 170),
            }
        end

        return UI.Panel {
            id = "relicSlot" .. index,
            width = size, height = size, borderRadius = Ember.SIZE.RADIUS_SLOT,
            backgroundColor = Ember.Alpha(Ember.C.INK_700, 245),
            borderWidth = def and 2 or 1,
            borderColor = def and Ember.RarityColor(def.rarity)
                or Ember.Alpha(Ember.Color("ASH_600"), 200),
            justifyContent = "center", alignItems = "center",
            pointerEvents = "auto",
            onLongPressEnd = function()
                if not currentSlots[index] then return end
                if not tutorialShown then
                    tutorialShown = true
                    if onFirstLongPress then onFirstLongPress() end
                end
                onUnequip(index)
            end,
            children = kids,
        }
    end

    for i = 1, 2 do slotRow:AddChild(MakeSlot(i, nil)) end

    local root = UI.Panel {
        flexDirection = "row", alignItems = "center", gap = 16,
        children = {
            heroAvatar,
            UI.Panel {
                flexDirection = "column", gap = 2,
                children = { heroName, heroRole },
            },
            slotRow,
        },
    }

    ---@type RelicSlotCtrl
    local ctrl = { root = root }

    ---@param slots (table|nil)[]
    ---@param hero table
    function ctrl.SetSlots(slots, hero)
        currentSlots = { slots[1], slots[2] }
        heroName:SetText(hero.name or "")
        heroRole:SetText(hero.role or "")
        local heroArt = hero.art or Art.Heroes[hero.id]
        local hasHeroArt = heroArt ~= nil and heroArt ~= ""
        if hasHeroArt then
            heroAvatar:SetBackgroundImage(heroArt)
            heroAvatar:SetStyle({ backgroundFit = "cover", backgroundImageOpacity = 0.92 })
        end
        local glyph = heroAvatar:FindById("heroGlyph") --[[@as Label|nil]]
        if glyph then
            glyph:SetText(FirstChar(hero.name))
            glyph:SetVisible(not hasHeroArt)
        end

        slotRow:ClearChildren()
        for i = 1, 2 do slotRow:AddChild(MakeSlot(i, currentSlots[i])) end
    end

    return ctrl
end

return RelicSlot