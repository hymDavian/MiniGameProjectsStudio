-- 本地 preview validate 专用：ENG-004 悬空根因探针（不参与游戏启动）。
local AppState = require("Game.App.AppState")
local Terrain = require("Game.Battle.Terrain")

local NEW_MDL = "model/3472114a2e8d4103bac3e35f9d54d74d/Meshes/rig-1-f90af34e-67d9-46ef-81ec-635762ddf0c3.mdl"
local OLD_MDL = "model/d45ebc9fceeb4e419d44e08fd940796b/Meshes/rig-1-7becc17b-24bf-4adf-9bdb-960bc2910d56.mdl"
local FOOT_BONES = { "Root", "Hip", "L_Foot", "R_Foot", "L_ToeBase", "R_ToeBase" }

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

local function DumpBindPose(label, path)
    local model = cache:GetResource("Model", path)
    if not model then
        print("[GroundProbe] " .. label .. " model load FAILED")
        return
    end
    local bbox = model.boundingBox
    if bbox then
        local mn, mx = bbox.min, bbox.max
        print(string.format("[GroundProbe] %s bbox minY=%.3f maxY=%.3f", label, mn.y, mx.y))
    end
    local sk = model:GetSkeleton()
    if not sk then return end
    for _, name in ipairs(FOOT_BONES) do
        local bone = sk:GetBone(name)
        if bone then
            local p = bone.initialPosition
            print(string.format("[GroundProbe] %s bind %s y=%.3f", label, name, p.y))
        else
            print("[GroundProbe] " .. label .. " bind " .. name .. " MISSING")
        end
    end
end

V.atFrame(3, function()
    DumpBindPose("NEW", NEW_MDL)
    DumpBindPose("OLD", OLD_MDL)
end)

V.atFrame(380, function()
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    V.assert(player ~= nil, "Player exists")
    if not player then return end

    local pp = player.worldPosition
    local ground = Terrain.HeightAt(pp.x, pp.z)
    local ps = player.scale
    print(string.format("[GroundProbe] Player worldY=%.3f scale=(%.3f,%.3f,%.3f) terrainAtPlayer=%.3f delta=%.3f",
        pp.y, ps.x, ps.y, ps.z, ground, pp.y - ground))

    local modelNode = player:GetChild("ModelRoot", false) or player
    local am = modelNode:GetComponent("AnimatedModel")
    local sk = am and am:GetSkeleton() or nil
    if sk then
        for _, name in ipairs(FOOT_BONES) do
            local bone = sk:GetBone(name)
            local node = bone and bone.node or nil
            if node then
                local p = node.worldPosition
                print(string.format("[GroundProbe] runtime %s worldY=%.3f deltaFromPlayer=%.3f deltaFromTerrain=%.3f",
                    name, p.y, p.y - pp.y, p.y - ground))
            end
        end
    end

    if scene then
        local nodes = scene:GetChildrenWithComponent("AnimatedModel", true)
        for _, n in ipairs(nodes or {}) do
            local a = n:GetComponent("AnimatedModel")
            local pos = n.parent and n.parent.worldPosition or n.worldPosition
            local modelName = "nil"
            if a and a.model then
                local ok, nm = pcall(function() return a.model.name end)
                if ok then modelName = tostring(nm) end
            end
            print(string.format("[GroundProbe] AM node=%s pos=(%.3f,%.3f,%.3f) terrain=%.3f model=%s",
                tostring(n.parent and n.parent.name or n.name), pos.x, pos.y, pos.z, Terrain.HeightAt(pos.x, pos.z), modelName))
        end
    end
end)
