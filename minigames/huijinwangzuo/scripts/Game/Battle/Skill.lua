-- ============================================================================
-- 技能系统（GDD 5.2 / 5.5）
--
-- 三层结构：Skill（条件/目标/表现）→ Effect（原子操作）
-- 自动施法：过滤 → 条件 → 评分，取最高分释放
-- 三态开关：自动 / 手动 / 关闭
-- ============================================================================

local Effect = require("Game.Battle.Effect")
local Targeting = require("Game.Battle.Targeting")
local Faction = require("Game.Battle.Faction")

local Skill = {}

Skill.AUTO = "auto"
Skill.MANUAL = "manual"
Skill.OFF = "off"

---@class SkillDef
---@field id string
---@field name string
---@field targeting string   single_enemy / single_ally / self / ground_aoe / ally_aoe
---@field range number
---@field cooldown number
---@field manaCost number
---@field aoeRadius number|nil  ground_aoe / ally_aoe 的作用半径（默认 4 / 5）
---@field effects table[]
---@field autoCast table|nil { enabled, priority, conditions }

---@type table<string, SkillDef>
local defs_ = {}

--- 施法状态（每个单位独立）
---@type table<integer, table<string, string>>
local modes_ = {}
---@type table<integer, table<string, number>>
local cooldowns_ = {}

--- 全局节流（GDD 5.5）：按单位 id 计令牌，互不影响
local AUTO_CAST_BUDGET = 2.0      -- 每秒最多自动施法次数
---@type table<integer, number>
local autoCastTokens_ = {}
--- 手动施法保护：按单位隔离（同一技能不同单位互不干扰）
---@type table<integer, table<string, number>>
local lastManualCast_ = {}

--- 统计
Skill.stats = { autoCasts = 0, manualCasts = 0, lastScore = 0, lastSkill = "" }

-- ============================================================================
-- 定义与初始化
-- ============================================================================

--- 注册技能
---@param def SkillDef
function Skill.Register(def)
    defs_[def.id] = def
end

--- 给单位装备技能
---@param unit Unit
---@param skillIds string[]
function Skill.Attach(unit, skillIds)
    unit._skills = {}
    modes_[unit.id] = {}
    cooldowns_[unit.id] = {}
    for _, id in ipairs(skillIds) do
        if defs_[id] then
            table.insert(unit._skills, id)
            modes_[unit.id][id] = Skill.AUTO
            cooldowns_[unit.id][id] = 0
        else
            print("[Skill] 未定义技能: " .. tostring(id))
        end
    end
end

--- 追加一个技能（保留已有技能，物品进出用）
---@param unit Unit
---@param skillId string
---@param mode string|nil 缺省手动（物品技能不参与自动施法）
---@return boolean
function Skill.Grant(unit, skillId, mode)
    if not defs_[skillId] then
        print("[Skill] 未定义技能: " .. tostring(skillId))
        return false
    end
    if not unit._skills then unit._skills = {} end
    for _, id in ipairs(unit._skills) do
        if id == skillId then return true end
    end
    modes_[unit.id] = modes_[unit.id] or {}
    cooldowns_[unit.id] = cooldowns_[unit.id] or {}
    table.insert(unit._skills, skillId)
    modes_[unit.id][skillId] = mode or Skill.MANUAL
    cooldowns_[unit.id][skillId] = 0
    return true
end

--- 移除一个技能
---@param unit Unit
---@param skillId string
function Skill.Detach(unit, skillId)
    if not unit._skills then return end
    for i, id in ipairs(unit._skills) do
        if id == skillId then
            table.remove(unit._skills, i)
            break
        end
    end
    if modes_[unit.id] then modes_[unit.id][skillId] = nil end
    if cooldowns_[unit.id] then cooldowns_[unit.id][skillId] = nil end
    if lastManualCast_[unit.id] then lastManualCast_[unit.id][skillId] = nil end
end

--- 清空单位的全部技能与运行时状态（关卡 teardown 用）
--- 模块级状态表按 unit.id 索引且 id 跨局递增，不整体清理会滞留旧单位条目
---@param unit Unit
function Skill.DetachAll(unit)
    if not unit then return end
    unit._skills = {}
    modes_[unit.id] = nil
    cooldowns_[unit.id] = nil
    autoCastTokens_[unit.id] = nil
    lastManualCast_[unit.id] = nil
