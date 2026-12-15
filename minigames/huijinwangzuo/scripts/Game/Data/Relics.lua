-- ============================================================================
-- 遗物数据（GDD 14.4）
--
-- 硬约束：不可强化、不可升级、词条唯一固定；属性为微量（占 1 级英雄基准的
-- 百分比红线：T1 ≤5% / T2 ≤12% / T3 ≤20% / T4 ≤28%）。
-- 被动类型（Relic.lua 解释，遗物与天赋共用同一 schema）：
--   aura         { radius, targetFilter="enemy"|"ally", stat, value, interval, duration }
--   onAttackHit  { chance, buffId, stacks, duration }
--   onSkillCast  { chance, effects = { ...Effect } }   效果作用于施法者自身
--   damageAmplify{ condition = { stat, below }, multiplier }
--   onKillReset  { condition = { stat, below }, skillId }
--   onKill       { condition = { stat, below }, effects = { ...Effect } }  以击杀目标为目标
-- drawbacks 直接并入 modifiers（负值），purePositive 仅 T3/T4 为 true。
-- M4 新内容仅用以上已实现被动 schema；不增加解释器类型。
-- ============================================================================

local Data = {}

---@class RelicDef
---@field id string
---@field name string
---@field tier integer             1~4
---@field modifiers table<string, number>  属性词条（含 drawback 负值）
---@field passives table[]         见文件头三类
---@field purePositive boolean
---@field description string

---@type table<string, RelicDef>
Data.Relics = {
    -- T1：有明显代价的入门遗物（sp+2 = 5% 基准，maxHp-60 = 10%）
    brittle_focus = {
        id = "brittle_focus", name = "易碎专注", tier = 1,
        modifiers = { sp = 2, maxHp = -60 },
        passives = {
            { type = "onAttackHit", chance = 0.10,
              buffId = "burn", stacks = 1, duration = 2.0 },
        },
        purePositive = false,
        description = "攻击有几率点燃目标，但生命上限降低。",
    },

    -- T3：减甲流核心，纯正面（以攻击基准最低的法师计：5.5/28 ≈ 19.6%）
    sunderer_mark = {
        id = "sunderer_mark", name = "破甲者印记", tier = 3,
        modifiers = { atk = 5.5 },
        passives = {
            { type = "aura", radius = 6.0, targetFilter = "enemy",
              stat = "armor", value = -8, interval = 2.0, duration = 2.0 },
            { type = "onAttackHit", chance = 1.0,
              buffId = "sundered", stacks = 1, duration = 4.0 },
        },
        purePositive = true,
        description = "光环持续削减敌人护甲；普攻叠加破甲。",
    },

    -- T4：改变玩法（以法师为界：maxHp +25%，atk +7.5 ≈ 26.8%）
    throne_of_ash = {
        id = "throne_of_ash", name = "灰烬王座", tier = 4,
        modifiers = { maxHp = 120, atk = 7.5 },
        passives = {
            { type = "damageAmplify",
              condition = { stat = "armor", below = 0 }, multiplier = 0.25 },
            { type = "onKillReset",
              condition = { stat = "armor", below = 0 }, skillId = "sunder_armor" },
        },
        purePositive = true,
        description = "攻击护甲为负的目标伤害提高 25%；击杀负甲目标刷新破甲冷却。",
    },

    -- T1：首通 m02 获得；施法有几率引出余烬共鸣，代价是较脆弱
    forest_whisper = {
        id = "forest_whisper", name = "林语", tier = 1,
        modifiers = { sp = 2, maxHp = -50 },
        passives = {
            { type = "onSkillCast", chance = 0.12,
              effects = { { type = "applyBuff", buffId = "ash_resonance", duration = 2.5 } } },
        },
        purePositive = false,
        description = "施法有几率引出余烬共鸣，短暂提升法强；生命上限降低。",
    },

    -- T1：机动换取承伤余地
    desert_reed = {
        id = "desert_reed", name = "沙隐芦饰", tier = 1,
        modifiers = { moveSpeed = 0.25, maxHp = -60 },
        passives = {
            { type = "onAttackHit", chance = 0.08,
              buffId = "slow", stacks = 1, duration = 1.5 },
        },
        purePositive = false,
        description = "移动速度提高，普攻偶尔迟缓目标；生命上限降低。",
    },

    -- T2：首通 m03 获得；施法有概率获得短暂魔抗
    miner_resonance = {
        id = "miner_resonance", name = "矿脉护符", tier = 2,
        modifiers = { armor = 1.5, atk = -3 },
        passives = {
            { type = "onSkillCast", chance = 0.20,
              effects = { { type = "applyBuff", buffId = "miner_resonance_buff", duration = 3.5 } } },
        },
        purePositive = false,
        description = "施法有几率短暂提升魔抗；攻击力降低。",
    },

    -- T2：施法续航，舍弃少量机动性
    ember_vow = {
        id = "ember_vow", name = "余烬誓章", tier = 2,
        modifiers = { maxHp = 55, moveSpeed = -0.35 },
        passives = {
            { type = "onSkillCast", chance = 0.18,
              effects = { { type = "heal", base = 24, spScale = 0.2 } } },
        },
        purePositive = false,
        description = "施法有几率恢复生命；移动速度降低。",
    },

    -- T3：纯正面；围绕负甲目标建立法术爆发
    cinder_lens = {
        id = "cinder_lens", name = "烬蚀透镜", tier = 3,
        modifiers = { sp = 8 },
        passives = {
            { type = "damageAmplify",
              condition = { stat = "armor", below = 0 }, multiplier = 0.12 },
        },
        purePositive = true,
        description = "法强提高；攻击负甲目标时伤害额外提高 12%。",
    },

    -- T3：纯正面；普攻有概率叠加现有破甲 Buff
    echoes_pick = {
        id = "echoes_pick", name = "矿工回声镐", tier = 3,
        modifiers = { maxHp = 96 },
        passives = {
            { type = "onAttackHit", chance = 0.20,
              buffId = "sundered", stacks = 1, duration = 3.0 },
        },
        purePositive = true,
        description = "生命上限提高；普攻有几率施加破甲。",
    },

    -- T4：施法触发短暂攻防共鸣，纯正面改变战斗节奏
    first_hearth = {
        id = "first_hearth", name = "初炉余响", tier = 4,
        modifiers = { maxHp = 120, mr = 5 },
        passives = {
            { type = "onSkillCast", chance = 0.30,
              effects = {
                  { type = "applyBuff", buffId = "ash_resonance", duration = 3.0 },
                  { type = "applyBuff", buffId = "warden_guard", duration = 3.0 },
              } },
        },
        purePositive = true,
        description = "生命与魔抗提高；施法有几率同时获得短暂法强与双抗提升。",
    },
}

