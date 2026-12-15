-- ============================================================================
-- 独立动画调试场景（ENG-012）
--
-- 不进正式关卡流程：自建 Scene / Octree / PhysicsWorld / 光照组 / 小平台 /
-- AnimatedModel 预览英雄 / 轨道相机。Lua 程序化动画由 CharacterView:Update 驱动，
-- 与 m01 战斗完全隔离。
--
-- 入口：AppState.EnterAnimDebug(heroId) 或全局 DebugOpenAnimStudio(heroId)。
-- ============================================================================

local CharacterView = require("Game.Battle.CharacterView")
local AnimOrbitCamera = require("Game.Debug.AnimOrbitCamera")
local Heroes = require("Game.Data.Heroes")
local LegacyModels = require("Game.Data.LegacyModels")
local WeaponLoadout = require("Game.App.WeaponLoadout")
local AnimKeyframes = require("Game.Data.AnimKeyframes")       -- ENG-021
local AnimKeyframeSet = require("Game.App.AnimKeyframeSet")   -- ENG-021
local AnimPosePresets = require("Game.Data.AnimPosePresets") -- 姿态模板库（提速工具）

local AnimStudio = {}
AnimStudio.__index = AnimStudio

local ACTION_ATTACK_TIME = 0.45   -- 与 CharacterView 默认常量一致（ENG-008 已回退）
local ACTION_CAST_TIME = 0.70
local DIE_TIME = 0.9
local LOOP_TIME = 4.0

local ACTIONS = {
    { id = "idle",   label = "待机" },
    { id = "walk",   label = "行走" },
    { id = "attack", label = "攻击" },
    { id = "cast",   label = "施法" },
    { id = "dead",   label = "倒地" },
}

---@type AnimStudio|nil
local studio_ = nil

local function Clamp(v, lo, hi)
    if v < lo then return lo end
    if v > hi then return hi end
    return v
end

---@return AnimStudio|nil
function AnimStudio.Get()
    return studio_
end

--- 与 LevelRunner.EnsureLightGroup 同源；保留 ENG-011 rimIntensity=0 过曝修复。
local function EnsureLightGroup(scene)
    if scene:GetChild("LightGroup", false) then return end
    local lg = cache:GetResource("XMLFile", "LightGroup/Daytime.xml")
    if not lg then return end
    local node = scene:CreateChild("LightGroup")
    node:LoadXML(lg:GetRoot())
    ---@type Zone
    local zone = node:GetComponent("Zone", true)
    if zone then
        local toon = zone:GetToonShadingParams()
        toon.rimIntensity = 0.0
        zone:SetToonShadingParams(toon)
    end
end

--- 一小块落脚平台；只用引擎内置 Box/ToonSimple，无新增美术资产。
local function BuildPlatform(scene)
    local node = scene:CreateChild("PreviewGround")
    node.position = Vector3(0, -0.05, 0)
    node.scale = Vector3(6, 0.1, 6)
    local sm = node:CreateComponent("StaticModel")
    local model = cache:GetResource("Model", "Models/Box.mdl")
    if model then sm.model = model end
    -- 用无光照深色材质：ToonSimple 在 Daytime 光照下会把平台推成死白（截图已证实），
    -- 无光照纯色稳定可控，英雄剪影清楚（engine-docs/recipes/materials.md:6-23）。
    local mat = Material:new()
    mat:SetTechnique(0, cache:GetResource("Technique", "Techniques/NoTextureUnlit.xml"))
    mat:SetShaderParameter("MatDiffColor", Variant(Color(0.10, 0.12, 0.14, 1.0)))
    sm.material = mat
    sm.castShadows = false
end

