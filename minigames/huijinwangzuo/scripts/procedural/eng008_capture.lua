-- ENG-008 近景截图取证（不参与游戏启动，仅验证脚本内临时拉近相机，不改游戏逻辑）。
-- 临时调试状态：攻击动画放慢到 1.5s，锁定蓄力顶点(k=0.20)/下劈中段(k=0.59)/下劈末段(k=0.82)
-- 三帧近景，供用户实机看清动画错误点与修改方向。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local FollowCamera = require("Game.Battle.FollowCamera")

V.atFrame(2, function() AppState.EnterBattle("m01") end)

local function PushIn()
    local cam = FollowCamera.GetCamera()
    local node = cam and cam.node or nil
    local player = Player.GetNode()
    if not node or not player then return end
    local pp = player.worldPosition
    local look = pp + Vector3(0, 1.1, 0)
    node.position = look + Vector3(-3.8, 1.7, 3.8)
    node:LookAt(look, Vector3.UP)
end
FollowCamera.Update = function(dt) PushIn() end

local function LockAttack(fMin, fMax, k)
    for f = fMin, fMax do
        V.atFrame(f, function()
            local v = Player.GetView()
            if v then
                local dur = (v.animProfile and v.animProfile.attackTime) or 0.45
                v.action = "attack"
                v.actionTime = k * dur
            end
            PushIn()
        end)
    end
end

-- 蓄力顶点 k=0.20（frame 280~320，截图 300）
LockAttack(280, 320, 0.20)
-- 下劈中段 k=0.59（frame 340~390，截图 360）
LockAttack(340, 390, 0.59)
-- 下劈末段 k=0.82（frame 410~460，截图 430）
LockAttack(410, 460, 0.82)

V.atFrame(470, function()
    V.assert(Player.GetView() ~= nil, "view exists")
    print("[ENGCAP008] windup@300 strike@360 followthrough@430 atkTime=1.5")
end)
