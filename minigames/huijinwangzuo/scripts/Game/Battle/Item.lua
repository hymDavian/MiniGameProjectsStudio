-- ============================================================================
-- 物品系统（GDD 6.1 ~ 6.4）
--
-- 只做局内背包：注册定义、属性词条、物品技能授予、充能扣减。
-- 表现（HUD 按钮/背包条）由 HUD 负责，本模块不碰 UI。
-- ============================================================================

local Skill = require("Game.Battle.Skill")

local Art = require("Game.Data.Art")

local Item = {}

Item.DEFAULT_CAP = 10
Item.MAX_SKILL_SLOTS = 6

---@class ItemDef
---@field id string
---@field name string
---@field rarity string|nil              common / rare / epic / legendary
---@field discardable boolean|nil
---@field tags string[]|nil
---@field modifiers table<string, number>|nil  属性词条（走 Unit:AddModifier）
---@field skills string[]|nil           物品主动技能（授予后为手动模式）
---@field consumable { charges: integer, destroyOnEmpty: boolean, cooldown: number }|nil
---@field vision number|nil            被动视野加成（米，m03 火把）
---@field price integer|nil            基础价（商店标价；卖价为一半）
---@field description string|nil

---@class ItemSlot
---@field defId string
---@field count integer             堆叠数量（可堆叠消耗品；其他物品恒为 1）
---@field charges number             -- -1 为无限
---@field skillSlots table<string, integer>|nil   技能 id -> 按钮槽（0 起）
---@field source string              词条/技能归属（每件物品唯一，重复物品互不影响）

---@class Inventory
---@field cap integer
---@field slots ItemSlot[]

---@type table<string, ItemDef>
local defs_ = {}

---@type table<integer, Inventory>
local bags_ = {}

--- 物品实例自增 id（重复物品的修饰器 source 必须不同）
local nextSourceId_ = 0

-- ============================================================================
-- 定义
-- ============================================================================

--- 注册物品定义
---@param def ItemDef
function Item.Register(def)
    defs_[def.id] = def
end

---@param id string
---@return ItemDef|nil
function Item.GetDef(id)
    return defs_[id]
end

--- 卖回价（GDD 6.6）：基础价的 50%；无标价物品保底 10 金
--- 唯一决策点：HUD 卖回页与关卡卖出门都走这里，避免两处各写一份规则
---@param defId string
---@return integer
function Item.SellPrice(defId)
    local def = defs_[defId]
    if not def or not def.price or def.price <= 0 then return 10 end
    return math.max(1, math.floor(def.price * 0.5))
end

-- ============================================================================
-- 背包
-- ============================================================================

--- 绑定背包到单位（一局开始清空，GDD 6.1）
---@param unit Unit
---@param cap integer|nil
function Item.Init(unit, cap)
    bags_[unit.id] = { cap = cap or Item.DEFAULT_CAP, slots = {} }
end

---@param unit Unit
---@return Inventory|nil
function Item.GetBag(unit)
    return bags_[unit.id]
end

--- 当前背包内容
---@param unit Unit
---@return ItemSlot[]
function Item.List(unit)
    local bag = bags_[unit.id]
    if not bag then return {} end
    return bag.slots
end

---@param unit Unit
---@return integer
function Item.Count(unit)
    local bag = bags_[unit.id]
    return bag and #bag.slots or 0
end

--- 物品主动技能的按钮数据（技能栏组装用；不暴露内部槽位结构）
--- 按背包顺序压缩分配显示槽并去重：同名技能只出一个按钮，物品用尽后不留空槽
---@param unit Unit
---@return { id: string, name: string, defId: string, slot: integer, charges: number|nil }[]
function Item.ListSkillButtons(unit)
    local out = {}
    local bag = bags_[unit.id]
    if not bag then return out end

    local slotOf = {}
    local nextSlot = 0
    for _, s in ipairs(bag.slots) do
        local def = Item.GetDef(s.defId)
        if def and def.skills then
            for _, sid in ipairs(def.skills) do
                if slotOf[sid] == nil then
                    local sk = Skill.GetDef(sid)
                    if sk then
                        if nextSlot < Item.MAX_SKILL_SLOTS then
                            slotOf[sid] = nextSlot
                            out[#out + 1] = { id = sid, name = sk.name, defId = s.defId,
                                              slot = nextSlot,
                                              charges = Item.GetCharges(unit, s.defId) }
                            nextSlot = nextSlot + 1
                        else
                            slotOf[sid] = -1    -- 达到上限：跳过
                        end
                    end
                end
            end
        end
    end
    return out
end

--- 背包内物品的被动视野加成之和（m03 火把照明）
---@param unit Unit
---@return number
function Item.TotalVision(unit)
    local vision = 0
    local bag = bags_[unit.id]
    if not bag then return vision end
    for _, s in ipairs(bag.slots) do
        local def = Item.GetDef(s.defId)
        if def and def.vision then vision = vision + def.vision end
    end
    return vision
