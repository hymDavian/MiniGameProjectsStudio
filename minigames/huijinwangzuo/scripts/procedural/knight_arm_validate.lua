-- 本地 preview validate 专用：ENG-003 手臂骨骼动画证据（不参与游戏启动）。
local AppState = require("Game.App.AppState")

local IDLE = nil

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

local function ArmPositions()
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    local modelNode = player and player:GetChild("ModelRoot", false) or player
    local am = modelNode and modelNode:GetComponent("AnimatedModel") or nil
    local sk = am and am:GetSkeleton() or nil
    if not sk then return nil end
    local out = {}
    for _, name in ipairs({ "R_Upperarm", "R_Forearm", "R_Hand" }) do
        local bone = sk:GetBone(name)
        local node = bone and bone.node or nil
        local p = node and node.worldPosition or nil
        out[name] = p and { p.x, p.y, p.z } or nil
    end
    return out
end

local function Dist(a, b)
    if not a or not b then return -1 end
    local dx, dy, dz = a[1] - b[1], a[2] - b[2], a[3] - b[3]
    return math.sqrt(dx * dx + dy * dy + dz * dz)
end

V.atFrame(300, function()
    IDLE = ArmPositions()
    V.assert(IDLE ~= nil and IDLE.R_Hand ~= nil, "idle right arm bones resolvable")
    if IDLE then
        print(string.format("[KnightArm] idle upper=(%.3f,%.3f,%.3f) fore=(%.3f,%.3f,%.3f) hand=(%.3f,%.3f,%.3f)",
            IDLE.R_Upperarm[1], IDLE.R_Upperarm[2], IDLE.R_Upperarm[3],
            IDLE.R_Forearm[1], IDLE.R_Forearm[2], IDLE.R_Forearm[3],
            IDLE.R_Hand[1], IDLE.R_Hand[2], IDLE.R_Hand[3]))
    end
end)

V.atFrame(340, function()
    if _G.DebugPlayAction then _G.DebugPlayAction("attack") end
end)

V.atFrame(355, function()
    local attack = ArmPositions()
    V.assert(attack ~= nil and attack.R_Hand ~= nil, "attack right arm bones resolvable")
    if not attack or not IDLE then return end
    local handMove = Dist(IDLE.R_Hand, attack.R_Hand)
    local foreMove = Dist(IDLE.R_Forearm, attack.R_Forearm)
    print(string.format("[KnightArm] attack upper=(%.3f,%.3f,%.3f) fore=(%.3f,%.3f,%.3f) hand=(%.3f,%.3f,%.3f)",
        attack.R_Upperarm[1], attack.R_Upperarm[2], attack.R_Upperarm[3],
        attack.R_Forearm[1], attack.R_Forearm[2], attack.R_Forearm[3],
        attack.R_Hand[1], attack.R_Hand[2], attack.R_Hand[3]))
    print(string.format("[KnightArm] movement fore=%.3f hand=%.3f", foreMove, handMove))
    V.assert(handMove > 0.05, "right hand moves during attack animation")
    V.assert(foreMove > 0.01, "right forearm moves during attack animation")
end)
