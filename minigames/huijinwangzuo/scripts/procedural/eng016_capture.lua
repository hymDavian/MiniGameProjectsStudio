-- ENG-016 四点截图本体，供薄封装传 TAG/TARGET_K 调用。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local FollowCamera = require("Game.Battle.FollowCamera")
local M = {}
function M.Run(TAG, TARGET_K)
    local SHOT_FRAME, END_FRAME = 900, 1000
    V.atFrame(2, function() AppState.EnterBattle("m01") end)
    local function PushIn()
        local cam=FollowCamera.GetCamera(); local node=cam and cam.node or nil
        local player=Player.GetNode(); if not node or not player then return end
        local look=player.worldPosition+Vector3(0,1.15,0)
        node.position=look+Vector3(-4.0,1.5,3.6); node:LookAt(look,Vector3.UP)
    end
    FollowCamera.Update=function(dt) PushIn() end
    local function WPos(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldPosition() or nil end
    local function BladeDir(v)
        local s=v and v.socket; local b=s and s:GetChild("Blade",true)
        local sp=s and s:GetWorldPosition(); local bp=b and b:GetWorldPosition()
        if not sp or not bp then return nil end
        local d=Vector3(bp.x-sp.x,bp.y-sp.y,bp.z-sp.z)
        if d:Length()>0.0001 then d=d:Normalized() end
        return d
    end
    for f=40,END_FRAME do
        V.atFrame(f,function()
            local v=Player.GetView()
            if v then
                local dur=(v.animProfile and v.animProfile.attackTime) or 0.58
                v.action="attack"; v.actionTime=TARGET_K*dur
                if f==SHOT_FRAME or f==SHOT_FRAME+1 then
                    local d=BladeDir(v); local fo=Player.GetFacing()
                    local rh=WPos(v,"Bip001 R Hand") or WPos(v,"R_Hand")
                    local head=WPos(v,"Bip001 Head") or WPos(v,"Head")
                    print(string.format("[ENGCAP016] tag=%s shotFrame=%d logFrame=%d action=%s k=%.4f dirFwd=%+.2f dirY=%+.2f lateral=%.2f handUp=%+.2f",
                        TAG,SHOT_FRAME,f,tostring(v.action),v.actionTime/dur,
                        d and (d.x*fo.x+d.z*fo.z) or 0, d and d.y or 0,
                        d and math.sqrt(math.max(0,1-(d.x*fo.x+d.z*fo.z)^2-d.y*d.y)) or 0,
                        rh and head and (rh.y-head.y) or 0))
                end
            end
            PushIn()
        end)
    end
    V.atFrame(END_FRAME,function() V.assert(Player.GetView()~=nil,"view exists at end") end)
end
return M
