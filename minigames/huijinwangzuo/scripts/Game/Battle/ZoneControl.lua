-- ============================================================================
-- 多区域防守（m07 等）
--
-- 每个区域按「敌对单位进入 → 控制度下降；玩家/随从在场 → 控制度恢复」运行。
-- 控制度 1 = 已守住，0 = 失守；丢失/夺回通过事件返回给关卡层（生成援军、提示）。
-- 只做区域状态计算，不操作场景/UI（显式依赖）。
-- ============================================================================

local Faction = require("Game.Battle.Faction")

local ZoneControl = {}

---@class ZoneDef
---@field id string
---@field name string
---@field pos Vector3
---@field radius number|nil
---@field captureTime number|nil   敌对清空控制所需秒数（缺省 6）
---@field restoreTime number|nil   友方恢复控制所需秒数（缺省 3）
---@field onLostSpawn table|nil    { enemyId, count } 失守时生成的援军

---@class ZoneState
---@field def ZoneDef
---@field control number
---@field held boolean
---@field hostiles integer
---@field friendlies integer

---@type ZoneState[]
local zones_ = {}

---@param defs ZoneDef[]|nil
function ZoneControl.Load(defs)
    zones_ = {}
    for _, d in ipairs(defs or {}) do
        zones_[#zones_ + 1] = {
            def = d, control = 1.0, held = true, hostiles = 0, friendlies = 0,
        }
    end
end

function ZoneControl.Reset()
    zones_ = {}
end

---@return boolean
function ZoneControl.HasZones()
    return #zones_ > 0
end

---@param u Unit
---@return boolean
local function IsFriendly(u)
    return u.faction == "player"
        or Faction.Relation("player", u.faction) == Faction.FRIENDLY
end

---@param u Unit
---@return boolean
local function IsHostile(u)
    return Faction.Relation("player", u.faction) == Faction.HOSTILE
end

--- 每帧更新控制度
---@param dt number
---@param units Unit[]
---@return { type: string, zone: ZoneDef }[]
function ZoneControl.Update(dt, units)
    local events = {}
    for _, z in ipairs(zones_) do
        local d = z.def
        local hostiles, friendlies = 0, 0
        local r2 = (d.radius or 5.0) ^ 2
        for _, u in ipairs(units) do
            if u.alive then
                local dx = u.pos.x - d.pos.x
                local dz = u.pos.z - d.pos.z
                if dx * dx + dz * dz <= r2 then
                    if IsHostile(u) then
                        hostiles = hostiles + 1
                    elseif IsFriendly(u) then
                        friendlies = friendlies + 1
                    end
                end
            end
        end

        z.hostiles, z.friendlies = hostiles, friendlies
        local wasHeld = z.held

        if hostiles > 0 then
            z.control = math.max(0, z.control - dt / (d.captureTime or 6.0))
        elseif friendlies > 0 then
            z.control = math.min(1, z.control + dt / (d.restoreTime or 3.0))
        end

        z.held = z.control >= 0.999
        if wasHeld and not z.held then
            events[#events + 1] = { type = "lost", zone = d }
        elseif not wasHeld and z.held then
            events[#events + 1] = { type = "restored", zone = d }
        end
    end
    return events
end

--- 纯数据视图（BattleView 用）
---@return { id: string, name: string, control: number, held: boolean, hostiles: integer, friendlies: integer }[]
function ZoneControl.View()
    local out = {}
    for _, z in ipairs(zones_) do
        out[#out + 1] = {
            id = z.def.id, name = z.def.name, control = z.control,
            held = z.held, hostiles = z.hostiles, friendlies = z.friendlies,
        }
    end
    return out
end

---@return boolean
function ZoneControl.AllLost()
    if #zones_ == 0 then return false end
    for _, z in ipairs(zones_) do
        if z.control > 0.001 then return false end
    end
    return true
end

---@return boolean
function ZoneControl.AllHeld()
    for _, z in ipairs(zones_) do
        if not z.held then return false end
    end
    return #zones_ > 0
end

---@return integer
function ZoneControl.HeldCount()
    local n = 0
    for _, z in ipairs(zones_) do
        if z.held then n = n + 1 end
    end
    return n
end

---@return integer
function ZoneControl.Count()
    return #zones_
end

return ZoneControl