--- 创建独立场景并进入调试态（幂等：已创建则只换英雄）
---@param heroId string|nil
---@return AnimStudio
function AnimStudio.Open(heroId)
    if studio_ then
        studio_:SpawnHero(heroId or studio_.heroId)
        return studio_
    end

    local scene = Scene()
    scene:CreateComponent("Octree")
    scene:CreateComponent("DebugRenderer")
    local physics = scene:CreateComponent("PhysicsWorld")
    physics:SetGravity(Vector3(0, -9.81, 0))
    EnsureLightGroup(scene)
    BuildPlatform(scene)

    local orbit = AnimOrbitCamera.Create(scene)
    renderer:SetViewport(0, Viewport:new(scene, orbit.camera))

    local self = setmetatable({
        scene = scene,
        orbit = orbit,
        heroId = nil,
        heroNode = nil,
        view = nil,
        action = "idle",
        playing = false,
        editTarget = "bone",   -- ENG-024: "bone" | "socket"
        socketDirty = false,   -- ENG-024: nudge socket 后置脏，CaptureKey 决定该帧是否含 socket
    }, AnimStudio)
    studio_ = self

    self:SpawnHero(heroId or Heroes.DEFAULT_HERO)

    -- 独立场景不经过 LevelRunner.lua:1419 的 Debug.Bind，这里单独注册动画调试全局入口。
    local Debug = require("Game.Debug")
    if Debug.BindAnimStudio then Debug.BindAnimStudio(self) end
    return self
end

--- 在空场景里创建一个预览英雄（不建 KCC / RigidBody / Unit）
---@param heroId string|nil
---@return CharacterView|nil
function AnimStudio:SpawnHero(heroId)
    local id = heroId or Heroes.DEFAULT_HERO
    if self.heroNode then self.heroNode:Remove() end

    -- ENG-018: 换模型会销毁旧骨骼 node，失效的 gizmo 引用一并清空，下次 SelectBone 重建
    self.gizmoNode = nil
    self.selectedBone = nil
    self.socketDirty = false
    local node = self.scene:CreateChild("PreviewHero")
    node.position = Vector3(0, 0, 0)
    local view = CharacterView.Create(node, {
        heroId = id,
        weaponId = WeaponLoadout.Get(id, "mainHand"),
    })
    view:SetFacing(nil)

    -- ENG-021 / ENG-025: 工作副本 data 直接引用 AnimKeyframes.ById[id] 数据源，
    -- CaptureKey 存帧天然写进 ById（与正式游戏同源），不再有 New(nil) 脱钩。
    if not self.keyframeSets then self.keyframeSets = {} end
    if not self.keyframeSets[id] then
        self.keyframeSets[id] = AnimKeyframeSet.New(AnimKeyframes.EnsureFor(id))
    end
    view:SetKeyframeSet(self.keyframeSets[id])

    self.heroId = id
    self.heroNode = node
    self.view = view
    self.playing = false
    self:Seek(0, self.action)
    return view
end

--- 当前动作的时长（永远读运行时 profile，不写死 1.5）
local function ActionDuration(self, action)
    local v = self.view
    if action == "attack" then
        return (v and v.animProfile and v.animProfile.attackTime) or ACTION_ATTACK_TIME
    elseif action == "cast" then return ACTION_CAST_TIME
    elseif action == "dead" then return DIE_TIME
    end
    return LOOP_TIME
end

--- 定格到动作进度 k（0..1）。dt=0 让 CharacterView 只重算并写骨、不推进内部时钟。
---@param k number
---@param action string|nil
function AnimStudio:Seek(k, action)
    local v = self.view
    if not v then return end
    k = Clamp(k or 0, 0, 1)
    if action then self.action = action end
    self.playing = false

    local a = self.action
    v:SetDead(a == "dead")
    if a == "attack" or a == "cast" then
        v.action = a
        v.actionTime = k * ActionDuration(self, a)
    else
        v.action = nil
        v.actionTime = 0
        v.clock = k * LOOP_TIME
        v.phase = k * math.pi * 2
        v.loco = (a == "walk") and 1 or 0
    end
    if a == "dead" then v.dieTime = k * DIE_TIME end
    v:Update(0)  -- 内部已含 keyframeSet:Apply（CharacterView:Update 注入）
end

--- 播放：从当前选择动作起播（一次性动作循环播放，便于反复观察）
function AnimStudio:Play()
    local v = self.view
    if not v then return end
    self.playing = true
    local a = self.action
    v:SetDead(a == "dead")
    if a == "attack" or a == "cast" then
        v:PlayAction(a)
    elseif a == "walk" then
        v.loco = 1
    else
        v.loco = 0
    end
end

--- 暂停：保留当前骨骼姿态
function AnimStudio:Pause()
    self.playing = false
end

-- ---------------------------------------------------------------------------
-- ENG-018 简化轴拖拽调姿：选骨 / gizmo 绘制 / 拖拽映射 / 点选
-- ---------------------------------------------------------------------------

