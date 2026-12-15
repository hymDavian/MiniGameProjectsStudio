-- ============================================================================
-- 敌人注册表与变体展开器（M4 内容填充的接入层，GDD 17 内容管线）
--
-- 内容以「族群基定义 + 变体覆盖」登记（Data.Register）：
--   变体通过 base 字段引用基定义，Resolve 时浅合并（变体字段覆盖基定义；
--   table 字段整表替换，不做深合并）。返回新表，调用方可安全改写字段。
--
-- MapDef.Enemies 与触发器 spawnUnit 的条目支持两种写法：
--   内联完整 def（旧，全兼容）  或  { enemyId = "xxx", ...显式覆盖字段 }
-- 解析统一走 Data.ResolveEntry。本文件只提供机制，具体族群/变体由内容填充登记。
-- ============================================================================

local Data = {}
local Art = require("Game.Data.Art")

---@type table<string, table>
local registry_ = {}

--- 登记一个敌人定义（族群基定义或变体）
---@param id string
---@param def table
function Data.Register(id, def)
    def.id = id
    registry_[id] = def
end

---@param id string
---@return table|nil
function Data.Get(id)
    return registry_[id]
end

--- 展开 enemyId → 完整敌人 def（base 链浅合并，返回新表）
---@param id string
---@return table|nil def
---@return string|nil err unknown_enemy / unknown_base / base_chain_too_deep
function Data.Resolve(id)
    local def = registry_[id]
    if not def then return nil, "unknown_enemy" end

    -- 自底向上展开 base 链（限深防环）
    ---@type table[]
    local chain = {}
    local cur = def
    while cur do
        chain[#chain + 1] = cur
        if cur.base then
            cur = registry_[cur.base]
            if not cur then return nil, "unknown_base" end
            if #chain > 8 then return nil, "base_chain_too_deep" end
        else
            break
        end
    end

    local out = {}
    for i = #chain, 1, -1 do          -- 基定义先写，变体后覆盖
        for k, v in pairs(chain[i]) do
            if k ~= "base" then out[k] = v end
        end
    end
    out.art = Art.Enemies[id] or out.art
    return out
end

--- 解析一个敌人条目：内联 def 原样返回；带 enemyId 的条目展开后叠加显式字段
--- （条目上的 pos / tag / level 等覆盖展开结果，供地图局部微调）
---@param entry table
---@return table|nil def
---@return string|nil err
function Data.ResolveEntry(entry)
    if not entry.enemyId then return entry end

    local def, err = Data.Resolve(entry.enemyId)
    if not def then return nil, err end
    for k, v in pairs(entry) do
        if k ~= "enemyId" then def[k] = v end
    end
    return def
end

-- ============================================================================
-- 族群基定义（M1~M3 已用敌人；M4 新敌人/变体在此登记或以 base 字段扩展）
-- ============================================================================

Data.Register("ash_beast", {
    name = "灰兽", faction = "hostile_a",
    maxHp = 200, atk = 18, gold = 10, level = 1, beast = true,
})

Data.Register("bandit", {
    name = "匪徒", faction = "hostile_a",
    maxHp = 320, atk = 26, armor = 30, gold = 60, level = 2,
    human = true, tint = Color(1.0, 0.55, 0.50),
})

Data.Register("cinder_wisp", {
    name = "烬魂", faction = "hostile_b",
    maxHp = 160, atk = 22, atkElement = "magic", armor = 0, mr = 10,
    atkRange = 7.0, atkSpeed = 0.8, moveSpeed = 3.8, aggroRange = 10,
    scale = 0.92, gold = 12, level = 1,
    human = true, tint = Color(0.60, 0.78, 1.0),
})

Data.Register("treant", {
    name = "树精", faction = "wild", behavior = "defensive", tag = "treant",
    maxHp = 320, atk = 24, armor = 25, mr = 10,
    atkSpeed = 0.8, moveSpeed = 3.5, atkRange = 2.6, aggroRange = 5,
    scale = 1.7, gold = 15, level = 2,
})

Data.Register("hunter", {
    name = "猎人", faction = "hostile_a",
    maxHp = 260, atk = 25, armor = 20, mr = 10, gold = 30, level = 2,
    human = true, tint = Color(0.95, 0.72, 0.42),
})

Data.Register("miner_ghost", {
    name = "矿工幽灵", faction = "wild", behavior = "passive", tag = "ghost",
    maxHp = 220, atk = 20, armor = 10, mr = 40, gold = 8, level = 3,
    human = true, tint = Color(0.66, 0.80, 0.95),
})

-- ---------------------------------------------------------------------------
-- M4 敌人变体：只覆盖 LevelRunner 当前消费的属性字段；不声明主动技能。
-- ---------------------------------------------------------------------------

Data.Register("ash_hound", {
    base = "ash_beast",
    name = "灰原猎兽", tag = "ash_hound",
    maxHp = 165, atk = 20, armor = 6, mr = 8,
    atkSpeed = 1.1, atkRange = 2.1, moveSpeed = 5.4, aggroRange = 10,
})

Data.Register("ash_brute", {
    base = "ash_beast",
    name = "灰岩巨兽", tag = "ash_brute",
    maxHp = 285, atk = 22, armor = 24, mr = 5,
    atkSpeed = 0.85, atkRange = 2.5, moveSpeed = 3.4, aggroRange = 7,
})

Data.Register("bandit_veteran", {
    base = "bandit",
    name = "老练匪徒", tag = "bandit_veteran",
    maxHp = 300, atk = 28, armor = 40, mr = 18,
    atkSpeed = 0.9, moveSpeed = 4.0, aggroRange = 9,
    tint = Color(0.72, 0.36, 0.30),
})

Data.Register("cinder_wisp_scout", {
    base = "cinder_wisp",
    name = "游荡烬魂", tag = "cinder_wisp_scout",
    maxHp = 135, atk = 16, mr = 8,
    atkRange = 6.5, atkSpeed = 1.0, moveSpeed = 4.3, aggroRange = 12,
    scale = 0.82, tint = Color(0.54, 0.83, 0.90),
})
Data.Register("hunter_outrider", {
    base = "hunter",
    name = "猎人斥候", tag = "hunter_outrider",
    maxHp = 210, atk = 23, armor = 16, mr = 8,
    atkRange = 2.4, atkSpeed = 1.0, moveSpeed = 5.0, aggroRange = 10,
})

Data.Register("miner_ghost_foreman", {
    base = "miner_ghost",
    name = "矿工监工幽灵", tag = "ghost",
    maxHp = 275, atk = 23, armor = 16, mr = 45, gold = 12,
    atkSpeed = 0.9, moveSpeed = 3.2, aggroRange = 5,
    tint = Color(0.58, 0.76, 0.94),
})

-- ---------------------------------------------------------------------------
-- M4 章节族群（m04–m10；每个都是独立战术角色，不做纯数值上位替代）
-- ---------------------------------------------------------------------------

Data.Register("frost_wolf", {
    name = "霜狼", faction = "hostile_a",
    maxHp = 700, atk = 28, armor = 12, mr = 8, gold = 14, level = 8,
    atkSpeed = 1.25, atkRange = 2.0, moveSpeed = 6.2, aggroRange = 12,
    beast = true,
})

Data.Register("frost_wolf_alpha", {
    base = "frost_wolf", name = "霜狼王", tag = "elite",
    maxHp = 1400, atk = 38, armor = 28, mr = 12, gold = 40, level = 10,
    atkSpeed = 1.0, atkRange = 2.4, moveSpeed = 5.4, aggroRange = 14,
    scale = 1.35, skills = { "frost_breath" },
})

Data.Register("sandworm", {
    name = "沙虫", faction = "hostile_b", tag = "sandworm",
    maxHp = 650, atk = 42, armor = 120, mr = 10, gold = 25, level = 10,
    atkSpeed = 0.55, atkRange = 2.8, moveSpeed = 2.6, aggroRange = 9,
    scale = 1.6,
})

Data.Register("sandworm_queen", {
    name = "沙虫女王", faction = "hostile_b", tag = "boss",
    maxHp = 2450, atk = 62, armor = 120, mr = 25, gold = 100, level = 11,
    atkSpeed = 0.6, atkRange = 3.2, moveSpeed = 2.8, aggroRange = 15,
    scale = 2.6, skills = { "sand_spit" },
})

Data.Register("flame_spirit", {
    name = "焰灵", faction = "hostile_b",
    maxHp = 700, atk = 30, atkElement = "magic", armor = 0, mr = 40,
    gold = 12, level = 12,
    atkSpeed = 0.9, atkRange = 7.0, moveSpeed = 4.0, aggroRange = 11,
    human = true, tint = Color(1.0, 0.55, 0.25), skills = { "flame_burst" },
})

Data.Register("flame_spirit_elite", {
    base = "flame_spirit", name = "炽焰祭司", tag = "elite",
    maxHp = 430, atk = 36, mr = 60, gold = 24, level = 13,
    atkSpeed = 0.75, moveSpeed = 3.4, tint = Color(1.0, 0.40, 0.20),
})

Data.Register("silent_echo", {
    name = "缄默的余影", faction = "hostile_a", tag = "elite",
    maxHp = 850, atk = 62, armor = 70, mr = 55, gold = 100, level = 13,
    atkSpeed = 0.9, atkRange = 3.0, moveSpeed = 5.0, aggroRange = 14,
    human = true, tint = Color(0.62, 0.64, 0.70),
    skills = { "void_gaze", "warden_smash" },
})

Data.Register("void_crawler", {
    name = "虚空爬兽", faction = "hostile_b",
    maxHp = 750, atk = 34, armor = 20, mr = 15, gold = 15, level = 14,
    atkSpeed = 1.1, atkRange = 2.2, moveSpeed = 5.6, aggroRange = 12,
    beast = true, scale = 1.0,
})

Data.Register("void_seer", {
    name = "虚空窥者", faction = "hostile_b",
    maxHp = 800, atk = 36, atkElement = "magic", armor = 10, mr = 50,
    gold = 25, level = 15,
    atkSpeed = 0.8, atkRange = 8.0, moveSpeed = 3.8, aggroRange = 13,
    human = true, tint = Color(0.62, 0.45, 0.90), skills = { "void_gaze" },
})

Data.Register("void_core", {
    name = "虚空之核", faction = "hostile_b", tag = "boss",
    maxHp = 4600, atk = 72, armor = 45, mr = 90, gold = 200, level = 15,
    atkSpeed = 0.7, atkRange = 8.0, moveSpeed = 2.4, aggroRange = 16,
    human = true, tint = Color(0.55, 0.35, 0.85), scale = 2.2,
    skills = { "void_gaze" },
})

Data.Register("memory_wisp", {
    name = "记忆残响", faction = "wild", behavior = "passive", tag = "memory",
    maxHp = 180, atk = 8, atkElement = "magic", armor = 0, mr = 60, gold = 0, level = 16,
    atkSpeed = 0.6, atkRange = 3.0, moveSpeed = 2.8, aggroRange = 5,
    human = true, tint = Color(0.75, 0.85, 1.0),
})

Data.Register("warden_sentinel", {
    name = "守炉残卫", faction = "hostile_a", tag = "warden",
    maxHp = 800, atk = 55, armor = 80, mr = 60, gold = 30, level = 18,
    atkSpeed = 0.85, atkRange = 3.0, moveSpeed = 3.2, aggroRange = 12,
    scale = 1.3, skills = { "warden_smash" },
})

Data.Register("warden_prime", {
    name = "守炉主脑", faction = "hostile_a", tag = "boss",
    maxHp = 3800, atk = 85, armor = 110, mr = 80, gold = 200, level = 19,
    atkSpeed = 0.8, atkRange = 3.4, moveSpeed = 3.0, aggroRange = 16,
    scale = 2.4, skills = { "warden_smash" },
})

Data.Register("throne_avatar", {
    name = "灰烬王座", faction = "hostile_b", tag = "boss",
    maxHp = 4300, atk = 105, armor = 90, mr = 90, gold = 500, level = 21,
    atkSpeed = 0.85, atkRange = 3.6, moveSpeed = 3.4, aggroRange = 18,
    scale = 2.8, skills = { "throne_wrath", "flame_burst" },
})

return Data
