-- 本地 preview validate 专用：ENG-005 侧视踏步取证（不参与游戏启动）。
-- 只在验证脚本里把 Player 转到侧面，便于看清腿部；不改游戏逻辑。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")

local STAT = { minLoco = 999, maxLoco = -999, minThigh = 999, maxThigh = -999, n = 0 }

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

V.atFrame(300, function()
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    local modelNode = player and player:GetChild("ModelRoot", false) or nil
    -- 只转视觉子节点；Player 根节点由 CharacterComponent 接管，转了也会被覆盖。
    if modelNode then
        modelNode.rotation = Quaternion(90.0, Vector3(0, 1, 0))
        local e = modelNode.rotation:EulerAngles()
        print(string.format("[ENG005-SIDE] modelRoot yaw set=%.1f", e.y))
    else
        print("[ENG005-SIDE] ModelRoot missing")
    end
end)

local function Sample()
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    if not player then return end
    local d = Player.GetLocomotionDebug()
    STAT.minLoco = math.min(STAT.minLoco, d.loco)
    STAT.maxLoco = math.max(STAT.maxLoco, d.loco)
    STAT.n = STAT.n + 1
    local modelNode = player:GetChild("ModelRoot", false) or player
    local am = modelNode:GetComponent("AnimatedModel")
    local sk = am and am:GetSkeleton() or nil
    local bone = sk and sk:GetBone("L_Thigh") or nil
    local node = bone and bone.node or nil
    if node then
        local a = node.rotation:EulerAngles().x
        STAT.minThigh = math.min(STAT.minThigh, a)
        STAT.maxThigh = math.max(STAT.maxThigh, a)
    end
end

for f = 320, 359 do
    V.atFrame(f, function()
        Player.SetMoveInput(0.03, 0.0)
        Sample()
    end)
end
for f = 360, 399 do
    V.atFrame(f, function()
        Player.SetMoveInput(-0.03, 0.0)
        Sample()
    end)
end

V.atFrame(420, function()
    Player.SetMoveInput(0.0, 0.0)
    local pNode = V.scene() and V.scene():GetChild("Player", true) or nil
    local mn = pNode and pNode:GetChild("ModelRoot", false) or nil
    if mn then
        local e = mn.rotation:EulerAngles()
        print(string.format("[ENG005-SIDE] modelRoot yaw at report=%.1f", e.y))
    end
    print(string.format("[ENG005-SIDE] samples=%d loco=[%.3f,%.3f] thighX=[%.2f,%.2f] pp=%.2f",
        STAT.n, STAT.minLoco, STAT.maxLoco, STAT.minThigh, STAT.maxThigh,
        STAT.maxThigh - STAT.minThigh))
    V.assert(STAT.maxLoco >= 0.30, "side-view stepping keeps gait floor")
    V.assert(STAT.maxThigh - STAT.minThigh > 5.0, "side-view thigh oscillates")
end)