local GIZMO_LEN = 0.42          -- gizmo 轴长（米，世界空间）
local ROT_SENS = 0.5            -- 横向每像素旋转度
local MOVE_SENS = 0.002         -- 纵向每像素位移米
local AXES = {
    { id = "X", vec = Vector3(1, 0, 0), color = Color(0.95, 0.25, 0.25, 1.0) },
    { id = "Y", vec = Vector3(0, 1, 0), color = Color(0.30, 0.85, 0.30, 1.0) },
    { id = "Z", vec = Vector3(0, 0, 1), color = Color(0.30, 0.55, 0.95, 1.0) },
}

--- 取当前选中骨骼的 node（真名索引；骨骼已随模型重建则自动失效）
---@return Node|nil, string|nil
function AnimStudio:_SelectedNode()
    local v = self.view
    if not v or not self.selectedBone then return nil, nil end
    local b = v.bones and v.bones[self.selectedBone]
    return b and b.node or nil, self.selectedBone
end

--- ENG-024: 当前编辑目标节点。socket 模式直接取 view.socket（R_Hand 子节点），
--- 不再要求 selectedBone；bone 模式维持原语义。
---@return Node|nil
function AnimStudio:_EditNode()
    if self.editTarget == "socket" then
        local v = self.view
        return v and v.socket or nil
    end
    return self:_SelectedNode()
end

--- ENG-024: 切换调姿目标（"bone" / "socket"）。非法值不改当前状态。
---@param target string
---@return boolean 是否成功切换
function AnimStudio:SetEditTarget(target)
    if target ~= "bone" and target ~= "socket" then return false end
    self.editTarget = target
    return true
end

function AnimStudio:GetEditTarget()
    return self.editTarget or "bone"
end

--- 选中骨骼（UI Table / 3D 点选共用）。选新骨不影响已有其它骨骼改动。
---@param boneName string|nil
---@return boolean 是否命中有效骨骼
function AnimStudio:SelectBone(boneName)
    local v = self.view
    if not boneName or not v or not v.bones or not v.bones[boneName] then
        self.selectedBone = nil
        return false
    end
    self.selectedBone = boneName
    return true
end

--- 当前选中骨骼名（UI 高亮/提示用）
function AnimStudio:SelectedBone()
    return self.selectedBone
end

--- WorldToScreenPoint 返回 UV[0,1]（实测 focus=(0.5,0.5)），UI 指针事件是像素坐标。
--- 统一转成像素，保证 pickBone/pickAxis 的像素阈值真实有效。
---@return number|nil, number|nil
local function ScreenPx(cam, worldPos)
    local ok, uv = pcall(function() return cam:WorldToScreenPoint(worldPos) end)
    if not ok or not uv then return nil, nil end
    local W = (graphics and graphics.GetWidth and graphics:GetWidth()) or 0
    local H = (graphics and graphics.GetHeight and graphics:GetHeight()) or 0
    if not W or not H or W <= 0 or H <= 0 then return nil, nil end
    return uv.x * W, uv.y * H
end

--- 点到屏幕线段的最近距离（像素），用于 gizmo 轴命中
local function PointSegDist(px, py, ax, ay, bx, by)
    local dx, dy = bx - ax, by - ay
    local len2 = dx * dx + dy * dy
    if len2 < 0.0001 then return math.sqrt((px - ax)^2 + (py - ay)^2) end
    local t = ((px - ax) * dx + (py - ay) * dy) / len2
    if t < 0 then t = 0 elseif t > 1 then t = 1 end
    return math.sqrt((px - ax - t * dx)^2 + (py - ay - t * dy)^2)
end

--- 3D 点选：把每根骨骼世界位置投影成屏幕点，取鼠标最近者（阈值 20px）
---@param x number 屏幕像素 X
---@param y number 屏幕像素 Y
---@return string|nil 命中的骨骼真名
function AnimStudio:PickBone(x, y)
    local v = self.view
    local cam = self.orbit and self.orbit.camera
    if not v or not v.bones or not cam then return nil end
    local best, bestD = nil, 20 * 20
    for name, b in pairs(v.bones) do
        local node = b and b.node
        if node then
            local sx, sy = ScreenPx(cam, node:GetWorldPosition())
            if sx then
                local d2 = (sx - x)^2 + (sy - y)^2
                if d2 < bestD then best, bestD = name, d2 end
            end
        end
    end
    return best
end

