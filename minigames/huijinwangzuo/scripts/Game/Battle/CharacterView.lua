-- ============================================================================
-- 角色表现：官方标准男模型 + Lua 程序化基础动画
--
-- 为什么不用官方 .ani：官方动画与本模型骨架身份不匹配（播放后骨骼错位），
-- 需要 SharedSkeletonV1 重定向；M1 先用程序化姿态，后续换成匹配的剪辑。
-- ============================================================================

local UnitViewCommon = require("Game.Battle.UnitViewCommon")
local AnimProfiles = require("Game.Battle.AnimProfiles")
local AnimKeyframes = require("Game.Data.AnimKeyframes")  -- ENG-021 关键帧覆盖层
local AnimKeyframeSet = require("Game.App.AnimKeyframeSet")  -- ENG-025 运行时统一包装
local LegacyModels = require("Game.Data.LegacyModels")
local Weapons = require("Game.Data.Weapons")
local WeaponFactory = require("Game.Battle.WeaponFactory")

-- ---------------------------------------------------------------------------
-- 骨骼别名：本项目程序化动画写死 Bip001* 命名（官方占位模型骨架），
-- 而 create_3d_asset 出品的 Tripo rig 用 Root/Hip/L_Upperarm 命名。
-- 2026-11-27 新骑士 rig 已实测 41 骨：Root/Hip/Pelvis/L_Clavicle/L_Upperarm/
-- L_Forearm/L_Hand/R_Clavicle/R_Upperarm/R_Forearm/R_Hand/Spine01/Spine02/Head，
-- 与旧 11-26 rig 命名一致，挂点继续用真名 R_Hand，不经过别名层。
-- 仅当模型骨架缺少 Bip001 且存在 Hip 时注入别名，官方模型完全不受影响。
-- ---------------------------------------------------------------------------
local TRIPO_BONE_ALIAS = {
    ["Bip001"]            = "Root",
    ["Bip001 Waist"]      = "Waist",
    ["Bip001 Spine"]      = "Spine01",
    ["Bip001 Spine1"]     = "Spine02",
    ["Bip001 Neck"]       = "NeckTwist02",
    ["Bip001 Head"]       = "Head",
    ["Bip001 L UpperArm"] = "L_Upperarm",
    ["Bip001 R UpperArm"] = "R_Upperarm",
    ["Bip001 L Forearm"]  = "L_Forearm",
    ["Bip001 R Forearm"]  = "R_Forearm",
    ["Bip001 L Hand"]     = "L_Hand",
    ["Bip001 R Hand"]     = "R_Hand",
    ["Bip001 L Clavicle"] = "L_Clavicle",
    ["Bip001 R Clavicle"] = "R_Clavicle",
    ["Bip001 L Thigh"]    = "L_Thigh",
    ["Bip001 R Thigh"]    = "R_Thigh",
    ["Bip001 L Calf"]     = "L_Calf",
    ["Bip001 R Calf"]     = "R_Calf",
    ["Bip001 L Foot"]     = "L_Foot",
    ["Bip001 R Foot"]     = "R_Foot",
}

---@class CharacterView
---@field node Node
---@field modelNode Node         视觉模型专用子节点；缩放只作用于它，绝不污染物理胶囊
---@field model AnimatedModel
---@field bones table<string, Bone>
---@field dead boolean
---@field loco number          0 静止，1 全速
---@field clock number
---@field phase number         步态相位
---@field action string|nil    attack / cast
---@field actionTime number
---@field dieTime number
---@field facingDir Vector3|nil  水平面向（只绕 Y 转根骨，不转整个节点）
---@field socket Node|nil        挂点节点（骨骼子节点；模型替换后重建）
---@field weaponMount Node|nil   挂点下的武器容器（换装只换它的组件）
---@field weaponId string|nil
---@field useFinalSocket boolean 路径 B：用最终蒙皮姿态驱动挂点
---@field finalOffset Matrix3x4  路径 B 的 bone-local 偏移
---@field socketIdleRot Quaternion|nil  ENG-005 idle 前翘的 socket 局部旋转（攻击动态旋转的回退基准）
---@field socketIdleScale number       socket 局部缩放（动态旋转时保持）
---@field animProfile table            职业动画 profile（AnimProfiles）
local CharacterView = {}

