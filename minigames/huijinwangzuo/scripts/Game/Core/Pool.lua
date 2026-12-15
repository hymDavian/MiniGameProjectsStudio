-- ============================================================================
-- 通用对象池（仅用于确实高频分配的对象）
--
-- YAGNI：不预设 actor 池；当前单位是装载期一次性创建、死亡保留尸体，
-- 没有反复创建/销毁的 churn。本池用于导航流场等每帧可重算的缓冲区。
-- ============================================================================

---@class Pool
---@field factory fun(): table
---@field reset (fun(obj: table))|nil
---@field free table[]
local Pool = {}
Pool.__index = Pool

---@param factory fun(): table
---@param reset (fun(obj: table))|nil
---@return Pool
function Pool.New(factory, reset)
    ---@type Pool
    local o = { factory = factory, reset = reset, free = {} }
    return setmetatable(o, Pool)
end

--- 取一个对象（池空时调用 factory）
---@return table
function Pool:Acquire()
    local n = #self.free
    if n > 0 then
        ---@type table
        local obj = self.free[n]
        self.free[n] = nil
        return obj
    end
    ---@type table
    local obj = self.factory()
    return obj
end

--- 归还一个对象（先 reset 再入池）
---@param obj table|nil
function Pool:Release(obj)
    if not obj then return end
    if self.reset then self.reset(obj) end
    self.free[#self.free + 1] = obj
end

--- 当前空闲数量（调试用）
---@return integer
function Pool:FreeCount()
    return #self.free
end

return Pool
