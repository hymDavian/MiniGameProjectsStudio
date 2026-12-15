-- ENG-015 标定3：下劈位(X≈60)扫 clavZ / foreX / 双手Y差异，尽量在降手前提下收拢双手。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local X=Vector3(1,0,0); local Y=Vector3(0,1,0); local Z=Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function WPos(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldPosition() or nil end

local function makePose(armX,clavZ,foreX,lY,spine,rootY)
    return { pose=function(ctx)
        local a=ctx.add
        ctx.offset("Bip001",0,rootY,0)
        a("Bip001 L Thigh",20,X); a("Bip001 R Thigh",20,X)
        a("Bip001 L Calf",-26,X); a("Bip001 R Calf",-26,X)
        a("Bip001 Waist",spine*0.45,X); a("Bip001 Spine",spine*0.65,X); a("Bip001 Spine1",spine*0.55,X)
        a("Bip001 Head",-spine*0.35,X)
        a("Bip001 R UpperArm",armX,X); a("Bip001 R UpperArm",5,Y)
        a("Bip001 L UpperArm",armX,X); a("Bip001 L UpperArm",-lY,Y)
        a("Bip001 R Clavicle",clavZ,Z); a("Bip001 L Clavicle",-clavZ,Z)
        a("Bip001 R Forearm",foreX,X); a("Bip001 L Forearm",foreX,X)
    end }
end
local cases={
    {60,0,70,5,-15,-0.12},{60,20,70,5,-15,-0.12},{60,40,70,5,-15,-0.12},
    {60,0,90,5,-15,-0.12},{60,20,90,5,-15,-0.12},{60,40,90,5,-15,-0.12},
    {65,0,80,10,-15,-0.12},{65,20,80,10,-15,-0.12},{65,40,80,10,-15,-0.12},
    {55,0,80,20,-15,-0.12},{55,20,80,20,-15,-0.12},{55,40,80,20,-15,-0.12},
    {60,30,80,30,-15,-0.12},{60,50,80,30,-15,-0.12},
}
local start=40; local STEP=12
for i,c in ipairs(cases) do
    local a=start+(i-1)*STEP; local b=a+STEP-3
    for f=a,b do V.atFrame(f,function() local v=Vw(); if v then v.action=nil; v.animProfile=makePose(c[1],c[2],c[3],c[4],c[5],c[6]) end end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local rh=WPos(v,"Bip001 R Hand") or WPos(v,"R_Hand"); local lh=WPos(v,"Bip001 L Hand") or WPos(v,"L_Hand")
        local head=WPos(v,"Bip001 Head") or WPos(v,"Head")
        local dist=rh and lh and rh:DistanceToPoint(lh) or -1
        local up=rh and head and (rh.y-head.y) or 0
        local lup=lh and head and (lh.y-head.y) or 0
        print(string.format("[C15D] X=%3d clZ=%3d fX=%3d lY=%3d | rUp=%+.2f lUp=%+.2f dist=%.2f",
            c[1],c[2],c[3],c[4],up,lup,dist))
    end)
end
V.atFrame(start+#cases*STEP+4,function() V.assert(Vw()~=nil,"end") end)
