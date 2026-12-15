-- ============================================================================
-- 地形修饰器：在基础 FBM 之后、flatten 之前叠加可读的宏地貌
-- 与 NavGrid.SLOPE_LIMIT（3.5m/格）协同：过渡用 smoothstep，崖用有限落差
-- ============================================================================

local TerrainModifiers = {}

local modSeed_ = 0.0

local function Hash2(x, y)
    local n = math.sin(x * 127.1 + y * 311.7 + modSeed_ * 0.6180339887) * 43758.5453
    return n - math.floor(n)
end

local function ValueNoise(x, y)
    local xi, yi = math.floor(x), math.floor(y)
    local xf, yf = x - xi, y - yi
    local u = xf * xf * (3 - 2 * xf)
    local v = yf * yf * (3 - 2 * yf)
    local a, b = Hash2(xi, yi), Hash2(xi + 1, yi)
    local c, d = Hash2(xi, yi + 1), Hash2(xi + 1, yi + 1)
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
end

local function Smoothstep(t)
    t = math.max(0.0, math.min(1.0, t))
    return t * t * (3.0 - 2.0 * t)
end

local function WorldToGrid(wx, wz, W, CELL)
    return wx / CELL + W * 0.5, wz / CELL + W * 0.5
end

--- 点到线段垂直距离（世界米）
local function SegDistWx(wx, wz, ax, az, bx, bz)
    local dx, dz = bx - ax, bz - az
    local len2 = dx * dx + dz * dz
    if len2 < 1e-6 then
        local ddx, ddz = wx - ax, wz - az
        return math.sqrt(ddx * ddx + ddz * ddz), 0.0
    end
    local t = ((wx - ax) * dx + (wz - az) * dz) / len2
    t = math.max(0.0, math.min(1.0, t))
    local px, pz = ax + dx * t, az + dz * t
    local ddx, ddz = wx - px, wz - pz
    return math.sqrt(ddx * ddx + ddz * ddz), t
end

---@param height table height_[z][x]
---@param mod table
---@param W integer
---@param H integer
---@param CELL number
local function ApplyRidge(height, mod, W, H, CELL)
    local ax, az = mod.x or 0, mod.z or 0
    local dirX, dirZ = mod.dirX or 1, mod.dirZ or 0
    local len = math.sqrt(dirX * dirX + dirZ * dirZ)
    if len < 1e-6 then dirX, dirZ, len = 1, 0, 1 end
    dirX, dirZ = dirX / len, dirZ / len
    local halfLen = (mod.length or 60) * 0.5
    local bx, bz = ax + dirX * halfLen, az + dirZ * halfLen
    local cx, cz = ax - dirX * halfLen, az - dirZ * halfLen
    local halfW = (mod.width or 12) * 0.5
    local strength = mod.strength or 6.0
    local noiseAmp = mod.noise or 0.35

    for z = 1, H do
        for x = 1, W do
            local wx = (x - W / 2) * CELL
            local wz = (z - H / 2) * CELL
            local d, t = SegDistWx(wx, wz, cx, cz, bx, bz)
            if d <= halfW then
                local edge = 1.0 - Smoothstep(d / halfW)
                local n = ValueNoise(wx * 0.12 + modSeed_, wz * 0.12) * 2.0 - 1.0
                local crest = edge * edge * (1.0 + n * noiseAmp)
                height[z][x] = height[z][x] + crest * strength
            end
        end
    end
end

---@param height table
---@param mod table
---@param W integer
---@param H integer
---@param CELL number
local function ApplyValley(height, mod, W, H, CELL)
    local ax, az = mod.x or 0, mod.z or 0
    local dirX, dirZ = mod.dirX or 1, mod.dirZ or 0
    local len = math.sqrt(dirX * dirX + dirZ * dirZ)
    if len < 1e-6 then dirX, dirZ, len = 1, 0, 1 end
    dirX, dirZ = dirX / len, dirZ / len
    local halfLen = (mod.length or 70) * 0.5
    local bx, bz = ax + dirX * halfLen, az + dirZ * halfLen
    local cx, cz = ax - dirX * halfLen, az - dirZ * halfLen
    local halfW = (mod.width or 14) * 0.5
    local depth = mod.depth or 4.0

    for z = 1, H do
        for x = 1, W do
            local wx = (x - W / 2) * CELL
            local wz = (z - H / 2) * CELL
            local d = SegDistWx(wx, wz, cx, cz, bx, bz)
            if d <= halfW then
                local bowl = 1.0 - Smoothstep(d / halfW)
                height[z][x] = height[z][x] - bowl * bowl * depth
            end
        end
    end
end

