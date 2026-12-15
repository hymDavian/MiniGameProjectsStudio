-- ============================================================================
-- 天赋树（GDD 14.8）
--
-- 每英雄 3 分支 × 4 层，第 4 层二选一；点数 = 局外等级每 4 级 1 点（上限 7）。
-- 节点类型：
--   modifiers     纯属性加成
--   skillPatch    改造固有技能（addEffects 并入，实例 id = skillId@nodeId，不污染原型）
--   passives      通用被动钩子（schema 与遗物一致，走 Relic.AttachPassives）
-- 洗点 500 星尘，清空天赋并按等级重算点数。
-- ============================================================================

local SaveManager = require("Game.App.SaveManager")
local Skill = require("Game.Battle.Skill")
local Relic = require("Game.Battle.Relic")
local TableUtil = require("Game.Core.TableUtil")

local TalentTree = {}

TalentTree.RESPEC_COST = 500
TalentTree.POINTS_PER_LEVELS = 4

-- ---------------------------------------------------------------------------
-- 节点数据（灰烬骑士 + M4：余烬法师 / 荒原游侠 / 灰烬守望者）
-- ---------------------------------------------------------------------------

---@type table<string, table>
TalentTree.TREES = {
    hero_knight = {
        { id = "knight_root", tier = 0, branch = nil, name = "余烬之种", cost = 0, require = {},
          modifiers = { sp = 4 }, desc = "法术强度 +4" },

        -- A · 铁壁
        { id = "knight_a1", tier = 1, branch = "A", name = "坚壳", cost = 1,
          require = { "knight_root" }, modifiers = { armor = 6 }, desc = "护甲 +6" },
        { id = "knight_a2", tier = 2, branch = "A", name = "反震", cost = 1,
          require = { "knight_a1" }, modifiers = { maxHp = 60 }, desc = "生命上限 +60" },
        { id = "knight_a3", tier = 3, branch = "A", name = "不动如山", cost = 1,
          require = { "knight_a2" }, modifiers = { armor = 6, mr = 4 }, desc = "护甲 +6，魔抗 +4" },
        { id = "knight_a4a", tier = 4, branch = "A", name = "厚土", cost = 1,
          exclude = { "knight_a4b" }, require = { "knight_a3" },
          modifiers = { maxHp = 80 }, desc = "生命上限 +80" },
        { id = "knight_a4b", tier = 4, branch = "A", name = "涤火", cost = 1,
          exclude = { "knight_a4a" }, require = { "knight_a3" },
          modifiers = { mr = 8 }, desc = "魔抗 +8" },

        -- B · 灰烬（减甲流核心）
        { id = "knight_b1", tier = 1, branch = "B", name = "灼蚀", cost = 1,
          require = { "knight_root" },
          skillPatch = { skillId = "fireball",
            addEffects = { { type = "applyBuff", buffId = "sundered", stacks = 1, duration = 4.0 } } },
          desc = "火球术额外使目标护甲 -25，持续 4 秒" },
        { id = "knight_b2", tier = 2, branch = "B", name = "蚀骨", cost = 1,
          require = { "knight_b1" },
          passives = { { type = "damageAmplify",
            condition = { stat = "armor", below = 0 }, multiplier = 0.15 } },
          desc = "攻击护甲为负的目标，伤害提高 15%" },
        { id = "knight_b3", tier = 3, branch = "B", name = "碎裂", cost = 1,
          require = { "knight_b2" },
          skillPatch = { skillId = "fire_nova",
            addEffects = { { type = "modifyStat", stat = "armor", value = -60, duration = 8.0 } } },
          desc = "烈焰新星额外削减范围内敌人 60 点护甲，持续 8 秒" },
        { id = "knight_b4a", tier = 4, branch = "B", name = "崩解", cost = 1,
          exclude = { "knight_b4b" }, require = { "knight_b3" },
          passives = { { type = "onKillReset",
            condition = { stat = "armor", below = 0 }, skillId = "sunder_armor" } },
          desc = "击杀负甲目标时刷新破甲冷却" },
        { id = "knight_b4b", tier = 4, branch = "B", name = "蔓延", cost = 1,
          exclude = { "knight_b4a" }, require = { "knight_b3" },
          passives = { { type = "aura", radius = 5.0,
            stat = "armor", value = -8, interval = 2.0, duration = 2.5 } },
          desc = "光环持续削减周围敌人护甲" },

        -- C · 誓约
        { id = "knight_c1", tier = 1, branch = "C", name = "激励", cost = 1,
          require = { "knight_root" }, modifiers = { sp = 3 }, desc = "法术强度 +3" },
        { id = "knight_c2", tier = 2, branch = "C", name = "守护", cost = 1,
          require = { "knight_c1" }, modifiers = { mr = 5 }, desc = "魔抗 +5" },
        { id = "knight_c3", tier = 3, branch = "C", name = "庇护", cost = 1,
          require = { "knight_c2" }, modifiers = { maxHp = 50 }, desc = "生命上限 +50" },
        { id = "knight_c4a", tier = 4, branch = "C", name = "炉心守护", cost = 1,
          exclude = { "knight_c4b" }, require = { "knight_c3" },
          modifiers = { armor = 6, mr = 6 }, desc = "护甲 +6，魔抗 +6" },
        { id = "knight_c4b", tier = 4, branch = "C", name = "不熄誓约", cost = 1,
          exclude = { "knight_c4a" }, require = { "knight_c3" },
          passives = { { type = "onSkillCast", chance = 0.15,
            effects = { { type = "heal", base = 25, spScale = 0.2 } } } },
          desc = "施放技能时有几率恢复少量生命" },
    },

    hero_mage = {
        { id = "mage_root", tier = 0, branch = nil, name = "余烬之种", cost = 0, require = {},
          modifiers = { sp = 4 }, desc = "法术强度 +4" },

        -- A · 铁壁：维持施法的生存与韧性
        { id = "mage_a1", tier = 1, branch = "A", name = "焰骨", cost = 1,
          require = { "mage_root" }, modifiers = { armor = 4, sp = 2 }, desc = "护甲 +4，法术强度 +2" },
        { id = "mage_a2", tier = 2, branch = "A", name = "余烬护幕", cost = 1,
          require = { "mage_a1" }, modifiers = { maxHp = 55 },
          desc = "生命上限 +55" },
        { id = "mage_a3", tier = 3, branch = "A", name = "稳焰", cost = 1,
          require = { "mage_a2" },
          passives = { { type = "onSkillCast", chance = 0.15,
            effects = { { type = "applyBuff", buffId = "ash_resonance", duration = 3.0 } } } },
          desc = "施法时有几率获得短暂法强提升" },
        { id = "mage_a4a", tier = 4, branch = "A", name = "焰幕不破", cost = 1,
          exclude = { "mage_a4b" }, require = { "mage_a3" }, modifiers = { maxHp = 80 },
          desc = "生命上限 +80" },
        { id = "mage_a4b", tier = 4, branch = "A", name = "灼心回响", cost = 1,
          exclude = { "mage_a4a" }, require = { "mage_a3" },
          passives = { { type = "onSkillCast", chance = 0.20,
            effects = { { type = "heal", base = 24, spScale = 0.2 } } } },
          desc = "施法时有几率恢复少量生命" },

        -- B · 灰烬：让蚀甲与范围燃烧形成爆发循环
        { id = "mage_b1", tier = 1, branch = "B", name = "焦痕", cost = 1,
          require = { "mage_root" },
          skillPatch = { skillId = "mage_cinder_brand",
            addEffects = { { type = "modifyStat", stat = "armor", value = -12, duration = 4.0 } } },
          desc = "蚀火印额外削减目标护甲 12 点，持续 4 秒" },
        { id = "mage_b2", tier = 2, branch = "B", name = "蚀骨", cost = 1,
          require = { "mage_b1" }, modifiers = { sp = 4 },
          desc = "法术强度 +4" },
        { id = "mage_b3", tier = 3, branch = "B", name = "王庭余烬", cost = 1,
          require = { "mage_b2" },
          skillPatch = { skillId = "mage_ashen_domain",
            addEffects = { { type = "damage", element = "magic", base = 24, spScale = 0.25 } } },
          desc = "灰烬王庭额外造成一次范围魔法伤害" },
        { id = "mage_b4a", tier = 4, branch = "B", name = "崩解", cost = 1,
          exclude = { "mage_b4b" }, require = { "mage_b3" },
          passives = { { type = "onKillReset",
            condition = { stat = "armor", below = 0 }, skillId = "mage_cinder_brand" } },
          desc = "击杀负甲目标时刷新蚀火印冷却" },
        { id = "mage_b4b", tier = 4, branch = "B", name = "余烬风暴", cost = 1,
          exclude = { "mage_b4a" }, require = { "mage_b3" },
          passives = { { type = "aura", radius = 4.5, targetFilter = "enemy",
            stat = "armor", value = -6, interval = 2.0, duration = 2.5 } },
          desc = "持续削减周围敌人 6 点护甲" },

        -- C · 誓约：以机动、恢复和稳定输出换取长期作战能力
        { id = "mage_c1", tier = 1, branch = "C", name = "游焰", cost = 1,
          require = { "mage_root" }, modifiers = { moveSpeed = 0.35 }, desc = "移动速度 +0.35" },
        { id = "mage_c2", tier = 2, branch = "C", name = "炽热余波", cost = 1,
          require = { "mage_c1" },
          skillPatch = { skillId = "mage_flare",
            addEffects = { { type = "applyBuff", buffId = "slow", duration = 1.5 } } },
          desc = "焚灼环命中后额外迟缓敌人 1.5 秒" },
        { id = "mage_c3", tier = 3, branch = "C", name = "回火", cost = 1,
          require = { "mage_c2" },
          passives = { { type = "onSkillCast", chance = 0.20,
            effects = { { type = "heal", base = 25, spScale = 0.15 } } } },
          desc = "施法时有几率恢复少量生命" },
        { id = "mage_c4a", tier = 4, branch = "C", name = "恒焰", cost = 1,
          exclude = { "mage_c4b" }, require = { "mage_c3" }, modifiers = { sp = 8 },
          desc = "法术强度 +8" },
        { id = "mage_c4b", tier = 4, branch = "C", name = "余烬行者", cost = 1,
          exclude = { "mage_c4a" }, require = { "mage_c3" }, modifiers = { moveSpeed = 0.5 },
          desc = "移动速度 +0.5" },
    },

    hero_ranger = {
        { id = "ranger_root", tier = 0, branch = nil, name = "荒野本能", cost = 0, require = {},
          modifiers = { atk = 3 }, desc = "攻击力 +3" },

        -- A · 铁壁：游击与生存
        { id = "ranger_a1", tier = 1, branch = "A", name = "追猎箭", cost = 1,
          require = { "ranger_root" },
          skillPatch = { skillId = "ranger_quickshot",
            addEffects = { { type = "applyBuff", buffId = "ranger_mark", duration = 3.0 } } },
          desc = "逐影箭命中后施加短暂猎痕" },
        { id = "ranger_a2", tier = 2, branch = "A", name = "踏风", cost = 1,
          require = { "ranger_a1" }, modifiers = { moveSpeed = 0.4 }, desc = "移动速度 +0.4" },
        { id = "ranger_a3", tier = 3, branch = "A", name = "猎势", cost = 1,
          require = { "ranger_a2" },
          passives = { { type = "onSkillCast", chance = 0.20,
            effects = { { type = "applyBuff", buffId = "ranger_momentum", duration = 2.5 } } } },
          desc = "施放技能时有几率短暂提升移动速度" },
        { id = "ranger_a4a", tier = 4, branch = "A", name = "百步穿杨", cost = 1,
          exclude = { "ranger_a4b" }, require = { "ranger_a3" }, modifiers = { critRate = 0.04 },
          desc = "暴击率 +4%" },
        { id = "ranger_a4b", tier = 4, branch = "A", name = "迅捷连射", cost = 1,
          exclude = { "ranger_a4a" }, require = { "ranger_a3" }, modifiers = { atk = 8 },
          desc = "攻击力 +8" },

        -- B · 灰烬：标记、破甲与群体压制
        { id = "ranger_b1", tier = 1, branch = "B", name = "穿甲猎痕", cost = 1,
          require = { "ranger_root" },
          skillPatch = { skillId = "ranger_huntmark",
            addEffects = { { type = "modifyStat", stat = "armor", value = -10, duration = 4.0 } } },
          desc = "猎痕额外削减护甲 10 点，持续 4 秒" },
        { id = "ranger_b2", tier = 2, branch = "B", name = "弱点追击", cost = 1,
          require = { "ranger_b1" },
          passives = { { type = "damageAmplify",
            condition = { stat = "armor", below = 0 }, multiplier = 0.10 } },
          desc = "攻击负甲目标时伤害提高 10%" },
        { id = "ranger_b3", tier = 3, branch = "B", name = "破阵箭雨", cost = 1,
          require = { "ranger_b2" },
          skillPatch = { skillId = "ranger_storm",
            addEffects = { { type = "modifyStat", stat = "armor", value = -10, duration = 4.0 } } },
          desc = "逐风箭雨命中后额外削减护甲 10 点，持续 4 秒" },
        { id = "ranger_b4a", tier = 4, branch = "B", name = "追猎不息", cost = 1,
          exclude = { "ranger_b4b" }, require = { "ranger_b3" },
          passives = { { type = "onKillReset",
            condition = { stat = "armor", below = 0 }, skillId = "ranger_huntmark" } },
          desc = "击杀负甲目标时刷新猎痕冷却" },
        { id = "ranger_b4b", tier = 4, branch = "B", name = "裂甲连弩", cost = 1,
          exclude = { "ranger_b4a" }, require = { "ranger_b3" },
          passives = { { type = "onAttackHit", chance = 0.18,
            buffId = "ranger_mark", stacks = 1, duration = 3.0 } },
          desc = "普攻有几率施加短暂猎痕" },

        -- C · 誓约：兼顾生存与续航
        { id = "ranger_c1", tier = 1, branch = "C", name = "边境老兵", cost = 1,
          require = { "ranger_root" }, modifiers = { armor = 4, mr = 4 },
          desc = "护甲 +4，魔抗 +4" },
        { id = "ranger_c2", tier = 2, branch = "C", name = "边境守势", cost = 1,
          require = { "ranger_c1" }, modifiers = { armor = 5, mr = 5 },
          desc = "护甲 +5，魔抗 +5" },
        { id = "ranger_c3", tier = 3, branch = "C", name = "游侠直觉", cost = 1,
          require = { "ranger_c2" },
          passives = { { type = "onSkillCast", chance = 0.18,
            effects = { { type = "heal", base = 22, spScale = 0.15 } } } },
          desc = "施放技能时有几率恢复少量生命" },
        { id = "ranger_c4a", tier = 4, branch = "C", name = "荒野坚韧", cost = 1,
          exclude = { "ranger_c4b" }, require = { "ranger_c3" }, modifiers = { maxHp = 70 },
          desc = "生命上限 +70" },
        { id = "ranger_c4b", tier = 4, branch = "C", name = "猎后回息", cost = 1,
          exclude = { "ranger_c4a" }, require = { "ranger_c3" },
          passives = { { type = "onSkillCast", chance = 0.18,
            effects = { { type = "heal", base = 34, spScale = 0.15 } } } },
          desc = "施放技能时有几率恢复生命" },
    },

    hero_warden = {
        { id = "warden_root", tier = 0, branch = nil, name = "守炉之誓", cost = 0, require = {},
          modifiers = { maxHp = 50 }, desc = "生命上限 +50" },

        -- A · 铁壁：自身防护与持续作战
        { id = "warden_a1", tier = 1, branch = "A", name = "厚甲", cost = 1,
          require = { "warden_root" }, modifiers = { armor = 6 }, desc = "护甲 +6" },
        { id = "warden_a2", tier = 2, branch = "A", name = "壁垒余温", cost = 1,
          require = { "warden_a1" },
          skillPatch = { skillId = "warden_guard",
            addEffects = { { type = "heal", base = 32, spScale = 0.15 } } },
          desc = "施放守炉壁垒时额外恢复少量生命" },
        { id = "warden_a3", tier = 3, branch = "A", name = "同炉守望", cost = 1,
          require = { "warden_a2" },
          passives = { { type = "onSkillCast", chance = 0.20,
            effects = { { type = "applyBuff", buffId = "warden_guard", duration = 5.0 } } } },
          desc = "施放技能时有几率获得守炉壁垒" },
        { id = "warden_a4a", tier = 4, branch = "A", name = "炉墙不倒", cost = 1,
          exclude = { "warden_a4b" }, require = { "warden_a3" }, modifiers = { maxHp = 100 },
          desc = "生命上限 +100" },
        { id = "warden_a4b", tier = 4, branch = "A", name = "众火相依", cost = 1,
          exclude = { "warden_a4a" }, require = { "warden_a3" },
          passives = { { type = "onSkillCast", chance = 0.18,
            effects = { { type = "heal", base = 32, spScale = 0.2 } } } },
          desc = "施放技能时有几率恢复生命" },

        -- B · 灰烬：以重击与负甲增伤反制威胁
        { id = "warden_b1", tier = 1, branch = "B", name = "裂甲重击", cost = 1,
          require = { "warden_root" },
          skillPatch = { skillId = "warden_strike",
            addEffects = { { type = "applyBuff", buffId = "warden_rend", duration = 3.0 } } },
          desc = "守炉重击额外削减目标护甲 15 点，持续 3 秒" },
        { id = "warden_b2", tier = 2, branch = "B", name = "乘隙而进", cost = 1,
          require = { "warden_b1" },
          passives = { { type = "damageAmplify",
            condition = { stat = "armor", below = 0 }, multiplier = 0.10 } },
          desc = "攻击负甲目标时伤害提高 10%" },
        { id = "warden_b3", tier = 3, branch = "B", name = "炉火反击", cost = 1,
          require = { "warden_b2" },
          skillPatch = { skillId = "warden_mending",
            addEffects = { { type = "applyBuff", buffId = "warden_fervor", duration = 4.0 } } },
          desc = "施放余火疗愈后短暂提高攻击力" },
        { id = "warden_b4a", tier = 4, branch = "B", name = "余烬追击", cost = 1,
          exclude = { "warden_b4b" }, require = { "warden_b3" },
          passives = { { type = "onKillReset",
            condition = { stat = "armor", below = 0 }, skillId = "warden_strike" } },
          desc = "击杀负甲目标时刷新守炉重击冷却" },
        { id = "warden_b4b", tier = 4, branch = "B", name = "余烬裂隙", cost = 1,
          exclude = { "warden_b4a" }, require = { "warden_b3" }, modifiers = { atk = 8 },
          desc = "攻击力 +8" },

        -- C · 誓约：强化奥义与持续守护能力
        { id = "warden_c1", tier = 1, branch = "C", name = "温炉", cost = 1,
          require = { "warden_root" }, modifiers = { sp = 3, maxHp = 30 },
          desc = "法术强度 +3，生命上限 +30" },
        { id = "warden_c2", tier = 2, branch = "C", name = "不灭余烬", cost = 1,
          require = { "warden_c1" },
          skillPatch = { skillId = "warden_last_hearth",
            addEffects = { { type = "heal", base = 65, spScale = 0.25 } } },
          desc = "不灭守炉者额外恢复生命" },
        { id = "warden_c3", tier = 3, branch = "C", name = "守望回响", cost = 1,
          require = { "warden_c2" },
          passives = { { type = "onSkillCast", chance = 0.20,
            effects = { { type = "heal", base = 28, spScale = 0.2 } } } },
          desc = "施放技能时有几率恢复生命" },
        { id = "warden_c4a", tier = 4, branch = "C", name = "炉心常明", cost = 1,
          exclude = { "warden_c4b" }, require = { "warden_c3" },
          modifiers = { armor = 8, mr = 8 }, desc = "护甲 +8，魔抗 +8" },
        { id = "warden_c4b", tier = 4, branch = "C", name = "最后余火", cost = 1,
          exclude = { "warden_c4a" }, require = { "warden_c3" },
          passives = { { type = "damageAmplify",
            condition = { stat = "armor", below = 0 }, multiplier = 0.12 } },
          desc = "攻击负甲目标时伤害提高 12%" },
    },
}