--- gizmo 轴命中：投影三轴端点到屏幕线段，取最近且 <12px 的轴
---@param x number
---@param y number
---@return string|nil 轴 id（X/Y/Z）
function AnimStudio:PickAxis(x, y)
    local node = self:_SelectedNode()
    local cam = self.orbit and self.orbit.camera
    if not node or not cam then return nil end
    local ok, p = pcall(function() return node:GetWorldPosition() end)
    if not ok or not p then return nil end
    local spx, spy = ScreenPx(cam, p)
    if not spx then return nil end
    -- gizmo 挂在骨骼 node 下显示的是局部轴；点选须用世界旋转把局部轴转到世界才与视觉一致
    local okR, wr = pcall(function() return node:GetWorldRotation() end)
    if not okR or not wr then return nil end
    local best, bestD = nil, 12
    for _, a in ipairs(AXES) do
        local tip = p + (wr * a.vec) * GIZMO_LEN
        local tpx, tpy = ScreenPx(cam, tip)
        if tpx then
            local d = PointSegDist(x, y, spx, spy, tpx, tpy)
            if d < bestD then best, bestD = a.id, d end
        end
    end
    return best
end

--- 轴拖拽：横向改该轴局部旋转（ROT_SENS °/px），纵向改该轴局部位移（MOVE_SENS m/px）。
--- 直接写 bone.node（定格态 playing=false 时不会被 v:Update 覆写）。
---@param axisId string X/Y/Z
---@param dx number
---@param dy number
---@return boolean 是否实际应用
function AnimStudio:AxisDrag(axisId, dx, dy)
    local node = self:_SelectedNode()
    if not node then return false end
    local a = nil
    for _, v in ipairs(AXES) do if v.id == axisId then a = v break end end
    if not a then return false end
    if dx and math.abs(dx) > 0.0001 then
        local q = Quaternion(-dx * ROT_SENS, a.vec)  -- 横向右拖 = 正向旋转
        node.rotation = node.rotation * q
    end
    if dy and math.abs(dy) > 0.0001 then
        local p = node.position
        node.position = Vector3(p.x - a.vec.x * dy * MOVE_SENS,
                                p.y - a.vec.y * dy * MOVE_SENS,
                                p.z - a.vec.z * dy * MOVE_SENS)
    end
    return true
end

--- ENG-019 UI 数值按钮单步写入：kind="rot" 绕局部轴转 delta 度；kind="pos" 沿局部轴移 delta 米。
--- 与 AxisDrag 共用同一 node 写入语义（定格态不被覆写）。返回是否实际应用。
---@param axisId string X/Y/Z
---@param kind string "rot"|"pos"
---@param delta number 正数/负数
---@return boolean
function AnimStudio:Nudge(axisId, kind, delta)
    local node = self:_EditNode()
    if not node or not delta or delta == 0 then return false end
    local a = nil
    for _, v in ipairs(AXES) do if v.id == axisId then a = v break end end
    if not a then return false end
    if kind == "rot" then
        node.rotation = node.rotation * Quaternion(delta, a.vec)
    elseif kind == "pos" then
        local p = node.position
        node.position = Vector3(p.x + a.vec.x * delta,
                                p.y + a.vec.y * delta,
                                p.z + a.vec.z * delta)
    else
        return false
    end
    -- ENG-024: 只有 socket 模式标脏；CaptureKey 据此决定帧是否带 socket 数据。
    if self.editTarget == "socket" then self.socketDirty = true end
    return true
end

--- ENG-019 / ENG-024 读取当前编辑目标的局部欧拉角(度)与局部位置，供 UI 六行数值显示。
--- socket 模式返回 view.socket 的局部 transform（与骨骼同语义）。
---@return table|nil { rot={x,y,z}, pos={x,y,z} }
function AnimStudio:GetSelectedTransform()
    local node = self:_EditNode()
    if not node then return nil end
    local e = node.rotation:EulerAngles()
    local p = node.position
    return { rot = { e.x, e.y, e.z }, pos = { p.x, p.y, p.z } }
end

--- ENG-021: 当前英雄的关键帧集（工作副本）
function AnimStudio:KeyframeSet()
    local id = self.heroId
    return id and self.keyframeSets and self.keyframeSets[id] or nil
end

