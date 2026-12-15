-- ============================================================================
-- 多区域防守条（m07）
--
-- 每个区域一张小卡：名称 + 控制度条 + 状态。
-- 只在 MapDef.Zones 存在时显示；无区域时整体隐藏。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local ZoneBar = {}

local SLOTS = 4
local CHIP_W = 124
local BAR_W = 100

---@class ZoneBarCtrl
---@field root Panel
---@field Update fun(dt: number, zones: table[]|nil)

---@return ZoneBarCtrl
function ZoneBar.Build()
    local names, fills, statuses, chips = {}, {}, {}, {}

    for i = 1, SLOTS do
        names[i] = UI.Label {
            text = "", fontSize = Ember.FONT.caption, fontWeight = "bold",
            fontColor = Ember.Color("ASH_100"), textAlign = "center",
            maxLines = 1, width = BAR_W,
        }
        fills[i] = UI.Panel {
            width = 0, height = 5, borderRadius = 2,
            backgroundColor = Ember.Color("MOSS_500"),
            position = "absolute", left = 0, top = 0,
        }
        local track = UI.Panel {
            width = BAR_W, height = 5, borderRadius = 2,
            backgroundColor = Ember.Alpha(Ember.C.INK_900, 220),
            borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
            children = { fills[i] },
        }
        statuses[i] = UI.Label {
            text = "", fontSize = Ember.FONT.caption,
            fontColor = Ember.Alpha(Ember.Color("ASH_300"), 220),
            textAlign = "center", maxLines = 1, width = BAR_W,
        }
        chips[i] = UI.Panel {
            width = CHIP_W, flexDirection = "column", alignItems = "center", gap = 2,
            visible = false, backgroundColor = Ember.Alpha(Ember.C.INK_800, 210),
            borderRadius = 6, padding = 5,
            children = { names[i], track, statuses[i] },
        }
    end

    local root = UI.Panel {
        position = "absolute", left = "50%", top = 72,
        marginLeft = -(CHIP_W * SLOTS + 8 * (SLOTS - 1)) / 2,
        flexDirection = "row", gap = 8,
        visible = false, pointerEvents = "none",
        children = chips,
    }

    ---@type ZoneBarCtrl
    local ctrl = { root = root }

    ---@param dt number
    ---@param zones table[]|nil
    function ctrl.Update(dt, zones)
        if not zones or #zones == 0 then
            if root:IsVisible() then root:SetVisible(false) end
            return
        end

        root:SetVisible(true)
        for i = 1, SLOTS do
            local z = zones[i]
            if z then
                chips[i]:SetVisible(true)
                names[i]:SetText(z.name or z.id or "")
                local ratio = math.max(0, math.min(1, z.control or 0))
                fills[i]:SetWidth(BAR_W * ratio)

                local color, text
                if z.held then
                    color = Ember.Color("MOSS_500")
                    text = "已守住"
                elseif (z.hostiles or 0) > 0 then
                    color = Ember.Color("BLOOD_600")
                    text = "争夺中"
                elseif (z.friendlies or 0) > 0 then
                    color = Ember.Color("EMBER_600")
                    text = "恢复中"
                else
                    color = Ember.Alpha(Ember.Color("EMBER_600"), 180)
                    text = "空置"
                end
                fills[i]:SetBackgroundColor(color)
                statuses[i]:SetText(text)
            else
                chips[i]:SetVisible(false)
            end
        end
    end

    return ctrl
end

return ZoneBar
