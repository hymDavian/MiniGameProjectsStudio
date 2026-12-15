-- ============================================================================
-- 四足野兽表现：静态模型 + 节点级程序化动作
--
-- 灰兽用 Tripo 生成的静态四足模型（无骨骼），动作在子节点上做：
-- 移动起伏、攻击前扑、死亡侧倒。命中/碰撞逻辑仍走原有球体口径。
-- ============================================================================

local UnitViewCommon = require("Game.Battle.UnitViewCommon")

local BeastView = {}

--- 设置移动强度（实现见 UnitViewCommon）
---@param loco number
function BeastView:SetLocomotion(loco) return UnitViewCommon.SetLocomotion(self, loco) end

--- 触发一次性动作（实现见 UnitViewCommon）
---@param kind string attack / cast
function BeastView:PlayAction(kind) return UnitViewCommon.PlayAction(self, kind) end

--- 设置死亡（实现见 UnitViewCommon）
---@param dead boolean
function BeastView:SetDead(dead) return UnitViewCommon.SetDead(self, dead) end

BeastView.MODEL = "model/378827c472a04274b0d47048c993f6f4/Meshes/378827c472a04274b0d47048c993f6f4.mdl"

local SCALE = 1.35           -- 模型原始 1.0m 长，放大到约 1.35m
local HALF_HEIGHT = 0.281    -- Z-up 模型立起后，中心到脚底 = 原 Z 向尺寸的一半
local YAW = 90               -- 模型长轴沿 X，转到节点 +Z 朝向
local UPRIGHT = Quaternion(-90, Vector3(1, 0, 0))   -- Tripo 模型为 Z-up，转成引擎 Y-up

local ACTION_ATTACK_TIME = 0.40
local DIE_TIME = 0.55

---@class BeastView
---@field node Node
---@field child Node
---@field dead boolean
---@field loco number
---@field clock number
---@field phase number
---@field action string|nil
---@field actionTime number
---@field dieTime number

--- 创建四足表现（挂在敌人节点下）
---@param parent Node
---@return BeastView
function BeastView.Create(parent)
    local self = setmetatable({}, { __index = BeastView })

    local child = parent:CreateChild("BeastMesh")
    child.scale = Vector3(SCALE, SCALE, SCALE)
    child.position = Vector3(0, HALF_HEIGHT * SCALE, 0)
    child.rotation = Quaternion(YAW, Vector3(0, 1, 0)) * UPRIGHT

    local sm = child:CreateComponent("StaticModel")
    local mdl = cache:GetResource("Model", BeastView.MODEL)
    if mdl then sm:SetModel(mdl) end
    sm.castShadows = true

    self.node = child
    self.child = child
    self.dead = false
    self.loco = 0.0
    self.clock = 0.0
    self.phase = 0.0
    self.action = nil
    self.actionTime = 0.0
    self.dieTime = 0.0
    return self
end

--- 每帧动作
---@param dt number
function BeastView:Update(dt)
    self.clock = self.clock + dt
    self.phase = self.phase + dt * (7.0 + self.loco * 7.0)

    if self.action then
        self.actionTime = self.actionTime + dt
        if self.actionTime >= ACTION_ATTACK_TIME then
            self.action = nil
            self.actionTime = 0.0
        end
    end

    local baseY = HALF_HEIGHT * SCALE
    if self.dead then
        self.dieTime = math.min(DIE_TIME, self.dieTime + dt)
        local k = self.dieTime / DIE_TIME
        self.child.position = Vector3(0, baseY - 0.10 * k * SCALE, 0)
        self.child.rotation = Quaternion(YAW, Vector3(0, 1, 0)) * UPRIGHT *
            Quaternion(82 * k, Vector3(1, 0, 0))
        return
    end

    local sinp = math.sin(self.phase)
    local bob = math.sin(self.phase * 2) * 0.025 * self.loco * SCALE
    local pitch = sinp * 2.5 * self.loco

    local y = baseY + bob
    local z = 0.0
    local extraPitch = 0.0

    if self.action == "attack" then
        local k = self.actionTime / ACTION_ATTACK_TIME
        local env = math.sin(k * math.pi)
        extraPitch = -16 * env
        z = 0.12 * env * SCALE
        y = y + 0.03 * env * SCALE
    end

    self.child.position = Vector3(0, y, z)
    self.child.rotation = Quaternion(YAW, Vector3(0, 1, 0)) * UPRIGHT *
        Quaternion(pitch + extraPitch, Vector3(1, 0, 0))
end

-- SetLocomotion / PlayAction / SetDead 继承自 UnitViewCommon

return BeastView
