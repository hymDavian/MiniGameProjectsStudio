-- ============================================================================
-- 遗物局内应用（GDD 14.4）
--
-- 进图时按装配槽把遗物被动挂到英雄单位上：
--   aura         周期对半径内目标施加属性修饰（targetFilter = "enemy"|"ally"）
--   onAttackHit  普攻命中概率叠 Buff（走 Unit:TryAttack 的 OnAttackHit 钩子）
--   onSkillCast  施法成功概率触发效果（走 Skill.Cast 的 OnSkillCast 钩子）
--   damageAmplify 条件性伤害加成（走 Unit:TakeDamage 的 _bonusHooks）
--   onKillReset  击杀满足条件的目标时刷新指定技能冷却（OnKill 钩子）
--   onKill       击杀满足条件的目标时执行一组 Effect（OnKill 钩子）
-- modifiers 词条直接走 Unit:AddModifier（source = "relic:<id>"）。
-- ============================================================================

local Targeting = require("Game.Battle.Targeting")
local Skill = require("Game.Battle.Skill")
local Buff = require("Game.Battle.Buff")
local Effect = require("Game.Battle.Effect")
local UnitRegistry = require("Game.Battle.UnitRegistry")
local RNG = require("Game.Core.RNG")
local RelicData = require("Game.Data.Relics")

local Relic = {}

--- 条件判定：目标某属性低于阈值
---@param cond table|nil { stat, below }
---@param target Unit
---@return boolean
local function ConditionMet(cond, target)
    if not cond then return true end
    local v = target:GetStat(cond.stat or "armor")
    return v < (cond.below or 0)
end

--- 把一张被动表挂到单位（遗物与天赋共用同一 schema）
---@param unit Unit
---@param source string 归属标识（"relic:xxx" / "talent:xxx"）
---@param passives table[]
function Relic.AttachPassives(unit, source, passives)
    for _, p in ipairs(passives or {}) do
        if p.type == "onAttackHit" then
            local prev = unit.OnAttackHit
            unit.OnAttackHit = function(self, target, dealt)
                if prev then prev(self, target, dealt) end
                if RNG.Next() >= (p.chance or 1.0) then return end
                if target and target.alive then
                    Buff.Apply(target, p.buffId, { stacks = p.stacks or 1, duration = p.duration, source = unit })
                end
            end
        elseif p.type == "onSkillCast" then
            local prev = unit.OnSkillCast
            unit.OnSkillCast = function(self, skillId)
                if prev then prev(self, skillId) end
                if RNG.Next() < (p.chance or 1.0) then
                    -- 效果默认作用于施法者自身（self-buff 类被动）
                    Effect.ExecuteAll(p.effects or {}, {
                        caster = self, target = self, targets = { self },
                        skill = Skill.GetDef(skillId) --[[@as table]],
                    })
                end
            end
        elseif p.type == "damageAmplify" then
            unit:AddBonusHook(source, function(self, target)
                if ConditionMet(p.condition, target) then return p.multiplier or 0 end
                return 0
            end)
        elseif p.type == "onKillReset" then
            local prev = unit.OnKill
            unit.OnKill = function(self, target)
                if prev then prev(self, target) end
                if target and ConditionMet(p.condition, target) then
                    Skill.ResetCooldown(self, p.skillId)
                end
            end
        elseif p.type == "onKill" then
            local prev = unit.OnKill
            unit.OnKill = function(self, target)
                if prev then prev(self, target) end
                if not target or not ConditionMet(p.condition, target) then return end
                -- 目标已死亡，不能作为效果目标：按效果类型重新解析
                --   radius > 0        → 对尸体周围敌对生效（范围爆破类）
                --   damage 无 radius  → 取尸体附近最近的敌对（连锁/余烬类）
                --   其余              → 作用于施法者自身（回复/增益类）
                local all = UnitRegistry.Alive()
                for _, e in ipairs(p.effects or {}) do
                    local targets
                    if p.radius and p.radius > 0 then
                        targets = Targeting.HostilesInRadius(
                            self.faction, target.pos, all, p.radius)
                    elseif e.type == "damage" then
                        local near = Targeting.NearestHostile(
                            self.faction, target.pos, all, p.searchRadius or 6.0)
                        targets = near and { near } or {}
                    else
                        targets = { self }
                    end
                    Effect.Execute(e, {
                        caster = self, target = targets[1],
                        targets = targets, skill = nil,
                    })
                end
            end
        elseif p.type == "aura" then
            -- 记录到运行时状态，Relic.Update 周期驱动
            unit._relicAuras = unit._relicAuras or {}
            unit._relicAuras[#unit._relicAuras + 1] = {
                source = source, radius = p.radius, stat = p.stat,
                value = p.value, interval = p.interval or 2.0,
                duration = p.duration or 2.0,
                targetFilter = p.targetFilter or "enemy",
                timer = 0,
            }
        else
            print("[Relic] 未知被动类型: " .. tostring(p.type))
        end
    end
end

--- 把一件遗物挂到单位
---@param unit Unit
---@param def RelicDef
local function AttachRelic(unit, def)
    Relic.AttachPassives(unit, "relic:" .. def.id, def.passives)
end

--- 进图装配：应用全部遗物（词条 + 被动）
---@param unit Unit
---@param relicIds string[]
function Relic.ApplyToUnit(unit, relicIds)
    for _, id in ipairs(relicIds or {}) do
        local def = RelicData.Get(id)
        if def then
            unit:AddPermanentModifiers(def.modifiers, "relic:" .. id)
            AttachRelic(unit, def)
        else
            print("[Relic] 未定义遗物: " .. tostring(id))
        end
    end
end

--- 每帧驱动光环
---@param unit Unit
---@param dt number
---@param units Unit[] 候选（全体存活单位，按 targetFilter 在内部分流）
function Relic.Update(unit, dt, units)
    if not unit or not unit._relicAuras or not unit.alive then return end
    for _, aura in ipairs(unit._relicAuras) do
        aura.timer = aura.timer - dt
        if aura.timer <= 0 then
            aura.timer = aura.interval
            local targets
            if aura.targetFilter == "ally" then
                targets = Targeting.AlliesInRadius(
                    unit.faction, unit.pos, units, aura.radius, unit)
            else
                targets = Targeting.HostilesInRadius(
                    unit.faction, unit.pos, units, aura.radius)
            end
            for _, t in ipairs(targets) do
                t:AddModifier(aura.stat, aura.value, aura.duration, "aura:" .. aura.source)
            end
        end
    end
end

return Relic
