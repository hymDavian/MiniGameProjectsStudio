-- ============================================================================
-- Effect 注册表（GDD 5.1）
--
-- Effect 是原子操作。技能只描述"何时、对谁、怎么表现"，Effect 描述"世界发生了什么"。
-- 物品、天赋、Buff、建筑炮台全部复用同一套 Effect。
-- ============================================================================

local Effect = {}

---@class EffectContext
---@field caster table      施法者（Unit 或带 unit 字段的对象）
---@field target table|nil  主目标
---@field targets table[]   所有受影响目标（AOE 时多个）
---@field skill table       技能定义

---@type table<string, fun(ctx: EffectContext, def: table): boolean>
local handlers_ = {}

--- 注册一个 Effect 类型
---@param name string
---@param fn fun(ctx: EffectContext, def: table)
function Effect.Register(name, fn)
    handlers_[name] = fn
end

--- 执行单个 Effect
---@param def table  { type = "damage", ... }
---@param ctx EffectContext
---@return boolean ok
function Effect.Execute(def, ctx)
    local fn = handlers_[def.type]
    if not fn then
        print("[Effect] 未知类型: " .. tostring(def.type))
        return false
    end
    local ok, err = pcall(fn, ctx, def)
    if not ok then
        print("[Effect] 执行失败 " .. def.type .. ": " .. tostring(err))
    end
    return ok
end

--- 执行一组 Effect
---@param defs table[]
---@param ctx EffectContext
function Effect.ExecuteAll(defs, ctx)
    for _, d in ipairs(defs) do
        Effect.Execute(d, ctx)
    end
end

-- ============================================================================
-- 内置 Effect 类型
-- ============================================================================

--- 伤害
--- def: { type="damage", element="physical"|"magic", base=90, spScale=0.8 }
Effect.Register("damage", function(ctx, def)
    local caster = ctx.caster
    local targets = ctx.targets or { ctx.target }

    -- 伤害基数 = 固定值 + 法强/攻击力缩放
    local base = def.base or 0
    if def.spScale then
        base = base + caster:GetStat("sp") * def.spScale
    end
    if def.atkScale then
        base = base + caster:GetStat("atk") * def.atkScale
    end

    for _, t in ipairs(targets) do
        if t and t.alive then
            t:TakeDamage(base, def.element or "magic", caster)
        end
    end
end)

--- 治疗
Effect.Register("heal", function(ctx, def)
    local caster = ctx.caster
    local targets = ctx.targets or { ctx.target }
    local amount = def.base or 0
    if def.spScale and caster.sp then
        amount = amount + caster:GetStat("sp") * def.spScale
    end
    for _, t in ipairs(targets) do
        if t and t.alive then t:Heal(amount) end
    end
end)

--- 施加 Buff
--- def: { type="applyBuff", buffId="burn", duration=4, stacks=1 }
Effect.Register("applyBuff", function(ctx, def)
    local targets = ctx.targets or { ctx.target }
    local Buff = require("Game.Battle.Buff")
    for _, t in ipairs(targets) do
        if t and t.alive then
            Buff.Apply(t, def.buffId, {
                duration = def.duration,
                stacks = def.stacks or 1,
                source = ctx.caster,
            })
        end
    end
end)

--- 修改属性（含减甲）
--- def: { type="modifyStat", stat="armor", value=-25, duration=6 }
Effect.Register("modifyStat", function(ctx, def)
    local targets = ctx.targets or { ctx.target }
    for _, t in ipairs(targets) do
        if t and t.alive then
            t:AddModifier(def.stat, def.value, def.duration or 5.0, "skill")
        end
    end
end)

--- 驱散
Effect.Register("cleanse", function(ctx, def)
    local Buff = require("Game.Battle.Buff")
    local targets = ctx.targets or { ctx.target }
    for _, t in ipairs(targets) do
        if t then Buff.Cleanse(t, def.count or 1) end
    end
end)

--- 位移：以施法者为参照推/拉目标
--- def: { type="displace", mode="push"|"pull", distance=3 }
--- 玩家节点的位置由 Player.SetPosition 同步，否则下一帧会被输入驱动覆盖
local function ApplyDisplace(ctx, def, mode)
    local caster = ctx.caster --[[@as Unit]]
    local targets = ctx.targets or { ctx.target }
    local dist = def.distance or 3.0
    for _, raw in ipairs(targets) do
        local t = raw --[[@as Unit]]
        if t and t.alive and t ~= caster then
            ---@type Vector3
            local dir = t.pos - caster.pos
            if mode == "pull" then dir = caster.pos - t.pos end
            if dir:Length() > 0.001 then
                t:Displace(dir:Normalized() * dist)
                if t.isPlayer then
                    require("Game.Battle.Player").SetPosition(t.pos)
                end
            end
        end
    end
end

Effect.Register("displace", function(ctx, def)
    ApplyDisplace(ctx, def, def.mode or "push")
end)

--- 击退（displace 的固定 push 别名）
Effect.Register("knockback", function(ctx, def)
    ApplyDisplace(ctx, def, "push")
end)

--- 眩晕 / 定身：走 Buff.stateFlags，Unit:HasState 统一消费
--- def: { type="stun", duration=1.5 }
Effect.Register("stun", function(ctx, def)
    local Buff = require("Game.Battle.Buff")
    local targets = ctx.targets or { ctx.target }
    for _, t in ipairs(targets) do
        if t and t.alive then
            Buff.Apply(t, "stun", { duration = def.duration or 1.5, source = ctx.caster })
        end
    end
end)

--- def: { type="root", duration=2.0 }
Effect.Register("root", function(ctx, def)
    local Buff = require("Game.Battle.Buff")
    local targets = ctx.targets or { ctx.target }
    for _, t in ipairs(targets) do
        if t and t.alive then
            Buff.Apply(t, "root", { duration = def.duration or 2.0, source = ctx.caster })
        end
    end
end)

return Effect