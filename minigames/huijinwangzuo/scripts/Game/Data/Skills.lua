-- ============================================================================
-- 技能与 Buff 数据（GDD 5.2 / 5.4）
-- ============================================================================

local Skill = require("Game.Battle.Skill")
local Buff = require("Game.Battle.Buff")

local Data = {}

-- ============================================================================
-- Buff 定义
-- ============================================================================

Buff.Register({
    id = "burn", name = "灼烧",
    duration = 4.0, maxStacks = 3, stackMode = "refresh",
    tickInterval = 1.0,
    tickEffects = { { type = "damage", element = "magic", base = 15 } },
    dispellable = true,
})

Buff.Register({
    id = "ash_burn", name = "王庭灼烧",
    duration = 5.0, maxStacks = 3, stackMode = "stack",
    tickInterval = 1.0,
    tickEffects = { { type = "damage", element = "magic", base = 12 } },
    dispellable = true,
})

Buff.Register({
    id = "sundered", name = "破甲",
    duration = 6.0, maxStacks = 3, stackMode = "stack",
    modifiers = { armor = -25 },
    dispellable = true,
})

Buff.Register({
    id = "slow", name = "迟缓",
    duration = 3.0, maxStacks = 1, stackMode = "refresh",
    modifiers = { moveSpeed = -2.0 },
    dispellable = true,
})

-- 控制状态（Effect.stun / Effect.root 施加；Unit:HasState 统一消费）
Buff.Register({
    id = "stun", name = "眩晕",
    duration = 1.5, maxStacks = 1, stackMode = "refresh",
    stateFlags = { STUNNED = true },
    dispellable = true,
})

Buff.Register({
    id = "root", name = "定身",
    duration = 2.0, maxStacks = 1, stackMode = "refresh",
    stateFlags = { ROOTED = true },
    dispellable = true,
})

-- ---------------------------------------------------------------------------
-- Boss / 剧情 Buff（m02 林母、m03 熔核兽）
-- ---------------------------------------------------------------------------

Buff.Register({
    id = "root_aura", name = "根须缠绕",
    duration = 9999, maxStacks = 1, stackMode = "refresh",
    modifiers = { armor = 15 },
    dispellable = false,
})

Buff.Register({
    id = "enrage", name = "狂怒",
    duration = 9999, maxStacks = 1, stackMode = "refresh",
    modifiers = { atk = 25, moveSpeed = 1.0 },
    dispellable = false,
})

Buff.Register({
    id = "flame_absorb", name = "吸焰",
    duration = 9999, maxStacks = 1, stackMode = "refresh",
    modifiers = { armor = 20 },
    tickInterval = 1.0,
    tickEffects = { { type = "heal", base = 25 } },
    dispellable = false,
})

Buff.Register({
    id = "molten_rage", name = "熔核狂暴",
    duration = 9999, maxStacks = 1, stackMode = "refresh",
    modifiers = { armor = -25, atk = 30 },
    dispellable = false,
})

-- ============================================================================
-- 技能定义
-- ============================================================================

-- 英雄技能 1：火球术（单体爆发）
Skill.Register({
    id = "fireball", name = "火球术",
    targeting = "single_enemy",
    range = 9.0, cooldown = 6.0, manaCost = 30,
    description = "造成伤害并施加灼烧。（功能技：以挂燃烧为主，非主要输出手段。）",
    effects = {
        { type = "damage", element = "magic", base = 70, spScale = 0.8 },
        { type = "applyBuff", buffId = "burn", duration = 4.0 },
    },
    autoCast = {
        enabled = true, priority = 30,
        conditions = { minEnemiesInRange = 1 },
    },
})

-- 英雄技能 2：破甲（减甲流核心工具）
Skill.Register({
    id = "sunder_armor", name = "破甲",
    targeting = "single_enemy",
    range = 6.0, cooldown = 8.0, manaCost = 20,
    description = "削减目标护甲并造成少量伤害。（功能技：减甲为主。）",
    effects = {
        { type = "applyBuff", buffId = "sundered", duration = 6.0 },
        { type = "damage", element = "physical", base = 25, atkScale = 0.3 },
    },
    autoCast = {
        enabled = true, priority = 55,     -- 优先级高于火球
        conditions = { minEnemiesInRange = 1 },
    },
})