-- 路径 B 的后处理挂点：同一场景只订阅一个 SceneDrawableUpdateFinished，
-- 逐个刷新登记过的 view。全局事件仍只在 scripts/main.lua 订阅；这里是场景级订阅。
---@type table<CharacterView, boolean>
local finalViews = setmetatable({}, { __mode = "k" })
---@type Scene|nil
local finalScene_ = nil

local function HandleFinalSocket(eventType, eventData)
    for view in pairs(finalViews) do
        if view.useFinalSocket then view:SyncSocketFinal() end
    end
end

--- 设置移动强度（0 静止，1 全速；实现见 UnitViewCommon）
---@param loco number
function CharacterView:SetLocomotion(loco) return UnitViewCommon.SetLocomotion(self, loco) end

--- 触发一次性动作（实现见 UnitViewCommon）
---@param kind string attack / cast
function CharacterView:PlayAction(kind) return UnitViewCommon.PlayAction(self, kind) end

--- 设置死亡（实现见 UnitViewCommon）
---@param dead boolean
function CharacterView:SetDead(dead)
    UnitViewCommon.SetDead(self, dead)
    if dead then self.facingDir = nil end
end

--- 水平面向（nil = 保持模型默认朝前）
---@param dir Vector3|nil
function CharacterView:SetFacing(dir)
    if not dir then
        self.facingDir = nil
        return
    end
    local flat = Vector3(dir.x, 0, dir.z)
    if flat:Length() < 0.01 then
        self.facingDir = nil
        return
    end
    self.facingDir = flat:Normalized()
end

CharacterView.MODEL = "uuid://EcfK-SEU8-omvBdjwrIJkc55"

---@type string[]
local MATERIALS = {
    "uuid://BQF4wWjBvjY4TsZh53ezlKUM",
    "uuid://E4GryXPNMuGD-2u7wAwFQebl",
    "uuid://HbD52dlRsMYzDBO4bfvfQQbv",
    "uuid://CXttCS34r1_vg7WG1elr38Cn",
    "uuid://GBrsmUidST48V3cxKKRDcYgU",
    "uuid://GqhbqUfCbcb_WXJak0v1HVzU",
}

local ACTION_ATTACK_TIME = 0.45
local ACTION_CAST_TIME = 0.70   -- 施法动画用户未要求放慢，保持不变
local DIE_TIME = 0.9

--- 重建骨骼索引（真名 + Tripo 别名）。模型替换后必须重调，不缓存跨模型的 Bone。
---@param self CharacterView
local function BuildBoneIndex(self)
    self.bones = {}
    local sk = self.model and self.model:GetSkeleton() or nil
    if not sk then return end
    for i = 0, sk.numBones - 1 do
        local b = sk:GetBone(i)
        self.bones[b.name] = b
    end
    -- Tripo rig 骨架注入 Bip001 别名（官方占位模型已有 Bip001，跳过）
    if not self.bones["Bip001"] and self.bones["Hip"] then
        for alias, realName in pairs(TRIPO_BONE_ALIAS) do
            local real = self.bones[realName]
            if real then self.bones[alias] = real end
        end
    end
end

---@class CharacterViewCreateOpts
---@field tint Color|nil
---@field model string|nil           Model 资源路径或 uuid
---@field material string|nil        例如 Materials/M0/ToonSimple.xml
---@field legacyKey string|nil       LegacyModels.ById 键
---@field heroId string|nil            从 LegacyModels.HeroMap 解析 legacy
---@field weaponId string|nil        初始武器 id（Weapons.ById）
---@field profile table|nil          覆盖职业动画 profile（缺省按 heroId→role 解析）

