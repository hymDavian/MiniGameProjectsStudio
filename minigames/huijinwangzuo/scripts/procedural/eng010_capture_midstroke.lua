-- ENG-010 真实攻击帧截图：下劈进行中 k≈0.47（UpperArm 处于 160→90 中段）。
-- 只做取证，不改姿态参数。驱动方式与 eng010_validate.lua 相同：每帧写 action/actionTime。
-- 目的：mid(k=0.60)/strike(k=0.85) 都落在下劈完成后的保持段，手臂姿态相同；
--       本帧锁定 strikeT≈0.5，用于证明手臂确实在两段之间连续挥下。
-- 截图由 CLI --screenshot-frame 1200 触发；脚本在 1200/1201 打印截图前后状态。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local AnimProfiles = require("Game.Battle.AnimProfiles")
local FollowCamera = require("Game.Battle.FollowCamera")

local TAG = "MIDSTROKE"
local TARGET_K = 0.47
local SHOT_FRAME = 1200
local END_FRAME = 1300

V.atFrame(2, function() AppState.EnterBattle("m01") end)

local function PushIn()
    local cam = FollowCamera.GetCamera()
    local node = cam and cam.node or nil
    local player = Player.GetNode()
    if not node or not player then return end
    local pp = player.worldPosition
    local look = pp + Vector3(0, 1.15, 0)
    node.position = look + Vector3(-4.0, 1.5, 3.6)
    node:LookAt(look, Vector3.UP)
end
FollowCamera.Update = function(dt) PushIn() end

local function EulerX(v, name)
    local b = v and v.bones and v.bones[name]
    if not b or not b.node then return nil end
    local e = b.node.rotation:EulerAngles()
    return e.x
end

local function CommandUpperX(k)
    local sum = 0
    local function add(name, deg, axis)
        if name == "Bip001 R UpperArm" and axis and math.abs(axis.x - 1) < 0.001 then
            sum = sum + deg
        end
    end
    local function offset() end
    AnimProfiles.Warrior.pose({
        add = add, offset = offset,
        sinp = 0, breathe = 0, loco = 0, phase = 0, clock = 0, dt = 0.016,
        dead = false, dieK = 0, action = "attack", actionK = k,
    })
    return sum
end

local function Report(f, phase, v, kForLog, actionTime)
    local dur = (v.animProfile and v.animProfile.attackTime) or 1.5
    local rUA, lUA = EulerX(v, "Bip001 R UpperArm"), EulerX(v, "Bip001 L UpperArm")
    print(string.format(
        "[ENGCAP010_STATE] tag=%s shotFrame=%d logFrame=%d phase=%s action=%s actionTime=%.4f actionK=%.4f loco=%.3f rUAx=%s lUAx=%s cmdRUAx=%.1f",
        TAG, SHOT_FRAME, f, phase, tostring(v.action), actionTime or -1, kForLog,
        v.loco or 0, tostring(rUA), tostring(lUA), CommandUpperX(kForLog >= 0 and kForLog or TARGET_K)))
end

for f = 40, END_FRAME do
    V.atFrame(f, function()
        local v = Player.GetView()
        if v then
            local dur = (v.animProfile and v.animProfile.attackTime) or 1.5
            if f == SHOT_FRAME or f == SHOT_FRAME + 1 then
                local beforeK = v.action and (v.actionTime / dur) or -1
                Report(f, f == SHOT_FRAME and "PRE_SET" or "POST_UPDATE", v, beforeK, v.actionTime)
            end
            v.action = "attack"
            v.actionTime = TARGET_K * dur
            if f == SHOT_FRAME then
                Report(f, "SET", v, TARGET_K, v.actionTime)
            end
        end
        PushIn()
    end)
end

V.atFrame(END_FRAME, function()
    V.assert(Player.GetView() ~= nil, "view exists at capture end")
    print("[ENGCAP010] " .. TAG .. " shotFrame=" .. SHOT_FRAME .. " targetK=" .. TARGET_K)
end)
