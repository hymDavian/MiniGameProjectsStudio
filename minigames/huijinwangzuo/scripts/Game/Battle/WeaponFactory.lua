-- ============================================================================
-- 武器表现工厂（ENG-002）
--
-- 优先用 PropBuilder 把程序化剑合并成少量 Model；若当前引擎运行时没有
-- MergeGeometries / ProceduralGeometry:ApplyMatrix4（本地预览运行时实测缺失），
-- 自动降级为内置 Box/Cylinder/Sphere 零件拼装——仍是零积分，4 个 draw call。
-- 材质沿用项目已验证的 Materials/M0/ToonSimple.xml + toon_tint。
-- 本模块只产出可挂载的几何，不持有节点，也不消费任何资产积分。
-- ============================================================================

local WeaponFactory = {}

---@type table<string, table>
local props_ = {}
---@type table<string, Material>
local mats_ = {}
---@type table|nil
local PropBuilder_ = nil
---@type boolean
local propBuilderChecked_ = false

local DEFAULT_MATERIAL = "Materials/M0/ToonSimple.xml"
local DEFAULT_STEEL = { 0.72, 0.76, 0.84, 1.0 }
local DEFAULT_GRIP = { 0.28, 0.16, 0.10, 1.0 }

--- 运行时是否具备 PropBuilder 依赖的几何装配 API；只检查一次。
---@return table|nil
local function TryGetPropBuilder()
    if propBuilderChecked_ then return PropBuilder_ end
    propBuilderChecked_ = true
    if type(MergeGeometries) == "function"
        and type(ProceduralGeometry) == "table"
        and type(ProceduralGeometry.ApplyMatrix4) == "function" then
        local ok, mod = pcall(require, "urhox-libs/Geometry/PropBuilder")
        if ok then PropBuilder_ = mod end
    end
    if not PropBuilder_ then
        print("[WeaponFactory] 当前运行时无程序化几何装配 API，程序化剑降级为内置基础模型")
    end
    return PropBuilder_
end

local function BuildAshSwordWithPropBuilder(builder)
    local b = builder.new()
    -- 局部单位：角色节点 legacy.scale=1.8，0.42 m 刀身渲染约 0.76 m。
    -- 握把中心为原点，+Y 剑尖，+X 护手横向，刃面朝 ±Z。
    b:Add("grip", CylinderGeometry(0.014, 0.014, 0.12, 10))
    b:Add("steel", ChamferBoxGeometry(0.16, 0.022, 0.035, 0.004):Translate(0, 0.07, 0))
    b:Add("steel", ChamferBoxGeometry(0.035, 0.42, 0.010, 0.004):Translate(0, 0.29, 0))
    b:Add("steel", SphereGeometry(0.022, 10, 8):Translate(0, -0.072, 0))
    return { kind = "merged", prop = b:Build() }
end

-- 内置基础模型零件：尺寸来自 engine-docs/recipes/built-in-models.md（1×1×1，直径/高度 1 m）。
local BUILTIN_PARTS = {
    { name = "Grip",   model = "Models/Cylinder.mdl", mat = "grip",
      pos = { 0.0, 0.0, 0.0 },     scale = { 0.028, 0.12, 0.028 } },
    { name = "Guard",  model = "Models/Box.mdl",      mat = "steel",
      pos = { 0.0, 0.07, 0.0 },    scale = { 0.16, 0.022, 0.035 } },
    { name = "Blade",  model = "Models/Box.mdl",      mat = "steel",
      pos = { 0.0, 0.29, 0.0 },    scale = { 0.035, 0.42, 0.010 } },
    { name = "Pommel", model = "Models/Sphere.mdl",   mat = "steel",
      pos = { 0.0, -0.072, 0.0 },  scale = { 0.044, 0.044, 0.044 } },
}

--- 按 builder 键取构建结果；Build 只做一次。
---@param key string|nil
---@return table|nil
function WeaponFactory.GetProp(key)
    if not key then return nil end
    local cached = props_[key]
    if cached then return cached end
    if key ~= "ash_sword" then
        print("[WeaponFactory] 未知的程序化武器 builder: " .. tostring(key))
        return nil
    end
    local builder = TryGetPropBuilder()
    if builder then
        cached = BuildAshSwordWithPropBuilder(builder)
    else
        cached = { kind = "builtin", parts = BUILTIN_PARTS }
    end
    props_[key] = cached
    return cached
end

--- Clone + toon_tint，按基础材质与颜色缓存，多个武器实例共享。
---@param base Material|nil
---@param tint number[]|nil
---@return Material|nil
function WeaponFactory.TintClone(base, tint)
    if not base then return nil end
    if not tint then return base end
    -- 用拼接而不是 format 字符串，避免本地预览的资源引用扫描把格式串当成资源路径。
    local key = tostring(base) .. "#" .. tostring(tint[1] or 1) .. "_"
        .. tostring(tint[2] or 1) .. "_" .. tostring(tint[3] or 1) .. "_"
        .. tostring(tint[4] or 1)
    local cached = mats_[key]
    if cached then return cached end
    local inst = base:Clone()
    inst:SetShaderParameter("toon_tint", Variant(Color(
        tint[1] or 1, tint[2] or 1, tint[3] or 1, tint[4] or 1)))
    mats_[key] = inst
    return inst
end

--- 给工具用的材质表：每个零件材质名一份 tint 克隆。
---@param def table WeaponDef
---@return table<string, Material>|nil
function WeaponFactory.GetMaterials(def)
    if not def then return nil end
    local base = cache:GetResource("Material", def.material or DEFAULT_MATERIAL)
    if not base then
        print("[WeaponFactory] 材质未加载: " .. tostring(def.material or DEFAULT_MATERIAL))
        return nil
    end
    local tints = def.tints or { steel = DEFAULT_STEEL, grip = DEFAULT_GRIP }
    local out = {}
    for name, tint in pairs(tints) do
        local mat = WeaponFactory.TintClone(base, tint)
        if not mat then return nil end
        out[name] = mat
    end
    return out
end

--- 把程序化道具挂到节点上；合并网格走 PropBuilder.Attach，降级件逐个建 StaticModel。
---@param node Node
---@param def table WeaponDef
---@return boolean ok
function WeaponFactory.AttachProp(node, def)
    if not def then return false end
    local prop = WeaponFactory.GetProp(def.builder)
    if not prop then return false end
    local mats = WeaponFactory.GetMaterials(def)
    if not mats then return false end

    if prop.kind == "merged" then
        PropBuilder_.Attach(node, prop.prop, mats)
        return true
    end

    for _, part in ipairs(prop.parts) do
        local p = node:CreateChild(part.name)
        p.position = Vector3(part.pos[1], part.pos[2], part.pos[3])
        p.scale = Vector3(part.scale[1], part.scale[2], part.scale[3])
        local sm = p:CreateComponent("StaticModel")
        local model = cache:GetResource("Model", part.model)
        if not model then
            print("[WeaponFactory] 内置模型未加载: " .. part.model)
            return false
        end
        sm.model = model
        sm.material = mats[part.mat]
        sm.castShadows = true
    end
    return true
end

return WeaponFactory