--- 创建角色表现（挂到已有节点上）
---@param node Node
---@param tintOrOpts Color|CharacterViewCreateOpts|nil
---@return CharacterView
function CharacterView.Create(node, tintOrOpts)
    local self = setmetatable({}, { __index = CharacterView })

    ---@type Color|nil
    local tint = nil
    ---@type CharacterViewCreateOpts
    local opts = {}
    if type(tintOrOpts) == "table" then
        opts = tintOrOpts --[[@as CharacterViewCreateOpts]]
        tint = opts.tint
    elseif tintOrOpts ~= nil then
        tint = tintOrOpts --[[@as Color]]
    end

    local legacy = LegacyModels.ForHero(opts.heroId)
    if not legacy and opts.legacyKey then
        legacy = LegacyModels.Get(opts.legacyKey)
    end
    -- ENG-004：模型缩放必须只作用于视觉子节点。旧实现把 legacy.scale 写在 Player
    -- 根节点上，连带把 RigidBody/CollisionShape/KCC 的胶囊一起放大，角色被顶高 0.76m。
    -- 物理根节点保持 scale=1；yaw 仍留在根节点，沿用原有朝向逻辑。
    local modelNode = node:CreateChild("ModelRoot")
    if legacy then
        if legacy.scale then
            modelNode.scale = Vector3(legacy.scale, legacy.scale, legacy.scale)
        end
        if legacy.modelOffsetY then
            modelNode.position = Vector3(0, legacy.modelOffsetY, 0)
        end
        if legacy.yaw then
            node.rotation = Quaternion(legacy.yaw, Vector3(0, 1, 0))
        end
    end

    local modelRef = opts.model or (legacy and legacy.mdl) or CharacterView.MODEL
    local matPath = opts.material or (legacy and legacy.material)

    local am = modelNode:CreateComponent("AnimatedModel")
    local mdl = cache:GetResource("Model", modelRef)
    if mdl then am:SetModel(mdl) end
    am.castShadows = true

    if matPath then
        local baseMat = cache:GetResource("Material", matPath)
        if baseMat then
            local inst = baseMat:Clone()
            if tint then
                inst:SetShaderParameter("toon_tint", Variant(tint))
            end
            local n = am.numGeometries
            for i = 0, math.max(0, n - 1) do
                am:SetMaterial(i, inst)
            end
        end
    else
        for i, uuid in ipairs(MATERIALS) do
            local mat = cache:GetResource("Material", uuid)
            if mat then
                local inst = mat
                if tint then
                    inst = mat:Clone()
                    inst:SetShaderParameter("MatDiffColor", Variant(tint))
                end
                am:SetMaterial(i - 1, inst)
            end
        end
    end

    if legacy and not mdl then
        print("[CharacterView] Legacy 模型未加载，回退默认: " .. tostring(modelRef))
        mdl = cache:GetResource("Model", CharacterView.MODEL)
        if mdl then am:SetModel(mdl) end
    end

    self.node = node
    self.heroId = opts.heroId
    self.modelNode = modelNode
    self.model = am
    self.bones = {}
    self.dead = false
    self.loco = 0.0
    self.clock = 0.0
    self.phase = 0.0
    self.action = nil
    self.actionTime = 0.0
    self.dieTime = 0.0
    self.socket = nil
    self.weaponMount = nil
    self.weaponId = nil
    self.useFinalSocket = false
    self.finalOffset = Matrix3x4.IDENTITY
    self.socketIdleRot = nil
    self.socketIdleScale = 1.0
    -- 只有显式传 heroId 的角色（玩家）才按 role 选职业 profile；
    -- 敌人/随从沿用默认姿态，不因 Heroes.DEFAULT_HERO 被误判为战士。
    self.animProfile = opts.profile or AnimProfiles.ForHero(opts.heroId)
    -- ENG-021 / ENG-025: 关键帧覆盖层（程序化作底）。opts 可传 AnimKeyframeSet 实例、
    -- 裸数据表或 nil；运行时统一成带 Apply 的实例，杜绝正式游戏 method nil。
    -- For 返回 nil 时 New(nil) → data={} 空集，Apply 首行 return false，零成本。
    local keyframeData = opts.keyframeSet or AnimKeyframes.For(opts.heroId)
    if type(keyframeData) == "table" and type(keyframeData.Apply) == "function" then
        self.keyframeSet = keyframeData
    else
        self.keyframeSet = AnimKeyframeSet.New(keyframeData)
    end

    BuildBoneIndex(self)
    if opts.weaponId then self:EquipWeapon(opts.weaponId) end

    return self
end

--- ENG-021: 调试台动态挂载/卸载关键帧覆盖层（nil 即卸载，回退纯程序化）。
---@param set table|nil AnimKeyframeSet 实例
function CharacterView:SetKeyframeSet(set)
    self.keyframeSet = set or nil
end

