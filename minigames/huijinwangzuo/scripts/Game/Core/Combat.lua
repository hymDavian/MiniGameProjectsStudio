-- ============================================================================
-- 战斗数值：正甲 / 负甲分段公式（GDD 4.2）
-- ============================================================================

local RNG = require("Game.Core.RNG")

local Combat = {}

-- 正甲减伤，上限 75%
local ARMOR_POS_CONST = 100
-- 负甲增伤，渐近上限 100%（常数 50 让减甲效率是加甲的 2 倍）
local ARMOR_NEG_CONST = 50

local ARMOR_MIN = -300
local ARMOR_MAX = 300

--- 防御值 -> 伤害倍率
---@param defense number 护甲或魔抗
---@return number multiplier 最终伤害 = 基础伤害 * multiplier
function Combat.DefenseMultiplier(defense)
    defense = math.max(ARMOR_MIN, math.min(ARMOR_MAX, defense))
    if defense >= 0 then
        local reduction = defense / (defense + ARMOR_POS_CONST)   -- 上限 0.75
        return 1.0 - reduction
    else
        local amp = -defense / (-defense + ARMOR_NEG_CONST)       -- 渐近 1.0
        return 1.0 + amp
    end
end

--- 计算最终伤害
---@param baseDamage number
---@param element string "physical" | "magic"
---@param target table 需含 armor / mr
---@param opts table|nil { critRate, critDmg, bonus }
---@return number damage
---@return boolean isCrit
function Combat.ResolveDamage(baseDamage, element, target, opts)
    opts = opts or {}
    local defense = (element == "magic") and (target.mr or 0) or (target.armor or 0)
    local mult = Combat.DefenseMultiplier(defense)

    local dmg = baseDamage * mult

    -- 暴击
    local isCrit = false
    if opts.critRate and opts.critRate > 0 then
        if RNG.Next() < opts.critRate then
            isCrit = true
            dmg = dmg * (opts.critDmg or 1.5)
        end
    end

    return math.max(1, math.floor(dmg)), isCrit
end

--- 升级所需经验（GDD 4.5: expToNext(L) = 10L^2 + 40L + 50）
---@param level integer
---@return integer
function Combat.ExpToNext(level)
    return 10 * level * level + 40 * level + 50
end

Combat.ARMOR_MIN = ARMOR_MIN
Combat.ARMOR_MAX = ARMOR_MAX

return Combat