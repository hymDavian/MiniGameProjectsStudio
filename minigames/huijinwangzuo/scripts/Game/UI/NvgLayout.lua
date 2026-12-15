-- ============================================================================
-- 自定义 Panel.Render 时取绝对布局（与 urhox-libs/UI Widget API 一致）
-- ============================================================================

---@class AbsoluteLayoutRect
---@field x number
---@field y number
---@field w number
---@field h number

---@class LayoutWidget
---@field GetAbsoluteLayout fun(self: LayoutWidget): AbsoluteLayoutRect

local NvgLayout = {}

---@param widget Panel|LayoutWidget
---@return AbsoluteLayoutRect
function NvgLayout.Abs(widget)
    ---@cast widget LayoutWidget
    return widget:GetAbsoluteLayout()
end

return NvgLayout