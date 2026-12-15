-- ============================================================================
-- 隐藏目标判定（GDD 7.6 三级目标体系）
--
-- 地图数据用 condition / revealOn 声明隐藏目标，本模块负责判定并回调 Quest。
-- 只有「没做什么」类条件（killCountMax）会在胜利时统一结算，避免开局即达成。
--
-- condition:
--   rescuedMin    { count }        救援人数达到 N
--   killCountMax  { tag, max }     击杀某类单位不超过 N（checkAt="victory"）
--   followerDeathsMax { max }      随从倒地次数不超过 N（checkAt="victory"）
--   flagEquals    { flag, value }  剧情 flag 等于指定值
--   zonesHeldMin  { min }          守住区域数达到 N（checkAt="victory"）
--   inspect       { objectId }     交互过某个物体
-- revealOn:
--   never                         永不主动揭示（结算时见）
--   onRegionEnter { x, z, radius } 英雄进入区域
--   onKillCount   { tag, count }   击杀某类单位达到 N
-- ============================================================================

local HiddenTask = {}

---@class HiddenCtx
---@field killCount fun(tag: string): integer
---@field rescued fun(): integer
---@field followerDeaths fun(): integer
---@field flag fun(name: string): any
---@field zonesHeld fun(): integer
---@field inspected fun(objectId: string): boolean
---@field heroPos fun(): Vector3|nil
---@field isRevealed fun(id: string): boolean
---@field isCompleted fun(id: string): boolean
---@field reveal fun(id: string)
---@field complete fun(def: table)

---@type table[]
local defs_ = {}

---@param defs table[]
function HiddenTask.Load(defs)
    defs_ = defs or {}
end

---@param def table
---@param ctx HiddenCtx
---@return boolean
local function ConditionMet(def, ctx)
    local c = def.condition
    if not c then return false end
    if c.type == "rescuedMin" then
        return ctx.rescued() >= (c.count or 1)
    elseif c.type == "killCountMax" then
        return ctx.killCount(c.tag or "") <= (c.max or 0)
    elseif c.type == "followerDeathsMax" then
        return ctx.followerDeaths() <= (c.max or 0)
    elseif c.type == "flagEquals" then
        return ctx.flag(c.flag or "") == c.value
    elseif c.type == "zonesHeldMin" then
        return ctx.zonesHeld() >= (c.min or 0)
    elseif c.type == "inspect" then
        return ctx.inspected(c.objectId or "")
    end
    return false
end

---@param def table
---@param ctx HiddenCtx
---@return boolean
local function RevealMet(def, ctx)
    local r = def.revealOn
    if not r then return false end
    if r.type == "never" then return false end
    if r.type == "onKillCount" then
        return ctx.killCount(r.tag or "") >= (r.count or 1)
    end
    if r.type == "onRegionEnter" then
        local pos = ctx.heroPos()
        if not pos then return false end
        local dx, dz = pos.x - (r.x or 0), pos.z - (r.z or 0)
        return dx * dx + dz * dz <= (r.radius or 3) ^ 2
    end
    return false
end

--- 每帧：揭示 + 非胜利结算条件
---@param ctx HiddenCtx
function HiddenTask.Update(ctx)
    for _, def in ipairs(defs_) do
        if not ctx.isRevealed(def.id) and RevealMet(def, ctx) then
            ctx.reveal(def.id)
        end
        local c = def.condition
        if not ctx.isCompleted(def.id) and not (c and c.checkAt == "victory") then
            if ConditionMet(def, ctx) then ctx.complete(def) end
        end
    end
end

--- 胜利结算前：统一评估「没做什么」类条件
---@param ctx HiddenCtx
function HiddenTask.EvaluateVictory(ctx)
    for _, def in ipairs(defs_) do
        local c = def.condition
        if c and c.checkAt == "victory" and not ctx.isCompleted(def.id) then
            if ConditionMet(def, ctx) then ctx.complete(def) end
        end
    end
end

return HiddenTask
