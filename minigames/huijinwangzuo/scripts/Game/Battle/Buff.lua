-- ============================================================================
-- Buff 系统（GDD 5.4）
--
-- Buff 也是技能宿主，可周期性触发 Effect。
-- 属性修饰通过 Unit:AddModifier 实现（复用已有的修饰器栈）。
-- ============================================================================

local TableUtil = require("Game.Core.TableUtil")

local Buff = {}

---@class BuffDef
---@field id string
---@field name string
---@field duration number
---@field maxStacks integer
---@field stackMode string      refresh / stack
---@field modifiers table|nil   { armor = -25 }
---@field tickInterval number|nil
---@field tickEffects table[]|nil
---@field stateFlags table|nil  { STUNNED = true }

---@type table<string, BuffDef>
local defs_ = {}

--- 按当前层数重写该 Buff 的属性修饰（先回滚再施加，保持与 stacks 同步）
--- 覆盖：首次施加、叠层、刷新、驱散、自然到期五条路径
---@param unit Unit
---@param b table Buff 实例（id/def/stacks/remaining）
local function SyncModifiers(unit, b)
    local src = "buff:" .. b.id
    unit:RemoveModifiersBySource(src)
    if b.def.modifiers then
        for stat, val in pairs(b.def.modifiers) do
            unit:AddModifier(stat, val * b.stacks, b.remaining, src)
        end
    end
end

--- 注册 Buff 定义
---@param def BuffDef
function Buff.Register(def)
    defs_[def.id] = def
end

--- 施加 Buff
---@param unit table 目标单位
---@param buffId string
---@param opts table|nil { duration, stacks, source }
function Buff.Apply(unit, buffId, opts)
    local def = defs_[buffId]
    if not def then
        print("[Buff] 未定义: " .. tostring(buffId))
        return
    end
    opts = opts or {}

    unit._buffs = unit._buffs or {}

    -- 已有同名 Buff
    local existing = nil
    for _, b in ipairs(unit._buffs) do
        if b.id == buffId then existing = b; break end
    end

    local dur = opts.duration or def.duration
    local stacks = opts.stacks or 1

    if existing then
        if def.stackMode == "stack" then
            existing.stacks = math.min(def.maxStacks or 1, existing.stacks + stacks)
        end
        existing.remaining = math.max(existing.remaining, dur)
        SyncModifiers(unit, existing)
        return
    end

    local b = {
        id = buffId,
        def = def,
        remaining = dur,
        stacks = math.min(def.maxStacks or 1, stacks),
        tickTimer = def.tickInterval or 0,
        source = opts.source,
    }
    table.insert(unit._buffs, b)
    SyncModifiers(unit, b)
end

--- 每帧更新单位的 Buff
---@param unit table
---@param dt number
function Buff.Update(unit, dt)
    if not unit._buffs then return end

    for i = #unit._buffs, 1, -1 do
        local b = unit._buffs[i]
        b.remaining = b.remaining - dt

        -- 周期触发
        if b.def.tickInterval and b.def.tickEffects then
            b.tickTimer = b.tickTimer - dt
            if b.tickTimer <= 0 then
                b.tickTimer = b.def.tickInterval
                local Effect = require("Game.Battle.Effect")
                for _, e in ipairs(b.def.tickEffects) do
                    local scaled = TableUtil.Copy(e)
                    scaled.base = (e.base or 0) * b.stacks
                    Effect.Execute(scaled, {
                        caster = b.source or unit,
                        target = unit,
                        targets = { unit },
                        skill = nil,
                    })
                end
            end
        end

        if b.remaining <= 0 then
            unit:RemoveModifiersBySource("buff:" .. b.id)   -- 与 Buff 条目同步消失，消除双通道漂移
            table.remove(unit._buffs, i)
        end
    end
end

--- 是否有某个 Buff
---@param unit table
---@param buffId string
---@return boolean
function Buff.Has(unit, buffId)
    if not unit._buffs then return false end
    for _, b in ipairs(unit._buffs) do
        if b.id == buffId then return true end
    end
    return false
end

--- 移除某个 Buff（Boss 阶段换 Buff 用）
---@param unit table
---@param buffId string
---@return boolean removed
function Buff.Remove(unit, buffId)
    if not unit._buffs then return false end
    for i = #unit._buffs, 1, -1 do
        if unit._buffs[i].id == buffId then
            unit:RemoveModifiersBySource("buff:" .. buffId)
            table.remove(unit._buffs, i)
            return true
        end
    end
    return false
end

--- 驱散
---@param unit table
---@param count integer
function Buff.Cleanse(unit, count)
    if not unit._buffs then return end
    local removed = 0
    for i = #unit._buffs, 1, -1 do
        local b = unit._buffs[i]
        if b.def.dispellable ~= false then
            unit:RemoveModifiersBySource("buff:" .. b.id)   -- 驱散立即恢复属性
            table.remove(unit._buffs, i)
            removed = removed + 1
            if removed >= count then break end
        end
    end
end

--- 清空全部 Buff
---@param unit Unit
function Buff.ClearAll(unit)
    if unit._buffs then
        for _, b in ipairs(unit._buffs) do
            unit:RemoveModifiersBySource("buff:" .. b.id)
        end
    end
    unit._buffs = {}
end

---@param id string
---@return BuffDef|nil
function Buff.GetDef(id)
    return defs_[id]
end

return Buff