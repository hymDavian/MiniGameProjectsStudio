-- ============================================================================
-- 玩家角色：KCC 四件套（GDD 3.2/3.5）
--
-- M2：接入真实地形碰撞（Terrain.BuildCollision 的三角网格），
--     角色由 CharacterComponent 每个物理步读 controls、驱动 KCC 并写回 node。
--     摇杆向量映射为 controls.yaw + CTRL_FORWARD，保留任意方向移动。
--     跟随镜头独立在 Game/Battle/FollowCamera。
-- ============================================================================

local CharacterViewLib = require("Game.Battle.CharacterView")
local SaveManager = require("Game.App.SaveManager")
local WeaponLoadout = require("Game.App.WeaponLoadout")
local HeroesData = require("Game.Data.Heroes")
local LegacyModels = require("Game.Data.LegacyModels")

local Player = {}

---@type Node
local node_
---@type CharacterView|nil
local view_
---@type CharacterComponent|nil
local character_
---@type string|nil
local heroId_

---@type fun(x: number, z: number): number, number
local clampFunc_ = nil

-- 移动输入（-1..1），由摇杆/键盘写入
---@type number
local moveX_ = 0.0
---@type number
local moveY_ = 0.0

-- ENG-005：原地转向/低速移动的步态强度状态。
local lastControlYaw_ = nil
local lastNodeYaw_ = nil
local turnLoco_ = 0.0

-- X 轴方向符号：+1 或 -1，可在游戏内切换
-- 引擎的屏幕右方与世界 X 轴的对应关系靠实测确定，不靠推导
---@type number
local X_SIGN = -1.0

---@return number
function Player.GetXSign()
    return X_SIGN
end

-- 输入超时保护：on_move 每帧刷新，超过该时间没有刷新就清零
-- 防止 on_move_end 未触发导致角色一直移动
local INPUT_TIMEOUT = 0.25
local inputAge_ = INPUT_TIMEOUT

--- 设置边界限制函数
---@param fn fun(x: number, z: number): number, number
function Player.SetClampFunc(fn)
    clampFunc_ = fn
end

-- 角色配置
Player.CONFIG = {
    CapsuleRadius = 0.35,
    CapsuleHeight = 1.8,
}

---@param scene Scene
---@param spawnPos Vector3
---@param heroId string|nil 局外所选英雄；LegacyModels 开启时用于换模
---@return Node
function Player.Create(scene, spawnPos, heroId)
    local n = scene:CreateChild("Player")
    n.position = spawnPos

    local hid = heroId or SaveManager.GetCurrentHero() or HeroesData.DEFAULT_HERO
    heroId_ = hid
    view_ = CharacterViewLib.Create(n, {
        heroId = hid,
        weaponId = WeaponLoadout.Get(hid, "mainHand"),
    })
    -- 局外换装预留：WeaponLoadout.Set 后自动刷新当前局内角色表现。
    WeaponLoadout.SetApplyHandler(function(heroId, slot, weaponId)
        if slot == "mainHand" and heroId == heroId_ and view_ then
            view_:EquipWeapon(weaponId)
        end
    end)
    if LegacyModels.enabled and not LegacyModels.ForHero(hid) then
        print("[Player] LegacyModels 已开启但 " .. hid .. " 无可用 mdl，仍用默认外形")
    end

    -- KCC 四件套（顺序不能变：RigidBody → CollisionShape → KCC → CharacterComponent）
    -- 碰撞体只用于 terrain 阻挡，单位之间不互相卡（敌方/随从都是无物理节点）
    local body = n:CreateComponent("RigidBody")
    body:SetCollisionLayerAndMask(CollisionLayerCharacter, CollisionMaskCharacter)
    body:SetMass(1)
    body:SetLinearFactor(Vector3.ZERO)
    body:SetAngularFactor(Vector3.ZERO)
    body:SetCollisionEventMode(COLLISION_ALWAYS)

    local shape = n:CreateComponent("CollisionShape")
    shape:SetCapsule(0.7, Player.CONFIG.CapsuleHeight, Vector3(0, 0.86, 0))

    local kcc = n:CreateComponent("KinematicCharacterController")
    kcc:SetCollisionLayerAndMask(CollisionLayerKinematic, CollisionMaskKinematic)
    kcc:SetStepHeight(0.45)
    kcc:SetMaxSlope(40.0)
    kcc:SetGravity(Vector3(0, -9.81, 0))

    character_ = n:CreateComponent("CharacterComponent")
    character_:SetEnableWalkMode(false)
    character_:SetRunSpeed(5.5)
    character_:SetAutoRotateToMoveDir(true)
    character_:SetRotationSpeed(720.0)
    character_:SetAirControlFactor(0.25)

    node_ = n
    return n
end

---@return Node
function Player.GetNode()
    return node_
end

---@return CharacterView|nil
function Player.GetView()
    return view_
end

--- 换主手武器（局外 UI / 调试接口共用入口；nil 卸下）。
---@param weaponId string|nil
---@return boolean ok, string|nil reason
function Player.SetWeapon(weaponId)
    if not heroId_ then return false, "no_player" end
    return WeaponLoadout.Set(heroId_, "mainHand", weaponId)
end

---@return Vector3
function Player.GetPosition()
    return node_ and node_.position or Vector3.ZERO