--- ENG-022: 确保当前英雄的关键帧层处于启用态。
--- 存帧/跳帧/列表点击是"想让关键帧生效"的明确意图，自动开启，
--- 避免用户误关 layer 后存帧却看不到效果（逻辑死结）。手动关闭能力仍保留。
---@return boolean 是否由关闭切换为启用
function AnimStudio:EnsureKeyLayerEnabled()
    local s = self:KeyframeSet()
    if not s or s:IsEnabled() then return false end
    s:SetEnabled(true)
    return true
end

--- ENG-021: 在当前 k 存关键帧（快照当前 node 值，canonical 真名去重）。
--- ENG-022: 存帧成功后自动启用关键帧层（存帧意图即让关键帧生效）。
---@param k number|nil 省略取当前定格 k
---@param onlySelected boolean|nil 仅记录选中骨（默认记录全部骨骼）
---@return boolean
function AnimStudio:CaptureKey(k, onlySelected)
    local s = self:KeyframeSet()
    local v = self.view
    if not s or not v then return false end
    k = k or self:GetState().k
    local names = nil
    if onlySelected and self.selectedBone then names = { self.selectedBone } end
    -- ENG-024: dirty-gated socket 快照；存完清脏，未编辑过插槽的帧不带 socket 数据。
    local ok = s:Capture(v, self.action or "idle", k, names, self.socketDirty)
    if ok then
        s:SetEnabled(true)  -- ENG-022: 存帧即启用
        self.socketDirty = false
    end
    return ok
end

--- ENG-027: 把源时刻的帧复制到目标 k。srcK 省略取当前定格时刻（cmd.getState().k 同源）。
--- 源帧已存则深拷贝完整 bones/socket；未存则取 view 当前姿态快照（AnimKeyframeSet:CopyFrame）。
--- 复制成功自动启用关键帧层（ENG-022「产生关键帧的意图即启用 layer」）。
---@param srcK number|nil
---@param dstK number|nil
---@return boolean
function AnimStudio:CopyKey(srcK, dstK)
    local s = self:KeyframeSet()
    local v = self.view
    if not s or not v then return false end
    srcK = srcK or self:GetState().k
    dstK = tonumber(dstK)
    if not dstK then return false end
    local ok = s:CopyFrame(v, self.action or "idle", srcK, dstK)
    if ok then self:EnsureKeyLayerEnabled() end
    return ok
end

--- ENG-025: 删除当前动作的关键帧（UI delKey 统一走这里；数据出口待定，不落盘）。
---@param k number|nil
---@return boolean
function AnimStudio:DeleteKey(k)
    local s = self:KeyframeSet()
    if not s then return false end
    return s:Delete(self.action or "idle", k or 0)
end

--- ENG-022: 跳到某关键帧 k；跳帧前自动启用关键帧层，确保看到的是关键帧姿态。
function AnimStudio:GotoKey(k)
    self:EnsureKeyLayerEnabled()
    self:Seek(k)
end

--- 复位调姿：清空选中并重 Seek 当前帧，恢复程序化定格姿态
function AnimStudio:ResetPose()
    self.selectedBone = nil
    self:Seek(self:GetState().k)
end

-- ---------------------------------------------------------------------------
-- 提速工具：姿态模板 / 左右镜像 / 程序化烘焙初稿 / 动作克隆
-- ---------------------------------------------------------------------------

--- 模板下拉数据（UI 层不 require 数据模块，经 cmd 取）。
---@return table[] { {value, label} }
function AnimStudio:ListPosePresets()
    return AnimPosePresets.List()
end

--- 套用命名姿态模板到当前定格帧（只写 node，不自动存帧）。
--- 空 bones 的模板走复位语义。返回命中骨骼数；-1 表示复位。
---@param presetId string
---@return number
function AnimStudio:ApplyPosePreset(presetId)
    local preset = AnimPosePresets.Get(presetId)
    if not preset then return 0 end
    if next(preset.bones) == nil then
        self:ResetPose()
        return -1
    end
    local s = self:KeyframeSet()
    local v = self.view
    if not s or not v then return 0 end
    return s:ApplyPose(v, preset.bones)
end

