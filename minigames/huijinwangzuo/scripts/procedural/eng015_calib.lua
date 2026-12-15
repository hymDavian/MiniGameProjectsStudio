-- ENG-015 标定：先实测再改值，不盲调。
-- A组：UpperArm X/Y/clavZ → 手腕世界 Y 相对 Head（找"举手投降"与"胸腹前挥下"各自角度）
-- B组：Spine ±X → Head 相对 Hip 的前后位置（判定 +X 是前俯还是后仰）
-- 用 Player view 覆盖 animProfile 批量扫描，读骨骼世界坐标（沿用 eng010_calib5/6/7 套路）。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local X = Vector3(1,0,0); local Y = Vector3(0,1,0); local Z = Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function BP(v,a,b) local e=(v and v.bones and (v.bones[a] or v.bones[b])); return e and e.node and e.node:GetWorldPosition() or nil end
local function Pitch(v,n) local e=(v and v.bones and v.bones[n]); e=e and e.node; return e and e.node:GetWorldRotation():EulerAngles().x or 0 end

-- 手动姿态：固定下盘，扫描手臂与脊柱；不依赖 Warrior.pose，避免攻击段自身叠加。
local function makePose(armX,armY,clavZ,spine,rootY)
    return { pose=function(ctx)
        local a=ctx.add
        ctx.offset("Bip001",0,rootY,0)
        a("Bip001 L Thigh",20,X); a("Bip001 R Thigh",20,X)
        a("Bip001 L Calf",-26,X); a("Bip001 R Calf",-26,X)
        a("Bip001 Waist",spine*0.45,X); a("Bip001 Spine",spine*0.65,X); a("Bip001 Spine1",spine*0.55,X)
        a("Bip001 Head",-spine*0.35,X)
        a("Bip001 R UpperArm",armX,X); a("Bip001 L UpperArm",armX,X)
        a("Bip001 R UpperArm",armY,Y); a("Bip001 L UpperArm",-armY,Y)
        a("Bip001 R Clavicle",clavZ,Z); a("Bip001 L Clavicle",-clavZ,Z)
    end }
end

-- ---------- A组：手臂角度 → 手腕相对头 Y ----------
local casesA={
    -- armX, armY, clavZ
    {160,0,0},{140,0,0},{120,0,0},{100,0,0},{80,0,0},{60,0,0},{40,0,0},{20,0,0},{0,0,0},
    {100,20,60},{80,20,60},{60,20,60},{40,20,60},{20,20,60},{0,20,60},
    {80,30,90},{60,30,90},{40,30,90},{20,30,90},{0,30,90},
    {60,45,90},{40,45,90},{20,45,90},
}
local start=40; local STEP=12
for i,c in ipairs(casesA) do
    local a=start+(i-1)*STEP; local b=a+STEP-3
    for f=a,b do V.atFrame(f,function() local v=Vw(); if v then v.action=nil; v.animProfile=makePose(c[1],c[2],c[3],0,-0.10) end end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local rh,lh=BP(v,"Bip001 R Hand","R_Hand"),BP(v,"Bip001 L Hand","L_Hand")
        local head=BP(v,"Bip001 Head","Head")
        local fwd=Player.GetFacing()
        local dist=rh and lh and rh:DistanceToPoint(lh) or -1
        local up=rh and head and (rh.y-head.y) or 0
        local front=(rh and head) and ((rh.x-head.x)*fwd.x+(rh.z-head.z)*fwd.z) or 0
        print(string.format("[C15A] X=%4d Y=%3d clZ=%3d | wristY=%.2f headY=%.2f handUp=%+.2f handFront=%+.2f dist=%.2f",
            c[1],c[2],c[3],rh and rh.y or 0,head and head.y or 0,up,front,dist))
    end)
end

-- ---------- B组：Spine ±X → 头相对髋前后 ----------
local baseA=start+#casesA*STEP+6
local casesB={-30,-20,-12,0,12,20,30,40}
for i,sp in ipairs(casesB) do
    local a=baseA+(i-1)*STEP; local b=a+STEP-3
    for f=a,b do V.atFrame(f,function() local v=Vw(); if v then v.action=nil; v.animProfile=makePose(60,20,60,sp,-0.10) end end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local head=BP(v,"Bip001 Head","Head"); local hip=BP(v,"Bip001","Bip001 Hip")
        local fwd=Player.GetFacing()
        local hf=(head and hip) and ((head.x-hip.x)*fwd.x+(head.z-hip.z)*fwd.z) or 0
        local hp=Pitch(v,"Bip001 Head")
        print(string.format("[C15B] spine=%+4d | headFront=%.2f headY=%.2f headPitch=%.2f",
            sp,hf,head and head.y or 0,hp))
    end)
end
V.atFrame(baseA+#casesB*STEP+4,function() V.assert(Vw()~=nil,"view exists at calib end") end)
