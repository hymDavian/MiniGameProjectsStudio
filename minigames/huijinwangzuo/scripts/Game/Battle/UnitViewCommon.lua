-- ============================================================================
-- 单位表现公共协议（CharacterView / BeastView 继承用）
--
-- 两个 View 类通过 setmetatable(类表, { __index = UnitViewCommon }) 挂载，
-- 实例方法查找链：实例 → 类表 → UnitViewCommon。
-- 姿态计算由各 View 自己实现，本模块只收口状态机方法。
-- ============================================================================

local UnitViewCommon = {}

--- 设置移动强度（0 静止，1 全速）
---@param self table
---@param loco number
function UnitViewCommon.SetLocomotion(self, loco)
    self.loco = math.max(0, math.min(1, loco))
end

--- 触发一次性动作
---@param self table
---@param kind string attack / cast
function UnitViewCommon.PlayAction(self, kind)
    if self.dead then return end
    self.action = kind
    self.actionTime = 0.0
end

--- 设置死亡（进入/退出倒地姿态；重复设置无副作用）
---@param self table
---@param dead boolean
function UnitViewCommon.SetDead(self, dead)
    if dead and not self.dead then
        self.dead = true
        self.dieTime = 0.0
        self.action = nil
    elseif not dead then
        self.dead = false
        self.dieTime = 0.0
    end
end

return UnitViewCommon
