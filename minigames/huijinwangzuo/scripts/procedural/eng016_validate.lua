-- ENG-016 正式验证：真实攻击驱动到四点，核对剑朝正前/手腕/ENG-015 手位保留/非攻击回退。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local AnimKeyframes = require("Game.Data.AnimKeyframes")
V.atFrame(2, function()
    -- ENG-028 夹具隔离：本脚本验证「纯程序化攻击曲线基线」。
    -- 固定资产 overlay（AnimKeyframesPreset 的 hero_knight.attack，3 帧）是正式游戏的
    -- 预期效果，由 ENG-026/027 的固定资产与关键帧验证覆盖；这里先清掉运行时内存 ById
    -- 中的该 action，让采样只测 AnimProfiles 曲线与剑方向。Clear 不写文件，preset 源文件不变。
    AnimKeyframes.Clear("hero_knight", "attack")
    AppState.EnterBattle("m01")
end)
local function Vw() return Player.GetView() end
local function WPos(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldPosition() or nil end
local function WRot(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldRotation() or nil end
local function BladeDir(v)
    local s=v and v.socket; local b=s and s:GetChild("Blade",true)
    local sp=s and s:GetWorldPosition(); local bp=b and b:GetWorldPosition()
    if not sp or not bp then return nil end
    local d=Vector3(bp.x-sp.x,bp.y-sp.y,bp.z-sp.z)
    if d:Length()>0.0001 then d=d:Normalized() end
    return d
end
local points={{tag="wind",k=0.11},{tag="hold",k=0.34},{tag="strike",k=0.62},{tag="bottom",k=0.79}}
local start=40; local STEP=16; local R={}
for i,p in ipairs(points) do
    local a=start+(i-1)*STEP; local b=a+STEP-4
    for f=a,b do V.atFrame(f,function()
        local v=Vw(); if not v then return end
        local dur=(v.animProfile and v.animProfile.attackTime) or 0.58
        v.action="attack"; v.actionTime=p.k*dur
    end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local d=BladeDir(v); local f=Player.GetFacing()
        local rh=WPos(v,"Bip001 R Hand") or WPos(v,"R_Hand")
        local head=WPos(v,"Bip001 Head") or WPos(v,"Head")
        local rw=WRot(v,"Bip001 R Hand") or WRot(v,"R_Hand")
        local r={tag=p.tag,k=p.k,
            fwd=d and (d.x*f.x+d.z*f.z) or 0,
            y=d and d.y or 0,
            lateral=d and math.sqrt(math.max(0,1-(d.x*f.x+d.z*f.z)^2-d.y*d.y)) or 0,
            up=rh and head and (rh.y-head.y) or 0,
            rw=rw and string.format("%.2f,%.2f,%.2f,%.2f",rw.w,rw.x,rw.y,rw.z) or "nil"}
        R[p.tag]=r
        print(string.format("[C16V] %-7s k=%.2f dirFwd=%+.2f dirY=%+.2f lateral=%.2f handUp=%+.2f rW=%s",
            r.tag,r.k,r.fwd,r.y,r.lateral,r.up,r.rw))
    end)
end

-- 非攻击态：回退 idle，剑应仍朝前上（ENG-005 常量），手腕无驱动污染
local idleFrame=start+#points*STEP+2
V.atFrame(idleFrame,function()
    local v=Vw(); if not v then return end
    v.action=nil; v.actionTime=0
end)
V.atFrame(idleFrame+4,function()
    local v=Vw(); if not v then return end
    local d=BladeDir(v); local f=Player.GetFacing()
    local fwd=d and (d.x*f.x+d.z*f.z) or 0
    print(string.format("[C16V] idle dirFwd=%+.2f dirY=%+.2f",fwd,d and d.y or 0))
    R.idle={fwd=fwd,y=d and d.y or 0}
end)

local chk=idleFrame+8
V.atFrame(chk,function()
    local w,h,s,b=R.wind,R.hold,R.strike,R.bottom
    V.assert(w and h and s and b and R.idle,"all points sampled")
    -- 剑朝正前：起手/蓄力/下劈/劈底 lateral 都要小（<0.25），dirFwd 主导（>0.5）
    V.assert(w.lateral<0.25 and w.fwd>0.5,"wind blade points forward, not down/side")
    V.assert(h.lateral<0.25 and h.fwd>0.5,"hold blade points forward")
    V.assert(s.lateral<0.25 and s.fwd>0.5,"strike blade points forward")
    V.assert(b.lateral<0.25 and b.fwd>0.5,"bottom blade points forward, not sideways")
    -- 起手不朝下：dirY>=0
    V.assert(w.y>=-0.05,"wind blade not pointing down")
    -- 下劈朝前下：dirY<0
    V.assert(b.y<-0.2,"bottom blade points forward-down")
    -- ENG-015 手位保留：起手手在头侧、劈底手在头下（不许回退）
    V.assert(w.up>=-0.16 and w.up<=0.16,"ENG-015 wind hand height preserved")
    V.assert(b.up<=-0.20,"ENG-015 bottom hand low preserved")
    -- 非攻击回退 idle：剑朝前上（ENG-005 常量 dirFwd>0.5, dirY>=0）
    V.assert(R.idle.fwd>0.5 and R.idle.y>=-0.05,"idle blade back to ENG-005 forward-up")
    print("[C16V] ALL ENG-016 ASSERTIONS PASSED")
end)