end

--- 设置技能施法模式
---@param unit Unit
---@param skillId string
---@param mode string
function Skill.SetMode(unit, skillId, mode)
    if not modes_[unit.id] then return end
    modes_[unit.id][skillId] = mode
end

---@param unit Unit
---@param skillId string
---@return string
function Skill.GetMode(unit, skillId)
    if not modes_[unit.id] then return Skill.AUTO end
    return modes_[unit.id][skillId] or Skill.AUTO
end

--- 冷却剩余
---@param unit Unit
---@param skillId string
---@return number
function Skill.GetCooldown(unit, skillId)
    if not cooldowns_[unit.id] then return 0 end
    return cooldowns_[unit.id][skillId] or 0
end

--- 立即结束冷却（遗物 onKillReset 用）
---@param unit Unit
---@param skillId string
function Skill.ResetCooldown(unit, skillId)
    if cooldowns_[unit.id] then
        cooldowns_[unit.id][skillId] = 0
    end
end

-- ============================================================================
-- 每帧更新
-- ============================================================================

---@param unit Unit
---@param dt number
function Skill.Update(unit, dt)
    local cds = cooldowns_[unit.id]
    if cds then
        for id, cd in pairs(cds) do
            if cd > 0 then cds[id] = math.max(0, cd - dt) end
        end
    end

    -- 节流令牌（按单位）
    local tok = autoCastTokens_[unit.id]
    if tok == nil then tok = AUTO_CAST_BUDGET end
    autoCastTokens_[unit.id] = math.min(AUTO_CAST_BUDGET, tok + AUTO_CAST_BUDGET * dt)

    -- 手动施法保护计时（按单位）
    local lmc = lastManualCast_[unit.id]
    if lmc then
        for id, t in pairs(lmc) do
            local nt = t - dt
            if nt <= 0 then lmc[id] = nil else lmc[id] = nt end
        end
    end
end

-- ============================================================================
-- 施法
-- ============================================================================

--- 检查能否施法（第一层过滤）
---@param unit Unit
---@param skill SkillDef
---@return boolean ok, string|nil reason
---@return boolean ok
---@return string|nil reason dead|stunned|cooldown|mana
function Skill.CanCast(unit, skill)
    if not unit.alive then return false, "dead" end
    -- 眩晕期间无法施法（定身只限制移动，仍可施法）
    if unit.HasState and unit:HasState("STUNNED") then return false, "stunned" end
    if (cooldowns_[unit.id] or {})[skill.id] and cooldowns_[unit.id][skill.id] > 0 then
        return false, "cooldown"
    end
    if skill.manaCost and skill.manaCost > 0 and unit.mp < skill.manaCost then
        return false, "mana"
    end
    return true, nil
end

Skill.FAIL_REASON = {
    dead = "无法行动",
    stunned = "被眩晕",
    cooldown = "冷却中",
    mana = "法力不足",
    no_target = "范围内没有目标",
    no_skill = "未学会该技能",
}

