-- ENG-015 标定2：解决"降手必散开、聚拢反抬高"的矛盾。
-- A2组：低 X 区间叠加 UpperArm Z 内收 / Forearm 肘屈，找 dist<0.25 且 handUp≤-0.2 的"低位聚拢"参数。
-- B组：Spine ±X → Head 相对 Hip 前后位移，判定 +X 是前俯还是后仰（修复 calib 的 Pitch bug）。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local X=Vector3(1,0,0); local Y=Vector3(0,1,0); local Z=Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function WPos(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldPosition() or nil end
local function Pitch(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; if not node then return 0 end; return node:GetWorldRotation():EulerAngles().x end

-- armX, armY, armZ(+), clavZ, foreX, foreZ(+)
local function makePose(armX,armY,armZ,clavZ,foreX,foreZ,spine)
    return { pose=function(ctx)
        local a=ctx.add
        ctx.offset("Bip001",0,-0.10,0)
        a("Bip001 L Thigh",20,X); a("Bip001 R Thigh",20,X)
        a("Bip001 L Calf",-26,X); a("Bip001 R Calf",-26,X)
        a("Bip001 Waist",spine*0.45,X); a("Bip001 Spine",spine*0.65,X); a("Bip001 Spine1",spine*0.55,X)
        a("Bip001 Head",-spine*0.35,X)
        a("Bip001 R UpperArm",armX,X); a("Bip001 L UpperArm",armX,X)
        a("Bip001 R UpperArm",armY,Y); a("Bip001 L UpperArm",-armY,Y)
        a("Bip001 R UpperArm",armZ,Z); a("Bip001 L UpperArm",-armZ,Z)
        a("Bip001 R Clavicle",clavZ,Z); a("Bip001 L Clavicle",-clavZ,Z)
        a("Bip001 R Forearm",foreX,X); a("Bip001 L Forearm",foreX,X)
        a("Bip001 R Forearm",foreZ,Z); a("Bip001 L Forearm",-foreZ,Z)
    end }
end

-- A2: 低 X + Z 内收 + 前臂屈
local casesA={
    -- armX,armY,armZ,clavZ,foreX,foreZ
    {60,0,30,0,0,0},{60,0,60,0,0,0},{60,0,90,0,0,0},
    {70,10,40,0,30,0},{70,10,60,0,30,0},{70,10,80,0,30,0},
    {80,10,40,0,40,0},{80,10,60,0,40,0},{80,10,80,0,40,0},
    {60,0,0,0,60,0},{70,0,0,0,60,0},{80,0,0,0,50,0},
    {70,10,40,20,30,0},{70,10,60,30,30,0},{80,10,60,20,40,0},
    {70,10,0,0,40,40},{80,10,0,0,40,40},{90,10,0,0,40,40},
    {60,0,0,0,0,60},{70,0,0,0,0,60},{80,0,0,0,0,50},
}
local start=40; local STEP=12
for i,c in ipairs(casesA) do
    local a=start+(i-1)*STEP; local b=a+STEP-3
    for f=a,b do V.atFrame(f,function() local v=Vw(); if v then v.action=nil; v.animProfile=makePose(c[1],c[2],c[3],c[4],c[5],c[6],0) end end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local rh,lh=WPos(v,"Bip001 R Hand") or WPos(v,"R_Hand"), WPos(v,"Bip001 L Hand") or WPos(v,"L_Hand")
        local head=WPos(v,"Bip001 Head") or WPos(v,"Head")
        local fwd=Player.GetFacing()
        local dist=rh and lh and rh:DistanceToPoint(lh) or -1
        local up=rh and head and (rh.y-head.y) or 0
        local front=(rh and head) and ((rh.x-head.x)*fwd.x+(rh.z-head.z)*fwd.z) or 0
        print(string.format("[C15A2] X=%3d Y=%3d Z=%3d clZ=%3d fX=%3d fZ=%3d | wristY=%.2f handUp=%+.2f front=%+.2f dist=%.2f",
            c[1],c[2],c[3],c[4],c[5],c[6],rh and rh.y or 0,up,front,dist))
    end)
end

-- B: Spine ±X 判定前俯/后仰
local baseB=start+#casesA*STEP+6
local casesB={-30,-20,-12,0,12,20,30,40}
for i,sp in ipairs(casesB) do
    local a=baseB+(i-1)*STEP; local b=a+STEP-3
    for f=a,b do V.atFrame(f,function() local v=Vw(); if v then v.action=nil; v.animProfile=makePose(70,10,0,0,40,0,sp) end end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local head=WPos(v,"Bip001 Head") or WPos(v,"Head"); local hip=WPos(v,"Bip001") or WPos(v,"Bip001 Hip")
        local fwd=Player.GetFacing()
        local hf=(head and hip) and ((head.x-hip.x)*fwd.x+(head.z-hip.z)*fwd.z) or 0
        local hp=Pitch(v,"Bip001 Head")
        print(string.format("[C15B] spine=%+4d | headFront=%.2f headY=%.2f headPitch=%.2f",sp,hf,head and head.y or 0,hp))
    end)
end
V.atFrame(baseB+#casesB*STEP+4,function() V.assert(Vw()~=nil,"view exists at calib2 end") end)
