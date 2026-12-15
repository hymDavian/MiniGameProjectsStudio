-- ENG-016 标定：剑身方向 vs blend/dir、手腕 local 旋转 vs worldRot 对称性与剑方向。
-- 核心验证假设：SyncSocketForAction 用 qBone:Inverse() 反算 dir，故 blend=1 时剑方向由
-- attackBladeDir 的 dir 唯一决定，手腕 R_Hand 旋转不会传递 → 手腕转正与剑朝正前可解耦。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local AnimProfiles = require("Game.Battle.AnimProfiles")
local X=Vector3(1,0,0); local Y=Vector3(0,1,0); local Z=Vector3(0,0,1)
V.atFrame(2, function() AppState.EnterBattle("m01") end)
local function Vw() return Player.GetView() end
local function WPos(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldPosition() or nil end
local function WRot(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; if not node then return nil end; return node:GetWorldRotation() end
local function BladeDir(v)
    local s=v and v.socket; local b=s and s:GetChild("Blade",true)
    local sp=s and s:GetWorldPosition(); local bp=b and b:GetWorldPosition()
    if not sp or not bp then return nil end
    local d=Vector3(bp.x-sp.x,bp.y-sp.y,bp.z-sp.z)
    if d:Length()>0.0001 then d=d:Normalized() end
    return d
end
local function Facing() return Player.GetFacing() end

-- 假 profile：用 Warrior.pose 驱动身体，可覆盖 attackBladeDir 与手腕 add。
local function makeProfile(k, dirFn, blend, wrist)
    return {
        attackTime = 0.58,
        attackBladeDir = function(kk, f) return { dir = dirFn(kk, f), blend = blend } end,
        pose = function(ctx)
            AnimProfiles.Warrior.pose(ctx)
            if wrist then
                ctx.add("Bip001 R Hand", wrist.rx or 0, X); ctx.add("Bip001 R Hand", wrist.ry or 0, Y); ctx.add("Bip001 R Hand", wrist.rz or 0, Z)
                ctx.add("Bip001 L Hand", wrist.lx or 0, X); ctx.add("Bip001 L Hand", wrist.ly or 0, Y); ctx.add("Bip001 L Hand", wrist.lz or 0, Z)
            end
        end,
    }
end
local function curDir(k, f) return AnimProfiles.Warrior.attackBladeDir(k, f).dir end
local function flatFwd(f) return Vector3(f.x,0,f.z):Normalized() end
local function pitchFwd(f, deg) local r=math.rad(deg); return Vector3(f.x*math.cos(r),math.sin(r),f.z*math.cos(r)):Normalized() end

local start=40; local STEP=13
local function runCase(i, tag, k, dirFn, blend, wrist)
    local a=start+(i-1)*STEP; local b=a+STEP-4
    for f=a,b do V.atFrame(f,function()
        local v=Vw(); if not v then return end
        v.action="attack"; v.actionTime=k*0.58
        v.animProfile=makeProfile(k, dirFn, blend, wrist)
    end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local d=BladeDir(v); local f=Facing()
        local fwd=d and (d.x*f.x+d.z*f.z) or 0
        local y=d and d.y or 0
        local lateral=d and math.sqrt(math.max(0,1-fwd*fwd-y*y)) or 0
        local rw=WRot(v,"Bip001 R Hand") or WRot(v,"R_Hand")
        local lw=WRot(v,"Bip001 L Hand") or WRot(v,"L_Hand")
        local fmtq=function(q) return q and string.format("%.2f,%.2f,%.2f,%.2f",q.w,q.x,q.y,q.z) or "nil" end
        print(string.format("[C16] %-16s k=%.2f blend=%.2f | dirFwd=%+.2f dirY=%+.2f lateral=%.2f | rW=%s lW=%s",
            tag,k,blend,fwd,y,lateral,fmtq(rw),fmtq(lw)))
    end)
end

local i=0
-- A组：当前 attackBladeDir 在不同 blend 下的剑方向（起手/下劈）
i=i+1; runCase(i,"A_wind_b032",0.11,curDir,0.32,nil)
i=i+1; runCase(i,"A_wind_b100",0.11,curDir,1.00,nil)
i=i+1; runCase(i,"A_bottom_b032",0.79,curDir,0.32,nil)
i=i+1; runCase(i,"A_bottom_b100",0.79,curDir,1.00,nil)
-- B组：blend=1 + dir 明确为 facing±pitch（正前/前上/前下）
i=i+1; runCase(i,"B_wind_flat",0.11,function(k,f) return flatFwd(f) end,1.00,nil)
i=i+1; runCase(i,"B_wind_up20",0.11,function(k,f) return pitchFwd(f,20) end,1.00,nil)
i=i+1; runCase(i,"B_bottom_down35",0.79,function(k,f) return pitchFwd(f,-35) end,1.00,nil)
-- C组：手腕 local 旋转对剑方向是否破坏（blend=1 应不破坏）+ worldRot 对称性
i=i+1; runCase(i,"C_wind_wristX30",0.11,function(k,f) return pitchFwd(f,20) end,1.00,{rx=30,lx=30})
i=i+1; runCase(i,"C_wind_wristY30",0.11,function(k,f) return pitchFwd(f,20) end,1.00,{ry=30,ly=-30})
i=i+1; runCase(i,"C_bottom_wristX30",0.79,function(k,f) return pitchFwd(f,-35) end,1.00,{rx=30,lx=30})
-- D组：手腕旋转 + 低 blend（观察收势/非攻击时手腕对 idle 剑方向的影响）
i=i+1; runCase(i,"D_wind_wristX30_b032",0.11,curDir,0.32,{rx=30,lx=30})

V.atFrame(start+i*STEP+4,function() V.assert(Vw()~=nil,"view exists at calib end") end)
