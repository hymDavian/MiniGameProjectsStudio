-- ============================================================================
-- 跟随镜头（GDD 3.5 / 16.1 Camera 模块）
--
-- 只跟随不旋转：固定俯角与距离档位，指数阻尼跟随目标节点。
-- 档位：探索 20m/52°、战斗 22m、Boss 26m/57°；FOV 38°。
-- ============================================================================

local FollowCamera = {}

local FOV = 38.0
local DIST_EXPLORE = 20.0
local DIST_COMBAT = 22.0
local DIST_BOSS = 26.0
local PITCH_EXPLORE = 52.0
local PITCH_BOSS = 57.0
local FOLLOW_DAMP = 0.15      -- 阻尼（秒）

---@type Camera
local camera_
---@type Node
local cameraNode_
---@type Node|nil
local target_

local distTarget_, pitchTarget_ = DIST_EXPLORE, PITCH_EXPLORE
local distCur_, pitchCur_ = DIST_EXPLORE, PITCH_EXPLORE
local lookAt_ = Vector3(0, 1.5, 0)

--- 设置跟踪目标（玩家节点；须在 Create 之后调用）
---@param node Node
function FollowCamera.SetTarget(node)
    target_ = node
end

--- 创建镜头节点
---@param scene Scene
---@return Camera
function FollowCamera.Create(scene)
    cameraNode_ = scene:CreateChild("FollowCamera")
    camera_ = cameraNode_:CreateComponent("Camera")
    camera_.fov = FOV
    camera_.nearClip = 0.1
    camera_.farClip = 300.0

    FollowCamera.Snap()       -- 首帧直接到位
    return camera_
end

---@return Camera
function FollowCamera.GetCamera()
    return camera_
end

--- 切换镜头档位
---@param mode string explore / combat / boss
function FollowCamera.SetMode(mode)
    if mode == "boss" then
        distTarget_, pitchTarget_ = DIST_BOSS, PITCH_BOSS
    elseif mode == "combat" then
        distTarget_, pitchTarget_ = DIST_COMBAT, PITCH_EXPLORE
    else
        distTarget_, pitchTarget_ = DIST_EXPLORE, PITCH_EXPLORE
    end
end

local function ApplyPosition(lerpFactor)
    if not cameraNode_ or not target_ then return end

    local target = target_.position + Vector3(0, 1.2, 0)
    lookAt_ = lookAt_ + (target - lookAt_) * lerpFactor

    distCur_ = distCur_ + (distTarget_ - distCur_) * lerpFactor
    pitchCur_ = pitchCur_ + (pitchTarget_ - pitchCur_) * lerpFactor

    local pr = math.rad(pitchCur_)
    local offset = Vector3(0, math.sin(pr) * distCur_, math.cos(pr) * distCur_)
    cameraNode_.position = lookAt_ + offset
    cameraNode_:LookAt(lookAt_, Vector3.UP)
end

--- 直接到位（关卡装配后立即对准目标，不等阻尼）
function FollowCamera.Snap()
    ApplyPosition(1.0)
end

--- 每帧更新镜头（dt 归一化指数插值，不同帧率下阻尼一致）
---@param dt number
function FollowCamera.Update(dt)
    local k = 1.0 - math.exp(-dt / math.max(FOLLOW_DAMP, 0.0001))
    ApplyPosition(math.min(1.0, k))
end

return FollowCamera
