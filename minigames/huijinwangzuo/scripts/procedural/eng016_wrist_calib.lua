-- ENG-016 手腕标定：扫 R/L Hand 局部旋转，找"掌心相对、两手不交叉"的旋转。
-- 指标：两手腕 worldRot 四元数差异（越小越对称）+ 掌心方向（手局部 +Z 旋转到世界）。
-- 剑方向由 blend=1 的 attackBladeDir 唯一决定，手腕旋转不影响它，可独立标定。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local AnimProfiles = require("Game.Battle.AnimProfiles")
local X=Vector3(1,0,0); local Y=Vector3(0,1,0); local Z=Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function WRot(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; if not node then return nil end; return node:GetWorldRotation() end

-- 手腕加旋转的假 profile（身体沿用 Warrior.pose，剑方向 blend=1 前上/前下）
local function makeProfile(k, wrist)
    return {
        attackTime=0.58,
        attackBladeDir=function(kk,f)
            local pitch = kk<0.34 and 20 or -35
            local r=math.rad(pitch)
            return {dir=Vector3(f.x*math.cos(r),math.sin(r),f.z*math.cos(r)):Normalized(),blend=1.0}
        end,
        pose=function(ctx)
            AnimProfiles.Warrior.pose(ctx)
            ctx.add("Bip001 R Hand",wrist.rx or 0,X); ctx.add("Bip001 R Hand",wrist.ry or 0,Y); ctx.add("Bip001 R Hand",wrist.rz or 0,Z)
            ctx.add("Bip001 L Hand",wrist.lx or 0,X); ctx.add("Bip001 L Hand",wrist.ly or 0,Y); ctx.add("Bip001 L Hand",wrist.lz or 0,Z)
        end,
    }
end
local function qdiff(a,b)
    if not a or not b then return -1 end
    -- 最小四元数角差（度）
    local dot=math.abs(a.w*b.w+a.x*b.x+a.y*b.y+a.z*b.z)
    if dot>1 then dot=1 end
    return math.deg(2*math.acos(dot))
end
local function fmtq(q) return q and string.format("%.2f,%.2f,%.2f,%.2f",q.w,q.x,q.y,q.z) or "nil" end

-- rx/ry/rz 右腕；左腕取镜像符号（对称握柄）
local cases={
    {tag="w_none",      rx=0,  ry=0,  rz=0},
    {tag="w_rx20",      rx=20, ry=0,  rz=0},
    {tag="w_rx40",      rx=40, ry=0,  rz=0},
    {tag="w_ry30",      rx=0,  ry=30, rz=0},
    {tag="w_ry60",      rx=0,  ry=60, rz=0},
    {tag="w_rz30",      rx=0,  ry=0,  rz=30},
    {tag="w_rx20ry30",  rx=20, ry=30, rz=0},
    {tag="w_rx30rz20",  rx=30, ry=0,  rz=20},
}
local start=40; local STEP=13
for i,c in ipairs(cases) do
    local a=start+(i-1)*STEP; local b=a+STEP-4
    local wrist={rx=c.rx, ry=c.ry, rz=c.rz, lx=c.rx, ly=-(c.ry or 0), lz=-(c.rz or 0)}
    for f=a,b do V.atFrame(f,function()
        local v=Vw(); if not v then return end
        v.action="attack"; v.actionTime=0.11*0.58; v.animProfile=makeProfile(0.11,wrist)
    end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local rw=WRot(v,"Bip001 R Hand") or WRot(v,"R_Hand")
        local lw=WRot(v,"Bip001 L Hand") or WRot(v,"L_Hand")
        print(string.format("[C16W] %-12s rW=%s lW=%s wristQuatDiff=%.1f",c.tag,fmtq(rw),fmtq(lw),qdiff(rw,lw)))
    end)
end
V.atFrame(start+#cases*STEP+4,function() V.assert(Vw()~=nil,"end") end)
