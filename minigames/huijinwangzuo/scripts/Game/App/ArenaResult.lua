-- ============================================================================
-- 自由混战评级与产出（GDD 13.4）
--
-- 评级：S（无随从倒地 + 用时 < 15 分钟）/ A（无随从倒地）/ B（胜利）。
-- C（复活过）暂无来源——看广告复活未实装，预留字段。
-- 碎片掉落（《设计契约》方案 A）：S 2×T2 + 15%T3 + 1%T4；A 1×T2 + 5%T3；B 1×T1。
-- ============================================================================

local RNG = require("Game.Core.RNG")

local ArenaResult = {}

local S_TIME_LIMIT = 900.0        -- 15 分钟

--- 评估一局混战
---@param snapshot BattleSnapshot { time, followerDeaths, kills, level }
---@return { rating: string, multiplier: number, stardust: number, fragments: table }
function ArenaResult.Evaluate(snapshot)
    local baseStardust = 100
    local rating, multiplier = "B", 1.0

    if (snapshot.followerDeaths or 0) == 0 then
        if (snapshot.time or 0) < S_TIME_LIMIT then
            rating, multiplier = "S", 1.5
        else
            rating, multiplier = "A", 1.25
        end
    end

    -- 碎片掉落（《设计契约》方案 A）：T2 保底、T3 概率、T4 稀有；B 给 T1
    local FRAGMENT_TABLE = {
        S = { [2] = { amount = 2, chance = 1.00 },
              [3] = { amount = 1, chance = 0.15 },
              [4] = { amount = 1, chance = 0.01 } },
        A = { [2] = { amount = 1, chance = 1.00 },
              [3] = { amount = 1, chance = 0.05 } },
        B = { [1] = { amount = 1, chance = 1.00 } },
    }
    local drops = FRAGMENT_TABLE[rating]
    ---@type table
    local fragments = {}
    if drops then
        for tier, drop in pairs(drops) do
            if RNG.Chance(drop.chance) then
                fragments[tier] = (fragments[tier] or 0) + drop.amount
            end
        end
    end

    return {
        rating = rating,
        multiplier = multiplier,
        stardust = math.floor(baseStardust * multiplier),
        fragments = fragments,
    }
end

--- 评级行文本（结算面板追加）
---@param result table Evaluate 的返回
---@return string
function ArenaResult.SummaryText(result)
    local parts = { string.format("评级 %s（星尘 ×%.2f）", result.rating, result.multiplier) }
    for tier = 1, 4 do
        local n = result.fragments[tier]
        if n then parts[#parts + 1] = string.format("T%d 碎片 ×%d", tier, n) end
    end
    return table.concat(parts, "　")
end

return ArenaResult
