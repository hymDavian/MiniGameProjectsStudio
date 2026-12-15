-- ENG-010 标定5：寻找“高且前、双手聚拢”的蓄力顶点。
-- 扫描 UpperArm X=130~180，少量 Y/Z/Clavicle 修正，输出手腕世界坐标与相对头 up/front。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local X=Vector3(1,0,0); local Y=Vector3(0,1,0); local Z=Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function BP(v,a,b) local e=(v and v.bones and (v.bones[a] or v.bones[b])); return e and e.node and e.node:GetWorldPosition() or nil end
local function P(armX,rY,rZ,clavZ) return { pose=function(ctx)
    ctx.add("Bip001 R UpperArm",armX,X); ctx.add("Bip001 L UpperArm",armX,X)
    ctx.add("Bip001 R UpperArm",rY,Y); ctx.add("Bip001 L UpperArm",-rY,Y)
    ctx.add("Bip001 R UpperArm",rZ,Z); ctx.add("Bip001 L UpperArm",-rZ,Z)
    ctx.add("Bip001 R Clavicle",clavZ,Z); ctx.add("Bip001 L Clavicle",-clavZ,Z)
end } end
local cases={
    {130,0,0,0},{140,0,0,0},{150,0,0,0},{160,0,0,0},{170,0,0,0},{180,0,0,0},
    {140,20,0,0},{150,20,0,0},{160,20,0,0},{170,20,0,0},
    {140,0,30,0},{150,0,30,0},{160,0,30,0},{170,0,30,0},
    {150,10,0,20},{160,10,0,20},{170,10,0,20},{160,-10,0,20},
    {150,25,20,0},{160,25,20,0},
}
local start=40
for i,c in ipairs(cases) do
    local a=start+(i-1)*15; local b=a+11
    for f=a,b do V.atFrame(f,function() local v=Vw(); if not v then return end; v.action=nil; v.animProfile=P(c[1],c[2],c[3],c[4]) end) end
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
        print(string.format("[C10E] X=%3d Y=%3d rZ=%3d clZ=%3d | dist=%.2f wristY=%.2f handUp=%+.2f handFront=%+.2f | dirY=%+.2f dirFwd=%+.2f",
            c[1],c[2],c[3],c[4],dist,rh and rh.y or 0,up,front,dirY,dirFwd))
    end)
end
V.atFrame(start+#cases*15+4,function() V.assert(Vw()~=nil,"view exists") end)
