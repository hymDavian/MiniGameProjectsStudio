-- ENG-010 标定6：在“完整攻击身体姿态（下盘+腰马+头部）”下扫描末段手臂参数。
-- 上一轮孤立标定忽略了 spine/twist 对腕位置的影响；这里直接用 Warrior.pose 的身体部分，
-- 过滤掉原手臂指令后叠加候选 UpperArm/Y、Clavicle/Z、Forearm，找真正向下前挥的组合。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local AnimProfiles = require("Game.Battle.AnimProfiles")
local X=Vector3(1,0,0); local Y=Vector3(0,1,0); local Z=Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function BP(v,a,b) local e=(v and v.bones and (v.bones[a] or v.bones[b])); return e and e.node and e.node:GetWorldPosition() or nil end
local SKIP = {
    ["Bip001 R UpperArm"]=true, ["Bip001 L UpperArm"]=true,
    ["Bip001 R Clavicle"]=true, ["Bip001 L Clavicle"]=true,
    ["Bip001 R Forearm"]=true,  ["Bip001 L Forearm"]=true,
}
local function P(armX,rY,clavZ,fore) return { pose=function(ctx)
    local rawAdd = ctx.add
    local function bodyAdd(name,deg,axis)
        if SKIP[name] then return end
        rawAdd(name,deg,axis)
    end
    local bodyCtx = {
        add=bodyAdd, offset=ctx.offset, dt=ctx.dt, clock=ctx.clock, phase=ctx.phase,
        sinp=ctx.sinp, breathe=ctx.breathe, loco=ctx.loco, dead=ctx.dead, dieK=ctx.dieK,
        action="attack", actionK=0.84,
    }
    AnimProfiles.Warrior.pose(bodyCtx)
    rawAdd("Bip001 R UpperArm",armX,X); rawAdd("Bip001 L UpperArm",armX,X)
    rawAdd("Bip001 R UpperArm",rY,Y); rawAdd("Bip001 L UpperArm",-rY,Y)
    rawAdd("Bip001 R Clavicle",clavZ,Z); rawAdd("Bip001 L Clavicle",-clavZ,Z)
    rawAdd("Bip001 R Forearm",fore,X); rawAdd("Bip001 L Forearm",fore,X)
end } end
local cases={
    {110,0,0,0},{100,0,0,0},{90,0,0,0},{80,0,0,0},{70,0,0,0},{60,0,0,0},
    {110,30,30,0},{100,30,30,0},{90,30,45,0},{80,30,60,0},{70,30,75,0},{60,30,90,0},
    {100,60,60,0},{90,60,60,0},{80,60,70,0},{70,60,80,0},{60,60,90,0},
    {90,0,90,0},{80,0,90,0},{70,0,90,0},{60,0,90,0},
    {90,30,90,20},{70,30,90,20},{60,45,90,20},
}
local function Snap(tag,c)
    local v=Vw(); if not v then return end
    local rh,lh=BP(v,"Bip001 R Hand","R_Hand"),BP(v,"Bip001 L Hand","L_Hand")
    local head=BP(v,"Bip001 Head","Head")
    local fwd=Player.GetFacing()
    local dist=rh and lh and rh:DistanceToPoint(lh) or -1
    local up=rh and head and (rh.y-head.y) or 0
    local front=(rh and head) and ((rh.x-head.x)*fwd.x+(rh.z-head.z)*fwd.z) or 0
    local tagv=tag
    if c then tagv=string.format("X=%3d Y=%3d clZ=%3d fore=%2d",c[1],c[2],c[3],c[4]) end
    print(string.format("[C10F] %-24s dist=%.2f wristY=%.2f handUp=%+.2f handFront=%+.2f",
        tagv,dist,rh and rh.y or 0,up,front))
end
-- 当前蓄力顶点基线
for f=50,84 do V.atFrame(f,function() local v=Vw(); if not v then return end; v.action="attack"; v.actionTime=0.12*(v.animProfile.attackTime or 1.5) end) end
V.atFrame(86,function() Snap("WIND_BASE") end)
local start=100
for i,c in ipairs(cases) do
    local a=start+(i-1)*15; local b=a+11
    for f=a,b do V.atFrame(f,function() local v=Vw(); if not v then return end; v.action=nil; v.animProfile=P(c[1],c[2],c[3],c[4]) end) end
    V.atFrame(b+1,function() Snap("STRIKE",c) end)
end
V.atFrame(start+#cases*15+4,function() V.assert(Vw()~=nil,"view exists") end)