end

--- 背包视图（HUD 渲染用）
---@param unit Unit
---@return { cap: integer, items: { defId: string, name: string, rarity: string, description: string, charges: number|nil, count: integer }[] }
function Item.BuildView(unit)
    local view = { cap = 10, items = {} }
    local bag = bags_[unit.id]
    if not bag then return view end
    view.cap = bag.cap
    for _, s in ipairs(bag.slots) do
        local def = Item.GetDef(s.defId)
        if def then
            view.items[#view.items + 1] = {
                defId = s.defId,
                name = def.name,
                rarity = def.rarity or "common",
                description = def.description or "",
                charges = s.charges,
                count = s.count or 1,
                icon = Art.ItemIcon(s.defId),
                frame = Art.FrameRarity(def.rarity or "common"),
            }
        end
    end
    return view
end

--- 背包快照（跨图继承导出/调试用；不暴露内部槽位结构）
---@param unit Unit
---@return { defId: string, count: integer, charges: number|nil, discardable: boolean|nil }[]
function Item.Snapshot(unit)
    local out = {}
    local bag = bags_[unit.id]
    if not bag then return out end
    for _, s in ipairs(bag.slots) do
        local def = Item.GetDef(s.defId)
        out[#out + 1] = { defId = s.defId, count = s.count or 1, charges = s.charges,
                          discardable = def and def.discardable or nil }
    end
    return out
end

---@param unit Unit
---@param defId string
---@return ItemSlot|nil
local function FindSlot(unit, defId)
    local bag = bags_[unit.id]
    if not bag then return nil end
    for _, s in ipairs(bag.slots) do
        if s.defId == defId then return s end
    end
    return nil
end

--- 分配一个物品技能按钮槽（0 ~ 5，满了返回 nil）
--- 同时统计背包已有物品与本次待分配的槽，保证多技能物品各占一个槽
---@param bag Inventory
---@param pending table<string, integer>|nil
---@return integer|nil
local function AllocSkillSlot(bag, pending)
    local used = {}
    for _, s in ipairs(bag.slots) do
        if s.skillSlots then
            for _, v in pairs(s.skillSlots) do used[v] = true end
        end
    end
    if pending then
        for _, v in pairs(pending) do used[v] = true end
    end
    local slot = 0
    while used[slot] do slot = slot + 1 end
    if slot < Item.MAX_SKILL_SLOTS then return slot end
    return nil
end

--- 已有物品提供的同名技能槽（重复物品共用同一按钮，避免重复按钮与移除后留空槽）
---@param bag Inventory
---@param skillId string
---@return integer|nil
local function FindSkillSlot(bag, skillId)
    for _, s in ipairs(bag.slots) do
        if s.skillSlots and s.skillSlots[skillId] then
            return s.skillSlots[skillId]
        end
    end
    return nil
end

--- 业务上可堆叠：纯消耗品（无属性词条 / 视野），避免堆叠后词条只生效一次
---@param def ItemDef
---@return boolean
local function Stackable(def)
    return def.consumable ~= nil
        and def.consumable.destroyOnEmpty ~= false
        and def.modifiers == nil and def.vision == nil
end

--- 移除整格：回收技能（仅当无其他物品提供）、词条与槽位
---@param unit Unit
---@param slot ItemSlot
local function RemoveSlot(unit, slot)
    local def = defs_[slot.defId]
    local bag = bags_[unit.id]
    if not bag then return end

    -- 技能：仅当背包内没有其他物品仍提供同一技能时才移除
    for _, sid in ipairs((def and def.skills) or {}) do
        local stillOwned = false
        for _, s in ipairs(bag.slots) do
            if s ~= slot then
                local d2 = defs_[s.defId]
                for _, sid2 in ipairs((d2 and d2.skills) or {}) do
                    if sid2 == sid then stillOwned = true; break end
                end
            end
            if stillOwned then break end
        end
        if not stillOwned then Skill.Detach(unit, sid) end
    end

    unit:RemoveModifiersBySource(slot.source or slot.defId)

    for i, s in ipairs(bag.slots) do
        if s == slot then
            table.remove(bag.slots, i)
            break
        end
    end
end

