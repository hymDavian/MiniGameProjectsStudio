-- ENG-010 标定7：修复下劈中段（k≈0.60）双手散开。保持完整身体姿态 actionK=0.60，
-- 过滤手臂指令后扫描中段手臂/肩带组合，目标 dist<0.22 且手腕仍在身前。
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
    local function bodyAdd(name,deg,axis) if not SKIP[name] then rawAdd(name,deg,axis) end end
    AnimProfiles.Warrior.pose({
        add=bodyAdd, offset=ctx.offset, dt=ctx.dt, clock=ctx.clock, phase=ctx.phase,
        sinp=ctx.sinp, breathe=ctx.breathe, loco=ctx.loco, dead=ctx.dead, dieK=ctx.dieK,
        action="attack", actionK=0.60,
    })
    rawAdd("Bip001 R UpperArm",armX,X); rawAdd("Bip001 L UpperArm",armX,X)
    rawAdd("Bip001 R UpperArm",rY,Y); rawAdd("Bip001 L UpperArm",-rY,Y)
    rawAdd("Bip001 R Clavicle",clavZ,Z); rawAdd("Bip001 L Clavicle",-clavZ,Z)
    rawAdd("Bip001 R Forearm",fore,X); rawAdd("Bip001 L Forearm",fore,X)
end } end
local cases={
    {124,16,47,10},{124,16,90,10},{124,30,90,10},{124,45,90,10},
    {120,20,90,0},{120,30,100,0},{110,20,90,0},{110,40,90,0},
    {100,30,90,0},{100,45,90,0},{130,30,90,0},{130,45,90,0},
    {124,60,90,20},{124,30,120,20},{110,45,110,20},{100,60,110,20},
}
local start=40
for i,c in ipairs(cases) do
    local a=start+(i-1)*15; local b=a+11
    for f=a,b do V.atFrame(f,function() local v=Vw(); if not v then return end; v.action=nil; v.animProfile=P(c[1],c[2],c[3],c[4]) end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local rh,lh=BP(v,"Bip001 R Hand","R_Hand"),BP(v,"Bip001 L Hand","L_Hand")
        local head=BP(v,"Bip001 Head","Head")
        local fwd=Player.GetFacing()
        local dist=rh and lh and rh:DistanceToPoint(lh) or -1
        local up=rh and head and (rh.y-head.y) or 0
        local front=(rh and head) and ((rh.x-head.x)*fwd.x+(rh.z-head.z)*fwd.z) or 0
        print(string.format("[C10G] X=%3d Y=%3d clZ=%3d fore=%2d | dist=%.2f wristY=%.2f handUp=%+.2f handFront=%+.2f",
            c[1],c[2],c[3],c[4],dist,rh and rh.y or 0,up,front))
    end)
end
V.atFrame(start+#cases*15+4,function() V.assert(Vw()~=nil,"view exists") end)