--- 每帧姿态计算：状态机与骨骼写入留在 CharacterView，姿态实现委派 AnimProfiles。
---@param dt number
function CharacterView:Update(dt)
    self.clock = self.clock + dt

    local speed = 4.5 + self.loco * 6.0
    self.phase = self.phase + dt * speed

    local actionK = 0.0
    if self.action then
        self.actionTime = self.actionTime + dt
        -- 攻击时长可由职业 profile 覆盖（Warrior 下劈需要更长窗口）；
        -- 未提供的 profile（Default/敌人）沿用 ACTION_ATTACK_TIME，行为不变。
        local profileForDur = self.animProfile or AnimProfiles.Default
        local dur = ACTION_CAST_TIME
        if self.action == "attack" then
            dur = profileForDur.attackTime or ACTION_ATTACK_TIME
        end
        if self.actionTime >= dur then
            self.action = nil
            self.actionTime = 0.0
        else
            actionK = self.actionTime / dur
        end
    end

    if self.dead then
        self.dieTime = math.min(DIE_TIME, self.dieTime + dt)
    end
    local dieK = self.dieTime / DIE_TIME

    -- ENG-024: 每帧写骨前清插槽关键帧接管标志；Apply（若有 socket 数据）再置回 true。
    -- SyncSocketForAction 据此跳过 profile 的 attackBladeDir 覆盖。
    self.socketKeyframeActive = false

    ---@type table<string, Quaternion>
    local acc = {}
    local function Add(name, deg, axis)
        if math.abs(deg) < 0.001 then return end
        local q = Quaternion(deg, axis)
        local prev = acc[name]
        acc[name] = prev and (prev * q) or q
    end

    ---@type table<string, Vector3>
    local posAcc = {}
    local function Offset(name, x, y, z)
        if not self.bones[name] then return end
        local cur = posAcc[name] or Vector3.ZERO
        posAcc[name] = cur + Vector3(x, y, z)
    end

    local sinp = math.sin(self.phase)
    local breathe = math.sin(self.clock * 1.8)

    -- 朝向是基础设施，不属于某个职业姿态。
    if not self.dead and self.facingDir then
        local yaw = math.deg(math.atan(self.facingDir.x, self.facingDir.z))
        Add("Bip001", yaw, Vector3(0, 1, 0))
    end

    local profile = self.animProfile or AnimProfiles.Default
    profile.pose({
        add = Add, offset = Offset,
        dt = dt, clock = self.clock, phase = self.phase,
        sinp = sinp, breathe = breathe, loco = self.loco,
        dead = self.dead, dieK = dieK,
        action = self.action, actionK = actionK,
    })

    -- 按骨骼对象去重（同一根骨骼可能既有真名又有 Bip001 别名），
    -- 否则别名引用会被回绑定循环按名字判定为"未参与计算"而擦掉动画姿态。
    local touched = {}
    for name, q in pairs(acc) do
        local bone = self.bones[name]
        if bone then
            bone.node.rotation = bone.initialRotation * q
            touched[bone.node] = true
        end
    end
    for name, bone in pairs(self.bones) do
        if not touched[bone.node] then
            bone.node.rotation = bone.initialRotation
        end
    end

    local touchedPos = {}
    for name, delta in pairs(posAcc) do
        local bone = self.bones[name]
        if bone then
            local p = bone.initialPosition
            bone.node.position = Vector3(p.x + delta.x, p.y + delta.y, p.z + delta.z)
            touchedPos[bone.node] = true
        end
    end
    for name, bone in pairs(self.bones) do
        if not touchedPos[bone.node] then
            local p = bone.initialPosition
            bone.node.position = Vector3(p.x, p.y, p.z)
        end
    end

    -- ENG-021: 关键帧覆盖层（overlay）。必须在 SyncSocketForAction 之前，
    -- 让 socket 用关键帧后的世界旋转反算剑方向（调研第4条）。只覆盖被编辑骨，
    -- 未编辑骨保留上面的程序化结果；无关键帧集时 Apply 首行 return，零成本。
    -- 注意 actionK 仅 attack/cast 有效；idle/walk 用 clock 循环进度，dead 用 dieK。
    if self.keyframeSet then
        local keyAction = self.action or "idle"
        local keyK = actionK
        if not self.action then
            if self.dead then keyAction, keyK = "dead", dieK
            else
                local loop = self.animLoopTime or 4.0
                keyK = (self.clock % loop) / loop
            end
        end
        self.keyframeSet:Apply(self, keyAction, keyK)
    end

    -- ENG-010：攻击期用职业 profile 的 attackBladeDir 做浅方向修正；主运动是骨骼挥臂。
    -- 非攻击/无该接口回退 ENG-005 idle 常量；k=0 与收势末段 blend=0，精确回退。
    self:SyncSocketForAction(actionK)
