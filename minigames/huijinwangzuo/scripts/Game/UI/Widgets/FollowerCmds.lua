-- ============================================================================
-- 随从指令（UI_DESIGN S20「随从指令」，GDD 9.5）
--
-- 集合 / 散开 / 停手 三指令；样式正式化为次按钮。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local FollowerCmds = {}

local COMMANDS = {
    { id = "regroup", label = "集合" },
    { id = "guard", label = "散开" },
    { id = "hold", label = "停手" },
}

---@class FollowerCmdsCtrl
---@field root Panel

---@param onCommand fun(cmdId: string)
---@param safeClick fun(fn: fun()): fun()
---@return FollowerCmdsCtrl
function FollowerCmds.Build(onCommand, safeClick)
    local children = {}
    for _, cmd in ipairs(COMMANDS) do
        children[#children + 1] = UI.Button {
            id = "cmd_" .. cmd.id,
            text = cmd.label, width = 60, height = 30,
            fontSize = Ember.FONT.caption, variant = "secondary",
            paddingHorizontal = 0,
            onClick = safeClick(function() onCommand(cmd.id) end),
        }
    end

    local root = UI.Panel {
        flexDirection = "row", gap = 6, visible = false,
        children = children,
    }

    return { root = root }
end

--- 有随从时才显示
---@param ctrl FollowerCmdsCtrl
---@param hasFollower boolean
function FollowerCmds.SetVisible(ctrl, hasFollower)
    ctrl.root:SetVisible(hasFollower)
end

return FollowerCmds