--- 镜像当前定格姿态：已存帧则镜像该帧 bones 写回；未存帧先快照当前姿态。
--- 镜像结果同时写回当前 node 预览。返回命中骨骼数（0 = 无姿态可镜像）。
---@return number
function AnimStudio:MirrorCurrentPose()
    local s = self:KeyframeSet()
    local v = self.view
    if not s or not v then return 0 end
    local action = self.action or "idle"
    local k = self:GetState().k
    local keys = s:Keys(action)

    local frame = nil
    if keys then
        for _, f in ipairs(keys) do
            if math.abs((f.k or 0) - k) < 0.0001 then frame = f; break end
        end
    end
    if not frame then
        -- 当前帧未存：先快照成一张可编辑帧，再对它做镜像。
        if not s:Capture(v, action, k, nil, false) then return 0 end
        keys = s:Keys(action)
        for _, f in ipairs(keys or {}) do
            if math.abs((f.k or 0) - k) < 0.0001 then frame = f; break end
        end
    end
    if not frame then return 0 end

    frame.bones = AnimKeyframeSet.MirrorBones(frame.bones)
    local applied = s:ApplyPose(v, frame.bones)
    self:EnsureKeyLayerEnabled()
    return applied
end

--- 把当前动作的程序化曲线按均匀节拍采样成关键帧初稿（覆盖该动作旧帧）。
--- 采样期间临时关闭关键帧层，保证取到的是纯程序化姿态；结束后恢复原开关态。
---@param sampleCount number|nil 2..12，缺省 5
---@return number 烘焙出的帧数
function AnimStudio:BakeAction(sampleCount)
    local s = self:KeyframeSet()
    local v = self.view
    if not s or not v then return 0 end
    local n = tonumber(sampleCount) or 5
    if n < 2 then n = 2 elseif n > 12 then n = 12 end
    local action = self.action or "idle"

    local prevEnabled = s:IsEnabled()
    s:SetEnabled(false)
    -- 重建初稿：清空该动作旧帧，避免与采样帧混叠。
    s.data[action] = { keys = {} }

    for i = 0, n - 1 do
        local k = (n == 1) and 0.5 or (i / (n - 1))
        self:Seek(k, action)
        s:Capture(v, action, k, nil, false)
    end

    s:SetEnabled(prevEnabled)
    self:Seek(0, action)
    local keys = s:Keys(action)
    return keys and #keys or 0
end

--- 跨英雄/跨动作克隆关键帧：把源英雄源动作深拷贝到当前英雄当前动作（替换）。
---@param srcHeroId string
---@param srcAction string
---@return number 拷贝帧数（0 = 无源数据）
function AnimStudio:CloneAction(srcHeroId, srcAction)
    local s = self:KeyframeSet()
    if not s or not srcHeroId or not srcAction then return 0 end
    local srcSet = AnimKeyframes.For(srcHeroId)
    local dstAction = self.action or "idle"
    local count = s:CloneAction(srcSet, srcAction, dstAction)
    if count > 0 then
        self:EnsureKeyLayerEnabled()
        self:Seek(0, dstAction)
    end
    return count
end

--- 构建彩色三轴 gizmo（一次）。DebugRenderer.AddLine 的 Color 在本 Toon/tonemap
--- 渲染管线下被吞成深色（颜色探针 267a9c7b 实证），改用 NoTextureUnlit + MatDiffColor
--- 的实体 Box（与 BuildPlatform 同源，截图稳定可见）。挂在选中骨骼 node 下随之移动。
local function BuildAxisGizmo(parent)
    local root = parent:CreateChild("ENG018_Gizmo")
    local boxModel = cache:GetResource("Model", "Models/Box.mdl")
    local technique = cache:GetResource("Technique", "Techniques/NoTextureUnlit.xml")
    local shaftW = 0.022
    for _, a in ipairs(AXES) do
        local axisNode = root:CreateChild("Axis" .. a.id)
        -- Box 默认沿 Y 轴；用 (angle,axis) 明确构造，把 Y 转到目标轴方向
        local rot
        if a.id == "X" then rot = Quaternion(-90, Vector3(0, 0, 1))      -- Y→X
        elseif a.id == "Z" then rot = Quaternion(90, Vector3(1, 0, 0))   -- Y→Z
        else rot = Quaternion() end                                       -- Y 保持
        axisNode.rotation = rot
        local shaft = axisNode:CreateChild("Shaft")
        shaft.position = Vector3(0, GIZMO_LEN * 0.5, 0)
        shaft.scale = Vector3(shaftW, GIZMO_LEN, shaftW)
        local sm = shaft:CreateComponent("StaticModel")
        if boxModel then sm.model = boxModel end
        local mat = Material:new()
        if technique then mat:SetTechnique(0, technique) end
        mat:SetShaderParameter("MatDiffColor", Variant(a.color))
        sm.material = mat
        sm.castShadows = false
        -- 箭头尖端：稍粗短的方块，强化方向辨识
        local tip = axisNode:CreateChild("Tip")
        tip.position = Vector3(0, GIZMO_LEN, 0)
        tip.scale = Vector3(shaftW * 3.0, shaftW * 3.0, shaftW * 3.0)
        local tm = tip:CreateComponent("StaticModel")
        if boxModel then tm.model = boxModel end
        local tmat = Material:new()
        if technique then tmat:SetTechnique(0, technique) end
        tmat:SetShaderParameter("MatDiffColor", Variant(a.color))
        tm.material = tmat
        tm.castShadows = false
    end
    return root