-- 英雄技能 3：烈焰新星（AOE）
Skill.Register({
    id = "fire_nova", name = "烈焰新星",
    targeting = "ground_aoe",
    range = 8.0, cooldown = 15.0, manaCost = 55, aoeRadius = 5.0,
    description = "对范围内敌人造成伤害并施加灼烧。（功能技：群体挂燃烧。）",
    effects = {
        { type = "damage", element = "magic", base = 50, spScale = 0.6 },
        { type = "applyBuff", buffId = "burn", duration = 3.0 },
    },
    autoCast = {
        enabled = true, priority = 70,     -- AOE 优先级最高
        conditions = { minEnemiesInRange = 2 },   -- 至少 2 个目标才放
    },
})

-- 被动：治疗（低血量自动触发）
Skill.Register({
    id = "self_heal", name = "余烬再生",
    targeting = "self",
    range = 0, cooldown = 25.0, manaCost = 40,
    effects = {
        { type = "heal", base = 120, spScale = 1.2 },
        { type = "cleanse", count = 1 },
    },
    autoCast = {
        enabled = true, priority = 100,    -- 保命最高
        conditions = { maxSelfHpPct = 45 },   -- 血量低于 45% 才用
    },
})

-- ---------------------------------------------------------------------------
-- M4 英雄技能与天赋支撑 Buff
-- ---------------------------------------------------------------------------

Buff.Register({
    id = "knight_last_stand", name = "王座燃烧",
    duration = 8.0, maxStacks = 1, stackMode = "refresh",
    modifiers = { atk = 30, armor = 18, mr = 12, moveSpeed = 0.7 },
    tickInterval = 1.0,
    tickEffects = { { type = "heal", base = 38 } },
    dispellable = true,
})

Buff.Register({
    id = "cinder_brand", name = "蚀火印记",
    duration = 5.0, maxStacks = 1, stackMode = "refresh",
    modifiers = { armor = -20 },
    dispellable = true,
})

Buff.Register({
    id = "ash_resonance", name = "灰烬共鸣",
    duration = 3.0, maxStacks = 1, stackMode = "refresh",
    modifiers = { sp = 10 },
    dispellable = true,
})

Buff.Register({
    id = "miner_resonance_buff", name = "矿脉护符共鸣",
    duration = 3.5, maxStacks = 1, stackMode = "refresh",
    modifiers = { mr = 10 },
    dispellable = true,
})

Buff.Register({
    id = "ranger_mark", name = "猎痕",
    duration = 4.0, maxStacks = 1, stackMode = "refresh",
    modifiers = { armor = -18 },
    dispellable = true,
})

Buff.Register({
    id = "ranger_momentum", name = "逐风",
    duration = 2.5, maxStacks = 1, stackMode = "refresh",
    modifiers = { moveSpeed = 0.7 },
    dispellable = true,
})

Buff.Register({
    id = "warden_guard", name = "守炉壁垒",
    duration = 5.0, maxStacks = 1, stackMode = "refresh",
    modifiers = { armor = 18, mr = 12 },
    dispellable = true,
})

Buff.Register({
    id = "warden_last_hearth", name = "不灭炉心",
    duration = 8.0, maxStacks = 1, stackMode = "refresh",
    modifiers = { armor = 22, mr = 18, atk = 14 },
    tickInterval = 1.0,
    tickEffects = { { type = "heal", base = 25 } },
    dispellable = true,
})

Buff.Register({
    id = "warden_fervor", name = "炉火振奋",
    duration = 4.0, maxStacks = 1, stackMode = "refresh",
    modifiers = { atk = 10 },
    dispellable = true,
})

Buff.Register({
    id = "warden_rend", name = "守望裂痕",
    duration = 3.0, maxStacks = 1, stackMode = "refresh",
    modifiers = { armor = -15 },
    dispellable = true,
})

-- ============================================================================
-- M4 英雄技能（仅使用已接入的 targeting 与 Effect）
-- ============================================================================

Skill.Register({
    id = "knight_ashen_ascendant", name = "王座燃烧",
    targeting = "self",
    range = 0, cooldown = 26.0, manaCost = 75,
    description = "点燃体内余烬，短时间大幅强化攻击、防护与移动，并持续恢复生命。",
    effects = {
        { type = "heal", base = 120, spScale = 0.6 },
        { type = "cleanse", count = 2 },
        { type = "applyBuff", buffId = "knight_last_stand", duration = 8.0 },
    },
})

