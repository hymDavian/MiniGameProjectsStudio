-- ============================================================================
-- 种子随机（GDD 16.2 ④ 确定性随机）
--
-- 战斗与生成相关的随机（暴击、掉落、混战撒点）统一走这里。
-- 每局开始 Seed() 一次：单机缺省用系统时间，联机/回放时传固定种子即可复现。
-- 纯表现层的抖动可继续用 math.random，不参与同步。
-- ============================================================================

local RNG = {}

local M32 = 0xFFFFFFFF
---@type integer
local a_ = 1

--- 设定种子（每局开始调用一次）
---@param seed integer|nil 缺省用系统时间
function RNG.Seed(seed)
    a_ = (seed or os.time()) % 2147483647
    if a_ <= 0 then a_ = a_ + 2147483646 end
end

--- 取一个 [0, 1) 随机数（mulberry32）
---@return number
function RNG.Next()
    a_ = (a_ + 0x6D2B79F5) & M32
    local t = a_
    t = t ~ (t >> 15)
    t = (t * (t | 1)) & M32
    local u = ((t ~ (t >> 7)) * (t | 61)) & M32
    t = (t ~ (t + u)) & M32
    t = t ~ (t >> 14)
    return t / 4294967296.0
end

--- [min, max] 闭区间整数
---@param min integer
---@param max integer
---@return integer
function RNG.Int(min, max)
    return min + math.floor(RNG.Next() * (max - min + 1))
end

--- 概率判定
---@param p number 0~1
---@return boolean
function RNG.Chance(p)
    return RNG.Next() < p
end

return RNG
