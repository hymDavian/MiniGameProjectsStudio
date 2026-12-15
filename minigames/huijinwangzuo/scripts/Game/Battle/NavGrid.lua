-- ============================================================================
-- 导航网格：坡度通行性 + 共享流场
--
-- 敌人不需要各自跑 A*：同一目标格只算一次 BFS 距离场，所有追同一目标的敌人
-- 共享。距离场按目标格缓存（LRU 上限），字段缓冲走对象池，避免每帧分配。
--
-- 只依赖 Terrain 的高度网格（显式依赖，不读关卡状态）。
-- 通行性与混战生成的连通性分析共用本模块，避免两套判定漂移。
-- ============================================================================

local Terrain = require("Game.Battle.Terrain")
local Pool = require("Game.Core.Pool")

local NavGrid = {}

NavGrid.SLOPE_LIMIT = 3.5      -- 相邻格最大高差（米）；超过视为不可通行
NavGrid.FIELD_CACHE = 6        -- 同时缓存的距离场数量（玩家 + 随从 + 余量）
NavGrid.NEIGHBOR_RADIUS = 8    -- 目标格不可通行时向外找可行格的半径

---@type integer[][]
local DIR4 = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }
---@type integer[][]
local DIR8 = {
    { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 },
    { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 },
}

---@type table<integer, table<integer, boolean>>
local passable_ = {}
---@type table<integer, table>
local fields_ = {}
---@type table|nil
local fieldPool_ = nil
local fieldW_, fieldH_ = 0, 0
local stamp_ = 0

local function FieldKey(gx, gz)
    return gz * 100000 + gx
end

---@param gx integer
---@param gz integer
---@return boolean
function NavGrid.IsPassable(gx, gz)
    local row = passable_[gz]
    return row ~= nil and row[gx] == true
end

--- 世界坐标 → 网格顶点索引（与 Terrain 的顶点坐标一致）
---@param wx number
---@param wz number
---@return integer gx, integer gz
function NavGrid.WorldToGrid(wx, wz)
    local gx = math.floor(wx / Terrain.CELL + Terrain.WIDTH / 2 + 0.5)
    local gz = math.floor(wz / Terrain.CELL + Terrain.HEIGHT / 2 + 0.5)
    return math.max(1, math.min(Terrain.WIDTH, gx)),
           math.max(1, math.min(Terrain.HEIGHT, gz))
end

--- 网格顶点索引 → 世界坐标（y = 0，调用方按地形贴地）
---@param gx integer
---@param gz integer
---@return number x, number z
function NavGrid.GridToWorld(gx, gz)
    return (gx - Terrain.WIDTH / 2) * Terrain.CELL,
           (gz - Terrain.HEIGHT / 2) * Terrain.CELL
end

--- 找最近可行格（目标站在陡坡/边界时兜底）
---@param gx integer
---@param gz integer
---@param maxRadius integer|nil
---@return integer|nil nx, integer|nil nz
function NavGrid.NearestPassable(gx, gz, maxRadius)
    if NavGrid.IsPassable(gx, gz) then return gx, gz end
    local r = maxRadius or NavGrid.NEIGHBOR_RADIUS
    for radius = 1, r do
        for dz = -radius, radius do
            for dx = -radius, radius do
                if math.abs(dx) == radius or math.abs(dz) == radius then
                    local nx, nz = gx + dx, gz + dz
                    if NavGrid.IsPassable(nx, nz) then return nx, nz end
                end
            end
        end
    end
    return nil, nil
end

local function EnsurePool()
    local W, H = Terrain.WIDTH, Terrain.HEIGHT
    if fieldPool_ and fieldW_ == W and fieldH_ == H then return end
    fieldW_, fieldH_ = W, H
    fieldPool_ = Pool.New(function()
        local dist = {}
        for z = 1, H do dist[z] = {} end
        return { dist = dist, qx = {}, qz = {}, qn = 0, gx = 0, gz = 0, stamp = 0 }
    end, function(f)
        for z = 1, H do
            local row = f.dist[z]
            for x = 1, W do row[x] = nil end
        end
        f.qn = 0
        f.gx, f.gz, f.stamp = 0, 0, 0
    end)
end

--- 释放全部距离场缓存（地形重建时调用）
function NavGrid.ClearCache()
    for key, f in pairs(fields_) do
        if fieldPool_ then fieldPool_:Release(f) end
        fields_[key] = nil
    end
    stamp_ = 0
end

--- 重建通行性网格（Terrain.GenerateHeightmap 之后调用）
function NavGrid.Build()
    local W, H = Terrain.WIDTH, Terrain.HEIGHT
    if fieldW_ ~= W or fieldH_ ~= H then
        fields_ = {}
        fieldPool_ = nil
    end

    local h = Terrain.HeightGrid()
    passable_ = {}
    for z = 1, H do
        local row = {}
        passable_[z] = row
        local hz = h[z]
        for x = 1, W do
            local slope = 0
            if x < W then slope = math.max(slope, math.abs(hz[x + 1] - hz[x])) end
            if z < H then slope = math.max(slope, math.abs(h[z + 1][x] - hz[x])) end
            row[x] = slope <= NavGrid.SLOPE_LIMIT
        end
    end

    NavGrid.ClearCache()
end

