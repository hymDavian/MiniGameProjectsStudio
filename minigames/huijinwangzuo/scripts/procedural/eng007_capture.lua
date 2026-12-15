-- ENG-007 近景截图取证（不参与游戏启动，仅验证脚本内临时拉近相机，不改游戏逻辑）。
-- 段1：下劈中段 k=0.59（剑尖经过中间位置，截图 frame 360）；
-- 段2：蓄力顶点 k=0.20（截图 frame 300）；
-- 段3：全速跑姿（验证头部不再仰，截图 frame 470）。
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
    -- 侧后方近景，尽量避开出生点随从（随从在出生点另一侧）。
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
-- 全速跑姿（frame 430~480，截图 470）
for f = 430, 480 do
    V.atFrame(f, function() Player.SetMoveInput(0, -1); PushIn() end)
end

V.atFrame(485, function()
    V.assert(Player.GetView() ~= nil, "view exists")
    print("[ENGCAP007] windup@300 strike@360 run@470")
end)