end

--- 每帧更新选中骨骼的三轴 gizmo：挂到选中 node 下、颜色随 unlit 材质稳定可见。
function AnimStudio:_DrawGizmo()
    local node = self:_SelectedNode()
    if not node then
        if self.gizmoNode then self.gizmoNode.enabled = false end
        return
    end
    if not self.gizmoNode then
        local okG, g = pcall(BuildAxisGizmo, node)
        self.gizmoNode = okG and g or nil
    end
    if not self.gizmoNode then return end
    -- 选中骨切换时把 gizmo 重新挂到新 node（SetParent 后清零局部变换）
    if self.gizmoNode.parent ~= node then
        self.gizmoNode:SetParent(node)
        self.gizmoNode.position = Vector3(0, 0, 0)
        self.gizmoNode.rotation = Quaternion()
        self.gizmoNode.scale = Vector3(1, 1, 1)
    end
    self.gizmoNode.enabled = true
end

--- 每帧驱动：相机始终更新，动画只在播放态推进
---@param dt number
function AnimStudio.Update(dt)
    local self = studio_
    if not self then return end
    self.orbit:Update(dt)
    self:_DrawGizmo()
    local v = self.view
    if not v or not self.playing then return end

    local a = self.action
    if a == "attack" or a == "cast" then
        if not v.action then v:PlayAction(a) end  -- 一次性动作循环
    elseif a == "walk" then
        v.loco = 1
    elseif a == "idle" then
        v.loco = 0
    end
    v:Update(dt)
end

--- 当前 UI 状态（纯数据）
---@return table
function AnimStudio:GetState()
    local v = self.view
    local k = 0
    local duration = ActionDuration(self, self.action)
    if v then
        if self.action == "attack" or self.action == "cast" then
            k = v.action and Clamp(v.actionTime / math.max(duration, 0.0001), 0, 1) or 0
        elseif self.action == "dead" then
            k = Clamp(v.dieTime / DIE_TIME, 0, 1)
        else
            k = Clamp((v.clock % LOOP_TIME) / LOOP_TIME, 0, 1)
        end
    end
    return {
        heroId = self.heroId,
        action = self.action,
        playing = self.playing,
        k = k,
        duration = duration,
        hasModel = LegacyModels.ForHero(self.heroId) ~= nil,
    }
end

--- 输出当前模型全部动画节点信息（UI“输出信息”按钮与 AI 接口共用数据源）
---@return table|nil
function AnimStudio:Dump()
    local v = self.view
    if not v then return nil end
    local info = v:GetAnimationDebugInfo() or {}
    info.camera = self.orbit:Snapshot()
    info.heroId = self.heroId
    info.timeline = self:GetState()
    return info
end

--- AI 取证用的紧凑快照
---@return table|nil
function AnimStudio:Snapshot()
    return self:Dump()
end

