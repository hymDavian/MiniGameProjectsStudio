-- ENG-010 标定3：锁定"低手腕 + 双手聚拢"组合。扫描 X(70~100) × Y × clavZ，
-- 输出 wristY(越低越像挥下)、handUp(相对头)、dist(目标<0.22)、bladeDirY。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local X=Vector3(1,0,0); local Y=Vector3(0,1,0); local Z=Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function BP(v,a,b) local e=(v and v.bones and (v.bones[a] or v.bones[b])); return e and e.node and e.node:GetWorldPosition() or nil end
local function P(armX,rY,clavZ) return { pose=function(ctx)
    ctx.add("Bip001 R UpperArm",armX,X); ctx.add("Bip001 L UpperArm",armX,X)
    ctx.add("Bip001 R UpperArm",rY,Y); ctx.add("Bip001 L UpperArm",-rY,Y)
    ctx.add("Bip001 R Clavicle",clavZ,Z); ctx.add("Bip001 L Clavicle",-clavZ,Z)
end } end
local cases={
    {70,90,80},{70,110,80},{80,90,70},{80,100,80},{90,60,80},{90,80,70},
    {100,45,70},{100,60,60},{85,80,75},{75,100,85},{80,70,90},{70,80,100},
    {60,110,90},{65,100,95},{90,50,90},{85,60,85},
}
local start=40
for i,c in ipairs(cases) do
    local a=start+(i-1)*15; local b=a+11
    for f=a,b do V.atFrame(f,function() local v=Vw(); if not v then return end; v.action=nil; v.animProfile=P(c[1],c[2],c[3]) end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local rh,lh=BP(v,"Bip001 R Hand","R_Hand"),BP(v,"Bip001 L Hand","L_Hand")
        local head=BP(v,"Bip001 Head","Head")
        local socket=v.socket; local blade=socket and socket:GetChild("Blade",true) or nil
        local sp=socket and socket:GetWorldPosition() or nil; local bp=blade and blade:GetWorldPosition() or nil
        local d=(sp and bp) and Vector3(bp.x-sp.x,bp.y-sp.y,bp.z-sp.z) or nil
        if d and d:Length()>0.0001 then d=d:Normalized() end
        local fwd=Player.GetFacing()
        local dist=rh and lh and rh:DistanceToPoint(lh) or -1
        local up=rh and head and (rh.y-head.y) or 0
        local front=(rh and head) and ((rh.x-head.x)*fwd.x+(rh.z-head.z)*fwd.z) or 0
        local dirY=d and d.y or 0; local dirFwd=d and (d.x*fwd.x+d.z*fwd.z) or 0
        print(string.format("[C10C] X=%3d Y=%3d clZ=%3d | dist=%.2f wristY=%.2f handUp=%+.2f handFront=%+.2f | dirY=%+.2f dirFwd=%+.2f",
            c[1],c[2],c[3],dist,rh and rh.y or 0,up,front,dirY,dirFwd))
    end)
end
V.atFrame(start+#cases*15+4,function() V.assert(Vw()~=nil,"view exists") end)
