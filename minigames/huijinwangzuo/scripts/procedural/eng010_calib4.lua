-- ENG-010 标定4：寻找“低手腕挥下 + 双手聚拢”组合。
-- 扫描低 X(20~80) × UpperArm Y/Z × Clavicle Z × Forearm，输出：
-- dist(目标<0.22)、wristY、相对头 up/front、固定 socket 下刀身方向。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local X=Vector3(1,0,0); local Y=Vector3(0,1,0); local Z=Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function BP(v,a,b) local e=(v and v.bones and (v.bones[a] or v.bones[b])); return e and e.node and e.node:GetWorldPosition() or nil end
local function P(armX,rY,rZ,clavZ,fore) return { pose=function(ctx)
    ctx.add("Bip001 R UpperArm",armX,X); ctx.add("Bip001 L UpperArm",armX,X)
    ctx.add("Bip001 R UpperArm",rY,Y); ctx.add("Bip001 L UpperArm",-rY,Y)
    ctx.add("Bip001 R UpperArm",rZ,Z); ctx.add("Bip001 L UpperArm",-rZ,Z)
    ctx.add("Bip001 R Clavicle",clavZ,Z); ctx.add("Bip001 L Clavicle",-clavZ,Z)
    ctx.add("Bip001 R Forearm",fore,X); ctx.add("Bip001 L Forearm",fore,X)
end } end
local cases={
    {30,0,90,0,0},{30,0,120,0,0},{30,0,150,0,0},
    {40,0,90,0,0},{40,30,90,0,0},{40,0,120,0,0},
    {50,0,100,0,0},{50,30,100,0,0},{50,60,90,0,0},
    {60,0,90,60,0},{60,30,90,70,0},{60,60,80,0,0},
    {70,90,90,0,0},{80,70,90,0,0},
    {30,45,120,0,20},{40,45,120,0,20},{50,45,100,40,0},
    {60,45,110,30,0},{70,60,100,20,0},{80,50,90,40,0},
    {20,0,150,0,10},{35,20,140,0,10},{45,20,130,20,10},
}
local start=40
for i,c in ipairs(cases) do
    local a=start+(i-1)*15; local b=a+11
    for f=a,b do V.atFrame(f,function() local v=Vw(); if not v then return end; v.action=nil; v.animProfile=P(c[1],c[2],c[3],c[4],c[5]) end) end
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
        print(string.format("[C10D] X=%3d Y=%3d rZ=%3d clZ=%3d fore=%2d | dist=%.2f wristY=%.2f handUp=%+.2f handFront=%+.2f | dirY=%+.2f dirFwd=%+.2f",
            c[1],c[2],c[3],c[4],c[5],dist,rh and rh.y or 0,up,front,dirY,dirFwd))
    end)
end
V.atFrame(start+#cases*15+4,function() V.assert(Vw()~=nil,"view exists") end)
