-- ============================================================================
-- 交互键（UI_DESIGN S20「交互键」）
--
-- 右中淡入，图标 + 目标名 + actionLabel；保持 GDD 7.4 三层提示
-- （世界光圈 / HUD 键 / 轻音，前两项由调用方驱动）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local InteractKey = {}

local ICON = 52
local DENY_COLOR = Ember.Color("BLOOD_600")
local ACTION_COLOR = Ember.Color("EMBER_200")
local TITLE_COLOR = Ember.Color("ASH_100")

---@class InteractKeyCtrl
---@field root Panel
---@field Update fun(dt: number, interact: table|nil)
---@field FlashDenied fun()   背包满等拒绝反馈（变红 1s）

---@param onPress fun()
---@return InteractKeyCtrl
function InteractKey.Build(onPress)
    local titleLabel = UI.Label {
        text = "", fontSize = Ember.FONT.caption, fontWeight = "bold",
        fontColor = Ember.Color("ASH_100"), textAlign = "center",
        maxLines = 2, whiteSpace = "normal",
    }
    local actionLabel = UI.Label {
        text = "", fontSize = Ember.FONT.caption,
        fontColor = Ember.Color("EMBER_200"), textAlign = "center",
    }
    local iconPanel = UI.Panel {
        width = ICON, height = ICON, borderRadius = 8,
        backgroundFit = "contain", backgroundImageOpacity = 0.95,
        justifyContent = "center", alignItems = "center",
        children = {
            UI.Label {
                id = "interactFallbackGlyph",
                text = "？", fontSize = Ember.FONT.h2, fontWeight = "bold",
                fontColor = Ember.Alpha(Ember.Color("ASH_100"), 200),
            },
        },
    }

    local root = UI.Panel {
        position = "absolute", right = 24, top = "40%",
        flexDirection = "column", alignItems = "center", gap = 4,
        paddingVertical = 8, paddingHorizontal = 10,
        visible = false, pointerEvents = "auto", opacity = 0,
        onClick = function() onPress() end,
        children = { iconPanel, titleLabel, actionLabel },
    }

    local targetOpacity = 0
    local deniedTimer = 0.0
    local lastLabel = nil
    local lastAction = nil
    local lastIcon = nil

    ---@type InteractKeyCtrl
    local ctrl = { root = root }

    ---@param dt number
    ---@param interact table|nil { label, actionLabel, icon }
    function ctrl.Update(dt, interact)
        targetOpacity = interact and 1 or 0

        local current = root:GetProp("opacity") or 0
        if current ~= targetOpacity then
            local step = dt / Ember.MOTION.FAST
            if current < targetOpacity then
                current = math.min(targetOpacity, current + step)
            else
                current = math.max(targetOpacity, current - step)
            end
            root:SetOpacity(current)
            root:SetVisible(current > 0.01)
        end

        if interact then
            local icon = interact.icon
            if icon ~= lastIcon then
                lastIcon = icon
                iconPanel:SetBackgroundImage(icon)
                local glyph = iconPanel:FindById("interactFallbackGlyph") --[[@as Label|nil]]
                if glyph then
                    glyph:SetVisible(icon == nil or icon == "")
                end
            end

            if interact.label ~= lastLabel then
                lastLabel = interact.label
                titleLabel:SetText(interact.label or "")
                titleLabel:SetVisible((interact.label or "") ~= "")
            end

            local act = interact.actionLabel or "交互"
            if act ~= lastAction then
                lastAction = act
                actionLabel:SetText(act)
            end

        else
            lastLabel = nil
            lastAction = nil
            lastIcon = nil
        end

        if deniedTimer > 0 then
            deniedTimer = math.max(0, deniedTimer - dt)
            local phase = deniedTimer / 1.0
            local accent = Ember.Alpha(DENY_COLOR, math.floor(180 + 75 * phase))
            titleLabel:SetStyle({ fontColor = accent })
            actionLabel:SetStyle({ fontColor = accent })
            iconPanel:SetStyle({
                borderWidth = 2,
                borderColor = accent,
                borderRadius = 8,
            })
        elseif interact then
            titleLabel:SetStyle({ fontColor = TITLE_COLOR })
            actionLabel:SetStyle({ fontColor = ACTION_COLOR })
            iconPanel:SetStyle({ borderWidth = 0 })
        end
    end

    function ctrl.FlashDenied()
        deniedTimer = 1.0
    end

    return ctrl
end

return InteractKey