-- ============================================================================
-- 地形：程序化高度场 + 迷雾材质（M0 已验证的写法）
-- ============================================================================

local Terrain = {}


-- 默认尺寸（现有剧情图零回归）；每张图可用 MapMeta.terrainSize 覆盖
local DEFAULT_WIDTH, DEFAULT_HEIGHT, DEFAULT_CELL = 48, 48, 2.0
Terrain.DEFAULT_WIDTH = DEFAULT_WIDTH
Terrain.DEFAULT_HEIGHT = DEFAULT_HEIGHT
Terrain.DEFAULT_CELL = DEFAULT_CELL

Terrain.WIDTH = DEFAULT_WIDTH      -- 格
Terrain.HEIGHT = DEFAULT_HEIGHT
Terrain.CELL = DEFAULT_CELL        -- 米/格

--- 配置地图尺寸（每次进图在生成高度场前调用；缺省重置为 48×48/2m）
---@param size { width: integer|nil, height: integer|nil, cell: number|nil }|nil
function Terrain.Configure(size)
    size = size or {}
    Terrain.WIDTH = math.max(8, math.floor(size.width or DEFAULT_WIDTH))
    Terrain.HEIGHT = math.max(8, math.floor(size.height or DEFAULT_HEIGHT))
    Terrain.CELL = math.max(0.5, size.cell or DEFAULT_CELL)
end

local height_ = {}
local terrainNode_ = nil
---@type Material
local material_ = nil
---@type CustomGeometry|nil
local geometry_ = nil

---@type number 种子偏移（混入噪声哈希；0 = 与旧版地形逐位一致）
local terrainSeed_ = 0

local function Hash2(x, y)
    -- 黄金比例混入种子，避免不同 seed 间的低频相关
    local n = math.sin(x * 127.1 + y * 311.7 + terrainSeed_ * 0.6180339887) * 43758.5453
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

local function Fbm(x, y)
    local total, amp, freq, norm = 0.0, 1.0, 1.0, 0.0
    for _ = 1, 3 do
        total = total + ValueNoise(x * freq, y * freq) * amp
        norm = norm + amp
        amp = amp * 0.5
        freq = freq * 2.0
    end
    return total / norm
end

--- 生成高度场
---@param params table|nil
---   seed       噪声种子（nil/0 = 旧版固定地形）
---   amplitude  振幅（米，缺省 22）
---   modifiers  可选宏地貌列表（在 flatten 之前叠加；见 TerrainModifiers）
---   flatten    出生平整区（世界坐标 + 半径米），区内高度向中心插值
function Terrain.GenerateHeightmap(params)
    params = params or {}
    terrainSeed_ = (params.seed or 0) * 1.0
    local amplitude = params.amplitude or 22.0

    height_ = {}
    for z = 1, Terrain.HEIGHT do
        height_[z] = {}
        for x = 1, Terrain.WIDTH do
            -- 三层噪声：大起伏 + 中细节 + 小细节
            local h1 = Fbm(x * 0.04, z * 0.04)
            local h2 = Fbm(x * 0.11, z * 0.11)
            local h3 = Fbm(x * 0.28, z * 0.28)
            local h = h1 * 0.60 + h2 * 0.28 + h3 * 0.12

            -- 中心轻微压平（0.8 而非 0.55），保留可见起伏
            local dx = (x - Terrain.WIDTH / 2) / (Terrain.WIDTH / 2)
            local dz = (z - Terrain.HEIGHT / 2) / (Terrain.HEIGHT / 2)
            local falloff = math.min(1.0, math.sqrt(dx * dx + dz * dz))
            local damp = 0.80 + 0.20 * falloff

            -- 以 0.30 为基准让中心有正有负
            height_[z][x] = (h - 0.30) * amplitude * damp
        end
    end

    -- 宏地貌修饰（flatten 之前；无 modifiers 时与旧版逐位一致）
    if params.modifiers and #params.modifiers > 0 then
        local TerrainModifiers = require("Game.Battle.TerrainModifiers")
        TerrainModifiers.ApplyAll(
            height_,
            params.modifiers,
            Terrain.WIDTH,
            Terrain.HEIGHT,
            Terrain.CELL,
            params.seed or 0)
    end

    -- 平整区（GDD 13.2）：支持单圆或多圆列表，半径内向各圆中心高度插值
    local fl = params.flatten
    if fl and (fl[1] or fl.x) then
        ---@type table[]
        local zones = fl[1] and fl or { fl }
        for _, zone in ipairs(zones) do
            local fcx = zone.x / Terrain.CELL + Terrain.WIDTH / 2
            local fcz = zone.z / Terrain.CELL + Terrain.HEIGHT / 2
            local fr = (zone.radius or 10.0) / Terrain.CELL
            local gx = math.max(1, math.min(Terrain.WIDTH, math.floor(fcx + 0.5)))
            local gz = math.max(1, math.min(Terrain.HEIGHT, math.floor(fcz + 0.5)))
            local hc = height_[gz][gx]
            for z = 1, Terrain.HEIGHT do
                for x = 1, Terrain.WIDTH do
                    local d = math.sqrt((x - fcx) ^ 2 + (z - fcz) ^ 2)
                    if d < fr then
                        local t = d / fr
                        height_[z][x] = hc * (1 - t) + height_[z][x] * t
                    end
                end
            end
        end
    end