--- BFS 可达格列表（混战连通性分析用）
---@param gx integer
---@param gz integer
---@return { x: integer, z: integer }[]
function NavGrid.ReachableCells(gx, gz)
    local out = {}
    if not NavGrid.IsPassable(gx, gz) then
        local nx, nz = NavGrid.NearestPassable(gx, gz)
        if not nx then return out end
        gx, gz = nx, nz
    end

    local W, H = Terrain.WIDTH, Terrain.HEIGHT
    ---@type table<integer, table<integer, boolean>>
    local seen = {}
    ---@type integer[]
    local qx, qz = { gx }, { gz }
    local head = 1
    seen[gz] = { [gx] = true }

    while head <= #qx do
        ---@type integer
        local cx = qx[head] or gx
        ---@type integer
        local cz = qz[head] or gz
        head = head + 1
        out[#out + 1] = { x = cx, z = cz }
        for i = 1, 4 do
            ---@type integer[]
            local dir = DIR4[i] or { 0, 0 }
            local ax, az = cx + dir[1], cz + dir[2]
            if ax >= 1 and ax <= W and az >= 1 and az <= H
                and NavGrid.IsPassable(ax, az)
                and not (seen[az] and seen[az][ax]) then
                seen[az] = seen[az] or {}
                seen[az][ax] = true
                qx[#qx + 1] = ax
                qz[#qz + 1] = az
            end
        end
    end
    return out
end

--- 取得目标格的距离场（不可达/不可通行返回 nil）
---@param gx integer
---@param gz integer
---@return table|nil field
function NavGrid.GetField(gx, gz)
    EnsurePool()
    local nx, nz = NavGrid.NearestPassable(gx, gz)
    if not nx then return nil end

    local key = FieldKey(nx, nz)
    local cached = fields_[key]
    if cached then
        stamp_ = stamp_ + 1
        cached.stamp = stamp_
        return cached
    end

    local count = 0
    for _ in pairs(fields_) do count = count + 1 end
    if count >= NavGrid.FIELD_CACHE then
        local oldKey, oldStamp = nil, math.huge
        for k, v in pairs(fields_) do
            if v.stamp < oldStamp then oldKey, oldStamp = k, v.stamp end
        end
        if oldKey then
            fieldPool_:Release(fields_[oldKey])
            fields_[oldKey] = nil
        end
    end

    local W, H = Terrain.WIDTH, Terrain.HEIGHT
    local f = fieldPool_:Acquire()
    f.gx, f.gz = nx, nz
    stamp_ = stamp_ + 1
    f.stamp = stamp_

    local dist = f.dist
    dist[nz][nx] = 0
    f.qn = 1
    f.qx[1], f.qz[1] = nx, nz
    local head = 1
    while head <= f.qn do
        ---@type integer
        local cx = f.qx[head] or nx
        ---@type integer
        local cz = f.qz[head] or nz
        head = head + 1
        local nd = dist[cz][cx] + 1
        for i = 1, 4 do
            ---@type integer[]
            local dir = DIR4[i] or { 0, 0 }
            local ax, az = cx + dir[1], cz + dir[2]
            if ax >= 1 and ax <= W and az >= 1 and az <= H
                and NavGrid.IsPassable(ax, az)
                and dist[az][ax] == nil then
                dist[az][ax] = nd
                f.qn = f.qn + 1
                f.qx[f.qn], f.qz[f.qn] = ax, az
            end
        end
    end

    fields_[key] = f
    return f
end

--- 由距离场取下一步世界坐标（nil = 已接近目标或当前格不可达，调用方走直线）
---@param fromPos Vector3
---@param field table
---@return Vector3|nil
function NavGrid.NextWaypoint(fromPos, field)
    if not field then return nil end
    local gx, gz = NavGrid.WorldToGrid(fromPos.x, fromPos.z)
    if not NavGrid.IsPassable(gx, gz) then return nil end

    local dist = field.dist
    local d = dist[gz] and dist[gz][gx]
    if not d or d <= 1 then return nil end

    local bestD, bx, bz = d, nil, nil
    for i = 1, 8 do
        ---@type integer[]
        local dir = DIR8[i] or { 0, 0 }
        local dx, dz = dir[1], dir[2]
        local ax, az = gx + dx, gz + dz
        local ad = dist[az] and dist[az][ax]
        if ad and ad < bestD then
            -- 斜向不允许贴角穿墙
            local ok = true
            if dx ~= 0 and dz ~= 0 then
                ok = NavGrid.IsPassable(ax, gz) and NavGrid.IsPassable(gx, az)
            end
            if ok then
                bestD, bx, bz = ad, ax, az
            end
        end
    end

    if bx then
        local wx, wz = NavGrid.GridToWorld(bx, bz)
        return Vector3(wx, 0, wz)
    end
    return nil
end

--- 朝目标移动的下一步（不可达时回退目标点本身，保证 AI 不卡死）
---@param fromPos Vector3
---@param goalPos Vector3
---@return Vector3
function NavGrid.StepTarget(fromPos, goalPos)
    local gx, gz = NavGrid.WorldToGrid(goalPos.x, goalPos.z)
    local field = NavGrid.GetField(gx, gz)
    if not field then return goalPos end
    return NavGrid.NextWaypoint(fromPos, field) or goalPos
end

--- 距离场缓存数量（调试用）
---@return integer
function NavGrid.CacheCount()
    local n = 0
    for _ in pairs(fields_) do n = n + 1 end
    return n
end

return NavGrid