end

--- ENG-010：按 profile.attackBladeDir 对 socket 做小幅方向修正（ENG-009 曾全量覆盖）。
--- socket 是 attachBone 的子节点，刀身沿 socket 局部 +Y；因此要把世界目标方向
--- 反算成 bone 局部旋转再写 socket。blend 由 profile 控制，0 时精确回退 idle 常量。
---@param actionK number 0..1
function CharacterView:SyncSocketForAction(actionK)
    -- ENG-024: 关键帧已显式接管插槽时跳过 profile 自动修正，否则剑方向会被改掉。
    if self.socketKeyframeActive then return end
    if self.useFinalSocket then return end  -- 路径 B 由 SyncSocketFinal 接管
    if not self.socket or not self.weaponId then return end

    local profile = self.animProfile or AnimProfiles.Default
    local fn = profile.attackBladeDir
    if self.action ~= "attack" or not fn or not self.socketIdleRot then
        self.socket:SetRotation(self.socketIdleRot)  -- 回退 ENG-005 idle 前翘
        return
    end

    local def = Weapons.Get(self.weaponId)
    local boneNode = def and self:ResolveBoneNode(def.attachBone) or nil
    if not boneNode then return end

    local facing = self.facingDir
    if not facing then
        local d = self.node.worldDirection
        facing = Vector3(d.x, 0, d.z)
        if facing:Length() < 0.0001 then facing = Vector3(0, 0, 1) end
        facing = facing:Normalized()
    end
    local spec = fn(actionK, facing)
    if not spec or not spec.dir then return end

    -- 世界目标方向 → bone 局部：qSocketLocal 使 qBoneWorld*qSocketLocal*(+Y)=dir
    local ok, qBone = pcall(function() return boneNode:GetWorldRotation() end)
    if not ok or not qBone then return end
    local dLocal = qBone:Inverse() * spec.dir
    if dLocal:Length() < 0.0001 then dLocal = Vector3(0, 1, 0) end
    local qTarget = Quaternion(Vector3(0, 1, 0), dLocal:Normalized())

    local blend = spec.blend or 1.0
    local qFinal
    if blend >= 0.999 then
        qFinal = qTarget
    elseif blend <= 0.001 then
        qFinal = self.socketIdleRot
    else
        qFinal = self.socketIdleRot:Slerp(qTarget, blend)
    end
    self.socket:SetRotation(qFinal)
end

-- SetLocomotion / PlayAction / SetDead 继承自 UnitViewCommon

-- ---------------------------------------------------------------------------
-- 骨骼挂点武器（ENG-002）
-- 默认路径 A：武器是 R_Hand 骨骼节点的子节点，随程序化动画同帧跟随。
-- 路径 B：接入会改写最终蒙皮姿态的后处理时，用 SetUseFinalSocket(true) 切换，
--         每帧在 SceneDrawableUpdateFinished 用 GetFinalWorldTransform 写世界变换。
-- ---------------------------------------------------------------------------

--- 按骨骼真名现取现用；不跨模型替换缓存 Bone 裸指针。
--- 主路径用 Tripo 真名（当前新/旧 rig 均为 R_Hand）；若外部模型仍用 Bip001
--- 命名，则回退到 BuildBoneIndex 生成的别名表，保证挂点兼容旧骨架。
---@param name string
---@return Node|nil
function CharacterView:ResolveBoneNode(name)
    if not self.model then return nil end
    local sk = self.model:GetSkeleton()
    if not sk then return nil end
    local bone = sk:GetBone(name)
    if (bone == nil or bone.node == nil) and self.bones then
        bone = self.bones[name]
    end
    if bone == nil or bone.node == nil then return nil end
    return bone.node
end

