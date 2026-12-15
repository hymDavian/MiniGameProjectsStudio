-- ENG-010 标定：固定 ENG-005 socket（不用 attackBladeDir），双臂正 X 扫描。
-- 目的：找一对“高举过头前上”与“劈到身前下方”的上臂角，使剑随手臂自然由上往下，
-- 且双手靠拢。测手腕(R_Hand)世界坐标 + 刀身世界方向 + 双手距。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local X = Vector3(1,0,0); local Y = Vector3(0,1,0)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function BP(v,a,b) local e=(v and v.bones and (v.bones[a] or v.bones[b])); return e and e.node and e.node:GetWorldPosition() or nil end
local function F(p) return p and string.format("(%.2f,%.2f,%.2f)",p.x,p.y,p.z) or "nil" end

local function P(armX, rY, lY, fore)
    return { pose = function(ctx)
        ctx.add("Bip001 R UpperArm", armX, X); ctx.add("Bip001 L UpperArm", armX, X)
        if rY then ctx.add("Bip001 R UpperArm", rY, Y); ctx.add("Bip001 L UpperArm", lY, Y) end
        if fore then ctx.add("Bip001 R Forearm", fore, X); ctx.add("Bip001 L Forearm", fore, X) end
    end }
end

-- (armX, rY, lY, fore)
local cases = {
    {150, 0, 0, 0}, {140, 0, 0, 0}, {120, 0, 0, 0},
    {90, 0, 0, 0}, {70, 0, 0, 0}, {50, 0, 0, 0}, {30, 0, 0, 0},
    {140, 30, -30, 0}, {120, 45, -45, 0}, {100, 60, -60, 0},
    {90, 70, -70, 0}, {80, 80, -80, 0}, {70, 90, -90, 0},
    {120, 45, -45, -25}, {100, 60, -60, -25}, {90, 70, -70, -30},
    {80, 80, -80, -30}, {70, 90, -90, -35}, {60, 100, -100, -35},
}
local start=40
for i,c in ipairs(cases) do
    local a=start+(i-1)*16; local b=a+12
    for f=a,b do V.atFrame(f, function()
        local v=Vw(); if not v then return end
        v.action=nil
        -- 强制 socket 回固定 idle 旋转，模拟“纯手臂挥剑”
        if v.socket and v.socketIdleRot and v.SyncSocketForAction then
            -- 让 Update 里的 SyncSocketForAction 因 action=nil 自动回退 idle
        end
        v.animProfile=P(c[1],c[2],c[3],c[4])
    end) end
    V.atFrame(b+1, function()
        local v=Vw(); if not v then return end
        local rh=BP(v,"Bip001 R Hand","R_Hand"); local lh=BP(v,"Bip001 L Hand","L_Hand")
        local head=BP(v,"Bip001 Head","Head")
        local socket=v.socket; local blade=socket and socket:GetChild("Blade",true) or nil
        local sp=socket and socket:GetWorldPosition() or nil; local bp=blade and blade:GetWorldPosition() or nil
        local d=(sp and bp) and Vector3(bp.x-sp.x,bp.y-sp.y,bp.z-sp.z) or nil
        if d and d:Length()>0.0001 then d=d:Normalized() end
        local fwd=Player.GetFacing()
        local hd=rh and lh and rh:DistanceToPoint(lh) or -1
        local up=rh and head and (rh.y-head.y) or 0
        local front=(rh and head) and ((rh.x-head.x)*fwd.x+(rh.z-head.z)*fwd.z) or 0
        local dirY=d and d.y or 0; local dirFwd=d and (d.x*fwd.x+d.z*fwd.z) or 0
        print(string.format("[C10] X=%3d rY=%3d fore=%3d | wristY=%6.2f wristFront=%+.2f handUp=%+.2f handFront=%+.2f dist=%.2f | bladeDirY=%+.2f dirFwd=%+.2f",
            c[1],c[2] or 0,c[4] or 0, rh and rh.y or 0, front, up, front, hd, dirY, dirFwd))
    end)
end
V.atFrame(start+#cases*16+4, function() V.assert(Vw()~=nil,"view exists") end)
