-- 本地 preview validate 专用：ENG-004 同深度并排视觉验收（不参与游戏启动）。
-- 仅在本验证脚本里把 Player 临时放到 Follower0 旁边，消除前后透视差；不改游戏逻辑。
local AppState = require("Game.App.AppState")
local Terrain = require("Game.Battle.Terrain")

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

V.atFrame(250, function()
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    local follower = scene and scene:GetChild("Follower0", true) or nil
    V.assert(player ~= nil and follower ~= nil, "Player and Follower0 exist")
    if not player or not follower then return end
    -- 把随从移到玩家出生平地旁，只用于验证截图；不改游戏逻辑。
    local pp = player.worldPosition
    local nx, nz = pp.x - 0.3, pp.z
    follower.position = Vector3(nx, Terrain.HeightAt(nx, nz), nz)
    print(string.format("[SideBySide] moved Follower0 to (%.3f,%.3f,%.3f)", nx, Terrain.HeightAt(nx, nz), nz))
end)

V.atFrame(320, function()
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    local follower = scene and scene:GetChild("Follower0", true) or nil
    if not player or not follower then return end
    local pp, fp = player.worldPosition, follower.worldPosition
    print(string.format("[SideBySide] Player=(%.3f,%.3f,%.3f) terrain=%.3f",
        pp.x, pp.y, pp.z, Terrain.HeightAt(pp.x, pp.z)))
    print(string.format("[SideBySide] Follower0=(%.3f,%.3f,%.3f) terrain=%.3f",
        fp.x, fp.y, fp.z, Terrain.HeightAt(fp.x, fp.z)))
    local modelNode = player:GetChild("ModelRoot", false) or player
    local am = modelNode:GetComponent("AnimatedModel")
    local sk = am and am:GetSkeleton() or nil
    local okBB, bb = pcall(function() return am and am.boundingBox or nil end)
    if okBB and bb then
        print(string.format("[SideBySide] Player mesh bbox worldY min=%.3f max=%.3f",
            bb.min.y, bb.max.y))
    end
    local camNodes = scene and scene:GetChildrenWithComponent("Camera", true) or {}
    local cam = camNodes[1] and camNodes[1]:GetComponent("Camera") or nil
    if sk then
        local bone = sk:GetBone("L_ToeBase")
        local node = bone and bone.node or nil
        if node then
            local wp = node.worldPosition
            local y = wp.y
            print(string.format("[SideBySide] Player toe y=%.3f terrain=%.3f delta=%.3f",
                y, Terrain.HeightAt(pp.x, pp.z), y - Terrain.HeightAt(pp.x, pp.z)))
            if cam then
                local ok, sp = pcall(function() return cam:WorldToScreenPoint(wp) end)
                if ok and sp then
                    print(string.format("[SideBySide] Player toe screen=(%.3f,%.3f)", sp.x, sp.y))
                end
            end
            V.assert(math.abs(y - Terrain.HeightAt(pp.x, pp.z)) < 0.05, "toe near terrain after teleport")
        end
    end
    if cam then
        local ok, sp = pcall(function() return cam:WorldToScreenPoint(fp) end)
        if ok and sp then
            print(string.format("[SideBySide] Follower origin screen=(%.3f,%.3f)", sp.x, sp.y))
        end
        local mwp = modelNode.worldPosition
        local ok2, sp2 = pcall(function() return cam:WorldToScreenPoint(mwp) end)
        if ok2 and sp2 then
            print(string.format("[SideBySide] Mesh bottom screen=(%.3f,%.3f) worldY=%.3f",
                sp2.x, sp2.y, mwp.y))
        end
        local terrainPoint = Vector3(pp.x, Terrain.HeightAt(pp.x, pp.z), pp.z)
        local ok3, sp3 = pcall(function() return cam:WorldToScreenPoint(terrainPoint) end)
        if ok3 and sp3 then
            print(string.format("[SideBySide] Terrain point screen=(%.3f,%.3f)", sp3.x, sp3.y))
        end
    end
end)