-- ---------------------------------------------------------------------------
-- 查询
-- ---------------------------------------------------------------------------

---@param heroId string
---@return table|nil 节点数组
function TalentTree.GetTree(heroId)
    return TalentTree.TREES[heroId]
end

---@param heroId string
---@param nodeId string
---@return table|nil
function TalentTree.GetNode(heroId, nodeId)
    local tree = TalentTree.GetTree(heroId)
    if not tree then return nil end
    for _, n in ipairs(tree) do
        if n.id == nodeId then return n end
    end
    return nil
end

--- 按等级可得的总点数
---@param level integer
---@return integer
function TalentTree.PointsFromLevel(level)
    return math.floor((level or 1) / TalentTree.POINTS_PER_LEVELS)
end

--- 已学节点是否满足某节点的前置要求
---@param reqs string[]
---@param learned table<string, boolean>
local function RequireMet(reqs, learned)
    for _, id in ipairs(reqs or {}) do
        if not learned[id] then return false end
    end
    return true
end

--- 校验能否点亮
---@param heroId string
---@param nodeId string
---@return boolean ok
---@return string|nil reason
function TalentTree.CanLearn(heroId, nodeId)
    local node = TalentTree.GetNode(heroId, nodeId)
    if not node then return false, "unknown" end

    local h = SaveManager.GetHeroState(heroId)
    local learned = {}
    for _, id in ipairs(h.talents or {}) do learned[id] = true end

    if learned[nodeId] then return false, "learned" end
    if not RequireMet(node.require, learned) then return false, "require" end
    if node.exclude then
        for _, ex in ipairs(node.exclude) do
            if learned[ex] then return false, "excluded" end
        end
    end

    -- talentPoints 保存的是「未分配点数」（Learn 时已扣、SyncPoints 重算时已减 spent），
    -- 这里不能再减一次已投入点数，否则点过一个节点后会过早报点数不足。
    if (h.talentPoints or 0) < (node.cost or 0) then return false, "points" end

    return true, nil
