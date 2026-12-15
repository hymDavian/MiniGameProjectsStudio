-- ============================================================================
-- 可交互物（GDD 7.1 / 7.2 / 7.4）
--
-- 四种能力槽：shop / dialogs / trigger / pickup
-- 单一行为直接执行；多种行为弹 action sheet（商店永远第一项）
-- ============================================================================

local Interact = {}

Interact.INTERACT_RANGE = 3.0      -- 进入范围才显示交互键

---@class Interactable
---@field id string
---@field kind string          shop / npc / lever / pickup
---@field pos Vector3
---@field radius number
---@field shopId string|nil
---@field dialogId string|nil
---@field triggerId string|nil
---@field itemId string|nil
---@field gold integer|nil    拾取时直接给予的金币（无物品也可拾取）
---@field choices { label: string, triggerId: string }[]|nil  多分支选择（只显示这些选项）
---@field dialogByFlag { flag: string, values: table<string, string>, default: string|nil }|nil
---@field label string        交互键上显示的名字
---@field actionLabel string|nil 选项按钮文案（机关类缺省「启动机关」）
---@field requiresItem table|nil { itemId, count } 前置物品（不足时不可执行）
---@field def table            地图数据原表
---@field node Node|nil
---@field used boolean
---@field disabled boolean    条件未满足时置 true（显示与执行共用同一道闸）

---@type Interactable[]
local list_ = {}
---@type Interactable|nil
local nearest_ = nil

--- 清空
function Interact.Clear()
    list_ = {}
    nearest_ = nil
end

--- 检查前置物品是否满足（不足时返回缺口，供 UI 提示）
---@param it Interactable
---@param unit Unit
---@param itemLib table Item 模块
---@return boolean ok
---@return string|nil missingItemId
---@return number missingCount
function Interact.CheckRequires(it, unit, itemLib)
    local req = it.requiresItem
    if not req then return true, nil, 0 end
    local have = 0
    for _, slot in ipairs(itemLib.List(unit)) do
        if slot.defId == req.itemId then
            have = have + (slot.count or 1)
        end
    end
    local need = req.count or 1
    if have >= need then return true, nil, 0 end
    return false, req.itemId, need - have
end

--- 注册一个可交互物
---@param def table
---@return Interactable
function Interact.Add(def)
    local it = {
        id = def.id,
        kind = def.kind or "pickup",
        pos = def.pos or Vector3.ZERO,
        radius = def.radius or Interact.INTERACT_RANGE,
        shopId = def.shopId,
        dialogId = def.dialogId,
        triggerId = def.triggerId,
        itemId = def.itemId,
        gold = def.gold,
        choices = def.choices,
        dialogByFlag = def.dialogByFlag,
        label = def.label or "交互",
        actionLabel = def.actionLabel,
        requiresItem = def.requiresItem,
        def = def,                  -- 地图数据原表（onPickup / onDialog / rescue 等声明式字段）
        node = nil,
        used = false,
        disabled = def.locked == true,   -- locked：初始禁用，由效果表 unlock 解锁
    }
    table.insert(list_, it)
    return it
end

--- 按 id 启用/禁用交互物（撤离点未就绪、机关已用等条件闸）
---@param id string
---@param disabled boolean
function Interact.SetDisabled(id, disabled)
    for _, it in ipairs(list_) do
        if it.id == id then
            it.disabled = disabled
            return
        end
    end
end

--- 每帧更新最近的可交互物
---@param playerPos Vector3
---@return Interactable|nil
function Interact.UpdateNearest(playerPos)
    local best, bestDist = nil, math.huge
    for _, it in ipairs(list_) do
        if not it.used and not it.disabled then
            local d = (it.pos - playerPos):Length()
            if d <= it.radius and d < bestDist then
                best, bestDist = it, d
            end
        end
    end
    nearest_ = best
    return best
end

---@return Interactable|nil
function Interact.GetNearest()
    return nearest_
end

--- 靠近但仍被禁用的交互物（如林心未解锁），用于提示玩家下一步
---@param playerPos Vector3
---@param extraRange number|nil 相对交互半径的额外距离
---@return Interactable|nil
function Interact.NearDisabled(playerPos, extraRange)
    local pad = extraRange or 2.0
    local best, bestDist = nil, math.huge
    for _, it in ipairs(list_) do
        if not it.used and it.disabled then
            local d = (it.pos - playerPos):Length()
            local limit = it.radius + pad
            if d <= limit and d < bestDist then
                best, bestDist = it, d
            end
        end
    end
    return best
end

--- 小地图标点（仅未消耗的可交互物；救援/拾取后不再显示）
---@return { x: number, z: number, kind: string }[]
function Interact.GetMinimapMarks()
    local out = {}
    for _, it in ipairs(list_) do
        if not it.used then
            out[#out + 1] = {
                x = it.pos.x, z = it.pos.z,
                kind = it.kind or "pickup",
            }
        end
    end
    return out
end

--- 按 id 取可交互物（验收/调试用）
---@param id string
---@return Interactable|nil
function Interact.Get(id)
    for _, it in ipairs(list_) do
        if it.id == id then return it end
    end
    return nil
end

--- 判断该对象有哪些行为，返回选项列表（GDD 7.2 排序规则）
---@param it Interactable
---@return { kind: string, label: string, triggerId: string|nil }[]
function Interact.BuildOptions(it)
    local opts = {}
    -- 商店永远第一
    if it.shopId then
        table.insert(opts, { kind = "shop", label = "打开商店" })
    end
    if it.dialogId then
        table.insert(opts, { kind = "dialog", label = "交谈" })
    end
    if it.choices then
        for _, c in ipairs(it.choices) do
            table.insert(opts, {
                kind = "trigger", label = c.label, triggerId = c.triggerId,
            })
        end
    elseif it.triggerId then
        local label = (it.kind == "escape") and "撤离"
            or (it.actionLabel or "启动机关")
        table.insert(opts, { kind = it.kind == "escape" and "escape" or "trigger",
                             label = label })
    end
    if it.itemId or it.gold then
        table.insert(opts, { kind = "pickup", label = "拾取" })
    end
    return opts
end

return Interact