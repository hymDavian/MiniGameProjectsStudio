-- ============================================================================
-- 轻量性能采样（验收/调优用，不参与玩法）
--
-- 记录平均帧时间、最差帧、超预算帧比例与单位数量。
-- 不做分线程/引擎 profiler 替代品，只提供内容放量时的基本预算观测。
-- ============================================================================

local Perf = {}

Perf.BUDGET_MS = 1000.0 / 60.0   -- 60 FPS 预算

local ALPHA = 0.05               -- 滑动平均权重

local avg_ = 0.0
local worst_ = 0.0
local over_ = 0
local frames_ = 0
local units_ = 0

--- 每帧采样
---@param dt number 秒
---@param totalUnits integer|nil 本帧逻辑单位数
function Perf.Frame(dt, totalUnits)
    if dt and dt > 0 then
        avg_ = (avg_ == 0.0) and dt or (avg_ * (1 - ALPHA) + dt * ALPHA)
        if dt > worst_ then worst_ = dt end
        frames_ = frames_ + 1
        if dt * 1000.0 > Perf.BUDGET_MS then over_ = over_ + 1 end
    end
    if totalUnits then units_ = totalUnits end
end

--- 重置采样（切图时调用）
function Perf.Reset()
    avg_, worst_, over_, frames_, units_ = 0.0, 0.0, 0, 0, 0
end

--- 当前快照
---@return { avgMs: number, fps: number, worstMs: number, overBudgetPct: number, frames: integer, units: integer }
function Perf.Snapshot()
    return {
        avgMs = avg_ * 1000.0,
        fps = (avg_ > 0) and (1.0 / avg_) or 0.0,
        worstMs = worst_ * 1000.0,
        overBudgetPct = (frames_ > 0) and (over_ / frames_ * 100.0) or 0.0,
        frames = frames_,
        units = units_,
    }
end

return Perf