end

--- 当前朝向（水平单位向量，随从编队用）
---@return Vector3
function Player.GetFacing()
    if not node_ then return Vector3(0, 0, 1) end
    local d = node_.worldDirection
    local flat = Vector3(d.x, 0, d.z)
    if flat:Length() < 0.001 then return Vector3(0, 0, 1) end
    return flat:Normalized()
end

--- 贴地：KCC 已接管垂直移动，本函数仅在未接入物理的旧关卡做兜底
---@param heightFunc fun(x: number, z: number): number
function Player.SnapToGround(heightFunc)
    if not node_ then return end
    -- 有 CharacterComponent 时由物理引擎写回高度，不再手动贴地
    if character_ then return end
    local p = node_.position
    local x, z = p.x, p.z
    if clampFunc_ then x, z = clampFunc_(x, z) end
    node_.position = Vector3(x, heightFunc(x, z) + 0.02, z)
end

--- 直接设置位置（调试/传送用）
---@param p Vector3
function Player.SetPosition(p)
    if node_ then node_.position = p end
end

--- 把摇杆输入写到角色（x/y 取值 -1..1）
---@param x number
---@param y number
function Player.SetMoveInput(x, y)
    moveX_ = x
    moveY_ = y
    inputAge_ = 0.0
end

--- 当前移动输入（调试显示用）
---@return number, number
function Player.GetMoveInput()
    return moveX_, moveY_
end

--- 每帧按输入驱动 CharacterComponent
---@param dt number
---@param speed number|nil 移动速度（米/秒），由调用方传 playerUnit:GetStat("moveSpeed")，让迟缓等 Buff 生效
---@param unit Unit|nil 玩家逻辑单位；处于眩晕/定身时强制停止移动
function Player.UpdateMove(dt, speed, unit)
    if not node_ or not character_ then return end

    -- 超时保护：长时间没有新的输入事件就视为松手
    inputAge_ = inputAge_ + dt
    if inputAge_ > INPUT_TIMEOUT then
        moveX_ = 0.0
        moveY_ = 0.0
    end

    -- 控制状态：眩晕/定身期间不接受移动输入
    if unit and (unit:HasState("STUNNED") or unit:HasState("ROOTED")) then
        moveX_, moveY_ = 0.0, 0.0
    end

    local len = math.sqrt(moveX_ * moveX_ + moveY_ * moveY_)
    local moving = len >= 0.05

    -- ENG-005：极小输入也更新朝向意图，但不推进（避免原地转向完全无动画信号）。
    if len > 0.001 then
        local nx, ny = moveX_ / len, moveY_ / len
        -- 摇杆约定：x<0 左, x>0 右, y<0 上, y>0 下
        -- 屏幕右 = 世界 -X（X_SIGN=-1），屏幕上 = 世界 -Z
        local wx = nx * X_SIGN
        local wz = ny
        -- CharacterComponent 前进方向 = yaw 旋转后的 +Z；yaw 单位为度
        character_.controls.yaw = math.deg(math.atan(wx, wz))
    end
    if moving then
        character_.controls:Set(CTRL_FORWARD, true)
        character_:SetRunSpeed(speed or 5.5)
    else
        character_.controls:Set(CTRL_FORWARD, false)
    end

    -- 原地转向检测：控制 yaw 或节点实际 yaw 任一发生快速变化，都算“转向中”。
    local function AngleDiff(a, b)
        return math.abs(((a - b + 180.0) % 360.0) - 180.0)
    end
    local controlYaw = character_.controls.yaw or 0.0
    local nodeYaw = node_.rotation and node_.rotation:YawAngle() or controlYaw
    local dControl = lastControlYaw_ and AngleDiff(controlYaw, lastControlYaw_) or 0.0
    local dNode = lastNodeYaw_ and AngleDiff(nodeYaw, lastNodeYaw_) or 0.0
    lastControlYaw_, lastNodeYaw_ = controlYaw, nodeYaw
    local turnRate = math.max(dControl, dNode) / math.max(dt, 0.001)
    local turnTarget = (turnRate > 12.0) and 1.0 or 0.0
    turnLoco_ = turnLoco_ + (turnTarget - turnLoco_) * math.min(1.0, dt * 10.0)

    -- 动画驱动：低速移动与转向给非零步态下限；静止且无转向时才回落到 0。
    if view_ then
        local spd = character_ and character_:GetSmoothMoveSpeed() or 0.0
        local speedRatio = math.min(1.0, spd / math.max(0.01, speed or 5.5))
        local loco = speedRatio
        if len > 0.01 then loco = math.max(loco, 0.34) end
        loco = math.max(loco, turnLoco_ * 0.30)
        if loco < 0.02 then loco = 0.0 end
        view_:SetLocomotion(loco)
        view_:Update(dt)
    end
end

--- 调试用：导出当前输入/速度/转向/步态强度（ENG-005 量化取证）。
---@return table
function Player.GetLocomotionDebug()
    return {
        input = math.sqrt(moveX_ * moveX_ + moveY_ * moveY_),
        speed = character_ and character_:GetSmoothMoveSpeed() or 0.0,
        turn = turnLoco_,
        loco = view_ and view_.loco or 0.0,
    }
end

return Player