--- 收集目标
---@param unit Unit
---@param skill SkillDef
---@param ctx { enemies: Unit[]|nil, allies: Unit[]|nil, playerUnit: Unit|nil, manual: boolean|nil } 施法上下文
---@return Unit[] targets
local function CollectTargets(unit, skill, ctx)
    local targets = {}

    if skill.targeting == "self" then
        table.insert(targets, unit)
        return targets
    end

    if skill.targeting == "single_enemy" then
        -- 当前锁定的目标，否则找最近的
        -- 手动指定的中立目标（wild）也生效（GDD 8.2）；但自动施法不主动选中立
        local t = unit.target
        if t and t.alive and (t.pos - unit.pos):Length() <= skill.range then
            if ctx.manual or Faction.CanAutoTarget(unit.faction, t.faction) then
                table.insert(targets, t)
            end
            return targets
        end
        local pool = ctx.enemies or {}
        local best
        if ctx.manual then
            best = Targeting.NearestManualOpponent(unit.faction, unit.pos, pool, skill.range)
        else
            best = Targeting.NearestHostile(unit.faction, unit.pos, pool, skill.range)
        end
        if best then table.insert(targets, best) end
        return targets
    end

    if skill.targeting == "single_ally" then
        -- 受伤最重的友军（含施放者）；不主动锁定友军，按缺失生命值选择
        local best = Targeting.MostInjuredAlly(unit, ctx.allies or {}, skill.range)
        if best then table.insert(targets, best) end
        return targets
    end

    if skill.targeting == "ally_aoe" then
        -- 以施法者为中心的友军范围增益
        local radius = skill.aoeRadius or 5.0
        return Targeting.AlliesInRadius(
            unit.faction, unit.pos, ctx.allies or {}, radius, unit)
    end

    if skill.targeting == "ground_aoe" then
        -- 以锁定目标为中心（有效且在射程内），否则最近敌人
        local center = nil
        local locked = unit.target
        if locked and locked.alive and (locked.pos - unit.pos):Length() <= skill.range then
            center = locked.pos
        else
            local pool = ctx.enemies or {}
            local best
            if ctx.manual then
                best = Targeting.NearestManualOpponent(unit.faction, unit.pos, pool, skill.range)
            else
                best = Targeting.NearestHostile(unit.faction, unit.pos, pool, skill.range)
            end
            center = best and best.pos
        end
        if not center then return targets end

        local radius = skill.aoeRadius or 4.0
        local pool = ctx.enemies or {}
        if ctx.manual then
            targets = Targeting.ManualOpponentsInRadius(unit.faction, center, pool, radius)
        else
            targets = Targeting.HostilesInRadius(unit.faction, center, pool, radius)
        end
        return targets
    end

    return targets
end

--- 执行一次施法
---@param unit Unit
---@param skill SkillDef
---@param ctx { enemies: Unit[]|nil, allies: Unit[]|nil, playerUnit: Unit|nil }
---@return boolean success
---@return string|nil failReason
function Skill.Cast(unit, skill, ctx)
    local ok, reason = Skill.CanCast(unit, skill)
    if not ok then return false, reason end

    local targets = CollectTargets(unit, skill, ctx)
    if #targets == 0 and skill.targeting ~= "self" then
        return false, "no_target"      -- 无目标不消耗（GDD 3.4）
    end

    -- 扣资源（未 Attach/Grant 的单位也能安全施法，如调试调用）
    if skill.manaCost then unit.mp = math.max(0, unit.mp - skill.manaCost) end
    cooldowns_[unit.id] = cooldowns_[unit.id] or {}
    cooldowns_[unit.id][skill.id] = skill.cooldown or 0

    -- 执行 Effect
    Effect.ExecuteAll(skill.effects or {}, {
        caster = unit,
        target = targets[1],
        targets = targets,
        skill = skill,
    })

    -- 遗物/天赋 onSkillCast 被动钩子（成功施放后触发）
    if unit.OnSkillCast then unit:OnSkillCast(skill.id) end

    return true, nil
end

-- ============================================================================
-- 自动施法（GDD 5.5 三层决策）
-- ============================================================================

