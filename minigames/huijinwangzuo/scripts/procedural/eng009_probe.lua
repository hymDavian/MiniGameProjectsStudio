-- ENG-009 攻击轨迹诊断探针（不参与游戏启动）：逐点锁 k 采样剑尖/双手/头部世界坐标。
-- 用于确认根因（举过脑后、绕后上捅、双手散开）并在修复后复测同一组点。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")

V.atFrame(2, function() AppState.EnterBattle("m01") end)

local function View() return Player.GetView() end

local function BonePos(view, a, b)
    local e = (view and view.bones and (view.bones[a] or view.bones[b])) or nil
    local n = e and e.node or nil
    if not n then return nil end
    return n:GetWorldPosition()
end

local function Fmt(p)
    if not p then return "nil" end
    return string.format("(%.2f,%.2f,%.2f)", p.x, p.y, p.z)
end

-- 锁 k：直接写 action/actionTime，配合 profile 的 attackTime 时长。
local function LockAt(fMin, fMax, k)
    for f = fMin, fMax do
        V.atFrame(f, function()
            local v = View()
            if not v then return end
            local dur = (v.animProfile and v.animProfile.attackTime) or 0.45
            v.action = "attack"
            v.actionTime = k * dur
        end)
    end
end

local function Report(tag)
    local v = View()
    if not v then print("[ENG009] " .. tag .. " no view"); return end
    local socket = v.socket
    local blade = socket and socket:GetChild("Blade", true) or nil
    local sp = socket and socket:GetWorldPosition() or nil      -- 剑柄/握把
    local bp = blade and blade:GetWorldPosition() or nil        -- 刀身中心
    local dir = (sp and bp) and Vector3(bp.x - sp.x, bp.y - sp.y, bp.z - sp.z) or nil
    if dir and dir:Length() > 0.0001 then dir = dir:Normalized() end
    -- 刀尖估算：socket 世界位置 + 方向 × 0.9（刀尖局部 y=0.5 × 模型 scale 1.8）
    local tip = (sp and dir) and Vector3(sp.x + dir.x * 0.9, sp.y + dir.y * 0.9, sp.z + dir.z * 0.9) or nil

    local rHand = BonePos(v, "Bip001 R Hand", "R_Hand")
    local lHand = BonePos(v, "Bip001 L Hand", "L_Hand")
    local head  = BonePos(v, "Bip001 Head", "Head")
    local handDist = (rHand and lHand) and rHand:DistanceToPoint(lHand) or -1
    local fwd = Player.GetFacing()
    local headFront = nil
    if head and rHand then
        -- 右手相对头部的前向投影（>0 在头前方，<0 在头后方）
        headFront = (rHand.x - head.x) * fwd.x + (rHand.z - head.z) * fwd.z
    end

    print(string.format("[ENG009] %-9s socket=%s blade=%s tip=%s dir=%s",
        tag, Fmt(sp), Fmt(bp), Fmt(tip), Fmt(dir)))
    print(string.format("[ENG009] %-9s rHand=%s lHand=%s head=%s handDist=%.3f rHandFrontOfHead=%s",
        tag, Fmt(rHand), Fmt(lHand), Fmt(head), handDist,
        headFront and string.format("%+.3f", headFront) or "nil"))
    if tip then
        print(string.format("[ENG009] %-9s tipY=%.3f tipFwd=%.3f", tag, tip.y,
            tip.x * fwd.x + tip.z * fwd.z))
    end
end

LockAt(200, 240, 0.20); V.atFrame(241, function() Report("WINDUP") end)
LockAt(260, 300, 0.60); V.atFrame(301, function() Report("MID") end)
LockAt(320, 360, 0.85); V.atFrame(361, function() Report("STRIKE") end)

V.atFrame(380, function() V.assert(View() ~= nil, "view exists") end)
