-- 本地 preview validate 专用断言脚本（不参与游戏启动，只有 --validate-test 才加载）。
local AppState = require("Game.App.AppState")

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

-- 挥砍中段截图，便于看剑是否跟手。
V.atFrame(340, function()
    if _G.DebugPlayAction then _G.DebugPlayAction("attack") end
end)

V.atFrame(380, function()
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    V.assert(player ~= nil, "Player node exists in battle scene")
    local socket = player and player:GetChild("WeaponSocket_MainHand", true) or nil
    V.assert(socket ~= nil, "WeaponSocket_MainHand exists under R_Hand bone")
    local mount = socket and socket:GetChild("WeaponMount", false) or nil
    V.assert(mount ~= nil, "WeaponMount exists under socket")
    local blade = mount and mount:GetChild("Blade", true) or nil
    V.assert(blade ~= nil, "procedural sword Blade part attached to mount")
    if socket and blade then
        print(string.format("[WeaponValidate] socket=(%.3f,%.3f,%.3f) blade=(%.3f,%.3f,%.3f)",
            socket.worldPosition.x, socket.worldPosition.y, socket.worldPosition.z,
            blade.worldPosition.x, blade.worldPosition.y, blade.worldPosition.z))
    end
end)
