-- ============================================================================
-- 商店（GDD 6.6）
--
-- 纯逻辑：库存、购买校验与结算。表现由 HUD 负责。
-- ============================================================================

local Item = require("Game.Battle.Item")
local Art = require("Game.Data.Art")

local Shop = {}

---@class ShopItemDef
---@field itemId string
---@field price integer
---@field stock integer

---@class ShopDef
---@field id string
---@field name string
---@field stock ShopItemDef[]

---@type table<string, ShopDef>
local defs_ = {}

---@class ShopStockEntry
---@field itemId string
---@field price integer
---@field stock integer

--- 商店界面视图（纯数据；渲染在 UI 层）
---@class HUDShopRow
---@field name string
---@field price integer
---@field stock integer
---@field affordable boolean
---@field soldOut boolean
---@field rarity string|nil
---@field description string|nil

---@class HUDShopSellRow
---@field defId string
---@field name string
---@field rarity string|nil
---@field price integer
---@field sellable boolean
---@field icon string|nil
---@field frame string|nil

---@class HUDShopView
---@field title string
---@field gold integer
---@field rows HUDShopRow[]
---@field sellRows HUDShopSellRow[]|nil
---@field onBuy fun(index: integer)|nil
---@field onClose fun()|nil

---@type table<string, ShopStockEntry[]>
local runtime_ = {}

--- 注册商店定义
---@param def ShopDef
function Shop.Register(def)
    defs_[def.id] = def
end

---@param id string
---@return ShopDef|nil
function Shop.Get(id)
    return defs_[id]
end

--- 删除某前缀的商店定义与运行时库存（自由混战每局生成，避免定义表无限增长）
---@param prefix string
function Shop.RemoveByPrefix(prefix)
    for id in pairs(defs_) do
        if id:sub(1, #prefix) == prefix then
            defs_[id] = nil
            runtime_[id] = nil
        end
    end
end

--- 一局开始重置全部库存（Start / RestartLevel 调用）
function Shop.Reset()
    runtime_ = {}
end

--- 惰性初始化某商店的运行时库存
---@param shopId string
---@return ShopStockEntry[]|nil
local function EnsureStock(shopId)
    local stock = runtime_[shopId]
    if stock then return stock end
    local def = defs_[shopId]
    if not def then return nil end
    stock = {}
    for _, e in ipairs(def.stock) do
        table.insert(stock, { itemId = e.itemId, price = e.price, stock = e.stock })
    end
    runtime_[shopId] = stock
    return stock
end

--- 实时库存
---@param shopId string
---@return ShopStockEntry[]
function Shop.GetStock(shopId)
    return EnsureStock(shopId) or {}
end

--- 购买：校验 → 入包 → 扣钱 → 扣库存
---@param unit Unit
---@param shopId string
---@param index integer
---@return boolean ok
---@return string|nil reason     undefined / stock / gold / full
function Shop.Buy(unit, shopId, index)
    local stock = EnsureStock(shopId)
    if not stock then return false, "undefined" end
    local entry = stock[index]
    if not entry then return false, "undefined" end
    if entry.stock <= 0 then return false, "stock" end
    if unit.gold < entry.price then return false, "gold" end

    -- 先入包再扣钱，避免扣钱后因满包失败
    local ok, reason = Item.Add(unit, entry.itemId)
    if not ok then return false, reason end

    unit:SpendGold(entry.price)
    entry.stock = entry.stock - 1
    return true
end

--- 构建商店界面视图数据（纯数据；onBuy/onClose 回调由调用方接线后传给 HUD）
---@param unit Unit 顾客（金币 / 可负担判断）
---@param shopId string
---@return HUDShopView
function Shop.BuildView(unit, shopId)
    local def = Shop.Get(shopId)
    local rows = {}
    for _, e in ipairs(Shop.GetStock(shopId)) do
        local idef = Item.GetDef(e.itemId)
        local rarity = idef and idef.rarity or "common"
        rows[#rows + 1] = {
            itemId = e.itemId,
            name = idef and idef.name or e.itemId,
            price = e.price,
            stock = e.stock,
            affordable = unit.gold >= e.price,
            soldOut = e.stock <= 0,
            rarity = rarity,
            description = idef and idef.description or "",
            icon = Art.ItemIcon(e.itemId),
            frame = Art.FrameRarity(rarity),
        }
    end
    ---@type HUDShopView
    local view = {
        title = def and def.name or "商店",
        gold = math.floor(unit.gold),
        rows = rows,
    }
    return view
end

return Shop
