-- ============================================================================
-- 战斗视图数据（UI_CODE_DESIGN §3.6 BattleView）
--
-- App 层唯一职责：把业务状态翻译成纯数据（无函数字段、无引擎对象引用）。
-- UI 层只读本表渲染，不查 Unit / Quest / Skill。
--
-- 约定：Build 系列原地更新同一张表（零分配），UI 每帧读 struct 即可。
-- ============================================================================

local BattleView = {}

-- 探索记忆按地形格（与 NavGrid / terrainSize.cell 对齐），不是固定 32 格。
local cols_, rows_ = 0, 0
local cell_ = 2.0

-- ---------------------------------------------------------------------------
-- 结构（初始化一次）
-- ---------------------------------------------------------------------------

---@class BattleViewData
---@field hero { name: string, level: integer, hp: number, maxHp: number, mp: number, maxMp: number, gold: integer }
---@field followers { alive: integer, total: integer }
---@field quest { name: string, objectives: { desc: string, current: integer, count: integer, done: boolean }[] }
---@field castFate string          任务卡下方的命运追踪行（第三人称现状，不含"你"）
---@field skills { id: string, name: string, cd: number, cdMax: number, mode: string, usable: boolean, itemDefId: string|nil, charges: number|nil, slot: integer }[]
---@field itemSlots integer          物品技能最大槽位（含空缺，-1 表示无）
---@field buffs { id: string, name: string, stacks: integer, remain: number, duration: number, debuff: boolean }[]
---@field boss { name: string, hp: number, maxHp: number, thresholds: number[], art: string|nil }|nil
---@field target { name: string, hp: number, maxHp: number, level: integer, art: string|nil }|nil
---@field zones { id: string, name: string, control: number, held: boolean, hostiles: integer, friendlies: integer }[]
---@field minimap { x: number, z: number, dirX: number, dirZ: number, radius: number, bounds: number,
---                 cols: integer, rows: integer, cell: number, gridSize: integer,
---                 explored: boolean[][], visible: boolean[][], passable: boolean[][]|nil,
---                 enemies: { x: number, z: number, kind: string }[],
---                 marks: { x: number, z: number, kind: string }[] }
---@field interact { label: string, actionLabel: string|nil }|nil
---@field bag { cap: integer, items: { defId: string, name: string, rarity: string, description: string, charges: number|nil, count: integer|nil, discardable: boolean|nil }[] }
---@field time number
---@field timeLeft number

---@type BattleViewData
local data_ = {
    hero = { name = "", level = 1, hp = 1, maxHp = 1, mp = 0, maxMp = 1, gold = 0 },
    followers = { alive = 0, total = 0 },
    quest = { name = "", objectives = {} }, castFate = "",
    skills = {}, itemSlots = -1, buffs = {}, boss = nil, target = nil,
    zones = {}, minimap = { x = 0, z = 0, dirX = 0, dirZ = 1,
        radius = 12, bounds = 48, enemies = {}, marks = {} },
    interact = nil, bag = { cap = 10, items = {} }, time = 0, timeLeft = 0,
}

---@type boolean[][]
local explored_ = {}
---@type boolean[][]
local visible_ = {}
---@type boolean[][]|nil
local passable_ = nil
---@type { x: number, z: number, kind: string }[]
local shownEnemies_ = {}
---@type { x: number, z: number, kind: string }[]
local shownMarks_ = {}

--- 重置整表（进入关卡时调用）
function BattleView.Reset()
    data_.hero = { name = "", level = 1, hp = 1, maxHp = 1, mp = 0, maxMp = 1, gold = 0 }
    data_.followers = { alive = 0, total = 0 }
    data_.quest = { name = "", objectives = {} }
    data_.castFate = ""
    data_.skills = {}
    data_.itemSlots = -1
    data_.buffs = {}
    data_.boss = nil
    data_.target = nil
    data_.zones = {}
    data_.minimap = {
        x = 0, z = 0, dirX = 0, dirZ = 1, radius = 12, bounds = 48,
        enemies = {}, marks = {},
    }
    data_.interact = nil
    data_.bag = { cap = 10, items = {} }
    data_.time = 0
    data_.timeLeft = 0
    for z = 1, rows_ do
        local e, v = explored_[z], visible_[z]
        if e then
            for x = 1, cols_ do
                e[x] = false
                if v then v[x] = false end
            end
        end
    end
