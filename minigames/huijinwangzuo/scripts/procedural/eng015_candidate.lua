-- ENG-015 候选姿态验收：改源码前用假 profile 模拟五点关键帧，核对验收标准。
-- 每点输出：手/头世界Y、handUp、双手距、头相对髋前后(headFront)、脊柱pitch。
-- 下劈额外测非对称方案（左手大幅内收去够右手）攻"低位聚拢"。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local X=Vector3(1,0,0); local Y=Vector3(0,1,0); local Z=Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function WPos(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldPosition() or nil end
local function Pitch(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldRotation():EulerAngles().x or 0 end

-- rX,rY,rZ, lX,lY,lZ, clavZ, foreX, spine, rootY
local function makePose(p)
    return { pose=function(ctx)
        local a=ctx.add
        ctx.offset("Bip001",0,p.rootY or -0.1,0)
        a("Bip001 L Thigh",20,X); a("Bip001 R Thigh",20,X)
        a("Bip001 L Calf",-26,X); a("Bip001 R Calf",-26,X)
        local sp=p.spine or 0
        a("Bip001 Waist",sp*0.45,X); a("Bip001 Spine",sp*0.65,X); a("Bip001 Spine1",sp*0.55,X)
        a("Bip001 Head",-sp*0.35,X)
        a("Bip001 R UpperArm",p.rX,X); a("Bip001 R UpperArm",p.rY,Y); a("Bip001 R UpperArm",p.rZ or 0,Z)
        a("Bip001 L UpperArm",p.lX or p.rX,X); a("Bip001 L UpperArm",-(p.lY or p.rY),Y); a("Bip001 L UpperArm",-(p.lZ or p.rZ or 0),Z)
        a("Bip001 R Clavicle",p.clavZ or 0,Z); a("Bip001 L Clavicle",-(p.clavZ or 0),Z)
        a("Bip001 R Forearm",p.foreX or 0,X); a("Bip001 L Forearm",p.foreX or 0,X)
    end }
end

-- 候选五点（基于标定）
local cases={
    {tag="wind_k17",   rX=110,rY=15,rZ=0,  clavZ=50,foreX=20,spine=-2, rootY=-0.08},
    {tag="hold_k34",   rX=118,rY=15,rZ=0,  clavZ=55,foreX=25,spine=-5, rootY=-0.10},
    {tag="strike_k62", rX=62, rY=5, rZ=0,  clavZ=15,foreX=60,spine=-15,rootY=-0.12},
    {tag="bottom_k81", rX=52, rY=5, rZ=0,  clavZ=10,foreX=70,spine=-22,rootY=-0.14},
    {tag="recover_k99",rX=100,rY=10,rZ=0,  clavZ=40,foreX=20,spine=-4, rootY=-0.08},
    -- 非对称下劈：右手低位，左手大幅内收够右手
    {tag="strike_asym", rX=62,rY=5,rZ=0, lX=95,lY=30,lZ=40, clavZ=15,foreX=60,spine=-15,rootY=-0.12},
    {tag="bottom_asym", rX=52,rY=5,rZ=0, lX=100,lY=35,lZ=45, clavZ=10,foreX=70,spine=-22,rootY=-0.14},
}
local start=40; local STEP=14
for i,c in ipairs(cases) do
    local a=start+(i-1)*STEP; local b=a+STEP-4
    for f=a,b do V.atFrame(f,function() local v=Vw(); if v then v.action=nil; v.animProfile=makePose(c) end end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local rh=WPos(v,"Bip001 R Hand") or WPos(v,"R_Hand")
        local lh=WPos(v,"Bip001 L Hand") or WPos(v,"L_Hand")
        local head=WPos(v,"Bip001 Head") or WPos(v,"Head")
        local hip=WPos(v,"Bip001") or WPos(v,"Bip001 Hip")
        local fwd=Player.GetFacing()
        local dist=rh and lh and rh:DistanceToPoint(lh) or -1
        local up=rh and head and (rh.y-head.y) or 0
        local hf=(head and hip) and ((head.x-hip.x)*fwd.x+(head.z-hip.z)*fwd.z) or 0
        local hp=Pitch(v,"Bip001 Head")
        print(string.format("[C15C] %-12s rWristY=%.2f lWristY=%.2f headY=%.2f handUp=%+.2f front=%+.2f dist=%.2f headFront=%+.2f headPitch=%.1f",
            c.tag,rh and rh.y or 0,lh and lh.y or 0,head and head.y or 0,up,
            (rh and head) and ((rh.x-head.x)*fwd.x+(rh.z-head.z)*fwd.z) or 0,
            dist,hf,hp))
    end)
end
V.atFrame(start+#cases*STEP+4,function() V.assert(Vw()~=nil,"view exists at candidate end") end)
