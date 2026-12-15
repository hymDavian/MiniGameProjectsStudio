-- ============================================================================
-- 战争迷雾：多视野源（M0 已验证方案）
--
-- 视野源来自英雄 + 随从 + 建筑，打包成 uniform 数组传给地形 shader。
-- ============================================================================

local Terrain = require("Game.Battle.Terrain")

local Fog = {}

local MAX_SOURCES = 16
local SOFT_EDGE = 0.02          -- UV 空间的柔化宽度

---@type { x: number, z: number, r: number, enabled: boolean }[]
local sources_ = {}
---@type VectorBuffer
local buffer_ = nil
---@type Material
local material_ = nil

--- 初始化
---@param material Material 地形材质
function Fog.Init(material)
    material_ = material
    sources_ = {}
    buffer_ = VectorBuffer()
end

--- 添加视野源
---@param x number 世界坐标
---@param z number
---@param radius number 米
---@return integer index
function Fog.AddSource(x, z, radius)
    table.insert(sources_, { x = x, z = z, r = radius, enabled = true })
    return #sources_
end

--- 更新某个源的位置
---@param index integer
---@param x number
---@param z number
function Fog.MoveSource(index, x, z)
    local s = sources_[index]
    if s then s.x = x; s.z = z end
end

--- 启用/禁用某个源
---@param index integer
---@param enabled boolean
function Fog.SetSourceEnabled(index, enabled)
    local s = sources_[index]
    if s then s.enabled = enabled end
end

--- 修改某个源的半径（m03 火把照明用）
---@param index integer
---@param radius number
function Fog.SetSourceRadius(index, radius)
    local s = sources_[index]
    if s then s.r = radius end
end

--- 清空所有源
function Fog.ClearSources()
    sources_ = {}
end

--- 把启用中的视野源抄进复用缓冲（不新建表；大地图探索记忆用）
---@param buf { x: number, z: number, r: number }[]
---@return integer count
function Fog.CopyEnabled(buf)
    local n = 0
    for _, src in ipairs(sources_) do
        if src.enabled and src.r > 0 then
            n = n + 1
            local s = buf[n]
            if not s then
                s = { x = 0.0, z = 0.0, r = 0.0 }
                buf[n] = s
            end
            s.x, s.z, s.r = src.x, src.z, src.r
        end
    end
    return n
end

--- 世界坐标 -> UV
local function WorldToUV(wx, wz)
    local halfW = Terrain.WIDTH * Terrain.CELL * 0.5
    local halfH = Terrain.HEIGHT * Terrain.CELL * 0.5
    return (wx + halfW) / (halfW * 2), (wz + halfH) / (halfH * 2)
end

--- 把当前视野源推给 shader
function Fog.Apply()
    if not material_ or not buffer_ then return end

    buffer_:Clear()
    local count = 0
    for _, src in ipairs(sources_) do
        if count >= MAX_SOURCES then break end
        local u, v = WorldToUV(src.x, src.z)
        local rUV = src.r / (Terrain.WIDTH * Terrain.CELL)
        buffer_:WriteFloat(u)
        buffer_:WriteFloat(v)
        buffer_:WriteFloat(rUV)
        buffer_:WriteFloat(src.enabled and 1.0 or 0.0)
        count = count + 1
    end
    -- 补零到固定长度
    for _ = count + 1, MAX_SOURCES do
        buffer_:WriteFloat(0); buffer_:WriteFloat(0)
        buffer_:WriteFloat(0); buffer_:WriteFloat(0)
    end

    material_:SetShaderParameter("fog_sources", buffer_)
    material_:SetShaderParameter("fog_source_count", Variant(count))
    material_:SetShaderParameter("fog_soft", Variant(SOFT_EDGE))
end

return Fog