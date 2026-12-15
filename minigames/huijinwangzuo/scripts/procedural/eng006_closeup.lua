-- ENG-006 近景截图取证（不参与游戏启动，仅验证脚本内临时拉近相机，不改游戏逻辑）。
-- 分三段锁定：蓄力顶点 k=0.30、下劈末段 k=0.72、全速跑姿；
-- 用 --screenshot-frame 指定不同帧取三段近景。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local FollowCamera = require("Game.Battle.FollowCamera")

V.atFrame(2, function() AppState.EnterBattle("m01") end)

local function PushIn()
    -- 每帧把跟随相机拉近到角色斜前上方，抵消 FollowCamera 的 22m 默认距离。
    local cam = FollowCamera.GetCamera()
    local node = cam and cam.node or nil
    local player = Player.GetNode()
    if not node or not player then return end
    local pp = player.worldPosition
    local look = pp + Vector3(0, 1.1, 0)
    node.position = look + Vector3(0.4, 1.3, 5.5)
    node:LookAt(look, Vector3.UP)
end

-- 游戏主循环每帧调 FollowCamera.Update，会把相机拉回 22m。
-- 仅在验证脚本里临时覆盖它，使近景持续生效；不修改游戏源码文件。
FollowCamera.Update = function(dt) PushIn() end

-- 段 1：蓄力顶点 k=0.30（截图取 frame 330）
for f = 300, 345 do
    V.atFrame(f, function()
        local v = Player.GetView()
        if v then v.action = "attack"; v.actionTime = 0.30 * 0.45 end
        PushIn()
    end)
end
-- 段 2：下劈末段 k=0.72（截图取 frame 400）
for f = 350, 410 do
    V.atFrame(f, function()
        local v = Player.GetView()
        if v then v.action = "attack"; v.actionTime = 0.72 * 0.45 end
        PushIn()
    end)
end
-- 段 3：全速跑姿（截图取 frame 470）
for f = 430, 480 do
    V.atFrame(f, function()
        Player.SetMoveInput(0, -1)
        PushIn()
    end)
end

V.atFrame(485, function()
    V.assert(Player.GetView() ~= nil, "view exists")
    print("[ENGCLOSE] windup@330 strike@400 run@470")
end)