-- 余烬法师：Lv.1 单体火力，稳定点燃一个目标
Skill.Register({
    id = "mage_spark", name = "萤火弹",
    targeting = "single_enemy",
    range = 9.0, cooldown = 4.0, manaCost = 18,
    description = "射出一枚余烬，对单体造成魔法伤害并点燃目标。",
    effects = {
        { type = "damage", element = "magic", base = 50, spScale = 0.72 },
        { type = "applyBuff", buffId = "burn", duration = 3.0 },
    },
    autoCast = {
        enabled = true, priority = 34,
        conditions = { minEnemiesInRange = 1 },
    },
})

-- 余烬法师：Lv.3 单体蚀甲，为后续火焰爆发铺垫
Skill.Register({
    id = "mage_cinder_brand", name = "蚀火印",
    targeting = "single_enemy",
    range = 8.5, cooldown = 9.0, manaCost = 35,
    description = "灼刻目标，造成魔法伤害并降低其护甲。",
    effects = {
        { type = "damage", element = "magic", base = 28, spScale = 0.45 },
        { type = "applyBuff", buffId = "cinder_brand", duration = 5.0 },
    },
    autoCast = {
        enabled = true, priority = 58,
        conditions = { minEnemiesInRange = 1 },
    },
})

-- 余烬法师：Lv.5 范围灼烧，建立清群能力
Skill.Register({
    id = "mage_flare", name = "焚灼环",
    targeting = "ground_aoe",
    range = 8.0, cooldown = 14.0, manaCost = 50, aoeRadius = 4.5,
    description = "引爆一圈火焰，对群体造成伤害并施加灼烧。（功能技：以群体灼烧为主。）",
    effects = {
        { type = "damage", element = "magic", base = 48, spScale = 0.55 },
        { type = "applyBuff", buffId = "burn", duration = 4.0 },
    },
    autoCast = {
        enabled = true, priority = 68,
        conditions = { minEnemiesInRange = 2 },
    },
})

-- 余烬法师：Lv.10 奥义，将蚀甲、灼烧与大范围爆发合为一个起手窗口
Skill.Register({
    id = "mage_ashen_domain", name = "灰烬王庭",
    targeting = "ground_aoe",
    range = 9.0, cooldown = 24.0, manaCost = 82, aoeRadius = 6.5,
    description = "展开灰烬领域，对范围内敌人造成重击、灼烧并削弱护甲。",
    effects = {
        { type = "damage", element = "magic", base = 105, spScale = 1.05 },
        { type = "applyBuff", buffId = "ash_burn", duration = 5.0, stacks = 2 },
        { type = "applyBuff", buffId = "cinder_brand", duration = 4.0 },
    },
    autoCast = {
        enabled = true, priority = 92,
        conditions = { minEnemiesInRange = 3 },
    },
})

-- 荒原游侠：Lv.1 高效单体射击，适合持续点杀
Skill.Register({
    id = "ranger_quickshot", name = "逐影箭",
    targeting = "single_enemy",
    range = 8.5, cooldown = 4.5, manaCost = 0,
    description = "快速射击一个目标，造成物理伤害。",
    effects = {
        { type = "damage", element = "physical", base = 50, atkScale = 0.72 },
    },
    autoCast = {
        enabled = true, priority = 38,
        conditions = { minEnemiesInRange = 1 },
    },
})

-- 荒原游侠：Lv.3 猎痕削甲，为队伍制造集火目标
Skill.Register({
    id = "ranger_huntmark", name = "猎痕",
    targeting = "single_enemy",
    range = 8.5, cooldown = 9.0, manaCost = 18,
    description = "标记目标并削弱护甲，使后续攻击更具威胁。",
    effects = {
        { type = "damage", element = "physical", base = 25, atkScale = 0.35 },
        { type = "applyBuff", buffId = "ranger_mark", duration = 5.0 },
    },
    autoCast = {
        enabled = true, priority = 58,
        conditions = { minEnemiesInRange = 1 },
    },
})

-- 荒原游侠：Lv.5 箭雨减速，建立范围压制
Skill.Register({
    id = "ranger_storm", name = "逐风箭雨",
    targeting = "ground_aoe",
    range = 9.0, cooldown = 14.0, manaCost = 42, aoeRadius = 4.8,
    description = "向区域倾泻箭矢，伤害并减速敌群。",
    effects = {
        { type = "damage", element = "physical", base = 50, atkScale = 0.60 },
        { type = "applyBuff", buffId = "slow", duration = 3.0 },
    },
    autoCast = {
        enabled = true, priority = 70,
        conditions = { minEnemiesInRange = 2 },
    },
})