--- 装备 / 卸下武器。socket 与 WeaponMount 尽量复用，只换挂载内容。
---@param weaponId string|nil
---@return boolean ok
function CharacterView:EquipWeapon(weaponId)
    if self.weaponMount then
        self.weaponMount:RemoveAllChildren()
        self.weaponMount:RemoveAllComponents()
    end
    self.weaponMount = nil
    self.weaponId = nil

    if not weaponId then return true end
    local def = Weapons.Get(weaponId)
    if not def then
        print("[CharacterView] 未知武器定义: " .. tostring(weaponId))
        return false
    end

    local boneNode = self:ResolveBoneNode(def.attachBone)
    if not boneNode then
        -- 官方占位骨架没有 R_Hand；安全降级，不阻断角色创建。
        print("[CharacterView] 骨架缺挂点骨: " .. tostring(def.attachBone))
        return false
    end

    local socket = self.socket
    if socket and socket:GetParent() ~= boneNode then
        socket:Remove()
        socket = nil
    end
    if not socket then
        local slotName = tostring(def.slot or "mainHand"):gsub("^%l", string.upper)
        socket = boneNode:CreateChild("WeaponSocket_" .. slotName)
    end
    local mount = socket:GetChild("WeaponMount", false)
    if not mount then mount = socket:CreateChild("WeaponMount") end

    local s = def.socket or {}
    local p = s.pos or { 0, 0, 0 }
    local a = s.rotAxis or { 0, 1, 0 }
    local sc = s.scale or 1.0
    socket:SetTransform(
        Vector3(p[1] or 0, p[2] or 0, p[3] or 0),
        Quaternion(s.rotDeg or 0, Vector3(a[1] or 0, a[2] or 1, a[3] or 0)),
        Vector3(sc, sc, sc))

    self.socket = socket
    self.weaponMount = mount
    self.weaponId = weaponId
    self.finalOffset = socket:GetTransform()
    -- ENG-009：缓存 ENG-005 的 idle socket 局部旋转/缩放，作为攻击动态旋转的回退基准。
    self.socketIdleRot = Quaternion(s.rotDeg or 0, Vector3(a[1] or 0, a[2] or 1, a[3] or 0))
    -- ENG-024: 关键帧插槽 w<1 衰减以 idle 值为固定基准，避免拿上一帧 socket 值累积漂移。
    self.socketIdlePos = Vector3(p[1] or 0, p[2] or 0, p[3] or 0)
    self.socketIdleScale = sc

    if def.source == "procedural" then
        if not WeaponFactory.AttachProp(mount, def) then
            self.weaponMount = nil
            self.weaponId = nil
            return false
        end
    else
        if not def.model or def.model == "" then
            print("[CharacterView] 武器模型未配置（占位定义）: " .. tostring(weaponId))
            return false
        end
        local model = cache:GetResource("Model", def.model)
        if not model then
            print("[CharacterView] 武器模型未加载: " .. tostring(def.model))
            return false
        end
        local baseMat = cache:GetResource("Material", def.material or "Materials/M0/ToonSimple.xml")
        local tintMat = baseMat and WeaponFactory.TintClone(baseMat, def.tint) or nil
        if def.animated then
            local am = mount:CreateComponent("AnimatedModel")
            am.model = model
            am.castShadows = true
            if tintMat then
                for i = 0, math.max(0, am.numGeometries - 1) do
                    am:SetMaterial(i, tintMat)
                end
            end
        else
            local sm = mount:CreateComponent("StaticModel")
            sm.model = model
            sm.castShadows = true
            if tintMat then sm.material = tintMat end
        end
    end

    return true
end

---@return boolean ok
function CharacterView:ClearWeapon()
    return self:EquipWeapon(nil)
end

--- 模型 / 骨架被替换后调用：旧 Bone 与 socket 全部失效，重建后再挂武器。
---@param weaponId string|nil
function CharacterView:RefreshSkeleton(weaponId)
    BuildBoneIndex(self)
    if self.socket then self.socket:Remove() end
    self.socket = nil
    self.weaponMount = nil
    self.weaponId = nil
    self.socketIdleRot, self.socketIdlePos, self.socketIdleScale = nil, nil, nil
    self.socketKeyframeActive = false
    self.finalOffset = Matrix3x4.IDENTITY
    if weaponId then self:EquipWeapon(weaponId) end
end

--- 切换路径 B。场景级订阅只做一次；本模块之外没有别的场景级事件订阅者。
---@param enabled boolean
function CharacterView:SetUseFinalSocket(enabled)
    enabled = enabled and true or false
    if enabled == self.useFinalSocket then return end
    self.useFinalSocket = enabled
    if not enabled then
        finalViews[self] = nil
        return
    end
    finalViews[self] = true
    local scene = self.node and self.node:GetScene() or nil
    if not scene then return end
    if finalScene_ and finalScene_ ~= scene then
        UnsubscribeFromEvent(finalScene_, "SceneDrawableUpdateFinished")
    end
    if finalScene_ ~= scene then
        -- 若以后引入 procedural AimOffset，请在本 handler 之后订阅它，或改用 rotationOffsetMeshSpace。
        SubscribeToEvent(scene, "SceneDrawableUpdateFinished", HandleFinalSocket)
        finalScene_ = scene
    end
