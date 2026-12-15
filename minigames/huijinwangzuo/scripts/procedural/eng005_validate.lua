-- 本地 preview validate 专用：ENG-005 步态/转向量化取证（不参与游戏启动）。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")

local IDLE, LOW, TURN = {}, {}, {}

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

local function NewStat()
    return { minLoco = 999, maxLoco = -999, minThigh = 999, maxThigh = -999, n = 0 }
end
IDLE, LOW, TURN = NewStat(), NewStat(), NewStat()

local function Sample(store)
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    if not player then return end
    local d = Player.GetLocomotionDebug()
    store.minLoco = math.min(store.minLoco, d.loco)
    store.maxLoco = math.max(store.maxLoco, d.loco)
    store.n = store.n + 1

    local modelNode = player:GetChild("ModelRoot", false) or player
    local am = modelNode:GetComponent("AnimatedModel")
    local sk = am and am:GetSkeleton() or nil
    local bone = sk and sk:GetBone("L_Thigh") or nil
    local node = bone and bone.node or nil
    if node then
        local a = node.rotation:EulerAngles().x
        store.minThigh = math.min(store.minThigh, a)
        store.maxThigh = math.max(store.maxThigh, a)
    end
end

local function Report(label, s)
    local locoPp = s.maxLoco - s.minLoco
    local thighPp = s.maxThigh - s.minThigh
    print(string.format("[ENG005] %s samples=%d loco=[%.3f,%.3f] thighX=[%.2f,%.2f] pp=%.2f",
        label, s.n, s.minLoco, s.maxLoco, s.minThigh, s.maxThigh, thighPp))
    return locoPp, thighPp
end

-- 静止站立：无输入、无转向。
for f = 240, 279 do
    V.atFrame(f, function() Sample(IDLE) end)
end
V.atFrame(280, function() Report("idle", IDLE) end)

-- 小距离移动：持续极小输入（len=0.03，低于旧 moving 阈值 0.05）。
for f = 300, 339 do
    V.atFrame(f, function()
        Player.SetMoveInput(0.03, 0.0)
        Sample(LOW)
    end)
end
V.atFrame(340, function()
    Player.SetMoveInput(0.0, 0.0)
    Report("low_move", LOW)
end)

-- 原地转向：极小输入左右反向，方向意图改变但不推进。
for f = 360, 379 do
    V.atFrame(f, function()
        Player.SetMoveInput(0.03, 0.0)
        Sample(TURN)
    end)
end
for f = 380, 399 do
    V.atFrame(f, function()
        Player.SetMoveInput(-0.03, 0.0)
        Sample(TURN)
    end)
end
V.atFrame(400, function()
    Player.SetMoveInput(0.0, 0.0)
    local _, pp = Report("turn_in_place", TURN)
    local _, idlePp = Report("idle_final", IDLE)
    V.assert(pp > 3.0, "turn-in-place produces visible thigh motion")
    V.assert(idlePp < 3.0, "idle does not produce visible thigh motion")
end)