--- 评估技能的施法分数
---@param unit Unit
---@param skill SkillDef
---@param ctx { enemies: Unit[]|nil, allies: Unit[]|nil, playerUnit: Unit|nil }
---@return number score
---@return Unit[] targets
local function ScoreSkill(unit, skill, ctx)
    local auto = skill.autoCast
    if not auto or auto.enabled == false then return -999, {} end

    local targets = CollectTargets(unit, skill, ctx)
    if #targets == 0 then return -999, {} end

    local score = auto.priority or 0
    local selfMaxHp = unit:GetStat("maxHp")

    -- 目标数量加成（每个额外目标 +8）
    score = score + math.max(0, #targets - 1) * 8

    -- 低血量加成（自身血量每低 10% +5）
    local hpPct = unit.hp / math.max(1, selfMaxHp)
    if skill.targeting == "self" and skill.effects then
        for _, e in ipairs(skill.effects) do
            if e.type == "heal" then
                score = score + math.floor((1 - hpPct) * 10) * 5
            end
        end
    end

    -- 友军目标：按最重伤者的缺失生命比例加权（治疗/护盾类）
    local maxMissingPct = 0
    if skill.targeting == "single_ally" or skill.targeting == "ally_aoe" then
        for _, a in ipairs(targets) do
            local amax = a:GetStat("maxHp")
            local m = (amax - a.hp) / math.max(1, amax)
            if m > maxMissingPct then maxMissingPct = m end
        end
        score = score + math.floor(maxMissingPct * 10) * 8
    end

    -- 精英目标加成（仅敌对目标）
    local t = targets[1]
    local isEnemyTarget = skill.targeting == "single_enemy" or skill.targeting == "ground_aoe"
    if isEnemyTarget and t and t.level and t.level >= 2 then
        score = score + 15
    end

    -- 距离惩罚（贴脸放远程技能 -10）
    if isEnemyTarget and t then
        local d = (t.pos - unit.pos):Length()
        if d < skill.range * 0.3 then score = score - 10 end
    end

    -- 条件检查（第二层）
    local cond = auto.conditions
    if cond then
        if cond.minEnemiesInRange and #targets < cond.minEnemiesInRange then
            return -999, {}
        end
        if cond.maxSelfHpPct and hpPct * 100 > cond.maxSelfHpPct then
            return -999, {}
        end
        -- 友军技能：目标缺失生命不足时不浪费（如满血队友不需要治疗）
        if cond.minMissingHpPct and maxMissingPct * 100 < cond.minMissingHpPct then
            return -999, {}
        end
    end

    return score, targets
end

--- 自动施法：选一个最高分的释放
---@param unit Unit
---@param ctx { enemies: Unit[]|nil, allies: Unit[]|nil, playerUnit: Unit|nil }
---@return string|nil castSkillId
function Skill.TryAutoCast(unit, ctx)
    if not unit._skills or #unit._skills == 0 then return nil end
    local tokens = autoCastTokens_[unit.id] or AUTO_CAST_BUDGET
    if tokens < 1.0 then return nil end

    local lmc = lastManualCast_[unit.id]
    local bestSkill, bestScore = nil, -998

    for _, id in ipairs(unit._skills) do
        if Skill.GetMode(unit, id) == Skill.AUTO then
            -- 手动保护：1.5 秒内不重复（按单位）
            if not (lmc and lmc[id]) then
                local skill = defs_[id]
                local canCast = Skill.CanCast(unit, skill)
                if canCast then
                    local score = ScoreSkill(unit, skill, ctx)
                    if score > bestScore then
                        bestSkill, bestScore = skill, score
                    end
                end
            end
        end
    end

    if not bestSkill or bestScore < -900 then return nil end

    local ok = select(1, Skill.Cast(unit, bestSkill, ctx))
    if ok then
        autoCastTokens_[unit.id] = tokens - 1.0
        Skill.stats.autoCasts = Skill.stats.autoCasts + 1
        Skill.stats.lastScore = bestScore
        Skill.stats.lastSkill = bestSkill.name
        return bestSkill.id
    end
    return nil
end

--- 手动施法
---@param unit Unit
---@param skillId string
---@param ctx { enemies: Unit[]|nil, allies: Unit[]|nil, playerUnit: Unit|nil }|nil
---@return boolean ok
---@return string|nil reason
function Skill.CastManual(unit, skillId, ctx)
    local skill = defs_[skillId]
    if not skill then return false, "no_skill" end
    ctx = ctx or {}
    ctx.manual = true
    local ok, reason = Skill.Cast(unit, skill, ctx)
    if ok then
        lastManualCast_[unit.id] = lastManualCast_[unit.id] or {}
        lastManualCast_[unit.id][skillId] = 1.5     -- GDD 5.5：1.5 秒内不自动重复
        Skill.stats.manualCasts = Skill.stats.manualCasts + 1
    end
    return ok, reason
end

---@param id string
---@return SkillDef|nil
function Skill.GetDef(id)
    return defs_[id]
end

---@param unit Unit
---@return string[]
function Skill.GetSkills(unit)
    return unit._skills or {}
end

return Skill