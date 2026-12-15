-- ============================================================================
-- O02 Confirm 队列（UI_DESIGN Overlay 规范）
--
-- 队列化，同一时刻只显示一个；危险操作确认按钮 300ms 延迟亮起。
-- onOk / onCancel 由调用方传入，不属于命令系统。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local Confirm = {}

---@class ConfirmSpec
---@field title string
---@field body string|nil
---@field danger boolean|nil
---@field okText string|nil
---@field cancelText string|nil
---@field onOk fun()|nil
---@field onCancel fun()|nil

---@type ConfirmSpec[]
local queue_ = {}
---@type ConfirmSpec|nil
local showing_ = nil

---@type Panel|nil
local overlay_ = nil
---@type Panel|nil
local panel_ = nil
---@type Label|nil
local titleLabel_ = nil
---@type Label|nil
local bodyLabel_ = nil
---@type Panel|nil
local btnRow_ = nil
---@type Button|nil
local okBtn_ = nil
---@type Button|nil
local cancelBtn_ = nil

local ARM_DELAY = Ember.CLICK_LOCK
local armTimer_ = 0.0

--- 构建 confirm 容器（UIApp.Init 调用一次，层级最高）
---@param parent Panel
function Confirm.Mount(parent)
    titleLabel_ = UI.Label {
        text = "", fontSize = Ember.FONT.h2, fontWeight = "bold",
        fontColor = Ember.Color("ASH_100"), textAlign = "center",
    }
    bodyLabel_ = UI.Label {
        text = "", fontSize = Ember.FONT.body, lineHeight = 1.5,
        fontColor = Ember.Color("ASH_300"), textAlign = "center",
        whiteSpace = "normal", maxLines = 6,
    }
    btnRow_ = UI.Panel {
        flexDirection = "row", gap = 12, justifyContent = "center",
        marginTop = 6,
    }
    panel_ = UI.Panel {
        width = 420, padding = 20, borderRadius = Ember.SIZE.RADIUS_PANEL,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 250),
        borderWidth = 1, borderColor = Ember.Color("ASH_600"),
        flexDirection = "column", gap = 10, pointerEvents = "auto",
        children = { titleLabel_, bodyLabel_, btnRow_ },
    }
    overlay_ = UI.Panel {
        position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
        width = "100%", height = "100%",
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 168),
        justifyContent = "center", alignItems = "center",
        visible = false, pointerEvents = "auto",
        children = { panel_ },
    }
    parent:AddChild(overlay_)
end

--- 入队一条确认（同一时刻只显示一个，其余排队）
---@param spec ConfirmSpec
function Confirm.Enqueue(spec)
    if not spec or not spec.title then return end
    queue_[#queue_ + 1] = spec
    if not showing_ then Confirm.ShowNext() end
end

--- 显示队列下一条（无则收起）
function Confirm.ShowNext()
    if not overlay_ then return end

    if showing_ then
        local finished = showing_
        showing_ = nil
        table.remove(queue_, 1)
        if finished.onCancel then finished.onCancel() end
    end

    local spec = queue_[1]
    if not spec then
        overlay_:SetVisible(false)
        return
    end
    showing_ = spec
    armTimer_ = spec.danger and ARM_DELAY or 0.0

    if titleLabel_ then titleLabel_:SetText(spec.title) end
    if bodyLabel_ then
        bodyLabel_:SetText(spec.body or "")
        bodyLabel_:SetVisible((spec.body or "") ~= "")
    end

    if btnRow_ then
        btnRow_:ClearChildren()

        local danger = spec.danger == true
        cancelBtn_ = UI.Button {
            text = spec.cancelText or "取消",
            width = 140, height = 44, variant = "secondary",
            fontSize = Ember.FONT.body,
            onClick = function()
                if showing_ ~= spec then return end
                Confirm.ShowNext()
            end,
        }
        okBtn_ = UI.Button {
            text = spec.okText or "确认",
            width = 140, height = 44,
            variant = danger and "danger" or "primary",
            fontSize = Ember.FONT.body,
            onClick = function()
                if showing_ ~= spec then return end
                if armTimer_ > 0 then
                    -- 危险按钮延迟亮起期间点击无效，避免误触
                    return
                end
                local done = showing_
                showing_ = nil
                table.remove(queue_, 1)
                overlay_:SetVisible(false)
                if done.onOk then done.onOk() end
                Confirm.ShowNext()
            end,
        }
        if armTimer_ > 0 then okBtn_:SetDisabled(true) end
        btnRow_:AddChild(cancelBtn_)
        btnRow_:AddChild(okBtn_)
    end

    overlay_:SetVisible(true)
end

---@param dt number
function Confirm.Update(dt)
    if not showing_ or armTimer_ <= 0 then return end
    armTimer_ = math.max(0, armTimer_ - dt)
    if armTimer_ <= 0 and okBtn_ then
        okBtn_:SetDisabled(false)
    end
end

---@return boolean
function Confirm.IsShowing()
    return showing_ ~= nil
end

--- 队列深度（含正在显示的一条）
---@return integer
function Confirm.Count()
    return #queue_
end

--- 清空（切换模式时用）
function Confirm.Clear()
    queue_ = {}
    showing_ = nil
    if overlay_ then overlay_:SetVisible(false) end
end

return Confirm