---@param height table
---@param mod table
---@param W integer
---@param H integer
---@param CELL number
local function ApplyPlateau(height, mod, W, H, CELL)
    local fcx, fcz = WorldToGrid(mod.x or 0, mod.z or 0, W, CELL)
    local fr = (mod.radius or 14.0) / CELL
    local delta = mod.deltaY or 3.0
    local rim = mod.rimWidth or 6.0
    local rimCells = rim / CELL

    for z = 1, H do
        for x = 1, W do
            local d = math.sqrt((x - fcx) ^ 2 + (z - fcz) ^ 2)
            if d < fr + rimCells then
                local t
                if d <= fr then
                    t = 1.0
                else
                    t = 1.0 - Smoothstep((d - fr) / math.max(0.5, rimCells))
                end
                height[z][x] = height[z][x] + t * delta
            end
        end
    end
end

---@param height table
---@param mod table
---@param W integer
---@param H integer
---@param CELL number
local function ApplyCliffBand(height, mod, W, H, CELL)
    local fcx, fcz = WorldToGrid(mod.x or 0, mod.z or 0, W, CELL)
    local innerR = (mod.innerRadius or 28.0) / CELL
    local outerR = (mod.outerRadius or 42.0) / CELL
    local rise = mod.rise or 8.0
    -- 过渡带宽 ≤ 2 格，兼顾崖可读性与 NavGrid
    local band = math.max(1.0, (mod.bandWidth or 4.0) / CELL)

    for z = 1, H do
        for x = 1, W do
            local d = math.sqrt((x - fcx) ^ 2 + (z - fcz) ^ 2)
            if d >= innerR and d <= outerR + band then
                local t = Smoothstep((d - innerR) / math.max(0.5, outerR - innerR))
                local cliff = t * rise
                if d > outerR then
                    local fade = 1.0 - Smoothstep((d - outerR) / band)
                    cliff = cliff * fade + rise * (1.0 - fade)
                end
                height[z][x] = height[z][x] + cliff
            elseif d > outerR + band then
                height[z][x] = height[z][x] + rise
            end
        end
    end
end

---@param height table
---@param mod table
---@param W integer
---@param H integer
---@param CELL number
local function ApplyDomainWarp(height, mod, W, H, CELL)
    local strength = mod.strength or 3.5
    local scale = mod.scale or 0.06
    local octaves = math.max(1, math.min(3, mod.octaves or 2))

    for z = 1, H do
        for x = 1, W do
            local wx = (x - W / 2) * CELL
            local wz = (z - H / 2) * CELL
            local warpX = (ValueNoise(wx * scale, wz * scale) - 0.5) * strength * 4.0
            local warpZ = (ValueNoise(wx * scale + 19.7, wz * scale + 31.1) - 0.5) * strength * 4.0
            local total, amp, freq, norm = 0.0, 1.0, 1.0, 0.0
            for _ = 1, octaves do
                total = total + ValueNoise((wx + warpX) * freq * 0.08, (wz + warpZ) * freq * 0.08) * amp
                norm = norm + amp
                amp = amp * 0.5
                freq = freq * 2.0
            end
            local detail = total / norm - 0.30
            height[z][x] = height[z][x] + detail * strength
        end
    end
end

---@param height table
---@param mod table
---@param W integer
---@param H integer
---@param CELL number
local function ApplyPathCorridor(height, mod, W, H, CELL)
    local ax, az = mod.x or 0, mod.z or 0
    local bx, bz = mod.x2 or mod.x or 0, mod.z2 or mod.z or 0
    local halfW = (mod.width or 10) * 0.5
    local depth = mod.depth or 2.5
    local rimBlend = mod.rimBlend or 3.0
    local rimCells = rimBlend / CELL

    for z = 1, H do
        for x = 1, W do
            local wx = (x - W / 2) * CELL
            local wz = (z - H / 2) * CELL
            local d = SegDistWx(wx, wz, ax, az, bx, bz)
            if d <= halfW + rimCells then
                local core = 0.0
                if d <= halfW then
                    core = 1.0 - Smoothstep(d / halfW)
                end
                local cut = core * core * depth
                height[z][x] = height[z][x] - cut
            end
        end
    end
end

local APPLY = {
    ridge = ApplyRidge,
    valley = ApplyValley,
    plateau = ApplyPlateau,
    cliff_band = ApplyCliffBand,
    domain_warp = ApplyDomainWarp,
    path_corridor = ApplyPathCorridor,
}

--- 按列表顺序叠加 modifiers（在 flatten 之前调用）
---@param height table height_[z][x]
---@param modifiers table[]|nil
---@param W integer
---@param H integer
---@param CELL number
---@param baseSeed number
function TerrainModifiers.ApplyAll(height, modifiers, W, H, CELL, baseSeed)
    if not modifiers or #modifiers == 0 then return end
    baseSeed = baseSeed or 0
    for i, mod in ipairs(modifiers) do
        local kind = mod.type or mod.kind
        local fn = kind and APPLY[kind]
        if fn then
            modSeed_ = baseSeed + (mod.seed or i * 997) * 1.0
            fn(height, mod, W, H, CELL)
        else
            print("[TerrainModifiers] 未知类型: " .. tostring(kind))
        end
    end
end

return TerrainModifiers