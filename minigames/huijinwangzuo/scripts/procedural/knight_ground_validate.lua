-- 本地 preview validate 专用：ENG-004 脚底贴地断言（不参与游戏启动）。
local AppState = require("Game.App.AppState")
local Terrain = require("Game.Battle.Terrain")

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

V.atFrame(300, function()
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    V.assert(player ~= nil, "Player exists")
    if not player then return end

    local pp = player.worldPosition
    local ground = Terrain.HeightAt(pp.x, pp.z)
    local modelNode = player:GetChild("ModelRoot", false) or player
    local am = modelNode:GetComponent("AnimatedModel")
    local sk = am and am:GetSkeleton() or nil
    V.assert(sk ~= nil, "Player model skeleton exists")
    if not sk then return end

    local maxDelta = 0
    for _, name in ipairs({ "L_ToeBase", "R_ToeBase", "L_Foot", "R_Foot" }) do
        local bone = sk:GetBone(name)
        local node = bone and bone.node or nil
        if node then
            local y = node.worldPosition.y
            local d = math.abs(y - ground)
            if d > maxDelta then maxDelta = d end
            print(string.format("[GroundValidate] %s y=%.3f terrain=%.3f delta=%.3f", name, y, ground, y - ground))
        end
    end
    V.assert(maxDelta < 0.05, "player feet within 0.05m of rendered terrain")

    local follower = scene and scene:GetChild("Follower0", true) or nil
    if follower then
        local fp = follower.worldPosition
        print(string.format("[GroundValidate] Follower0 y=%.3f terrain=%.3f delta=%.3f",
            fp.y, Terrain.HeightAt(fp.x, fp.z), fp.y - Terrain.HeightAt(fp.x, fp.z)))
    end
end)
