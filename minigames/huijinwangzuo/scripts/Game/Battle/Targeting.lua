-- ============================================================================
-- 索敌（GDD 3.3 / 8.2）
--
-- 收敛此前散在三处的"找最近敌对"：main 自动普攻、Skill 单体/地面 AOE、Enemy AI。
-- 关系过滤统一走 Faction.CanAutoTarget（自动索敌永不选中立/友方）。
-- ============================================================================

local Faction = require("Game.Battle.Faction")

local Targeting = {}

--- 在单位列表中找距 pos 最近、关系为敌对且通过 filter 的单位
---@param faction string 索敌方阵营（决定关系）
---@param pos Vector3 索敌方位置
---@param units Unit[] 候选单位
---@param range number 最大距离
---@param filter (fun(u: Unit): boolean)|nil 额外过滤（可选）
---@return Unit|nil target
---@return number distance
function Targeting.NearestHostile(faction, pos, units, range, filter)
    local best, bestDist = nil, range
    for _, e in ipairs(units) do
        if e.alive and Faction.CanAutoTarget(faction, e.faction)
            and (not filter or filter(e)) then
            local d = (e.pos - pos):Length()
            if d < bestDist then
                best, bestDist = e, d
            end
        end
    end
    return best, bestDist
end

--- 手动施法索敌：含中立 wild（GDD 8.2），排除友军
---@param faction string
---@param pos Vector3
---@param units Unit[]
---@param range number
---@return Unit|nil target
---@return number distance
function Targeting.NearestManualOpponent(faction, pos, units, range)
    local best, bestDist = nil, range
    for _, e in ipairs(units) do
        if e.alive and e.faction ~= "ally" and e.faction ~= "player"
            and Faction.CanManualTarget(faction, e.faction) then
            local d = (e.pos - pos):Length()
            if d < bestDist then
                best, bestDist = e, d
            end
        end
    end
    return best, bestDist
end

--- 手动 AOE：圈内所有可手动选中的非友军（含 wild）
---@param faction string
---@param center Vector3
---@param units Unit[]
---@param radius number
---@return Unit[] hits
function Targeting.ManualOpponentsInRadius(faction, center, units, radius)
    local hits = {}
    for _, e in ipairs(units) do
        if e.alive and e.faction ~= "ally" and e.faction ~= "player"
            and Faction.CanManualTarget(faction, e.faction)
            and (e.pos - center):Length() <= radius then
            hits[#hits + 1] = e
        end
    end
    return hits
end

--- 收集以 center 为圆心、radius 内、与 faction 敌对的单位
---@param faction string
---@param center Vector3
---@param units Unit[]
---@param radius number
---@return Unit[] hits
function Targeting.HostilesInRadius(faction, center, units, radius)
    local hits = {}
    for _, e in ipairs(units) do
        if e.alive and Faction.CanAutoTarget(faction, e.faction)
            and (e.pos - center):Length() <= radius then
            hits[#hits + 1] = e
        end
    end
    return hits
end

--- 是否友军（技能目标判定）
--- 关系为 FRIENDLY，或双方有相同非空 ownerPlayer（玩家与随从同为 player 阵营但关系中立）。
---@param a Unit
---@param b Unit
---@return boolean
function Targeting.IsAlly(a, b)
    if a == b then return true end
    return Faction.IsSameSide(a.faction, a.ownerPlayer, b.faction, b.ownerPlayer)
end

--- 收集 radius 内的友方单位（增益光环 / 友军技能用）
--- 玩家阵营对自身是中立（GDD 8.2），selfUnit 显式包含自己；同 ownerPlayer 的随从一并纳入
---@param faction string
---@param center Vector3
---@param units Unit[]
---@param radius number
---@param selfUnit Unit|nil 包含在结果内的施放者本体（同时提供 ownerPlayer 归属）
---@return Unit[] hits
function Targeting.AlliesInRadius(faction, center, units, radius, selfUnit)
    local hits = {}
    for _, e in ipairs(units) do
        -- 有施放者时用 IsAlly（含同 ownerPlayer 判定）；无施放者时只能按阵营关系
        ---@type boolean
        local ally
        if selfUnit then
            ally = Targeting.IsAlly(selfUnit, e)
        else
            ally = Faction.Relation(faction, e.faction) == Faction.FRIENDLY
        end
        if e.alive and ally and (e.pos - center):Length() <= radius then
            hits[#hits + 1] = e
        end
    end
    return hits
end

--- 受伤最重的友军（含施放者），用于 single_ally 目标选择
---@param caster Unit
---@param units Unit[]
---@param range number|nil 距离上限（nil / <=0 表示不限）
---@return Unit|nil
function Targeting.MostInjuredAlly(caster, units, range)
    local best, bestMissing = nil, -1
    for _, e in ipairs(units) do
        if e.alive and Targeting.IsAlly(caster, e)
            and ((range or 0) <= 0 or (e.pos - caster.pos):Length() <= range) then
            local missing = e:GetStat("maxHp") - e.hp
            if missing > bestMissing then
                best, bestMissing = e, missing
            end
        end
    end
    return best
end

return Targeting