end

--- 按当前关卡地形建立探索格（进图时调用；会清掉上一张图的记忆）
---@param cols integer
---@param rows integer
---@param cell number
---@param passable boolean[][]|nil  [z][x]，与 NavGrid 同索引
function BattleView.ConfigureMap(cols, rows, cell, passable)
    cols_ = math.max(1, math.floor(cols))
    rows_ = math.max(1, math.floor(rows))
    cell_ = cell > 0 and cell or 2.0
    explored_ = {}
    visible_ = {}
    for z = 1, rows_ do
        local e, v = {}, {}
        for x = 1, cols_ do
            e[x] = false
            v[x] = false
        end
        explored_[z] = e
        visible_[z] = v
    end
    passable_ = passable
    print(string.format("[Map] 探索网格 %d×%d，格 %.1f 米", cols_, rows_, cell_))
end

BattleView.Reset()

--- 当前视图数据（UI 只读引用；不要往表里写函数）
---@return BattleViewData
function BattleView.Data()
    return data_
end

-- ---------------------------------------------------------------------------
-- 写入
-- ---------------------------------------------------------------------------

--- 状态卡
---@param unit Unit
function BattleView.SetHero(unit)
    if not unit then return end
    local h = data_.hero
    h.name = unit.name
    h.level = unit.level
    h.hp = unit.hp
    h.maxHp = unit:GetStat("maxHp")
    h.mp = unit.mp
    h.maxMp = unit.maxMp
    h.gold = math.floor(unit.gold or 0)
end

--- 随从存活数
---@param alive integer
---@param total integer
function BattleView.SetFollowers(alive, total)
    data_.followers.alive = alive
    data_.followers.total = total
end

--- 任务卡
---@param quest QuestDef|nil
function BattleView.SetQuest(quest)
    local q = data_.quest
    if not quest then
        q.name = ""
        q.objectives = {}
        return
    end
    q.name = quest.name or ""
    local list = {}
    for _, o in ipairs(quest.objectives or {}) do
        list[#list + 1] = {
            desc = o.desc, current = o.current, count = o.count, done = o.done,
        }
    end
    q.objectives = list
end

--- 命运追踪行（UI 只读字符串；空文案表示不显示）
---@param text string|nil
function BattleView.SetCastFate(text)
    data_.castFate = text or ""
end

--- 技能栏（英雄技能 + 物品技能；物品槽不重排，空缺保留）
---@param skills table[] { id, name, cd, cdMax, mode, usable }
---@param itemSlots integer 最大物品槽位（-1 = 无物品技能）
function BattleView.SetSkills(skills, itemSlots)
    data_.skills = skills
    data_.itemSlots = itemSlots
end

--- Buff 栏（玩家自身 buff/debuff 快照）
---@param list table[]|nil { id, name, stacks, remain, duration, debuff }
function BattleView.SetBuffs(list)
    data_.buffs = list or {}
end

--- Boss 血条（普通怪不传 = 隐藏）
---@param boss table|nil { name, hp, maxHp, thresholds, art }
function BattleView.SetBoss(boss)
    data_.boss = boss
end

--- 当前手动锁定的目标（无目标时隐藏）
---@param target table|nil { name, hp, maxHp, level, art }
function BattleView.SetTarget(target)
    data_.target = target
end

--- 多区域防守状态（无区域时传 nil / 空表隐藏）
---@param list { id: string, name: string, control: number, held: boolean, hostiles: integer, friendlies: integer }[]|nil
function BattleView.SetZones(list)
    data_.zones = list or {}
end

