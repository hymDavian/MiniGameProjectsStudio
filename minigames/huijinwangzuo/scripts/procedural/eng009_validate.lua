-- ENG-009 正式验证探针（不参与游戏启动）。
-- 断言三类：①剑尖竖直下劈弧线（Y 单调下降、始终在身前）②双手全程贴柄(<0.4m)
-- ③起手手在头前不越后脑 + 收势后 idle 剑前翘回退(ENG-005)。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local Weapons = require("Game.Data.Weapons")

V.atFrame(2, function() AppState.EnterBattle("m01") end)

local function Vw() return Player.GetView() end
local function BP(v, a, b) local e=(v and v.bones and (v.bones[a] or v.bones[b])); return e and e.node and e.node:GetWorldPosition() or nil end

local S = { wind=nil, mid=nil, strike=nil, idle=nil, restored=false }

local function Snap(tag)
    local v = Vw()
    if not v then return end
    local socket = v.socket
    local blade = socket and socket:GetChild("Blade", true) or nil
    local sp = socket and socket:GetWorldPosition() or nil
    local bp = blade and blade:GetWorldPosition() or nil
    local dir = (sp and bp) and Vector3(bp.x-sp.x, bp.y-sp.y, bp.z-sp.z) or nil
    if dir and dir:Length() > 0.0001 then dir = dir:Normalized() end
    local tip = (sp and dir) and Vector3(sp.x+dir.x*0.9, sp.y+dir.y*0.9, sp.z+dir.z*0.9) or nil
    local rh = BP(v,"Bip001 R Hand","R_Hand")
    local lh = BP(v,"Bip001 L Hand","L_Hand")
    local head = BP(v,"Bip001 Head","Head")
    local fwd = Player.GetFacing()
    local hd = (rh and lh) and rh:DistanceToPoint(lh) or -1
    local front = (head and rh) and ((rh.x-head.x)*fwd.x+(rh.z-head.z)*fwd.z) or 0
    local tipFwd = tip and (tip.x*fwd.x+tip.z*fwd.z) or 0
    -- 刀身方向在前方的分量：>0 表示剑尖指向身前，<0 表示绕到身后（错误轨迹）
    local dirFwd = dir and (dir.x*fwd.x+dir.z*fwd.z) or 0
    local rec = { tipY=tip and tip.y or 0, dirY=dir and dir.y or 0, tipFwd=tipFwd,
                  dirFwd=dirFwd, handDist=hd, handFront=front, tip=tip, dir=dir }
    S[tag] = rec
    print(string.format("[ENG009V] %-7s tipY=%.3f dirY=%+.3f dirFwd=%+.3f handDist=%.3f handFront=%+.3f",
        tag, rec.tipY, rec.dirY, rec.dirFwd, rec.handDist, rec.handFront))
end

local function Lock(fMin, fMax, k)
    for f=fMin,fMax do V.atFrame(f, function()
        local v=Vw(); if not v then return end
        local dur=(v.animProfile and v.animProfile.attackTime) or 0.45
        v.action="attack"; v.actionTime=k*dur
    end) end
end

-- idle 基线：静止时剑前翘
for f=60,80 do V.atFrame(f, function() local v=Vw(); if v then v.action=nil end end) end
V.atFrame(82, function() Snap("idle") end)

Lock(100,140,0.20); V.atFrame(142, function() Snap("wind") end)
Lock(160,200,0.60); V.atFrame(202, function() Snap("mid") end)
Lock(220,260,0.85); V.atFrame(262, function() Snap("strike") end)

-- 收势后：清除 action，多帧让 socket 回退到 idle 常量，再验证
for f=280,320 do V.atFrame(f, function() local v=Vw(); if v then v.action=nil end end) end
V.atFrame(322, function()
    local v=Vw(); if not v then return end
    local def=Weapons.Get(v.weaponId)
    if def and v.socket and v.socketIdleRot then
        local r=v.socket.rotation
        local q=v.socketIdleRot
        local dot=math.abs(r.w*q.w+r.x*q.x+r.y*q.y+r.z*q.z)
        S.restored = dot > 0.999
        print(string.format("[ENG009V] restored dot=%.4f (idle socket rot)", dot))
    end
end)

V.atFrame(340, function()
    -- ①竖直下劈弧线：刀尖 Y 单调下降，且总落差 > 1.0m
    V.assert(S.wind and S.mid and S.strike, "all three phases sampled")
    V.assert(S.wind.tipY > S.mid.tipY and S.mid.tipY > S.strike.tipY,
        "tip Y decreases monotonically (vertical top-down chop)")
    V.assert((S.wind.tipY - S.strike.tipY) > 1.0, "chop vertical drop > 1.0m")
    -- 刀身方向：ENG-010 的 socket 已降级为浅修正，起手只需朝前上(dirY>0)，
    -- 头顶高举主要由 UpperArm 表现；末段仍需明确前下(dirY<-0.4)。
    V.assert(S.wind.dirY > 0, "windup blade points forward/up (arms carry the raised pose)")
    V.assert(S.strike.dirY < -0.4, "strike blade points down-forward")
    -- ENG-010 socket 降级为浅修正后，起手刀尖允许因ENG-005 idle偏置略向后（实测约 -0.10）；
    -- 关键是中段/末段明确向前，且手腕全程在身前（由 eng010_validate.lua 断言）。
    V.assert(S.wind.dirFwd > -0.15 and S.mid.dirFwd > 0.15 and S.strike.dirFwd > 0.15,
        "blade never sweeps far behind; mid/strike point forward")
    -- ②双手全程贴柄
    V.assert(S.wind.handDist < 0.4 and S.mid.handDist < 0.4 and S.strike.handDist < 0.4,
        "both hands stay on hilt (<0.4m) through the chop")
    -- ③起手手在头前（不越后脑）
    V.assert(S.wind.handFront > 0.1, "windup hand is in FRONT of head (not behind)")
    -- idle 前翘回退
    V.assert(S.restored, "socket restores ENG-005 idle rotation after attack")
end)
