-- ENG-006 剑挥砍有效性探针：实测蓄力顶点 vs 下劈末段，剑尖/手骨世界位移
-- 与骨骼真实旋转量（四元数夹角，规避 Euler gimbal）。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")

V.atFrame(2, function() AppState.EnterBattle("m01") end)

local function QuatAngleDeg(bone)
    if not bone then return nil end
    local r, i = bone.node.rotation, bone.initialRotation
    local d = r.w * i.w + r.x * i.x + r.y * i.y + r.z * i.z
    if d < -1 then d = -1 elseif d > 1 then d = 1 end
    return math.deg(2 * math.acos(math.abs(d)))
end

local function Snapshot(label)
    local v = Player.GetView()
    if not v then return end
    local scene = V.scene()
    local player = scene and scene:GetChild("Player", true) or nil
    local blade = player and player:GetChild("Blade", true) or nil
    local mount = player and player:GetChild("WeaponMount", true) or nil
    local rHand = v.bones["Bip001 R Hand"] or v.bones["R_Hand"]
    local rUpper = v.bones["Bip001 R UpperArm"] or v.bones["R_Upperarm"]
    local spine = v.bones["Bip001 Spine"] or v.bones["Spine01"]
    local function wp(n)
        if not n then return nil end
        local p = n.worldPosition
        return "(" .. string.format("%.3f", p.x) .. "," .. string.format("%.3f", p.y)
            .. "," .. string.format("%.3f", p.z) .. ")"
    end
    print(string.format("[SWPROBE] %s action=%s actionTime=%.3f blade=%s mount=%s rHand=%s | rUpperQ=%.1f spineQ=%.1f",
        label, tostring(v.action), v.actionTime,
        wp(blade) or "nil", wp(mount) or "nil", wp(rHand and rHand.node) or "nil",
        QuatAngleDeg(rUpper) or -1, QuatAngleDeg(spine) or -1))
end

-- 蓄力顶点：每帧钉住 k=0.30
for f = 300, 330 do
    V.atFrame(f, function()
        local v = Player.GetView()
        if v then v.action = "attack"; v.actionTime = 0.30 * 0.45 end
        if f == 328 then Snapshot("WINDUP") end
    end)
end
-- 下劈末段：每帧钉住 k=0.72
for f = 340, 370 do
    V.atFrame(f, function()
        local v = Player.GetView()
        if v then v.action = "attack"; v.actionTime = 0.72 * 0.45 end
        if f == 368 then Snapshot("STRIKE") end
    end)
end
V.atFrame(380, function() V.assert(Player.GetView() ~= nil, "view exists") end)