-- 荒原游侠：Lv.10 奥义，从单体猎手转为大范围标记与压制者
Skill.Register({
    id = "ranger_wildrain", name = "万矢归林",
    targeting = "ground_aoe",
    range = 10.0, cooldown = 22.0, manaCost = 78, aoeRadius = 7.0,
    description = "箭幕覆盖大片区域，标记并减速敌群，创造队伍收割窗口。",
    effects = {
        { type = "damage", element = "physical", base = 105, atkScale = 0.90 },
        { type = "applyBuff", buffId = "ranger_mark", duration = 4.0 },
        { type = "applyBuff", buffId = "slow", duration = 3.5 },
    },
    autoCast = {
        enabled = true, priority = 88,
        conditions = { minEnemiesInRange = 3 },
    },
})

-- 灰烬守望者：Lv.1 近战重击，附带短暂缓速
Skill.Register({
    id = "warden_strike", name = "守炉重击",
    targeting = "single_enemy",
    range = 2.8, cooldown = 4.5, manaCost = 0,
    description = "以重击伤害并迟滞一个敌人。",
    effects = {
        { type = "damage", element = "physical", base = 54, atkScale = 0.78 },
        { type = "applyBuff", buffId = "slow", duration = 2.0 },
    },
    autoCast = {
        enabled = true, priority = 42,
        conditions = { minEnemiesInRange = 1 },
    },
})

-- 灰烬守望者：Lv.3 自身壁垒，前线防护
Skill.Register({
    id = "warden_guard", name = "守炉壁垒",
    targeting = "self",
    range = 0, cooldown = 16.0, manaCost = 24,
    description = "短暂提高自身护甲与魔抗。",
    effects = {
        { type = "applyBuff", buffId = "warden_guard", duration = 5.0 },
    },
})

-- 灰烬守望者：Lv.5 受伤时自动治疗并驱散
Skill.Register({
    id = "warden_mending", name = "余火疗愈",
    targeting = "self",
    range = 0, cooldown = 18.0, manaCost = 42,
    description = "恢复生命并驱散一个可驱散减益。",
    effects = {
        { type = "heal", base = 115, spScale = 0.75 },
        { type = "cleanse", count = 1 },
    },
    autoCast = {
        enabled = true, priority = 96,
        conditions = { maxSelfHpPct = 55 },
    },
})

-- 灰烬守望者：Lv.10 奥义，短时间成为能承压、反击、持续自愈的前线核心
Skill.Register({
    id = "warden_last_hearth", name = "不灭守炉者",
    targeting = "self",
    range = 0, cooldown = 28.0, manaCost = 84,
    description = "立即恢复生命、驱散减益，并获得持续强化与周期治疗。",
    effects = {
        { type = "heal", base = 140, spScale = 0.85 },
        { type = "cleanse", count = 2 },
        { type = "applyBuff", buffId = "warden_last_hearth", duration = 8.0 },
    },
})

-- ============================================================================
-- 敌人主动技能（M4 章节内容：由 Enemy.Create 的 def.skills 装配）
-- ============================================================================

Skill.Register({
    id = "frost_breath", name = "霜息",
    targeting = "single_enemy", range = 7.0, cooldown = 8.0, manaCost = 0,
    effects = {
        { type = "damage", element = "magic", base = 45, spScale = 0.5 },
        { type = "applyBuff", buffId = "slow", duration = 2.5 },
    },
    autoCast = { enabled = true, priority = 45, conditions = { minEnemiesInRange = 1 } },
})

Skill.Register({
    id = "sand_spit", name = "沙蚀",
    targeting = "single_enemy", range = 6.0, cooldown = 9.0, manaCost = 0,
    effects = {
        { type = "damage", element = "physical", base = 60, atkScale = 0.5 },
        { type = "applyBuff", buffId = "sundered", duration = 4.0 },
    },
    autoCast = { enabled = true, priority = 55, conditions = { minEnemiesInRange = 1 } },
})

Skill.Register({
    id = "flame_burst", name = "熔火",
    targeting = "ground_aoe", range = 8.0, cooldown = 12.0, manaCost = 0, aoeRadius = 4.0,
    effects = {
        { type = "damage", element = "magic", base = 55, spScale = 0.6 },
        { type = "applyBuff", buffId = "burn", duration = 3.0 },
    },
    autoCast = { enabled = true, priority = 68, conditions = { minEnemiesInRange = 2 } },
})