end

-- ---------------------------------------------------------------------------
-- 变更
-- ---------------------------------------------------------------------------

--- 点亮一个节点（校验 + 持久化）
---@param heroId string
---@param nodeId string
---@return boolean ok
---@return string|nil reason
function TalentTree.Learn(heroId, nodeId)
    local ok, reason = TalentTree.CanLearn(heroId, nodeId)
    if not ok then return false, reason end

    local node = TalentTree.GetNode(heroId, nodeId)
    local h = SaveManager.GetHeroState(heroId)
    local talents = h.talents or {}
    talents[#talents + 1] = nodeId
    SaveManager.PatchHeroState(heroId, {
        talents = talents,
        talentPoints = (h.talentPoints or 0) - (node.cost or 0),
    })
    return true, nil
end

--- 等级变化后重算未分配点数（保留已投入）
---@param heroId string
function TalentTree.SyncPoints(heroId)
    local h = SaveManager.GetHeroState(heroId)
    local spent = 0
    for _, id in ipairs(h.talents or {}) do
        local n = TalentTree.GetNode(heroId, id)
        if n then spent = spent + (n.cost or 0) end
    end
    SaveManager.PatchHeroState(heroId, {
        talentPoints = TalentTree.PointsFromLevel(h.level or 1) - spent,
    })
end

--- 洗点（GDD 14.8.6：500 星尘，清空天赋并重算点数）
---@param heroId string
---@return boolean ok
---@return string|nil reason
function TalentTree.Respec(heroId)
    if not SaveManager.AddStardust(-TalentTree.RESPEC_COST) then
        return false, "stardust"
    end
    SaveManager.PatchHeroState(heroId, {
        talents = {},
        talentPoints = TalentTree.PointsFromLevel(SaveManager.GetHeroState(heroId).level or 1),
    })
    return true, nil
end

-- ---------------------------------------------------------------------------
-- 局内应用
-- ---------------------------------------------------------------------------

--- 注册一个 skillPatch 实例（原型不动，实例 id = skillId@nodeId）
---@param heroId string
---@param node table
---@return string|nil instanceId
local function InstantiatePatch(heroId, node)
    local patch = node.skillPatch
    local instanceId = patch.skillId .. "@" .. node.id
    if Skill.GetDef(instanceId) then return instanceId end

    local base = Skill.GetDef(patch.skillId)
    if not base then return nil end

    ---@type SkillDef
    local def = {
        id = instanceId,
        name = base.name .. "+",
        targeting = base.targeting,
        range = base.range,
        cooldown = base.cooldown,
        manaCost = base.manaCost,
        aoeRadius = base.aoeRadius,
        autoCast = nil,                     -- 衍生技能不参与自动施法
        effects = {},
    }
    for _, e in ipairs(base.effects or {}) do
        def.effects[#def.effects + 1] = TableUtil.Copy(e)
    end
    for _, e in ipairs(patch.addEffects or {}) do
        def.effects[#def.effects + 1] = TableUtil.Copy(e)
    end
    Skill.Register(def)
    return instanceId
end

--- 进图应用：英雄全部已学天赋
---@param unit Unit
---@param heroId string
function TalentTree.ApplyToUnit(unit, heroId)
    local tree = TalentTree.GetTree(heroId)
    if not tree or not unit then return end

    local h = SaveManager.GetHeroState(heroId)
    for _, nodeId in ipairs(h.talents or {}) do
        local node = TalentTree.GetNode(heroId, nodeId)
        if node then
            local src = "talent:" .. nodeId
            unit:AddPermanentModifiers(node.modifiers, src)
            if node.passives then
                Relic.AttachPassives(unit, src, node.passives)
            end
            if node.skillPatch then
                local instanceId = InstantiatePatch(heroId, node)
                if instanceId then
                    local mode = Skill.GetMode(unit, node.skillPatch.skillId)
                    Skill.Detach(unit, node.skillPatch.skillId)
                    Skill.Grant(unit, instanceId, mode)
                end
            end
        end
    end
end

return TalentTree
