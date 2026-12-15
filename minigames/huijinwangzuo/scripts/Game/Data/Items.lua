-- ============================================================================
-- 物品与物品技能数据（GDD 6.2 / 6.3）
-- ============================================================================

local Item = require("Game.Battle.Item")
local Skill = require("Game.Battle.Skill")

local Data = {}

-- 物品技能：余烬迸发（AOE，充能驱动，不扣蓝、不自动施法）
Skill.Register({
    id = "ember_burst", name = "余烬迸发",
    targeting = "ground_aoe",
    range = 9.0, cooldown = 12.0, manaCost = 0, aoeRadius = 4.0,
    description = "对范围内敌人造成魔法伤害（物品充能技能）。",
    effects = {
        { type = "damage", element = "magic", base = 90, spScale = 0.9 },
    },
})

-- 物品技能：饮用药剂（自疗，充能驱动）
Skill.Register({
    id = "potion_heal", name = "饮用药剂",
    targeting = "self",
    range = 0, cooldown = 0, manaCost = 0,
    effects = {
        { type = "heal", base = 80, spScale = 0.6 },
    },
})

-- 物品技能：解毒（驱散 + 小治疗）
Skill.Register({
    id = "antidote_cure", name = "解毒",
    targeting = "self",
    range = 0, cooldown = 0, manaCost = 0,
    effects = {
        { type = "cleanse", count = 2 },
        { type = "heal", base = 40, spScale = 0.2 },
    },
})

-- ============================================================================
-- 物品定义
-- ============================================================================

-- 任务物品：存火石
Item.Register({
    id = "emberstone", name = "存火石",
    rarity = "common",
    discardable = false,
    tags = { "quest" },
    description = "村子最后的火种。带它离开。",
})

-- 带技能的物品：烈焰宝珠（M1 竖切验证用）
Item.Register({
    id = "flame_orb", name = "烈焰宝珠",
    rarity = "rare",
    discardable = true,
    price = 120,
    modifiers = { sp = 15 },
    skills = { "ember_burst" },
    consumable = { charges = 3, destroyOnEmpty = true, cooldown = 0 },
    description = "提升法术强度；可释放「余烬迸发」，共 3 次。",
})

-- 商店普通物品：只加属性
Item.Register({
    id = "iron_charm", name = "铁护符",
    rarity = "common",
    discardable = true,
    price = 60,
    modifiers = { armor = 8 },
    description = "护甲 +8。",
})

-- 商店消耗品：买来即可用，用完消失
Item.Register({
    id = "healing_potion", name = "治疗药剂",
    rarity = "common",
    discardable = true,
    price = 50,
    skills = { "potion_heal" },
    consumable = { charges = 1, destroyOnEmpty = true, cooldown = 0 },
    description = "立即恢复生命，用后消失。",
})

Data.BagCapacity = 10

-- ============================================================================
-- m02 / m03 物品
-- ============================================================================

-- 火把：被动照明（不占主动技能槽，见 ItemDef.vision）
Item.Register({
    id = "torch", name = "火把",
    rarity = "common",
    discardable = true,
    price = 20,
    vision = 2,
    description = "照亮黑暗，视野 +2 米。",
})

-- 解毒剂：驱散 + 小治疗
Item.Register({
    id = "antidote", name = "解毒剂",
    rarity = "common",
    discardable = true,
    price = 40,
    skills = { "antidote_cure" },
    consumable = { charges = 1, destroyOnEmpty = true, cooldown = 0 },
    description = "驱散减益并少量回复生命，用后消失。",
})

-- 矿工吊坠：任务物品（m03 集齐 4 枚交还幽灵）
Item.Register({
    id = "miner_pendant", name = "矿工吊坠",
    rarity = "common",
    discardable = false,
    tags = { "quest" },
    description = "刻着一个名字：「……给我的女儿。」",
})

-- 幽灵回赠的信物（m06 说服祭司用；必须跨图携带，故 discardable=true）
Item.Register({
    id = "miner_pendant_keepsake", name = "无主的吊坠",
    rarity = "rare",
    discardable = true,
    tags = { "quest" },
    description = "矿里的人先走了。带上它。如果你见到不肯走的人，给他们看这个。",
})

-- 林心 / 地心余烬：关卡目标物品
Item.Register({
    id = "forest_heart", name = "林心",
    rarity = "rare",
    discardable = false,
    tags = { "quest" },
    description = "整片林子的根，都连在它身上。",
})

Item.Register({
    id = "deep_ember", name = "地心余烬",
    rarity = "rare",
    discardable = false,
    tags = { "quest" },
    description = "从矿脉最深处取出的一块余烬。",
})

-- ---------------------------------------------------------------------------
-- M4 章节功能物品（视野 / 抗性）
-- ---------------------------------------------------------------------------

Item.Register({
    id = "oil_lamp", name = "油灯",
    rarity = "common",
    discardable = true,
    vision = 2,
    description = "照亮雪夜，视野 +2 米。",
})

Item.Register({
    id = "sand_goggles", name = "沙镜",
    rarity = "common",
    discardable = true,
    vision = 2,
    description = "沙暴中看清路标，视野 +2 米。",
})

Item.Register({
    id = "fire_ward", name = "隔热护符",
    rarity = "common",
    discardable = true,
    modifiers = { mr = 6 },
    description = "魔抗 +6。",
})

Item.Register({
    id = "void_lantern", name = "虚空提灯",
    rarity = "common",
    discardable = true,
    vision = 3,
    description = "灯焰不晃，视野 +3 米。",
})

return Data