--- 交互键
---@param label string|nil
---@param actionLabel string|nil
---@param icon string|nil
function BattleView.SetInteract(label, actionLabel, icon)
    if label then
        data_.interact = { label = label, actionLabel = actionLabel, icon = icon }
    else
        data_.interact = nil
    end
end

--- 背包
---@param view { cap: integer, items: table[] }|nil
function BattleView.SetBag(view)
    if not view then
        data_.bag = { cap = 10, items = {} }
        return
    end
    local items = {}
    for _, it in ipairs(view.items or {}) do
        items[#items + 1] = {
            defId = it.defId, name = it.name, rarity = it.rarity,
            description = it.description, charges = it.charges,
            count = it.count, discardable = it.discardable,
        }
    end
    data_.bag = { cap = view.cap or 10, items = items }
end

--- 计时
---@param time number
---@param timeLeft number
function BattleView.SetClock(time, timeLeft)
    data_.time = time
    data_.timeLeft = timeLeft
end

--- 世界坐标 → 地形格（与 NavGrid.WorldToGrid 同一公式）
---@param wx number
---@param wz number
---@return integer gx, integer gz
local function WorldToCell(wx, wz)
    local gx = math.floor(wx / cell_ + cols_ / 2 + 0.5)
    local gz = math.floor(wz / cell_ + rows_ / 2 + 0.5)
    return gx, gz
end

--- 格心是否落在某个视野圆内
---@param wx number
---@param wz number
---@param sources { x: number, z: number, r: number }[]
---@param n integer
---@return boolean
local function InSources(wx, wz, sources, n)
    for i = 1, n do
        local s = sources[i]
        if s then
            local dx, dz = wx - s.x, wz - s.z
            local r = s.r
            if dx * dx + dz * dz <= r * r then return true end
        end
    end
    return false
end

--- 把一个世界点所在格记成已探索；当前看得见时再记一帧「亮」
---@param wx number
---@param wz number
---@param bright boolean
local function RevealPoint(wx, wz, bright)
    if cols_ < 1 then return end
    local gx, gz = WorldToCell(wx, wz)
    local e = explored_[gz]
    if not e or gx < 1 or gx > cols_ then return end
    e[gx] = true
    if bright then
        local v = visible_[gz]
        if v then v[gx] = true end
    end
end

--- 视野圆内的地形格：曾探索留下，当前视野另记一帧
---@param sx number
---@param sz number
---@param radius number
local function StampSource(sx, sz, radius)
    if cols_ < 1 or radius <= 0 then return end
    local r2 = radius * radius
    local reach = math.ceil(radius / cell_) + 1
    local cgx, cgz = WorldToCell(sx, sz)
    local z0 = math.max(1, cgz - reach)
    local z1 = math.min(rows_, cgz + reach)
    local x0 = math.max(1, cgx - reach)
    local x1 = math.min(cols_, cgx + reach)
    for gz = z0, z1 do
        local eRow = explored_[gz]
        local vRow = visible_[gz]
        if eRow and vRow then
            for gx = x0, x1 do
                local cx = (gx - cols_ / 2) * cell_
                local cz = (gz - rows_ / 2) * cell_
                local dx, dz = cx - sx, cz - sz
                if dx * dx + dz * dz <= r2 then
                    eRow[gx] = true
                    vRow[gx] = true
                end
            end
        end
    end
end

local function ClearVisible()
    for z = 1, rows_ do
        local row = visible_[z]
        if row then
            for x = 1, cols_ do row[x] = false end
        end
    end
end

local function Trim(list, n)
    for i = #list, n + 1, -1 do list[i] = nil end
end

