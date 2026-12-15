-- ============================================================================
-- S22 Bag（背包浮层，UI_DESIGN S22）
--
-- 居中模态 640 宽：标题「背包 n/10」+ 5×2 网格（品质边框/充能角标/任务物品锁角标）。
-- 点击物品 → 底部详情条：名称（品质色）/ 数量或充能 / 词条与技能描述 /
-- 操作按钮（使用[若有主动技能或消耗] / 丢弃[discardable=false 置灰]）。
-- 关闭：× / 返回键 / 点击空白。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local SlotGrid = require("Game.UI.Widgets.SlotGrid")

local BagModal = {}

local STRINGS = {
    TITLE = "背包",
    EMPTY = "点击物品查看详情",
    USE = "使用",
    DROP = "丢弃",
    CLOSE = "关闭",
    CHARGES = "充能 %s",
    COUNT = "数量 ×%d",
    LOCKED = "任务物品，不可丢弃",
    FULL = "背包已满",
}

---@class BagModalCtrl
---@field Show fun()
---@field Hide fun()
---@field SetView fun(view: table)
---@field Update fun(dt: number)
---@field OnHide fun()

---@param parent Panel
---@param callbacks { onClose: fun(), onUseItem: fun(defId: string), onDropItem: fun(defId: string) }
---@return BagModalCtrl
function BagModal.Build(parent, callbacks)
    local currentView = { cap = 10, items = {} }
    local selectedIndex = nil

    local titleLabel = UI.Label {
        text = STRINGS.TITLE, fontSize = Ember.FONT.h1, fontWeight = "bold",
        fontColor = Ember.Color("EMBER_200"),
    }
    local gridHolder = UI.Panel { flexDirection = "column", gap = 8 }

    local detailName = UI.Label {
        text = STRINGS.EMPTY, fontSize = Ember.FONT.body, fontWeight = "bold",
        fontColor = Ember.Color("ASH_100"),
    }
    local detailMeta = UI.Label {
        text = "", fontSize = Ember.FONT.caption,
        fontColor = Ember.Color("ASH_300"),
    }
    local detailDesc = UI.Label {
        text = "", fontSize = Ember.FONT.sub, lineHeight = 1.5,
        fontColor = Ember.Color("ASH_300"), whiteSpace = "normal", maxLines = 3,
    }
    local useBtn, dropBtn

    useBtn = UI.Button {
        id = "bagUse", text = STRINGS.USE,
        width = 84, height = 40, variant = "primary",
        fontSize = Ember.FONT.sub,
        onClick = function()
            local item = currentView.items[selectedIndex or -1]
            if item and callbacks.onUseItem then callbacks.onUseItem(item.defId) end
        end,
    }
    dropBtn = UI.Button {
        id = "bagDrop", text = STRINGS.DROP,
        width = 84, height = 40, variant = "danger",
        fontSize = Ember.FONT.sub,
        onClick = function()
            local item = currentView.items[selectedIndex or -1]
            if not item then return end
            if item.discardable == false then
                detailMeta:SetText(STRINGS.LOCKED)
                return
            end
            if callbacks.onDropItem then callbacks.onDropItem(item.defId) end
        end,
    }

    local detailBox = UI.Panel {
        width = "100%", padding = 10, borderRadius = 8,
        backgroundColor = Ember.Alpha(Ember.C.INK_700, 220),
        flexDirection = "row", alignItems = "center", gap = 12,
        children = {
            UI.Panel {
                flexDirection = "column", gap = 3, flexGrow = 1, flexShrink = 1,
                children = { detailName, detailMeta, detailDesc },
            },
            UI.Panel {
                flexDirection = "row", gap = 8,
                children = { useBtn, dropBtn },
            },
        },
    }

    local panel = UI.Panel {
        width = 560, padding = 18, borderRadius = Ember.SIZE.RADIUS_PANEL,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 248),
        borderWidth = 1, borderColor = Ember.Color("ASH_600"),
        flexDirection = "column", gap = 10, pointerEvents = "auto",
        -- 吞掉面板内的空白点击，只有遮罩空白处才关闭
        onClick = function() end,
        children = {
            UI.Panel {
                flexDirection = "row", justifyContent = "space-between",
                alignItems = "center",
                children = {
                    titleLabel,
                    UI.Button {
                        id = "bagClose", text = "X", width = 32, height = 30,
                        variant = "secondary", fontSize = Ember.FONT.body,
                        paddingHorizontal = 0,
                        onClick = function() callbacks.onClose() end,
                    },
                },
            },
            gridHolder,
            detailBox,
        },
    }

    local overlay = UI.Panel {
        position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
        width = "100%", height = "100%",
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 168),
        justifyContent = "center", alignItems = "center",
        visible = false, pointerEvents = "auto",
        onClick = function() callbacks.onClose() end,
        children = { panel },
    }
    parent:AddChild(overlay)

    --- 选择物品并刷新详情
    ---@param index integer
    local function SelectItem(index)
        local item = currentView.items[index]
        selectedIndex = item and index or nil
        if not item then
            detailName:SetText(STRINGS.EMPTY)
            detailName:SetStyle({ fontColor = Ember.Color("ASH_100") })
            detailMeta:SetText("")
            detailDesc:SetText("")
            useBtn:SetDisabled(true)
            dropBtn:SetDisabled(true)
            return
        end
        detailName:SetText(item.name)
        detailName:SetStyle({ fontColor = Ember.RarityColor(item.rarity) })
        local metaParts = {}
        local count = item.count or 1
        if count > 1 then
            metaParts[#metaParts + 1] = string.format(STRINGS.COUNT, count)
        end
        if item.charges ~= nil then
            metaParts[#metaParts + 1] = string.format(STRINGS.CHARGES,
                item.charges < 0 and "∞" or tostring(item.charges))
        end
        if item.discardable == false then metaParts[#metaParts + 1] = STRINGS.LOCKED end
        detailMeta:SetText(table.concat(metaParts, "  ·  "))
        detailDesc:SetText(item.description or "")
        useBtn:SetDisabled(false)
        dropBtn:SetDisabled(item.discardable == false)
    end

    --- 重建网格
    local lastSignature = ""
    local function Rebuild()
        local specs = {}
        for i, item in ipairs(currentView.items) do
            local idx = i
            specs[#specs + 1] = {
                name = item.name, rarity = item.rarity, charges = item.charges,
                count = item.count,
                icon = item.icon, frame = item.frame,
                questLocked = item.discardable == false,
                selected = selectedIndex == i,
                onClick = function()
                    SelectItem(idx)
                    Rebuild()
                end,
            }
        end
        gridHolder:ClearChildren()
        gridHolder:AddChild(SlotGrid.Build(specs, {
            columns = 5, size = Ember.SIZE.SLOT_HUD, gap = 8,
            maxSlots = currentView.cap or 10,
        }))
        titleLabel:SetText(string.format("%s   %d / %d", STRINGS.TITLE,
            #currentView.items, currentView.cap or 10))
    end

    ---@type BagModalCtrl
    local ctrl = {}

    function ctrl.SetView(view)
        currentView = view or { cap = 10, items = {} }
        selectedIndex = nil
        detailName:SetText(STRINGS.EMPTY)
        detailName:SetStyle({ fontColor = Ember.Color("ASH_100") })
        detailMeta:SetText("")
        detailDesc:SetText("")
        useBtn:SetDisabled(true)
        dropBtn:SetDisabled(true)

        local sig = tostring(#currentView.items)
        for _, it in ipairs(currentView.items) do
            sig = sig .. "|" .. tostring(it.defId) .. tostring(it.charges)
        end
        if sig ~= lastSignature then
            lastSignature = sig
            Rebuild()
        else
            Rebuild()
        end
    end

    function ctrl.Show()
        overlay:SetVisible(true)
        panel:Animate({
            keyframes = {
                [0] = { scale = 0.92, opacity = 0 },
                [1] = { scale = 1.0, opacity = 1 },
            },
            duration = Ember.MOTION.PANEL,
            easing = Ember.MOTION.EASE_OUT,
            fillMode = "both",
        })
    end

    function ctrl.Hide()
        overlay:SetVisible(false)
        panel:StopAnimation()
    end

    function ctrl.Update(_dt) end

    function ctrl.OnHide()
        panel:StopAnimation()
        overlay:SetVisible(false)
    end

    return ctrl
end

return BagModal