end

--- 只读高度场（生成器通行性分析用；生成前先调用 GenerateHeightmap）
---@return table height_[z][x]
function Terrain.HeightGrid()
    return height_
end

--- 世界坐标 -> 地形高度
---
--- 必须与 Build() 的三角划分一致：每格拆成
---   T1 = (x,z) (x,z+1) (x+1,z)      fx+fz <= 1
---   T2 = (x+1,z) (x,z+1) (x+1,z+1)  其余
--- 双线性插值在起伏处与三角面最多可差数十厘米，会让角色脚陷进地面。
---@param wx number
---@param wz number
---@return number
function Terrain.HeightAt(wx, wz)
    -- 顶点 x 的世界坐标 = (x - WIDTH/2) * CELL，逆变换不要再 +1
    local gx = wx / Terrain.CELL + Terrain.WIDTH / 2
    local gz = wz / Terrain.CELL + Terrain.HEIGHT / 2
    gx = math.max(1, math.min(Terrain.WIDTH, gx))
    gz = math.max(1, math.min(Terrain.HEIGHT, gz))

    local x0, z0 = math.floor(gx), math.floor(gz)
    local x1, z1 = math.min(Terrain.WIDTH, x0 + 1), math.min(Terrain.HEIGHT, z0 + 1)
    local fx, fz = gx - x0, gz - z0

    local h00 = height_[z0] and height_[z0][x0] or 0
    local h10 = height_[z0] and height_[z0][x1] or h00
    local h01 = height_[z1] and height_[z1][x0] or h00
    local h11 = height_[z1] and height_[z1][x1] or h00

    if fx + fz <= 1.0 then
        return h00 + (h10 - h00) * fx + (h01 - h00) * fz
    end
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz)
end

--- 构建地形网格（高度场须由装载层先经 GenerateHeightmap 生成，Build 只消费）
---@param scene Scene
---@return Node
function Terrain.Build(scene)
    if terrainNode_ then terrainNode_:Remove() end

    local n = scene:CreateChild("Terrain")
    local cg = n:CreateComponent("CustomGeometry")
    -- 必须先 BeginGeometry，否则 DefineVertex 会写坏内存导致段错误
    cg:BeginGeometry(0, TRIANGLE_LIST)

    local mat = cache:GetResource("Material", "Materials/M0/ToonFogGround.xml")
    if mat then
        material_ = mat
    else
        material_ = Material:new()
        material_:SetSurfaceShader("Shaders/M0/ToonFogGround.shader")
    end
    cg:SetMaterial(material_)

    local W, H = Terrain.WIDTH, Terrain.HEIGHT
    local CELL = Terrain.CELL

    -- 按高度差计算真实法线（否则全是 UP，看不出起伏）
    local function NormalAt(x, z)
        local hl = height_[z][math.max(1, x - 1)]
        local hr = height_[z][math.min(W, x + 1)]
        local hd = height_[math.max(1, z - 1)][x]
        local hu = height_[math.min(H, z + 1)][x]
        -- 左手系 Y 向上，梯度取反
        local nx = (hl - hr) / (2 * CELL)
        local nz = (hd - hu) / (2 * CELL)
        return Vector3(nx, 1.0, nz):Normalized()
    end

    local function EmitVertex(x, z)
        local px = (x - W / 2) * CELL
        local pz = (z - H / 2) * CELL
        local py = height_[z][x]
        cg:DefineVertex(Vector3(px, py, pz))
        cg:DefineNormal(NormalAt(x, z))
        cg:DefineTexCoord(Vector2((x - 1) / (W - 1), (z - 1) / (H - 1)))
    end

    for z = 1, H - 1 do
        for x = 1, W - 1 do
            EmitVertex(x, z); EmitVertex(x, z + 1); EmitVertex(x + 1, z)
            EmitVertex(x + 1, z); EmitVertex(x, z + 1); EmitVertex(x + 1, z + 1)
        end
    end
    cg:Commit()

    terrainNode_ = n
    geometry_ = cg
    return n
