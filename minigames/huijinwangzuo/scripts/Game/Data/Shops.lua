-- ============================================================================
-- 商店数据（GDD 6.6）
-- ============================================================================

local Shop = require("Game.Battle.Shop")

local Data = {}

Shop.Register({
    id = "shop_m01", name = "行商",
    stock = {
        { itemId = "iron_charm", price = 60, stock = 1 },
        { itemId = "healing_potion", price = 50, stock = 3 },
    },
})

-- m03 矿工商店（GDD 剧本：火把是本图的取舍核心）
Shop.Register({
    id = "shop_miner", name = "矿工商人",
    stock = {
        { itemId = "torch", price = 20, stock = 5 },
        { itemId = "healing_potion", price = 60, stock = 3 },
        { itemId = "antidote", price = 40, stock = 2 },
    },
})

-- ---------------------------------------------------------------------------
-- M4 章节商店（方案 A：商店总价 1.5–2.5× 本图金币收入）
-- ---------------------------------------------------------------------------

Shop.Register({
    id = "shop_tower", name = "塔内补给",
    stock = {
        { itemId = "healing_potion", price = 60, stock = 3 },
        { itemId = "oil_lamp", price = 25, stock = 4 },
        { itemId = "iron_charm", price = 70, stock = 1 },
    },
})

Shop.Register({
    id = "shop_caravan", name = "沙海行商",
    stock = {
        { itemId = "healing_potion", price = 60, stock = 2 },
        { itemId = "sand_goggles", price = 30, stock = 3 },
        { itemId = "antidote", price = 45, stock = 2 },
    },
})

Shop.Register({
    id = "shop_forge", name = "熔炉铁匠",
    stock = {
        { itemId = "healing_potion", price = 70, stock = 4 },
        { itemId = "fire_ward", price = 60, stock = 3 },
        { itemId = "antidote", price = 50, stock = 3 },
        { itemId = "flame_orb", price = 160, stock = 1 },
    },
})

Shop.Register({
    id = "shop_corridor", name = "回廊补给",
    stock = {
        { itemId = "healing_potion", price = 70, stock = 5 },
        { itemId = "void_lantern", price = 40, stock = 5 },
        { itemId = "iron_charm", price = 80, stock = 3 },
    },
})

Shop.Register({
    id = "shop_warden", name = "守炉补给",
    stock = {
        { itemId = "healing_potion", price = 80, stock = 5 },
        { itemId = "fire_ward", price = 70, stock = 4 },
        { itemId = "antidote", price = 60, stock = 3 },
    },
})

Data.ShopM01 = "shop_m01"

return Data
