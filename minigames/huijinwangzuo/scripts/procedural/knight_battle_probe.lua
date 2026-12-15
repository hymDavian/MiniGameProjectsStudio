-- 本地 preview validate 专用：ENG-003 新骑士实机变换探针（不参与游戏启动）。
local AppState = require("Game.App.AppState")

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

V.atFrame(380, function()
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    V.assert(player ~= nil, "Player node exists")
    if not player then return end
    local p = player.worldPosition
    print(string.format("[KnightProbe] Player world=(%.3f,%.3f,%.3f)", p.x, p.y, p.z))

    local modelNode = player:GetChild("ModelRoot", false) or player
    local am = modelNode:GetComponent("AnimatedModel")
    if am then
        local okName, name = pcall(function() return am.model and am.model.name or nil end)
        print("[KnightProbe] Player AnimatedModel=" .. tostring(okName and name or am.model))
        local sk = am:GetSkeleton()
        print("[KnightProbe] Player numBones=" .. tostring(sk and sk.numBones or nil))
    end

    if _G.DebugSocketInfo then
        local info = _G.DebugSocketInfo()
        if info then
            local b = info.boneWorld or {}
            local s = info.socketWorld or {}
            local m = info.mountWorld or {}
            print(string.format(
                "[KnightProbe] weapon=%s bone=%s boneW=(%.3f,%.3f,%.3f) socketW=(%.3f,%.3f,%.3f) mountW=(%.3f,%.3f,%.3f)",
                tostring(info.weaponId), tostring(info.bone),
                b[1] or -999, b[2] or -999, b[3] or -999,
                s[1] or -999, s[2] or -999, s[3] or -999,
                m[1] or -999, m[2] or -999, m[3] or -999))
        end
    end
end)
