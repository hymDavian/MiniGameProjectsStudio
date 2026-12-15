-- ============================================================================
-- 阵营关系（GDD 8.1 / 8.2）
--
-- 关键规则：玩家之间是"中立"(0)，不自动索敌但可手动攻击
-- ============================================================================

local Faction = {}

-- 关系值：1=友方, 0=中立, -1=敌对
Faction.FRIENDLY = 1
Faction.NEUTRAL = 0
Faction.HOSTILE = -1

-- 阵营定义
Faction.DEFS = {
    player      = { isPlayer = true },
    ally        = {},
    hostile_a   = {},
    hostile_b   = {},
    neutral     = {},
    wild        = {},   -- 中立野怪：玩家自动索敌跳过，手动可攻击（GDD 8.4 / m02 树精、m03 幽灵）
}

-- 关系表
local RELATIONS = {
    player    = { player = 0, ally = 1,  hostile_a = -1, hostile_b = -1, neutral = -1, wild = 0 },
    ally      = { player = 1, ally = 1,  hostile_a = -1, hostile_b = -1, neutral = -1, wild = 0 },
    hostile_a = { player = -1, ally = -1, hostile_a = 1, hostile_b = -1, neutral = -1, wild = 0 },
    hostile_b = { player = -1, ally = -1, hostile_a = -1, hostile_b = 1, neutral = -1, wild = 0 },
    neutral   = { player = -1, ally = -1, hostile_a = -1, hostile_b = -1, neutral = 1, wild = 0 },
    wild      = { player = 0, ally = 0,  hostile_a = 0,  hostile_b = 0,  neutral = 0, wild = 1 },
}

--- 查询两个阵营的关系
---@param a string
---@param b string
---@return integer
function Faction.Relation(a, b)
    local row = RELATIONS[a]
    if not row then return Faction.HOSTILE end
    local r = row[b]
    if r == nil then return Faction.HOSTILE end
    return r
end

--- 自动索敌：只打敌对（GDD 8.2 规则 1）
---@param selfFaction string
---@param otherFaction string
---@return boolean
function Faction.CanAutoTarget(selfFaction, otherFaction)
    return Faction.Relation(selfFaction, otherFaction) == Faction.HOSTILE
end

--- 手动索敌：可以选中立，不能选友方（GDD 8.2 规则 2）
---@param selfFaction string
---@param otherFaction string
---@return boolean
function Faction.CanManualTarget(selfFaction, otherFaction)
    return Faction.Relation(selfFaction, otherFaction) ~= Faction.FRIENDLY
end

--- 是否同一作战方（友军技能目标用）
--- 玩家与随从同为 player 阵营，关系矩阵返回中立，需额外用 ownerPlayer 判定。
---@param aFaction string
---@param aOwner string|nil
---@param bFaction string
---@param bOwner string|nil
---@return boolean
function Faction.IsSameSide(aFaction, aOwner, bFaction, bOwner)
    if Faction.Relation(aFaction, bFaction) == Faction.FRIENDLY then return true end
    if aOwner ~= nil and bOwner ~= nil and aOwner == bOwner then return true end
    return false
end

return Faction