Skill.Register({
    id = "void_gaze", name = "虚空凝视",
    targeting = "single_enemy", range = 8.0, cooldown = 12.0, manaCost = 0,
    effects = {
        { type = "damage", element = "magic", base = 50, spScale = 0.6 },
        { type = "applyBuff", buffId = "slow", duration = 2.0 },
    },
    autoCast = { enabled = true, priority = 50, conditions = { minEnemiesInRange = 1 } },
})

Skill.Register({
    id = "warden_smash", name = "守炉重砸",
    targeting = "single_enemy", range = 3.0, cooldown = 9.0, manaCost = 0,
    effects = {
        { type = "damage", element = "physical", base = 70, atkScale = 0.8 },
        { type = "stun", duration = 1.2 },
    },
    autoCast = { enabled = true, priority = 60, conditions = { minEnemiesInRange = 1 } },
})

Skill.Register({
    id = "throne_wrath", name = "王座震怒",
    targeting = "ground_aoe", range = 9.0, cooldown = 14.0, manaCost = 0, aoeRadius = 5.0,
    effects = {
        { type = "damage", element = "magic", base = 85, spScale = 0.8 },
        { type = "knockback", distance = 3.0 },
    },
    autoCast = { enabled = true, priority = 80, conditions = { minEnemiesInRange = 2 } },
})

-- ============================================================================
-- 英雄技能解锁（GDD 5.6：固有技能按等级解锁；4 槽技能 HUD 下 Lv.3 为奥义前置槽）
--
-- heroDef.skills 支持两种写法：
--   旧  string[]                            全部立即可用（现有 4 英雄，兼容）
--   新  { { id = "meteor", unlockLevel = 6 }, ... }   按等级解锁（M4 内容填充起可用）
-- ============================================================================

--- 指定等级可用的英雄技能 id 列表
---@param heroDef HeroDef
---@param level integer
---@return string[]
function Data.SkillsAt(heroDef, level)
    local out = {}
    for _, s in ipairs((heroDef and heroDef.skills) or {}) do
        if type(s) == "string" then
            out[#out + 1] = s
        elseif type(s) == "table" and s.id then
            if (s.unlockLevel or 1) <= (level or 1) then
                out[#out + 1] = s.id
            end
        end
    end
    return out
end

--- 该技能是否已装备（含天赋 skillPatch 实例 "id@node"，避免升级时与实例并存）
---@param unit Unit
---@param sid string
---@return boolean
local function HasSkillOrInstance(unit, sid)
    local prefix = sid .. "@"
    for _, id in ipairs(unit._skills or {}) do
        if id == sid or id:sub(1, #prefix) == prefix then return true end
    end
    return false
end

--- 授予英雄在 level 下尚缺的技能（进图装配与升级增量解锁共用）
---@param unit Unit
---@param heroDef HeroDef|nil
---@param level integer
---@return integer granted 新授予数量
function Data.GrantHeroSkills(unit, heroDef, level)
    if not heroDef or not unit then return 0 end
    local before = unit._skills and #unit._skills or 0
    for _, sid in ipairs(Data.SkillsAt(heroDef, level)) do
        if not HasSkillOrInstance(unit, sid) then
            Skill.Grant(unit, sid, Data.DefaultModes[sid] or Skill.AUTO)
        end
    end
    return (unit._skills and #unit._skills or 0) - before
end

-- ============================================================================
-- 默认配置
-- ============================================================================

-- 自动施法的默认模式（GDD 5.5 三态）
---@type table<string, string>
local defaultModes = {
    fireball = "auto",
    sunder_armor = "auto",
    fire_nova = "auto",
    self_heal = "auto",
    knight_ashen_ascendant = "manual",
    mage_spark = "auto",
    mage_cinder_brand = "auto",
    mage_flare = "auto",
    mage_ashen_domain = "manual",
    ranger_quickshot = "auto",
    ranger_huntmark = "auto",
    ranger_storm = "auto",
    ranger_wildrain = "manual",
    warden_strike = "auto",
    warden_guard = "manual",
    warden_mending = "auto",
    warden_last_hearth = "manual",
}
Data.DefaultModes = defaultModes

return Data