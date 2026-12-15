-- ============================================================================
-- S23 Shop（商店浮层，UI_DESIGN S23）
--
-- 标题栏：商店名 + 金币余额；页签「购买 / 卖回」（GDD 6.6 buyback 50%）。
-- 购买行：品质边框 + 名称 + 效果摘要 + 价格 + 库存 ×n；售罄置灰；
-- 金币不足价格标红。
-- 卖回页：discardable 物品列表，卖价 = 50% 买入价（无买入价保底 10 金）；
-- 任务物品不可卖。
-- 广告位「刷新库存」在接入前隐藏。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local ShopModal = {}

local STRINGS = {
    BUY_TAB = "购买",
    SELL_TAB = "卖回",
    CLOSE = "关闭",
    BUY = "购买",
    SELL = "卖回",
    SOLD_OUT = "已售罄",
    GOLD = "金币",
    EMPTY_SELL = "背包里没有可卖回的物品",
    REFRESH = "刷新库存",
}

---@class ShopModalCtrl
---@field Show fun()
---@field Hide fun()
---@field SetView fun(view: table)
---@field Update fun(dt: number)
---@field OnHide fun()

---@param parent Panel
---@param callbacks { onClose: fun(), onBuyItem: fun(index: integer), onSellItem: fun(defId: string) }
---@return ShopModalCtrl
function ShopModal.Build(parent, callbacks)
    local currentView = { title = "", gold = 0, rows = {}, sellRows = {} }
    local tab = "buy"

    local titleLabel = UI.Label {
        text = "", fontSize = Ember.FONT.h1, fontWeight = "bold",
        fontColor = Ember.Color("EMBER_200"),
    }
    local goldLabel = UI.Label {
        text = "金币 0", fontSize = Ember.FONT.num, fontWeight = "bold",
        fontColor = Ember.Color("GOLD_500"),
    }
    local buyTabBtn, sellTabBtn
    local listHolder = UI.Panel { flexDirection = "column", gap = 6 }
    local Rebuild   -- 前向声明：页签点击与 SetView 都依赖它

    --- 页签按钮（自绘选中态，避免引入 Tabs 的整块内容容器）
    ---@param label string
    ---@param id string
    ---@return Button
    local function MakeTab(label, id)
        return UI.Button {
            id = id, text = label, width = 104, height = 36,
            fontSize = Ember.FONT.sub,
            onClick = function()
                if tab == id then return end
                tab = id
                Rebuild()
            end,
        }
    end

    buyTabBtn = MakeTab(STRINGS.BUY_TAB, "buy")
    sellTabBtn = MakeTab(STRINGS.SELL_TAB, "sell")

    --- 重建列表
    function Rebuild()
        -- 页签选中态
        buyTabBtn:SetVariant(tab == "buy" and "primary" or "secondary")
        sellTabBtn:SetVariant(tab == "sell" and "primary" or "secondary")

        listHolder:ClearChildren()

        if tab == "buy" then
            for i, row in ipairs(currentView.rows or {}) do
                local idx = i
                local priceColor = (not row.affordable and not row.soldOut)
                    and Ember.Color("BLOOD_600") or Ember.Color("GOLD_500")
                listHolder:AddChild(UI.Panel {
                    flexDirection = "row", alignItems = "center", gap = 10,
                    padding = 8, borderRadius = 8,
                    backgroundColor = Ember.Alpha(Ember.C.INK_700, 210),
                    children = {
                        UI.Panel {
                            width = 44, height = 44, borderRadius = 8,
                            backgroundColor = Ember.Alpha(Ember.C.INK_800, 220),
                            backgroundImage = row.icon, backgroundFit = "cover",
                            backgroundImageOpacity = row.icon and 0.9 or 0,
                            borderWidth = 1,
                            borderColor = Ember.RarityColor(row.rarity),
                        },
                        UI.Panel {
                            flexDirection = "column", gap = 2,
                            flexGrow = 1, flexShrink = 1,
                            children = {
                                UI.Label {
                                    text = row.name, fontSize = Ember.FONT.body,
                                    fontWeight = "bold",
                                    fontColor = row.soldOut and Ember.Color("ASH_300")
                                        or Ember.Color("ASH_100"),
                                },
                                UI.Label {
                                    text = row.description or "", fontSize = Ember.FONT.caption,
                                    fontColor = Ember.Color("ASH_300"),
                                    maxLines = 1, whiteSpace = "nowrap",
                                },
                            },
                        },
                        UI.Label {
                            text = string.format("库存 %d", row.stock or 0),
                            fontSize = Ember.FONT.caption,
                            fontColor = Ember.Color("ASH_300"),
                        },
                        UI.Label {
                            text = string.format("%d", row.price or 0),
                            fontSize = Ember.FONT.num, fontWeight = "bold",
                            fontColor = row.soldOut and Ember.Color("ASH_300") or priceColor,
                        },
                        UI.Button {
                            text = row.soldOut and STRINGS.SOLD_OUT or STRINGS.BUY,
                            width = 76, height = 36, fontSize = Ember.FONT.sub,
                            variant = row.soldOut and "secondary" or "primary",
                            disabled = row.soldOut == true,
                            onClick = function()
                                if row.soldOut then return end
                                if callbacks.onBuyItem then callbacks.onBuyItem(idx) end
                            end,
                        },
                    },
                })
            end
        else
            local sellRows = currentView.sellRows or {}
            if #sellRows == 0 then
                listHolder:AddChild(UI.Label {
                    text = STRINGS.EMPTY_SELL, fontSize = Ember.FONT.sub,
                    fontColor = Ember.Color("ASH_300"),
                })
            end
            for _, row in ipairs(sellRows) do
                local defId = row.defId
                local canSell = row.sellable ~= false
                listHolder:AddChild(UI.Panel {
                    flexDirection = "row", alignItems = "center", gap = 10,
                    padding = 8, borderRadius = 8,
                    backgroundColor = Ember.Alpha(Ember.C.INK_700, 210),
                    children = {
                        UI.Panel {
                            width = 44, height = 44, borderRadius = 8,
                            backgroundColor = Ember.Alpha(Ember.C.INK_800, 220),
                            backgroundImage = row.icon, backgroundFit = "cover",
                            backgroundImageOpacity = row.icon and 0.9 or 0,
                            borderWidth = 1,
                            borderColor = Ember.RarityColor(row.rarity),
                        },
                        UI.Panel {
                            flexDirection = "column", gap = 2,
                            flexGrow = 1, flexShrink = 1,
                            children = {
                                UI.Label {
                                    text = row.name, fontSize = Ember.FONT.body,
                                    fontWeight = "bold", fontColor = Ember.Color("ASH_100"),
                                },
                                UI.Label {
                                    text = canSell and "" or "不可卖出",
                                    fontSize = Ember.FONT.caption,
                                    fontColor = Ember.Color("BLOOD_600"),
                                },
                            },
                        },
                        UI.Label {
                            text = string.format("%d", row.price or 0),
                            fontSize = Ember.FONT.num, fontWeight = "bold",
                            fontColor = Ember.Color("GOLD_500"),
                        },
                        UI.Button {
                            text = STRINGS.SELL, width = 76, height = 36,
                            fontSize = Ember.FONT.sub, variant = "secondary",
                            disabled = not canSell,
                            onClick = function()
                                if not canSell then return end
                                if callbacks.onSellItem then callbacks.onSellItem(defId) end
                            end,
                        },
                    },
                })
            end
        end
    end

    local panel = UI.Panel {
        width = 620, padding = 18, borderRadius = Ember.SIZE.RADIUS_PANEL,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 248),
        borderWidth = 1, borderColor = Ember.Color("ASH_600"),
        flexDirection = "column", gap = 10, pointerEvents = "auto",
        onClick = function() end,
        children = {
            UI.Panel {
                width = "100%", flexDirection = "row", justifyContent = "space-between",
                alignItems = "center",
                children = {
                    titleLabel,
                    UI.Panel {
                        flexDirection = "row", alignItems = "center", gap = 10,
                        children = {
                            goldLabel,
                            UI.Button {
                                id = "shopClose", text = "X", width = 32, height = 30,
                                variant = "secondary", fontSize = Ember.FONT.body,
                                paddingHorizontal = 0,
                                onClick = function() callbacks.onClose() end,
                            },
                        },
                    },
                },
            },
            UI.Panel {
                flexDirection = "row", gap = 8,
                children = { buyTabBtn, sellTabBtn },
            },
            listHolder,
            UI.Panel {
                width = "100%", flexDirection = "row", justifyContent = "flex-end",
                children = {
                    UI.Button {
                        text = STRINGS.CLOSE, width = 120, height = 42,
                        variant = "secondary", fontSize = Ember.FONT.body,
                        onClick = function() callbacks.onClose() end,
                    },
                },
            },
        },
    }

    local overlay = UI.Panel {
        position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
        width = "100%", height = "100%",
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 168),
        justifyContent = "center", alignItems = "center",
        visible = false, pointerEvents = "auto",
        children = { panel },
    }
    parent:AddChild(overlay)

    ---@type ShopModalCtrl
    local ctrl = {}

    function ctrl.SetView(view)
        currentView = view or { title = "", gold = 0, rows = {}, sellRows = {} }
        titleLabel:SetText(currentView.title or "")
        goldLabel:SetText(string.format("%s %d", STRINGS.GOLD, currentView.gold or 0))
        Rebuild()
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

return ShopModal