end

--- 路径 B 的逐帧刷新：每帧重解析 Bone，用最终蒙皮姿态覆盖武器世界变换。
function CharacterView:SyncSocketFinal()
    if not self.useFinalSocket or not self.weaponMount or not self.weaponId then return end
    local def = Weapons.Get(self.weaponId)
    if not def then return end
    local boneNode = self:ResolveBoneNode(def.attachBone)
    if not boneNode then return end
    local finalTransform = boneNode:GetFinalWorldTransform() * self.finalOffset
    self.weaponMount:SetWorldTransform(
        finalTransform:Translation(), finalTransform:Rotation(), finalTransform:Scale())
end

local function Pos(m)
    local p = m:Translation()
    return { p.x, p.y, p.z }
end

--- 调试用：导出骨/socket/武器的世界位置，便于按 ENG-001 §3 标定 offset。
---@return table|nil
function CharacterView:GetSocketDebugInfo()
    if not self.socket or not self.weaponMount or not self.weaponId then return nil end
    local def = Weapons.Get(self.weaponId)
    if not def then return nil end
    local boneNode = self:ResolveBoneNode(def.attachBone)
    return {
        weaponId = self.weaponId,
        bone = def.attachBone,
        useFinalSocket = self.useFinalSocket,
        boneWorld = boneNode and Pos(boneNode:GetWorldTransform()) or nil,
        socketWorld = Pos(self.socket:GetWorldTransform()),
        mountWorld = Pos(self.weaponMount:GetWorldTransform()),
    }
end

--- 调试/AI 取证：导出当前模型全部动画骨骼的局部/世界/最终变换与姿态状态（ENG-012）。
--- 与 BuildBoneIndex 一样按 bone.node 去重 Tripo 别名，避免同一根骨输出两遍。
--- 返回纯 Lua 表（无引擎对象），可直接给 UI ViewData 或 validate 断言使用。
---@return table|nil
function CharacterView:GetAnimationDebugInfo()
    if not self.model then return nil end
    local sk = self.model:GetSkeleton()
    if not sk then return nil end

    local function V3(v)
        if not v then return nil end
        return { v.x, v.y, v.z }
    end
    local function Q(q)
        if not q then return nil end
        return { q.w, q.x, q.y, q.z }
    end

    local bones = {}
    local seen = {}
    for i = 0, sk.numBones - 1 do
        local bone = sk:GetBone(i)
        local node = bone and bone.node or nil
        if bone and node and not seen[node] then
            seen[node] = true
            local finalTransform = nil
            local ok, m = pcall(function() return bone:GetFinalWorldTransform() end)
            if ok and m then
                finalTransform = {
                    translation = V3(m:Translation()),
                    rotation = Q(m:Rotation()),
                }
            end
            bones[#bones + 1] = {
                index = bone.index or i,
                name = bone.name,
                parentIndex = bone.parentIndex,
                localPos = V3(node.position),
                localRot = Q(node.rotation),
                initialPos = V3(bone.initialPosition),
                initialRot = Q(bone.initialRotation),
                worldPos = V3(node:GetWorldPosition()),
                worldRot = Q(node:GetWorldRotation()),
                finalTransform = finalTransform,
            }
        end
    end

    local profile = self.animProfile or AnimProfiles.Default
    local dur = profile.attackTime or ACTION_ATTACK_TIME
    local role = nil
    for r, p in pairs(AnimProfiles.ByRole) do
        if p == profile then role = r break end
    end
    if profile == AnimProfiles.Default then role = role or "default" end

    return {
        heroId = self.heroId,
        action = self.action or "idle",
        actionTime = self.actionTime,
        actionK = (self.action and dur > 0) and math.min(1, self.actionTime / dur) or 0,
        attackTime = dur,
        clock = self.clock,
        phase = self.phase,
        loco = self.loco,
        dead = self.dead,
        role = role,
        boneCount = #bones,
        bones = bones,
    }
end

return CharacterView
