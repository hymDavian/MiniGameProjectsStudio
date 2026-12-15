-- 本地 preview validate 专用：ENG-005 剑尖方向 / bone-local 旋转求解探针。
local AppState = require("Game.App.AppState")

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

V.atFrame(300, function()
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    V.assert(player ~= nil, "Player exists")
    if not player then return end

    local modelNode = player:GetChild("ModelRoot", false) or player
    local am = modelNode:GetComponent("AnimatedModel")
    local sk = am and am:GetSkeleton() or nil
    local socket = player:GetChild("WeaponSocket_MainHand", true)
    local blade = socket and socket:GetChild("Blade", true) or nil
    V.assert(sk ~= nil and socket ~= nil and blade ~= nil, "sword chain exists")
    if not sk or not socket or not blade then return end

    local sp, bp = socket.worldPosition, blade.worldPosition
    local dx, dy, dz = bp.x - sp.x, bp.y - sp.y, bp.z - sp.z
    local len = math.sqrt(dx * dx + dy * dy + dz * dz)
    print(string.format("[SwordProbe] socket=(%.3f,%.3f,%.3f) blade=(%.3f,%.3f,%.3f)",
        sp.x, sp.y, sp.z, bp.x, bp.y, bp.z))
    print(string.format("[SwordProbe] current dir=(%.3f,%.3f,%.3f) len=%.3f",
        dx / len, dy / len, dz / len, len))

    local facing = player.worldDirection
    print(string.format("[SwordProbe] player worldDirection=(%.3f,%.3f,%.3f)",
        facing.x, facing.y, facing.z))

    local bone = sk:GetBone("R_Hand")
    local boneNode = bone and bone.node or nil
    if not boneNode then return end
    local qBone = boneNode:GetWorldRotation()
    local euler = qBone:EulerAngles()
    print(string.format("[SwordProbe] R_Hand worldEuler=(%.1f,%.1f,%.1f)",
        euler.x, euler.y, euler.z))

    -- 目标：朝角色前方、略微上翘。facing 是水平单位向量。
    local desired = Vector3(facing.x * 0.92, 0.38, facing.z * 0.92):Normalized()
    print(string.format("[SwordProbe] desired world dir=(%.3f,%.3f,%.3f)",
        desired.x, desired.y, desired.z))

    local ok, localDesired = pcall(function() return qBone:Inverse() * desired end)
    if ok and localDesired then
        local q = Quaternion(Vector3(0, 1, 0), localDesired:Normalized())
        -- 引擎 Quaternion:Angle() 返回度数（实测：w=0.642 时返回 100.121）。
        local deg = q:Angle()
        local axis = q:Axis()
        print(string.format("[SwordProbe] q=(%.3f,%.3f,%.3f,%.3f) angleDeg=%.3f",
            q.w, q.x, q.y, q.z, deg))
        print(string.format("[SwordProbe] SOLVED bone-local rotDeg=%.2f axis=(%.3f,%.3f,%.3f)",
            deg, axis.x, axis.y, axis.z))
    else
        print("[SwordProbe] local transform failed: " .. tostring(localDesired))
    end
end)