--- 放入物品：可堆叠消耗品只增数量；否则先检查容量再落库
---@param unit Unit
---@param defId string
---@return boolean ok
---@return string|nil reason
function Item.Add(unit, defId)
    local def = defs_[defId]
    if not def then return false, "undefined" end
    local bag = bags_[unit.id]
    if not bag then return false, "no_bag" end

    -- 同类可堆叠消耗品：并入已有格，不占新格、不重复加词条
    if Stackable(def) then
        local existing = FindSlot(unit, defId)
        if existing then
            existing.count = (existing.count or 1) + 1
            return true
        end
    end

    if #bag.slots >= bag.cap then return false, "full" end

    -- 词条：每件物品独立 source，重复物品互不影响（移除一件不会清掉另一件的加成）
    nextSourceId_ = nextSourceId_ + 1
    local source = defId .. "@" .. nextSourceId_
    unit:AddPermanentModifiers(def.modifiers, source)

    -- 技能（手动模式，不参与自动施法）；同名技能复用已有按钮槽
    ---@type table<string, integer>|nil
    local skillSlots = nil
    for _, sid in ipairs(def.skills or {}) do
        if Skill.Grant(unit, sid, Skill.MANUAL) then
            skillSlots = skillSlots or {}
            local slot = FindSkillSlot(bag, sid) or AllocSkillSlot(bag, skillSlots)
            if slot then
                skillSlots[sid] = slot
            else
                print("[Item] 物品技能槽已满: " .. defId .. " / " .. sid)
            end
        end
    end

    local charges = -1
    if def.consumable then
        charges = def.consumable.charges or 0
    end

    table.insert(bag.slots, {
        defId = defId,
        count = 1,
        charges = charges,
        skillSlots = skillSlots,
        source = source,
    })
    return true
end

--- 移除 n 件物品（默认 1）；堆叠时减少数量，整格移除时才回收技能与词条
---@param unit Unit
---@param defId string
---@param n integer|nil
---@return boolean
function Item.Remove(unit, defId, n)
    n = n or 1
    local slot = FindSlot(unit, defId)
    if not slot then return false end

    if (slot.count or 1) > n then
        slot.count = (slot.count or 1) - n
        local def = defs_[defId]
        if def and def.consumable then
            slot.charges = def.consumable.charges or 1   -- 剩余物品视为满充能
        end
        return true
    end

    RemoveSlot(unit, slot)
    return true
end

-- ============================================================================
-- 充能
-- ============================================================================

--- 剩余可用充能（同类多件合计；非消耗品返回 nil；-1 = 无限）
---@param unit Unit
---@param defId string
---@return number|nil
function Item.GetCharges(unit, defId)
    local def = defs_[defId]
    if not def or not def.consumable then return nil end
    local bag = bags_[unit.id]
    if not bag then return nil end

    local per = def.consumable.charges or 1
    local total, found = 0, false
    for _, s in ipairs(bag.slots) do
        if s.defId == defId then
            found = true
            if s.charges < 0 then return -1 end
            total = total + math.max(0, (s.count or 1) - 1) * per + math.max(0, s.charges)
        end
    end
    return found and total or nil
end

--- 覆盖充能（跨图继承恢复用；-1 = 无限）
---@param unit Unit
---@param defId string
---@param charges number
---@return boolean ok
function Item.SetCharges(unit, defId, charges)
    local slot = FindSlot(unit, defId)
    if not slot then return false end
    slot.charges = charges
    return true
end

--- 覆盖堆叠数量（跨图继承恢复用）
---@param unit Unit
---@param defId string
---@param count integer
---@return boolean ok
function Item.SetCount(unit, defId, count)
    local slot = FindSlot(unit, defId)
    if not slot then return false end
    slot.count = math.max(1, math.floor(count))
    return true
end

--- 消耗一次充能；耗尽且 destroyOnEmpty 时：堆叠还有余量就换下一件，否则移除整格
---@param unit Unit
---@param defId string
---@return boolean ok
---@return boolean removed
function Item.Consume(unit, defId)
    local slot = FindSlot(unit, defId)
    if not slot then return false, false end
    local def = defs_[defId]
    if not def or not def.consumable then return true, false end
    if slot.charges < 0 then return true, false end
    if slot.charges <= 0 then return false, false end

    slot.charges = slot.charges - 1
    if slot.charges > 0 then return true, false end

    if def.consumable.destroyOnEmpty then
        if (slot.count or 1) > 1 then
            slot.count = slot.count - 1
            slot.charges = def.consumable.charges or 1
            return true, false
        end
        RemoveSlot(unit, slot)
        return true, true
    end
    return true, false
end

--- 技能归属的物品（HUD 按钮与施法路由用）
---@param unit Unit
---@param skillId string
---@return string|nil defId
function Item.ItemSkillOwner(unit, skillId)
    local bag = bags_[unit.id]
    if not bag then return nil end
    for _, s in ipairs(bag.slots) do
        local def = defs_[s.defId]
        for _, sid in ipairs((def and def.skills) or {}) do
            if sid == skillId then return s.defId end
        end
    end
    return nil
end

--- 施放物品技能后扣一次充能（封装"查归属 → 扣充能"，施法路由一条命令完成）
---@param unit Unit
---@param skillId string
---@return boolean ok       有归属物品且扣减成功（非消耗品恒 true）
---@return boolean removed 耗尽后被移除（需重建技能栏）
---@return string|nil defId 归属物品 id（提示文案用）
function Item.ConsumeSkillCharge(unit, skillId)
    local defId = Item.ItemSkillOwner(unit, skillId)
    if not defId then return false, false, nil end
    local ok, removed = Item.Consume(unit, defId)
    return ok, removed, defId
end

return Item
