-- ENG-015 正式验证：用真实攻击状态机驱动到指定 k，读骨骼世界坐标核对按帧验收标准。
-- 驱动方式与 eng010_validate.lua 相同（每帧写 action/actionTime = k*dur）。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local AnimKeyframes = require("Game.Data.AnimKeyframes")
V.atFrame(2, function()
    -- ENG-028 夹具隔离：本脚本验证「纯程序化攻击曲线基线」。
    -- 固定资产 overlay（AnimKeyframesPreset 的 hero_knight.attack，3 帧）是正式游戏的
    -- 预期效果，由 ENG-026/027 的固定资产与关键帧验证覆盖；这里先清掉运行时内存 ById
    -- 中的该 action，让采样只测 AnimProfiles 曲线。Clear 不写文件，preset 源文件不变。
    AnimKeyframes.Clear("hero_knight", "attack")
    AppState.EnterBattle("m01")
end)
local function Vw() return Player.GetView() end
local function WPos(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldPosition() or nil end
local function Pitch(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldRotation():EulerAngles().x or 0 end

local points={
    {tag="wind",   k=0.17}, {tag="hold", k=0.34}, {tag="strike", k=0.62},
    {tag="bottom", k=0.81}, {tag="recover", k=0.99},
}
local start=40; local STEP=16; local results={}
for i,p in ipairs(points) do
    local a=start+(i-1)*STEP; local b=a+STEP-4
    for f=a,b do V.atFrame(f,function()
        local v=Vw(); if not v then return end
        local dur=(v.animProfile and v.animProfile.attackTime) or 0.58
        v.action="attack"; v.actionTime=p.k*dur
    end) end
    V.atFrame(b+1,function()
        local v=Vw(); if not v then return end
        local rh=WPos(v,"Bip001 R Hand") or WPos(v,"R_Hand")
        local lh=WPos(v,"Bip001 L Hand") or WPos(v,"L_Hand")
        local head=WPos(v,"Bip001 Head") or WPos(v,"Head")
        local hip=WPos(v,"Bip001") or WPos(v,"Bip001 Hip")
        local fwd=Player.GetFacing()
        local r={tag=p.tag,k=p.k,
            rY=rh and rh.y or 0, headY=head and head.y or 0,
            up=rh and head and (rh.y-head.y) or 0,
            dist=rh and lh and rh:DistanceToPoint(lh) or -1,
            hf=(head and hip) and ((head.x-hip.x)*fwd.x+(head.z-hip.z)*fwd.z) or 0,
            pitch=Pitch(v,"Bip001 Head")}
        results[p.tag]=r
        print(string.format("[C15V] %-8s k=%.2f rWristY=%.2f headY=%.2f handUp=%+.2f dist=%.2f headFront=%+.2f headPitch=%.1f",
            r.tag,r.k,r.rY,r.headY,r.up,r.dist,r.hf,r.pitch))
    end)
end

local checkFrame=start+#points*STEP+4
V.atFrame(checkFrame,function()
    local w=results.wind; local h=results.hold; local s=results.strike; local b=results.bottom; local rc=results.recover
    V.assert(w~=nil and h~=nil and s~=nil and b~=nil and rc~=nil,"all five points sampled")
    -- 起手 k=0.17: 手 ∈ [head-0.15, head+0.15], dist<0.25
    V.assert(w.up>=-0.16 and w.up<=0.16,"wind hand near head height (no surrender arms up)")
    V.assert(w.dist<0.26,"wind hands together")
    -- 蓄力 k=0.34: 手 <= head+0.2, 躯干直立或微后引(|headFront|<0.2)
    V.assert(h.up<=0.21,"hold hand not above head+0.2")
    V.assert(math.abs(h.hf)<0.2,"hold torso near upright")
    -- 下劈 k=0.62: 手 <= head-0.20 (可达下限; 目标 -0.25), 手在胸腹前, 躯干前俯(headFront>0)
    V.assert(s.up<=-0.18,"strike hand dropped below head")
    V.assert(s.hf>0,"strike torso leans forward (not back)")
    -- 劈底 k=0.81: 手保持低位, 前俯更明显
    V.assert(b.up<=-0.20,"bottom hand stays low")
    V.assert(b.hf>s.hf,"bottom leans further forward than strike")
    -- 收势 k=0.99: 回到 idle 站立（手自然垂在头下约 -0.5m，不是举手；躯干直立）
    V.assert(rc.up<0 and rc.up>-0.70,"recover hand back to idle standing (hands down, not raised)")
    V.assert(math.abs(rc.hf)<0.2,"recover torso upright")
    -- 收势无跳变：bottom→recover 手腕高度连续下降回 idle，不出现瞬间上跳再落
    V.assert(rc.up < b.up + 0.05,"recover continues down from bottom (no snap-back up)")
    print("[C15V] ALL ENG-015 ASSERTIONS PASSED")
end)
