-- ENG-006 截图取证脚本（不参与游戏启动）。
-- 两段：frame 220~350 全速跑（跑姿截图取 frame ~320）；
--       frame 360 起每帧锁定攻击下劈姿态（劈砍截图取 frame ~410）。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

-- ---------- 段 1：全速跑姿 ----------
-- 不手动 SetPosition：让角色从出生点自然站立起跑，避免人为传送造成悬空假象。
for f = 222, 350 do
    V.atFrame(f, function() Player.SetMoveInput(0, -1) end)
end

-- ---------- 段 2：锁定攻击姿态 ----------
-- 每帧把 view 的攻击进度钉到指定 k，保证截图帧稳定命中目标阶段。
-- 360~395 蓄力顶点（k=0.30，剑高举过头）；396~440 下劈末段（k=0.72）。
local ATTACK_DUR = 0.45
V.atFrame(356, function()
    Player.SetMoveInput(0, 0)
end)
for f = 360, 395 do
    V.atFrame(f, function()
        local v = Player.GetView()
        if v then v.action = "attack"; v.actionTime = 0.30 * ATTACK_DUR end
    end)
end
for f = 396, 440 do
    V.atFrame(f, function()
        local v = Player.GetView()
        if v then v.action = "attack"; v.actionTime = 0.72 * ATTACK_DUR end
    end)
end

V.atFrame(445, function()
    local v = Player.GetView()
    V.assert(v ~= nil, "player view exists")
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    V.assert(player ~= nil, "Player node exists")
    print("[ENGCAP] attack windup k=0.30 / strike k=0.72, action=" .. tostring(v and v.action))
end)