-- ---------------------------------------------------------------------------
-- M4 章节遗物（m04–m10；严格红线：正向词条不超过对应 tier 的百分比上限）
-- ---------------------------------------------------------------------------

Data.Relics.silent_cloak = {
    id = "silent_cloak", name = "缄默披风", tier = 2,
    modifiers = { maxHp = 50, moveSpeed = 0.35, mr = -2 },
    passives = {
        { type = "onAttackHit", chance = 0.12,
          buffId = "slow", stacks = 1, duration = 1.5 },
    },
    purePositive = false,
    description = "生命与移速提高，普攻偶尔迟缓目标；魔抗降低。",
}

Data.Relics.sand_cloak = {
    id = "sand_cloak", name = "沙隐斗篷", tier = 2,
    modifiers = { armor = 1.8, mr = 2, moveSpeed = -0.25 },
    passives = {
        { type = "onAttackHit", chance = 0.10,
          buffId = "slow", stacks = 1, duration = 2.0 },
    },
    purePositive = false,
    description = "双抗提高、普攻偶尔迟缓；移动速度降低。",
}

Data.Relics.molten_heart = {
    id = "molten_heart", name = "熔心", tier = 2,
    modifiers = { atk = 3, maxHp = 40, mr = -3 },
    passives = {
        { type = "onSkillCast", chance = 0.20,
          effects = { { type = "applyBuff", buffId = "warden_fervor", duration = 3.0 } } },
    },
    purePositive = false,
    description = "攻击与生命提高，施法有几率短暂提升攻击；魔抗降低。",
}

Data.Relics.rift_shard = {
    id = "rift_shard", name = "裂隙之核", tier = 3,
    modifiers = { sp = 7 },
    passives = {
        { type = "damageAmplify",
          condition = { stat = "armor", below = 0 }, multiplier = 0.10 },
    },
    purePositive = true,
    description = "法强提高；攻击负甲目标时伤害额外提高 10%。",
}

Data.Relics.memory_anchor = {
    id = "memory_anchor", name = "记忆之锚", tier = 3,
    modifiers = { maxHp = 90, mr = 3 },
    passives = {
        { type = "onSkillCast", chance = 0.18,
          effects = { { type = "heal", base = 30, spScale = 0.15 } } },
    },
    purePositive = true,
    description = "生命与魔抗提高；施法有几率恢复生命。",
}

Data.Relics.warden_sigil = {
    id = "warden_sigil", name = "守炉者之证", tier = 3,
    modifiers = { armor = 3, mr = 3, maxHp = 80 },
    passives = {
        { type = "onSkillCast", chance = 0.15,
          effects = { { type = "applyBuff", buffId = "warden_guard", duration = 4.0 } } },
    },
    purePositive = true,
    description = "双抗与生命提高；施法有几率获得守炉壁垒。",
}

Data.Relics.ashen_throne_final = {
    id = "ashen_throne_final", name = "灰烬王座·终", tier = 4,
    modifiers = { maxHp = 120, sp = 10 },
    passives = {
        { type = "onSkillCast", chance = 0.25,
          effects = { { type = "applyBuff", buffId = "knight_last_stand", duration = 3.0 } } },
    },
    purePositive = true,
    description = "生命与法强提高；施法有几率短暂进入王座燃烧状态。",
}

Data.FRAGMENT_COST = { [1] = 10, [2] = 25, [3] = 60, [4] = 150 }

---@param relicId string
---@return RelicDef|nil
function Data.Get(relicId)
    return Data.Relics[relicId]
end

--- 遗物 tier → 品质色名（UI 统一口径；MetaView / ResultView 共用）
---@param tier integer
---@return string
function Data.TierRarity(tier)
    if tier >= 4 then return "legendary" end
    if tier >= 3 then return "epic" end
    if tier >= 2 then return "rare" end
    return "common"
end

--- 碎片 tier 归一化：内容侧可能把 key 写成 "t1" 字符串，内部统一为整数 tier
--- 地图 rewards.fragments 与每日任务的 key 必须是同一口径（整数），这里兜底兼容
---@param key integer|string
---@return integer|nil tier 无法解析时返回 nil（调用方跳过）
function Data.FragmentTier(key)
    if type(key) == "number" then return math.floor(key) end
    local n = tonumber(tostring(key):match("%d+") or "")
    if not n then return nil end
    return math.floor(n)
end

---@return RelicDef[]
function Data.All()
    local out = {}
    for _, def in pairs(Data.Relics) do out[#out + 1] = def end
    table.sort(out, function(a, b) return a.tier < b.tier end)
    return out
end

return Data