end

--- 真实地形碰撞：复用视觉网格建三角网格碰撞体
---
--- 碰撞面与渲染面完全一致，不会出现脚陷/悬浮。
--- 注意：SetTriangleMesh 只接受资源 Model，运行时 Model:new()+FillModel 会在绑定层崩溃，
--- 必须用 SetCustomTriangleMesh 直接喂 CustomGeometry。
---@param scene Scene
---@return Node|nil
function Terrain.BuildCollision(scene)
    if not geometry_ then return nil end

    local n = scene:CreateChild("TerrainCollision")
    local body = n:CreateComponent("RigidBody")
    body:SetMass(0)
    body:SetCollisionLayerAndMask(CollisionLayerStatic, CollisionMaskStatic)

    -- 直接用 CustomGeometry 建三角网格碰撞（SetTriangleMesh 只接受 Model 资源，
    -- 运行时 Model:new() + FillModel 在绑定层会崩；SetCustomTriangleMesh 专为此场景提供）
    local shape = n:CreateComponent("CollisionShape")
    shape:SetCustomTriangleMesh(geometry_)
    return n
end

--- 物理碰撞
---
--- 真实地形贴合由 BuildCollision()（三角网格，复用视觉网格）承担；
--- 本函数只铺一层薄地板箱作防掉落兜底，与 BuildCollision 同时启用。
function Terrain.AddCollision(scene)
    -- 只铺一层薄地板兜底，防止角色掉出世界
    local n = scene:CreateChild("TerrainFloor")
    local body = n:CreateComponent("RigidBody")
    body:SetMass(0)
    body:SetCollisionLayerAndMask(CollisionLayerStatic, CollisionMaskStatic)

    local shape = n:CreateComponent("CollisionShape")
    shape:SetBox(Vector3(
        Terrain.WIDTH * Terrain.CELL,
        1.0,
        Terrain.HEIGHT * Terrain.CELL))
    -- 放在地形最低点下方（振幅可配，不能用固定 y）
    local minH = 0.0
    for z = 1, Terrain.HEIGHT do
        for x = 1, Terrain.WIDTH do
            local h = height_[z][x]
            if h < minH then minH = h end
        end
    end
    n.position = Vector3(0, minH - 6.0, 0)
    return n
end

--- 地图半边长（米，格心到边界）
--- 小地图与边界钳制共用，避免 ±46m 之类按默认图写死的常量（设计契约 §5.3）
---@return number halfW, number halfH
function Terrain.HalfExtent()
    return Terrain.WIDTH * Terrain.CELL * 0.5,
           Terrain.HEIGHT * Terrain.CELL * 0.5
end

--- 把世界坐标限制在地图范围内
--- M1 的地形没有物理围栏，靠这个防止玩家跑出地图
---@param x number
---@param z number
---@return number clampedX, number clampedZ
function Terrain.ClampToBounds(x, z)
    local halfW, halfH = Terrain.HalfExtent()
    halfW = halfW - 2.0   -- 留 2m 余量
    halfH = halfH - 2.0
    return math.max(-halfW, math.min(halfW, x)),
           math.max(-halfH, math.min(halfH, z))
end

---@return Material
function Terrain.GetMaterial()
    return material_
end

return Terrain