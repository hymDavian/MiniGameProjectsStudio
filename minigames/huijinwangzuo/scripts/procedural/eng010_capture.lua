-- ENG-010 近景截图取证（不参与游戏启动；验证脚本内临时锁 k + 拉近相机，不改游戏逻辑）。
-- 帧 720=idle→蓄力完成(k=0.12)，780=下劈中段(k=0.60)，840=下劈末段(k=0.85)。
-- 帧号放在 650 bootstrap 完成之后；用 preview validate --mode both 分三次截图。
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
    local look = pp + Vector3(0, 1.15, 0)
    -- 沿用 ENG-009 可用的近景机位；纯侧视机位实测会落入黑屏，不作证据。
    node.position = look + Vector3(-4.0, 1.5, 3.6)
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

LockK(700, 740, 0.12)   -- windup / ramp finished
LockK(760, 800, 0.60)   -- strike mid
LockK(820, 860, 0.85)   -- strike end

V.atFrame(880, function()
    V.assert(Player.GetView() ~= nil, "view exists")
    print("[ENGCAP010] windup@720 mid@780 end@840 atkTime=1.5")
end)
