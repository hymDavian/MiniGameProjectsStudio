-- ============================================================================
-- S21 Pause（暂停菜单，UI_DESIGN S21）
--
-- 半透明遮罩 + 中央面板：继续 / 设置 / 放弃本图（危险样式 → O02）。
-- 显示本图用时与目标完成度速览（帮助玩家决策要不要放弃）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local PauseModal = {}

local STRINGS = {
    TITLE = "暂 停",
    RESUME = "继续",
    SETTINGS = "设置",
    ABANDON = "放弃本图",
    TIME = "用时",
    PROGRESS = "目标完成度",
}

---@class PauseModalCtrl
---@field Show fun()
---@field Hide fun()
---@field Update fun(dt: number)
---@field OnHide fun()
---@field SetSummary fun(summary: table|nil)

---@param parent Panel
---@param callbacks { onResume: fun(), onSettings: fun(), onAbandon: fun() }
---@return PauseModalCtrl
function PauseModal.Build(parent, callbacks)
    local summaryLabel = UI.Label {
        text = "", fontSize = Ember.FONT.sub, lineHeight = 1.6,
        fontColor = Ember.Color("ASH_300"), textAlign = "center",
    }

    local panel = UI.Panel {
        width = 400, padding = 22, borderRadius = Ember.SIZE.RADIUS_PANEL,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 250),
        borderWidth = 1, borderColor = Ember.Color("ASH_600"),
        flexDirection = "column", alignItems = "center", gap = 10,
        children = {
            UI.Label {
                text = STRINGS.TITLE, fontSize = Ember.FONT.h1, fontWeight = "bold",
                fontColor = Ember.Color("ASH_100"), letterSpacing = 3,
            },
            UI.Divider { color = Ember.Alpha(Ember.Color("ASH_600"), 180) },
            summaryLabel,
            UI.Panel { height = 4 },
            UI.Button {
                id = "pauseResume", text = STRINGS.RESUME,
                width = 300, height = 48, variant = "primary",
                fontSize = Ember.FONT.body, fontWeight = "bold",
                onClick = function() callbacks.onResume() end,
            },
            UI.Button {
                id = "pauseSettings", text = STRINGS.SETTINGS,
                width = 300, height = 44, variant = "secondary",
                fontSize = Ember.FONT.body,
                onClick = function() callbacks.onSettings() end,
            },
            UI.Button {
                id = "pauseAbandon", text = STRINGS.ABANDON,
                width = 300, height = 44, variant = "danger",
                fontSize = Ember.FONT.body,
                onClick = function() callbacks.onAbandon() end,
            },
        },
    }

    local overlay = UI.Panel {
        position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
        width = "100%", height = "100%",
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 170),
        justifyContent = "center", alignItems = "center",
        visible = false, pointerEvents = "auto",
        children = { panel },
    }
    parent:AddChild(overlay)

    local enterT = 0.0

    ---@type PauseModalCtrl
    local ctrl = {}

    function ctrl.SetSummary(summary)
        if not summary then
            summaryLabel:SetText("")
            return
        end
        local lines = {}
        if summary.time then
            lines[#lines + 1] = string.format("%s  %02d:%02d", STRINGS.TIME,
                math.floor(summary.time / 60), math.floor(summary.time % 60))
        end
        if summary.progressText and summary.progressText ~= "" then
            lines[#lines + 1] = string.format("%s  %s", STRINGS.PROGRESS, summary.progressText)
        end
        summaryLabel:SetText(table.concat(lines, "\n"))
    end

    function ctrl.Show()
        overlay:SetVisible(true)
        enterT = 0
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

    function ctrl.Update(dt)
        enterT = enterT + dt
    end

    function ctrl.OnHide()
        panel:StopAnimation()
        overlay:SetVisible(false)
    end

    return ctrl
end

return PauseModal