--- 供 UICtx 注入的命令表与静态数据（UI 层不 require 业务模块，H1）
---@return table
function AnimStudio.BuildUICtx()
    local function S() return AnimStudio.Get() end
    local heroes = {}
    for _, def in ipairs(Heroes.List()) do
        heroes[#heroes + 1] = {
            id = def.id,
            label = def.name .. (LegacyModels.ForHero(def.id) and "（专属模型）" or "（占位模型）"),
        }
    end
    return {
        heroes = heroes,
        actions = ACTIONS,
        cmd = {
            loadHero = function(heroId)
                local s = S()
                if s then s:SpawnHero(heroId) end
            end,
            setAction = function(action)
                local s = S()
                if s then s:Seek(0, action) end
            end,
            playPause = function()
                local s = S()
                if not s then return end
                if s.playing then s:Pause() else s:Play() end
            end,
            seek = function(k)
                local s = S()
                if s then s:Seek(k) end
            end,
            dump = function()
                local s = S()
                return s and s:Dump() or nil
            end,
            getState = function()
                local s = S()
                return s and s:GetState() or { heroId = nil, action = "idle", playing = false, k = 0, duration = 0, hasModel = false }
            end,
            drag = function(dx, dy)
                local s = S()
                if s then s.orbit:Drag(dx, dy) end
            end,
            zoom = function(delta)
                local s = S()
                if s then s.orbit:Zoom(delta) end
            end,
            resetCamera = function()
                local s = S()
                if s then s.orbit:Reset() end
            end,
            -- ENG-018 调姿台
            selectBone = function(boneName)
                local s = S()
                return s and s:SelectBone(boneName) or false
            end,
            getSelectedBone = function()
                local s = S()
                return s and s:SelectedBone() or nil
            end,
            pickBone = function(x, y)
                local s = S()
                return s and s:PickBone(x, y) or nil
            end,
            pickAxis = function(x, y)
                local s = S()
                return s and s:PickAxis(x, y) or nil
            end,
            axisDrag = function(axisId, dx, dy)
                local s = S()
                return s and s:AxisDrag(axisId, dx, dy) or false
            end,
            resetPose = function()
                local s = S()
                if s then s:ResetPose() end
            end,
            -- ENG-019 UI 数值按钮 / ENG-024 编辑目标切换
            nudge = function(axisId, kind, delta)
                local s = S()
                return s and s:Nudge(axisId, kind, delta) or false
            end,
            getSelectedTransform = function()
                local s = S()
                return s and s:GetSelectedTransform() or nil
            end,
            setEditTarget = function(target)
                local s = S()
                return s and s:SetEditTarget(target) or false
            end,
            getEditTarget = function()
                local s = S()
                return s and s:GetEditTarget() or "bone"
            end,
            -- ENG-021 关键帧层
            saveKey = function(k, onlySelected)
                local s = S()
                return s and s:CaptureKey(k, onlySelected) or false
            end,
            deleteKey = function(k)
                local s = S()
                return s and s:DeleteKey(k or 0) or false  -- ENG-025: 统一删帧入口
            end,
            -- ENG-027: 复制当前帧到指定时间点；srcK 省略时取当前定格 k
            copyKey = function(dstK, srcK)
                local s = S()
                return s and s:CopyKey(srcK, dstK) or false
            end,
            listKeys = function()
                local s = S()
                local set = s and s:KeyframeSet() or nil
                return set and set:List(s.action or "idle") or {}
            end,
            -- ENG-025-final: 导出固定资产 Lua 文本（纯数据返回，UI 负责复制到剪贴板）
            exportPreset = function(heroIds)
                return AnimKeyframes.ExportLua(heroIds)
            end,
            gotoKey = function(k)
                local s = S()
                if s then s:GotoKey(k) end  -- ENG-022: 跳帧自动启用 layer
            end,
            toggleKeyLayer = function(enabled)
                local s = S()
                local set = s and s:KeyframeSet() or nil
                if set then set:SetEnabled(enabled == nil and not set:IsEnabled() or enabled) end
                return set and set:IsEnabled() or false
            end,
            getKeyLayerEnabled = function()
                local s = S()
                local set = s and s:KeyframeSet() or nil
                return set and set:IsEnabled() or false
            end,
            -- 提速工具：模板 / 镜像 / 烘焙初稿 / 克隆
            listPresets = function()
                local s = S()
                return s and s:ListPosePresets() or {}
            end,
            applyPreset = function(presetId)
                local s = S()
                return s and s:ApplyPosePreset(presetId) or 0
            end,
            mirrorPose = function()
                local s = S()
                return s and s:MirrorCurrentPose() or 0
            end,
            bakeAction = function(sampleCount)
                local s = S()
                return s and s:BakeAction(sampleCount) or 0
            end,
            cloneAction = function(srcHero, srcAction)
                local s = S()
                return s and s:CloneAction(srcHero, srcAction) or 0
            end,
        },
    }
end

return AnimStudio
