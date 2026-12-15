-- ENG-015 五点截图取证：按 k 参数由 CLI --validate-test 传参不便，故单文件按 targetK 生成五份。
-- 本脚本读全局 TARGET_K（由 -validate-test 无法传参）→ 默认从文件名后缀解析；实际用
-- 五个独立薄封装脚本调用。这里实现 capture 逻辑本体，供各 k 脚本 require 后调用。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local FollowCamera = require("Game.Battle.FollowCamera")

local M = {}
function M.Run(TAG, TARGET_K)
    local SHOT_FRAME, END_FRAME = 900, 1000
    V.atFrame(2, function() AppState.EnterBattle("m01") end)
    local function PushIn()
        local cam = FollowCamera.GetCamera(); local node = cam and cam.node or nil
        local player = Player.GetNode()
        if not node or not player then return end
        local look = player.worldPosition + Vector3(0, 1.15, 0)
        node.position = look + Vector3(-4.0, 1.5, 3.6)
        node:LookAt(look, Vector3.UP)
    end
    FollowCamera.Update = function(dt) PushIn() end
    local function WPos(v,n) local e=v and v.bones and v.bones[n]; local node=e and e.node; return node and node:GetWorldPosition() or nil end
    for f = 40, END_FRAME do
        V.atFrame(f, function()
            local v = Player.GetView()
            if v then
                local dur = (v.animProfile and v.animProfile.attackTime) or 0.58
                v.action = "attack"; v.actionTime = TARGET_K * dur
                if f == SHOT_FRAME or f == SHOT_FRAME + 1 then
                    local rh = WPos(v,"Bip001 R Hand") or WPos(v,"R_Hand")
                    local head = WPos(v,"Bip001 Head") or WPos(v,"Head")
                    print(string.format("[ENGCAP015] tag=%s shotFrame=%d logFrame=%d action=%s actionK=%.4f rWristY=%.3f headY=%.3f handUp=%+.3f",
                        TAG, SHOT_FRAME, f, tostring(v.action), v.actionTime/dur,
                        rh and rh.y or 0, head and head.y or 0, rh and head and (rh.y-head.y) or 0))
                end
            end
            PushIn()
        end)
    end
    V.atFrame(END_FRAME, function() V.assert(Player.GetView()~=nil, "view exists at capture end") end)
end
return M