--- 小地图 / 大地图（世界固定朝北）
--- 投影约定：地图以玩家为圆心，世界 -Z 朝上、世界 -X 朝右
--- （Player.X_SIGN = -1：屏幕右 = 世界 -X；镜头固定 +Z 侧朝 -Z 看）
--- 探索按地形格累计，来源是全部启用的视野圆（英雄、随从等），离开视野后格子仍留着。
--- 敌人只保留当前视野内的，不写进探索记忆。
---@param px number
---@param pz number
---@param dirX number     玩家朝向的世界方向 X 分量
---@param dirZ number     玩家朝向的世界方向 Z 分量
---@param radius number 英雄当前视野半径（米，小地图缩放用）
---@param enemies table[] { x, z, kind }
---@param marks table[] { x, z, kind }
---@param sources { x: number, z: number, r: number }[]|nil
---@param sourceCount integer|nil
function BattleView.SetMinimap(px, pz, dirX, dirZ, radius, enemies, marks, sources, sourceCount)
    local m = data_.minimap
    m.x = px
    m.z = pz
    m.dirX = dirX or 0
    m.dirZ = dirZ or 1
    m.radius = radius or 12
    local halfW = cols_ * cell_ * 0.5
    local halfH = rows_ * cell_ * 0.5
    m.bounds = math.max(halfW, halfH)
    if m.bounds <= 0 then m.bounds = 48 end
    m.cols = cols_
    m.rows = rows_
    m.cell = cell_
    m.gridSize = cols_
    m.explored = explored_
    m.visible = visible_
    m.passable = passable_

    ClearVisible()
    local n = sourceCount or (sources and #sources or 0)
    if sources and n > 0 then
        for i = 1, n do
            local s = sources[i]
            if s and s.r > 0 then StampSource(s.x, s.z, s.r) end
        end
    elseif m.radius > 0 then
        StampSource(px, pz, m.radius)
    end

    local function SeenNow(wx, wz)
        if n > 0 then return InSources(wx, wz, sources or {}, n) end
        local dx, dz = wx - px, wz - pz
        local r = m.radius
        return dx * dx + dz * dz <= r * r
    end

    local ei = 0
    for _, e in ipairs(enemies or {}) do
        if SeenNow(e.x, e.z) then
            RevealPoint(e.x, e.z, true)
            ei = ei + 1
            local slot = shownEnemies_[ei]
            if not slot then
                slot = { x = 0.0, z = 0.0, kind = "enemy" }
                shownEnemies_[ei] = slot
            end
            slot.x, slot.z, slot.kind = e.x, e.z, e.kind or "enemy"
        end
    end
    Trim(shownEnemies_, ei)
    m.enemies = shownEnemies_

    local mi = 0
    for _, mark in ipairs(marks or {}) do
        local seenNow = SeenNow(mark.x, mark.z)
        if seenNow then RevealPoint(mark.x, mark.z, true) end
        local gx, gz = WorldToCell(mark.x, mark.z)
        local row = explored_[gz]
        if row and row[gx] then
            mi = mi + 1
            local slot = shownMarks_[mi]
            if not slot then
                slot = { x = 0.0, z = 0.0, kind = "pickup" }
                shownMarks_[mi] = slot
            end
            slot.x, slot.z, slot.kind = mark.x, mark.z, mark.kind or "pickup"
        end
    end
    Trim(shownMarks_, mi)
    m.marks = shownMarks_
end

--- 探索状态查询（逻辑侧/验收用）
---@param gx number 网格列 [1, cols]
---@param gy number 网格行 [1, rows]
---@return boolean
function BattleView.IsExplored(gx, gy)
    local row = explored_[gy]
    return row ~= nil and row[gx] == true
end

--- 探索状态位掩码（每行一个整数，bit(gx-1) = 已探索；列数超过 64 时只保留前 64 列）
---@return integer[]
function BattleView.ExploredMasks()
    local out = {}
    local cols = cols_
    if cols > 64 then cols = 64 end
    for r = 1, rows_ do
        local mask = 0
        local row = explored_[r]
        if row then
            for c = 1, cols do
                if row[c] then mask = mask | (1 << (c - 1)) end
            end
        end
        out[r] = mask
    end
    return out
end

---@return integer
function BattleView.GridSize()
    return cols_
end

return BattleView