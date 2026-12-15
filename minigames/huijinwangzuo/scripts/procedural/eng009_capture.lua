-- ENG-009 近景截图取证（不参与游戏启动；验证脚本内临时锁 k + 拉近相机，不改游戏逻辑）。
-- 段1：蓄力顶点 k=0.20（剑尖头顶上方偏前）；
-- 段2：下劈中段 k=0.60（剑横在身体正前方）；
-- 段3：下劈末段 k=0.85（剑前下方）。慢放 1.5s 下逐帧锁定便于看清。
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
    node.position = look + Vector3(-4.2, 1.6, 3.2)
    node:LookAt(look, Vector3.UP)
end
FollowCamera.Update = function(dt) PushIn() end

local function LockK(fMin, fMax, k)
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

LockK(280, 320, 0.20)   -- windup
LockK(340, 380, 0.60)   -- strike mid
LockK(400, 440, 0.85)   -- strike end

V.atFrame(450, function()
    V.assert(Player.GetView() ~= nil, "view exists")
    print("[ENGCAP009] windup@300 mid@360 end@420")
end)
