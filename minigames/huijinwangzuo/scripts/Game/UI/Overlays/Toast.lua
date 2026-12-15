-- ============================================================================
-- O01 Toast 队列（UI_DESIGN Overlay 规范）
--
-- 非模态、不吃点击；单条 2.5s，队列最多 3 条，新到替换最旧。
-- 位置：战斗内底部中央 / Meta 顶部中央。
-- 只读 UICtx，不发命令，不依赖其他 Overlay。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local Toast = {}

local MAX_QUEUE = 3
local DURATION = 2.5

---@class ToastItem
---@field text string
---@field kind string "info"|"success"|"warn"
---@field remain number

---@type ToastItem[]
local queue_ = {}

---@type Panel|nil
local root_ = nil
---@type Panel|nil
local row_ = nil
---@type "bottom"|"top"
local position_ = "bottom"

local KIND_COLOR = {
    info = "EMBER_200",
    success = "MOSS_500",
    warn = "BLOOD_600",
}

--- 构建 toast 容器（UIApp.Init 调用一次）
---@param parent Panel 挂载点（浮层根）
function Toast.Mount(parent)
    row_ = UI.Panel {
        flexDirection = "column", alignItems = "center", gap = 6,
        pointerEvents = "none",
    }
    root_ = UI.Panel {
        position = "absolute", left = 0, right = 0, bottom = 96, top = "auto",
        alignItems = "center", pointerEvents = "none", visible = false,
        children = { row_ },
    }
    parent:AddChild(root_)
end

---@param position "bottom"|"top"
function Toast.SetPosition(position)
    position_ = position
    if not root_ then return end
    if position == "top" then
        root_:SetStyle({ bottom = "auto", top = 64 })
    else
        root_:SetStyle({ top = "auto", bottom = 96 })
    end
end

--- 推入一条 toast（队列满时替换最旧）
---@param text string
---@param kind string|nil "info"|"success"|"warn"
function Toast.Push(text, kind)
    if not text or text == "" then return end
    ---@type ToastItem
    local item = { text = text, kind = kind or "info", remain = DURATION }
    queue_[#queue_ + 1] = item
    while #queue_ > MAX_QUEUE do table.remove(queue_, 1) end
    Toast.Refresh()
end

--- 清空
function Toast.Clear()
    queue_ = {}
    Toast.Refresh()
end

--- 重建显示行
function Toast.Refresh()
    if not row_ or not root_ then return end
    row_:ClearChildren()
    for _, item in ipairs(queue_) do
        local color = Ember.Color(KIND_COLOR[item.kind] or "EMBER_200")
        row_:AddChild(UI.Panel {
            paddingHorizontal = 14, paddingVertical = 8,
            borderRadius = 10, pointerEvents = "none",
            backgroundColor = Ember.Alpha(Ember.C.INK_900, 216),
            borderWidth = 1, borderColor = Ember.Alpha(color, 130),
            children = {
                UI.Label {
                    text = item.text, fontSize = Ember.FONT.body,
                    fontColor = color, textAlign = "center",
                },
            },
        })
    end
    root_:SetVisible(#queue_ > 0)
end

--- 每帧推进（队列非空才刷新，避免空转重建）
---@param dt number
function Toast.Update(dt)
    if #queue_ == 0 then return end
    local changed = false
    for i = #queue_, 1, -1 do
        local item = queue_[i]
        item.remain = item.remain - dt
        if item.remain <= 0 then
            table.remove(queue_, i)
            changed = true
        end
    end
    if changed then Toast.Refresh() end
end

---@return integer
function Toast.Count()
    return #queue_
end

return Toast