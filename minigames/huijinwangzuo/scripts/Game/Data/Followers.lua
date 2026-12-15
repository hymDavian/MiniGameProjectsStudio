-- ============================================================================
-- 随从数据（GDD 9.2）
--
-- 剧情随从跨图保留、倒地自动复活；商店随从仅本局、死亡即失去。
-- 来源标记（story/shop/relic）随商店与遗物随从接入时再加字段。
-- ============================================================================

local Data = {}

---@class FollowerDef
---@field id string
---@field name string
---@field maxHp number
---@field atk number
---@field armor number
---@field mr number
---@field atkSpeed number|nil
---@field atkRange number|nil
---@field moveSpeed number|nil
---@field level integer|nil
---@field skills string[]|nil
---@field tint Color|nil

---@type table<string, FollowerDef>
Data.Followers = {
    ash_militia = {
        id = "ash_militia", name = "灰烬民兵",
        maxHp = 420, atk = 30, armor = 40, mr = 20,
        atkSpeed = 1.0, atkRange = 2.4, moveSpeed = 5.0,
        tint = Color(0.75, 0.86, 0.68),
    },
    -- m02 剧情随从：萤（救出后加入，不说话，只会跟随与战斗）
    ying = {
        id = "ying", name = "萤",
        maxHp = 380, atk = 26, armor = 25, mr = 35,
        atkSpeed = 1.05, atkRange = 2.4, moveSpeed = 5.2,
        tint = Color(0.78, 0.86, 0.95),
    },
    -- m04 白塔：民兵队长（救援后加入，负责分担一路）
    militia_captain = {
        id = "militia_captain", name = "民兵队长",
        maxHp = 520, atk = 38, armor = 50, mr = 25,
        atkSpeed = 1.0, atkRange = 2.4, moveSpeed = 5.2,
        tint = Color(0.82, 0.78, 0.62),
    },
    -- m04 白塔：塔卫（救援后加入）
    tower_guard = {
        id = "tower_guard", name = "塔卫",
        maxHp = 480, atk = 34, armor = 55, mr = 22,
        atkSpeed = 0.95, atkRange = 2.2, moveSpeed = 4.8,
        tint = Color(0.72, 0.82, 0.88),
    },
    -- m05 沙海：商队护卫
    caravan_guard = {
        id = "caravan_guard", name = "商队护卫",
        maxHp = 460, atk = 34, armor = 35, mr = 25,
        atkSpeed = 1.0, atkRange = 2.4, moveSpeed = 5.0,
        tint = Color(0.90, 0.76, 0.50),
    },
}

return Data
