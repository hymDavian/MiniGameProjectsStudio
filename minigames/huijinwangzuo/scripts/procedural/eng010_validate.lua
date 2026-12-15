-- ENG-010 正式验证探针（不参与游戏启动）。
-- 目标：证明“人挥剑”而不是“剑自转”：
--   ① UpperArm 主轴从蓄力到末段有大跨度，k=0 不再瞬间跳到蓄力顶点；
--   ② 手腕世界坐标本身在移动（不只是剑尖在动）；
--   ③ 双臂同步，采样阶段双手距 <0.22m；
--   ④ attackBladeDir 仅为浅修正：socket 相对 idle 的偏角远小于 ENG-009 的 117°；
--   ⑤ 非攻击与收势后 socket 精确回退 ENG-005 idle 前翘。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local AnimProfiles = require("Game.Battle.AnimProfiles")

V.atFrame(2, function() AppState.EnterBattle("m01") end)

local function Vw() return Player.GetView() end
local function BP(v, a, b)
    local e = (v and v.bones and (v.bones[a] or v.bones[b])) or nil
    return e and e.node and e.node:GetWorldPosition() or nil
end
local function Fmt(p)
    if not p then return "nil" end
    return string.format("(%.3f,%.3f,%.3f)", p.x, p.y, p.z)
end

local S = {}
local function Snap(tag)
    local v = Vw()
    if not v then return end
    local dur = (v.animProfile and v.animProfile.attackTime) or 0.45
    local kNow = v.action and (v.actionTime / dur) or -1
    local rh = BP(v, "Bip001 R Hand", "R_Hand")
    local lh = BP(v, "Bip001 L Hand", "L_Hand")
    local head = BP(v, "Bip001 Head", "Head")
    local socket = v.socket
    local blade = socket and socket:GetChild("Blade", true) or nil
    local sp = socket and socket:GetWorldPosition() or nil
    local bp = blade and blade:GetWorldPosition() or nil
    local dir = (sp and bp) and Vector3(bp.x - sp.x, bp.y - sp.y, bp.z - sp.z) or nil
    if dir and dir:Length() > 0.0001 then dir = dir:Normalized() end
    local tip = (sp and dir) and Vector3(sp.x + dir.x * 0.9, sp.y + dir.y * 0.9, sp.z + dir.z * 0.9) or nil

    local handDist = (rh and lh) and rh:DistanceToPoint(lh) or -1
    local fwd = Player.GetFacing()
    local rhFront = (head and rh) and ((rh.x - head.x) * fwd.x + (rh.z - head.z) * fwd.z) or 0
    local rhUp = (head and rh) and (rh.y - head.y) or 0
    local dirFwd = dir and (dir.x * fwd.x + dir.z * fwd.z) or 0

    local idleDot, socketAngle = 1.0, 0.0
    if v.socket and v.socketIdleRot then
        local r, q = v.socket.rotation, v.socketIdleRot
        local d = math.abs(r.w * q.w + r.x * q.x + r.y * q.y + r.z * q.z)
        if d > 1 then d = 1 end
        idleDot = d
        socketAngle = math.deg(2 * math.acos(d))
    end

    local rec = {
        k = kNow, rHand = rh, lHand = lh, head = head,
        socket = sp, tip = tip, dir = dir,
        handDist = handDist, rhFront = rhFront, rhUp = rhUp,
        tipY = tip and tip.y or 0, dirY = dir and dir.y or 0, dirFwd = dirFwd,
        idleDot = idleDot, socketAngle = socketAngle,
    }
    S[tag] = rec
    print(string.format("[ENG010V] %-8s k=%+.3f rHand=%s lHand=%s handDist=%.3f up=%+.3f front=%+.3f",
        tag, kNow, Fmt(rh), Fmt(lh), handDist, rhUp, rhFront))
    print(string.format("[ENG010V] %-8s tip=%s tipY=%.3f dirY=%+.3f dirFwd=%+.3f socketOffIdle=%.1fdeg",
        tag, Fmt(tip), rec.tipY, rec.dirY, rec.dirFwd, socketAngle))
end

local function Lock(fMin, fMax, k)
    for f = fMin, fMax do
        V.atFrame(f, function()
            local v = Vw()
            if not v then return end
            local dur = (v.animProfile and v.animProfile.attackTime) or 0.45
            v.action = "attack"
            v.actionTime = k * dur
        end)
    end
end

-- 直接驱动 profile.pose，捕获施加到 UpperArm 绕 X 的指令角，避免骨架 gimbal 干扰。
local function CaptureArmDeg(actionK, boneName)
    local sum = 0
    local function add(name, deg, axis)
        if name == boneName and axis and math.abs(axis.x - 1) < 0.001 then sum = sum + deg end
    end
    local function offset() end
    AnimProfiles.Warrior.pose({
        add = add, offset = offset,
        sinp = 0, breathe = 0, loco = 0, phase = 0, clock = 0, dt = 0.016,
        dead = false, dieK = 0, action = "attack", actionK = actionK,
    })
    return sum
