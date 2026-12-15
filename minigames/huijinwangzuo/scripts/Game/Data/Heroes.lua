-- ============================================================================
-- 英雄数据（GDD 14.2）
--
-- 主线剧情主角固定为灰烬骑士；其余英雄是队友，局外可选任意英雄进图。
-- baseStats 为 1 级基准（成长公式同 Unit.GROWTH）；技能引用 Game.Data.Skills 的注册 id。
-- 四英雄固有技能按 Lv.1 / 3 / 5 / 10 解锁；Lv.10 配置为奥义。
-- ============================================================================

local Data = {}

---@class HeroDef
---@field id string
---@field name string
---@field role string              tank / dps / mage / support
---@field baseStats table          1 级基准属性（Unit.new 的字段同构）
---@field skills string[]|table[]  固有技能：纯 id（全解锁）或 { id, unlockLevel }（按等级解锁，见 Data.Skills）
---@field unlocked boolean         开局解锁
---@field unlock table|nil         解锁条件 { type="campaign", mission } / { type="stardust", cost }
---@field title string|nil         局外选择界面的一句话介绍

---@type table<string, HeroDef>
Data.Heroes = {
    hero_knight = {
        id = "hero_knight", name = "灰烬骑士", role = "tank",
        baseStats = { maxHp = 720, atk = 42, armor = 42, mr = 18, moveSpeed = 5.5 },
        skills = {
            { id = "fireball", unlockLevel = 1 },
            { id = "sunder_armor", unlockLevel = 3 },
            { id = "fire_nova", unlockLevel = 5 },
            { id = "knight_ashen_ascendant", unlockLevel = 10 },
        },
        unlocked = true,
        title = "从灰烬里走出来的人。",
    },
    hero_mage = {
        id = "hero_mage", name = "余烬法师", role = "mage",
        baseStats = { maxHp = 480, atk = 28, sp = 62, armor = 16, mr = 38, moveSpeed = 5.4, atkRange = 7.0 },
        skills = {
            { id = "mage_spark", unlockLevel = 1 },
            { id = "mage_cinder_brand", unlockLevel = 3 },
            { id = "mage_flare", unlockLevel = 5 },
            { id = "mage_ashen_domain", unlockLevel = 10 },
        },
        unlocked = true,
        title = "世界观的解说者，火焰的研究者。",
    },
    hero_ranger = {
        id = "hero_ranger", name = "荒原游侠", role = "dps",
        baseStats = { maxHp = 520, atk = 52, armor = 24, mr = 22, moveSpeed = 5.8, atkRange = 7.0 },
        skills = {
            { id = "ranger_quickshot", unlockLevel = 1 },
            { id = "ranger_huntmark", unlockLevel = 3 },
            { id = "ranger_storm", unlockLevel = 5 },
            { id = "ranger_wildrain", unlockLevel = 10 },
        },
        unlocked = false,
        -- m04_castle 尚未注册时退到星尘解锁；章节接入后恢复为通关解锁
        unlock = { type = "campaign", mission = "m04_castle",
                   fallback = { type = "stardust", cost = 3000 } },
        title = "情感锚点。m02 被救出后常驻。",
    },
    hero_warden = {
        id = "hero_warden", name = "灰烬守望者", role = "support",
        baseStats = { maxHp = 640, atk = 34, armor = 30, mr = 30, moveSpeed = 5.0, atkRange = 2.4 },
        skills = {
            { id = "warden_strike", unlockLevel = 1 },
            { id = "warden_guard", unlockLevel = 3 },
            { id = "warden_mending", unlockLevel = 5 },
            { id = "warden_last_hearth", unlockLevel = 10 },
        },
        unlocked = false,
        unlock = { type = "stardust", cost = 3000 },
        title = "结局的重量。m09 才真正展开。",
    },
}

Data.DEFAULT_HERO = "hero_knight"

--- 英雄有序列表（UI / 解锁检查统一走这里，新增英雄只改本文件）
---@return HeroDef[]
function Data.List()
    return { Data.Heroes.hero_knight, Data.Heroes.hero_mage,
             Data.Heroes.hero_ranger, Data.Heroes.hero_warden }
end

---@param heroId string|nil
---@return HeroDef
function Data.Get(heroId)
    return Data.Heroes[heroId or Data.DEFAULT_HERO] or Data.Heroes[Data.DEFAULT_HERO]
end

return Data
