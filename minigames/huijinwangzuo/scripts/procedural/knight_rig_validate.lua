-- 本地 preview validate 专用断言脚本（不参与游戏启动，只有 --validate-test 才加载）。
-- ENG-003：实测 2026-11-27 新骑士 rig 的骨骼名与包围盒，作为 scale/yaw 与挂点接线的证据。
local MODEL_PATH = "model/3472114a2e8d4103bac3e35f9d54d74d/Meshes/rig-1-f90af34e-67d9-46ef-81ec-635762ddf0c3.mdl"
local MATERIAL_PATH = "model/3472114a2e8d4103bac3e35f9d54d74d/Materials/rig-1-f90af34e-67d9-46ef-81ec-635762ddf0c3_00_tripo_material_ffa5c467-db42-4829-82bd-fa0e699827f2.xml"

V.atFrame(2, function()
    local model = cache:GetResource("Model", MODEL_PATH)
    V.assert(model ~= nil, "new knight rig Model resource loads")
    local material = cache:GetResource("Material", MATERIAL_PATH)
    V.assert(material ~= nil, "new knight rig Material resource loads")
    if not model then return end

    local okBBox, bbox = pcall(function() return model.boundingBox end)
    if okBBox and bbox then
        local mn, mx, sz = bbox.min, bbox.max, bbox.size
        print(string.format(
            "[KnightRigValidate] bbox min=(%.3f,%.3f,%.3f) max=(%.3f,%.3f,%.3f) size=(%.3f,%.3f,%.3f)",
            mn.x, mn.y, mn.z, mx.x, mx.y, mx.z, sz.x, sz.y, sz.z))
    else
        print("[KnightRigValidate] model.boundingBox unavailable: " .. tostring(bbox))
    end

    local sk = model:GetSkeleton()
    V.assert(sk ~= nil, "new knight rig has skeleton")
    if not sk then return end
    print("[KnightRigValidate] numBones=" .. tostring(sk.numBones))
    local wanted = {
        "Root", "Hip", "Pelvis",
        "L_Clavicle", "L_Upperarm", "L_Forearm", "L_Hand",
        "R_Clavicle", "R_Upperarm", "R_Forearm", "R_Hand",
        "Spine01", "Spine02", "Head",
    }
    for _, name in ipairs(wanted) do
        local bone = sk:GetBone(name)
        V.assert(bone ~= nil, "bone exists: " .. name)
        if bone then
            print("[KnightRigValidate] bone " .. name .. " index=" .. tostring(bone.index))
        end
    end
end)