end

-- idle 基线
for f = 60, 80 do V.atFrame(f, function() local v = Vw(); if v then v.action = nil end end) end
V.atFrame(81, function() Snap("idle") end)

Lock(100, 140, 0.00); V.atFrame(141, function() Snap("enter0") end)
Lock(160, 200, 0.06); V.atFrame(201, function() Snap("enter06") end)
Lock(220, 260, 0.12); V.atFrame(261, function() Snap("wind") end)
Lock(280, 320, 0.34); V.atFrame(321, function() Snap("hold") end)
Lock(340, 380, 0.60); V.atFrame(381, function() Snap("mid") end)
Lock(400, 440, 0.84); V.atFrame(441, function() Snap("strike") end)
Lock(460, 500, 0.95); V.atFrame(501, function() Snap("recover") end)

for f = 520, 560 do V.atFrame(f, function() local v = Vw(); if v then v.action = nil end end) end
V.atFrame(561, function() Snap("restored") end)

V.atFrame(580, function()
    V.assert(S.wind and S.mid and S.strike and S.enter0 and S.enter06, "all ENG-010 phases sampled")

    local a0 = CaptureArmDeg(0.0, "Bip001 R UpperArm")
    local a06 = CaptureArmDeg(0.06, "Bip001 R UpperArm")
    local aWind = CaptureArmDeg(0.12, "Bip001 R UpperArm")
    local aStrike = CaptureArmDeg(0.84, "Bip001 R UpperArm")
    local bWind = CaptureArmDeg(0.12, "Bip001 L UpperArm")
    local bStrike = CaptureArmDeg(0.84, "Bip001 L UpperArm")
    print(string.format("[ENG010V] CMD rUpper k0=%.1f k06=%.1f wind=%.1f strike=%.1f span=%.1f | lWind=%.1f lStrike=%.1f",
        a0, a06, aWind, aStrike, math.abs(aStrike - aWind), bWind, bStrike))

    -- ① 主运动是手臂：蓄力→末段主轴跨度 >60°，且 k=0 无瞬间跳变
    V.assert(math.abs(aStrike - aWind) > 60, "upper arm swing span > 60deg (arms actually chop)")
    V.assert(math.abs(a0) < 0.001, "k=0 command starts at idle (no instant windup)")
    V.assert(a06 > 0 and a06 < aWind * 0.8, "idle-to-windup ramp is gradual at k=0.06")
    V.assert(math.abs(aWind - bWind) < 0.001 and math.abs(aStrike - bStrike) < 0.001,
        "left/right upper arms use the same swing curve")

    -- ② 手腕本身移动，不只是剑尖
    local rw, rs = S.wind.rHand, S.strike.rHand
    V.assert(rw and rs, "windup/strike wrist positions exist")
    local wristShift = rw and rs and rw:DistanceToPoint(rs) or 0
    local wristDrop = rw and rs and (rw.y - rs.y) or 0
    print(string.format("[ENG010V] WRIST shift=%.3f drop=%.3f windFront=%+.3f strikeFront=%+.3f",
        wristShift, wristDrop, S.wind.rhFront, S.strike.rhFront))
    V.assert(wristShift > 0.20, "wrist itself moves >0.20m during chop")
    V.assert(wristDrop > 0.05, "wrist itself drops >0.05m during chop")
    -- 本 rig 的腰马前压会让头部也前移；用“相对头仍在身前”判定，不要求 head-relative front 单调增大。
    V.assert(S.wind.rhFront > 0.10 and S.strike.rhFront > 0.10,
        "wrist stays in front of head through chop (no sweep behind body)")

    -- ③ 双手全程贴柄
    V.assert(S.wind.handDist < 0.22 and S.hold.handDist < 0.22 and S.mid.handDist < 0.22
        and S.strike.handDist < 0.22 and S.recover.handDist < 0.22,
        "both hands stay within 0.22m through sampled attack phases")

    -- ④ socket 只做浅修正：偏角显著小于 ENG-009 的 117°
    V.assert(S.wind.socketAngle < 45 and S.mid.socketAngle < 45 and S.strike.socketAngle < 45,
        "socket correction stays shallow (<45deg from idle)")
    V.assert(S.enter0.idleDot > 0.999, "k=0 socket is exactly ENG-005 idle")
    V.assert(S.restored.idleDot > 0.999, "non-attack socket restores ENG-005 idle")

    -- ⑤ 剑尖仍随手臂从上往下走，但落差目标低于 ENG-009 的 socket 主驱动版本
    V.assert(S.wind.tipY > S.mid.tipY and S.mid.tipY > S.strike.tipY,
        "tip Y decreases through windup/mid/strike")
    V.assert((S.wind.tipY - S.strike.tipY) > 0.15, "chop has visible vertical travel >0.15m")
end)
