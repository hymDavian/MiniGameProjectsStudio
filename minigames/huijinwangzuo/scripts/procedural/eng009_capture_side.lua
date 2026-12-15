-- ENG-009 侧视近景：相机沿 +Z 看，正对挥砍的 X-Y 竖直平面，清楚呈现上→前→下弧线。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local FollowCamera = require("Game.Battle.FollowCamera")
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Side()
    local cam = FollowCamera.GetCamera(); local node = cam and cam.node or nil
    local player = Player.GetNode(); if not node or not player then return end
    local look = player.worldPosition + Vector3(0, 1.0, 0)
    node.position = look + Vector3(0, 0.3, -4.0)  -- 正 +Z 侧视
    node:LookAt(look, Vector3.UP)
end
FollowCamera.Update = function(dt) Side() end
local function Lock(fMin,fMax,k)
    for f=fMin,fMax do V.atFrame(f, function()
        local v=Player.GetView(); if v then
            local dur=(v.animProfile and v.animProfile.attackTime) or 0.45
            v.action="attack"; v.actionTime=k*dur
        end
        Side()
    end) end
end
Lock(400,450,0.85)  -- windup (截图 430)
V.atFrame(460, function() V.assert(Player.GetView()~=nil,"view exists") end)
