-- ============================================================================
-- 动画调试场景相机（ENG-012）
--
-- 球面轨道相机：focus + direction(yaw,pitch) * distance，LookAt(focus)。
-- 数学与 examples/33-tarara-character-studio/scripts/Studio.lua:311-315 一致。
-- 项目内 FollowCamera 只跟随不旋转（FollowCamera.lua:3-5），本模块独立实现，
-- 不修改正式关卡镜头。
-- ============================================================================

local OrbitCamera = {}
OrbitCamera.__index = OrbitCamera

local DEFAULT_YAW = -90       -- 补偿 LegacyModels.HeroModels.hero_knight.yaw = -90
local DEFAULT_PITCH = 4
local DEFAULT_DISTANCE = 4.4   -- 1.8m 模型完整入镜，且不被底部 UI 挡住腿部
local MIN_DISTANCE = 0.8
local MAX_DISTANCE = 8.0
local DRAG_YAW = 0.30
local DRAG_PITCH = 0.22
local ZOOM_STEP = 0.25
local EASE_RATE = 9.0

local function Clamp(v, lo, hi)
    if v < lo then return lo end
    if v > hi then return hi end
    return v
end

--- 创建相机节点与 Camera 组件
---@param scene Scene
---@param opts table|nil { focus: Vector3, yaw: number, pitch: number, distance: number }
---@return OrbitCamera
function OrbitCamera.Create(scene, opts)
    opts = opts or {}
    local node = scene:CreateChild("AnimOrbitCamera")
    local camera = node:CreateComponent("Camera")
    camera.fov = 35.0
    camera.nearClip = 0.05
    camera.farClip = 100.0

    local self = setmetatable({}, OrbitCamera)
    self.node = node
    self.camera = camera
    self.focus = opts.focus or Vector3(0, 1.0, 0)
    self.yaw = opts.yaw or DEFAULT_YAW
    self.pitch = opts.pitch or DEFAULT_PITCH
    self.distance = opts.distance or DEFAULT_DISTANCE
    self.yawTarget = self.yaw
    self.pitchTarget = self.pitch
    self.distanceTarget = self.distance
    self:Update(0)
    return self
end

--- 鼠标拖拽：左键改 yaw / pitch
---@param dx number
---@param dy number
function OrbitCamera:Drag(dx, dy)
    self.yawTarget = self.yawTarget - dx * DRAG_YAW
    self.pitchTarget = Clamp(self.pitchTarget + dy * DRAG_PITCH, -80, 80)
end

--- 滚轮缩放：只取 delta 符号，与 Studio.lua:286-292 一致
---@param delta number
function OrbitCamera:Zoom(delta)
    if not delta or delta == 0 then return end
    local dir = delta > 0 and 1 or -1
    self.distanceTarget = Clamp(self.distanceTarget - dir * ZOOM_STEP, MIN_DISTANCE, MAX_DISTANCE)
end

--- 恢复初始机位（正面）
function OrbitCamera:Reset()
    self.yawTarget = DEFAULT_YAW
    self.pitchTarget = DEFAULT_PITCH
    self.distanceTarget = DEFAULT_DISTANCE
end

--- 每帧插值并应用变换
---@param dt number
function OrbitCamera:Update(dt)
    local k = (dt and dt > 0) and (1 - math.exp(-EASE_RATE * dt)) or 1
    self.yaw = self.yaw + (self.yawTarget - self.yaw) * k
    self.pitch = self.pitch + (self.pitchTarget - self.pitch) * k
    self.distance = self.distance + (self.distanceTarget - self.distance) * k

    local yaw, pitch = math.rad(self.yaw), math.rad(self.pitch)
    local direction = Vector3(
        math.sin(yaw) * math.cos(pitch),
        math.sin(pitch),
        math.cos(yaw) * math.cos(pitch))
    self.node.position = self.focus + direction * self.distance
    self.node:LookAt(self.focus)
end

--- 输出纯数据快照（调试/AI 取证用）
---@return table
function OrbitCamera:Snapshot()
    return {
        yaw = self.yaw, pitch = self.pitch, distance = self.distance,
        focus = { self.focus.x, self.focus.y, self.focus.z },
    }
end

return OrbitCamera
