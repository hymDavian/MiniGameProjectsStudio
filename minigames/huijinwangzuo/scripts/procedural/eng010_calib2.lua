-- ENG-010 标定2：在手臂下挥到中低位(X=70/90/110)时，扫描 Z 旋转/锁骨/前臂组合，
-- 找双手距<0.22m 的可行姿态。facing=-X，手 lateral 分离沿 Z，需跨身体内收。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local X=Vector3(1,0,0); local Y=Vector3(0,1,0); local Z=Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function BP(v,a,b) local e=(v and v.bones and (v.bones[a] or v.bones[b])); return e and e.node and e.node:GetWorldPosition() or nil end

-- ctx: armX, rY, fore, rZ, clavZ
local function P(c) return { pose = function(ctx)
    ctx.add("Bip001 R UpperArm", c[1], X); ctx.add("Bip001 L UpperArm", c[1], X)
    if c[2] then ctx.add("Bip001 R UpperArm", c[2], Y); ctx.add("Bip001 L UpperArm", -c[2], Y) end
    if c[3] then ctx.add("Bip001 R Forearm", c[3], X); ctx.add("Bip001 L Forearm", c[3], X) end
    if c[4] then ctx.add("Bip001 R UpperArm", c[4], Z); ctx.add("Bip001 L UpperArm", -c[4], Z) end
    if c[5] then ctx.add("Bip001 R Clavicle", c[5], Z); ctx.add("Bip001 L Clavicle", -c[5], Z) end
end } end

local cases = {
    {90,60,0,0,0}, {90,60,0,40,0}, {90,60,0,80,0}, {90,60,0,120,0},
    {90,60,0,0,40}, {90,60,0,0,80}, {90,60,0,60,40},
    {90,0,0,90,0}, {90,0,0,120,0}, {90,0,0,-90,0},
    {110,45,0,60,0}, {110,45,0,90,0}, {110,45,0,0,60},
    {70,90,0,90,0}, {70,90,0,120,0}, {70,90,0,0,80},
    {100,0,0,110,0}, {100,0,0,0,70},
}
local start=40
for i,c in ipairs(cases) do
    local a=start+(i-1)*16; local b=a+12
    for f=a,b do V.atFrame(f, function() local v=Vw(); if not v then return end; v.action=nil; v.animProfile=P(c) end) end
    V.atFrame(b+1, function()
        local v=Vw(); if not v then return end
        local rh,lh=BP(v,"Bip001 R Hand","R_Hand"),BP(v,"Bip001 L Hand","L_Hand")
        local head=BP(v,"Bip001 Head","Head")
        local d=rh and lh and rh:DistanceToPoint(lh) or -1
        local up=rh and head and (rh.y-head.y) or 0
        local name=string.format("X=%3d Y=%3d fore=%3d rZ=%3d clavZ=%3d",c[1],c[2] or 0,c[3] or 0,c[4] or 0,c[5] or 0)
        print(string.format("[C10B] %s dist=%.3f wristY=%.2f handUp=%+.2f", name, d, rh and rh.y or 0, up))
    end)
end
V.atFrame(start+#cases*16+4, function() V.assert(Vw()~=nil,"view exists") end)
