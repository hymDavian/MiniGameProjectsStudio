-- ============================================================================
-- 货币栏（UI_DESIGN S10 顶栏三常驻：星尘 / 余烬 / 设置）
--
-- 数字变化走滚动动画（§5 金币/星尘变化 0.5s），增量大时直接跳字。
-- 纯展示：数据入口 Build(spec)，命令由调用方在 onClick 里接线。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local Art = require("Game.Data.Art")

local CurrencyBar = {}

---@class CurrencyBarSpec
---@field stardust integer
---@field embers integer
---@field showSettings boolean|nil
---@field onSettings fun()|nil

---@class CurrencyBarCtrl
---@field root Panel
---@field SetValues fun(stardust: integer, embers: integer, instant: boolean|nil)

---@param spec CurrencyBarSpec
---@return CurrencyBarCtrl
function CurrencyBar.Build(spec)
    local dustShown = spec.stardust or 0
    local emberShown = spec.embers or 0
    local dustTarget = dustShown
    local emberTarget = emberShown
    local rollTimer = 0.0

    local dustLabel = UI.Label {
        text = tostring(dustShown), fontSize = Ember.FONT.num, fontWeight = "bold",
        fontColor = Ember.Color("STAR_400"),
    }
    local emberLabel = UI.Label {
        text = tostring(emberShown), fontSize = Ember.FONT.num, fontWeight = "bold",
        fontColor = Ember.Color("EMBER_500"),
    }

    ---@param tex string|nil 图标纹理
    ---@param fallback string 无图时的文字
    ---@param label Label
    ---@param tint string
    ---@return Panel
    local function Chip(tex, fallback, label, tint)
        return UI.Panel {
            flexDirection = "row", alignItems = "center", gap = 6,
            paddingHorizontal = 10, paddingVertical = 5,
            borderRadius = 8,
            backgroundColor = Ember.Alpha(Ember.C.INK_700, 200),
            children = {
                UI.Panel {
                    width = 22, height = 22, borderRadius = 4,
                    backgroundImage = tex, backgroundFit = "cover",
                    backgroundImageOpacity = tex and 1 or 0,
                    justifyContent = "center", alignItems = "center",
                    children = {
                        UI.Label {
                            text = tex and "" or fallback,
                            fontSize = Ember.FONT.caption, fontWeight = "bold",
                            fontColor = Ember.Color(tint),
                        },
                    },
                },
                label,
            },
        }
    end

    ---@type Widget[]
    local children = {
        Chip(Art.Currency.stardust, "尘", dustLabel, "STAR_400"),
        Chip(Art.Currency.embers, "烬", emberLabel, "EMBER_500"),
    }

    if spec.showSettings ~= false then
        local onSettings = spec.onSettings
        children[#children + 1] = UI.Button {
            id = "btnSettings",
            text = "设置", width = 46, height = 30, fontSize = Ember.FONT.h2,
            variant = "secondary",
            paddingHorizontal = 0,
            onClick = function()
                if onSettings then onSettings() end
            end,
        }
    end

    local root = UI.Panel {
        flexDirection = "row", alignItems = "center", gap = 8,
        children = children,
    }

    ---@type CurrencyBarCtrl
    local ctrl = {
        root = root,
        SetValues = function(stardust, embers, instant)
            dustTarget = stardust or dustTarget
            emberTarget = embers or emberTarget
            if instant then
                dustShown = dustTarget
                emberShown = emberTarget
                dustLabel:SetText(tostring(dustShown))
                emberLabel:SetText(tostring(emberShown))
            elseif rollTimer <= 0 then
                rollTimer = 0.5
            end
        end,
    }

    -- 数字滚动：0.5s 内按步长逼近目标（增量大时比例步进，避免长时间滚动）
    root.Update = function(_self, dt)
        if rollTimer <= 0 then return end
        rollTimer = math.max(0, rollTimer - dt)
        local function step(shown, target)
            if shown == target then return shown end
            local diff = target - shown
            local delta = math.max(1, math.floor(math.abs(diff) * dt * 6))
            if math.abs(diff) <= delta then return target end
            return shown + (diff > 0 and delta or -delta)
        end
        dustShown = step(dustShown, dustTarget)
        emberShown = step(emberShown, emberTarget)
        dustLabel:SetText(tostring(dustShown))
        emberLabel:SetText(tostring(emberShown))
        if dustShown == dustTarget and emberShown == emberTarget then
            rollTimer = 0
        end
    end

    return ctrl
end

return CurrencyBar