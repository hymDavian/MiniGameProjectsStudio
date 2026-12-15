-- ENG-007 诊断探针（不参与游戏启动）：实测走路仰头与下劈瞬移的根因。
-- 前半：idle vs run 下 Head/Neck/Spine1 的世界旋转 pitch；
-- 后半：攻击全程逐帧采样 actionK / 右臂角度 / 剑尖世界位置。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")

V.atFrame(2, function() AppState.EnterBattle("m01") end)

local function Bone(view, bip, real)
    return (view and view.bones and view.bones[bip]) or (view and view.bones and view.bones[real]) or nil
end

-- 取骨骼世界旋转的 Euler（pitch=x, yaw=y, roll=z），多重 API 兜底。
local function WorldEuler(node)
    if not node then return nil end
    local r
    local ok = pcall(function() r = node:GetWorldTransform():Rotation() end)
    if not ok or not r then
        ok = pcall(function() r = node.worldRotation end)
    end
    if not ok or not r then return nil end
    local e = r:EulerAngles()
    return e.x, e.y, e.z
end

local function LocalX(node)
    if not node then return nil end
    return node.rotation:EulerAngles().x
end

-- 用世界旋转四元数旋转局部前向(+Z)，取 y 分量：>0 仰头，<0 低头。
local function WorldForwardY(node)
    if not node then return nil end
    local ok, q = pcall(function() return node:GetWorldTransform():Rotation() end)
    if not ok or not q then return nil end
    local ok2, v = pcall(function() return q * Vector3(0, 0, 1) end)
    if not ok2 or not v then return nil end
    return v.y
end

local function Snapshot(tag)
    local v = Player.GetView()
    if not v then return end
    local h = Bone(v, "Bip001 Head", "Head")
    local n = Bone(v, "Bip001 Neck", "NeckTwist02")
    local s1 = Bone(v, "Bip001 Spine1", "Spine02")
    local sp = Bone(v, "Bip001 Spine", "Spine01")
    local function F(a, b, c) return string.format("%7.2f/%7.2f/%7.2f", a or 0, b or 0, c or 0) end
    local hx, hy, hz = WorldEuler(h and h.node)
    local nx, ny, nz = WorldEuler(n and n.node)
    local sx, sy, sz = WorldEuler(s1 and s1.node)
    local px, py, pz = WorldEuler(sp and sp.node)
    local d = Player.GetLocomotionDebug()
    print("[PITCH] " .. tag .. " loco=" .. string.format("%.2f", d.loco)
        .. " HeadW=" .. F(hx, hy, hz)
        .. " NeckW=" .. F(nx, ny, nz)
        .. " Spine1W=" .. F(sx, sy, sz)
        .. " SpineW=" .. F(px, py, pz))
    local function FY(node)
        local y = WorldForwardY(node and node.node)
        return y and string.format("%+.3f", y) or "nil"
    end
    print("[FWDY] " .. tag .. " headFwdY=" .. FY(h) .. " neckFwdY=" .. FY(n)
        .. " spine1FwdY=" .. FY(s1) .. " spineFwdY=" .. FY(sp))
end

-- ---------- 头部：idle vs run ----------
V.atFrame(210, function() Snapshot("IDLE") end)
for f = 240, 285 do V.atFrame(f, function() Player.SetMoveInput(0, -1) end) end
V.atFrame(280, function() Snapshot("RUN") end)
V.atFrame(286, function() Player.SetMoveInput(0, 0) end)

-- ---------- 下劈：逐帧轨迹 ----------
V.atFrame(310, function()
    local v = Player.GetView()
    if v then v:PlayAction("attack") end
end)
local prevK, prevArm = nil, nil
for f = 311, 350 do
    V.atFrame(f, function()
        local v = Player.GetView()
        if not v then return end
        local atkDur = (v.animProfile and v.animProfile.attackTime) or 0.45
        local k = v.action and (v.actionTime / atkDur) or -1
        local scene = V.scene()
        local player = scene and scene:GetChild("Player", true) or nil
        local blade = player and player:GetChild("Blade", true) or nil
        local bp = blade and blade.worldPosition or nil
        local ru = Bone(v, "Bip001 R UpperArm", "R_Upperarm")
        local armX = LocalX(ru and ru.node)
        local dk = (prevK and k >= 0) and (k - prevK) or 0
        local dArm = (prevArm and armX) and math.abs(armX - prevArm) or 0
        if k >= 0 and k <= 1 then
            print(string.format("[ATK] k=%.3f armX=%7.2f dArm=%6.2f dK=%.3f blade=(%.2f,%.2f,%.2f)",
                k, armX or 0, dArm, dk, bp and bp.x or 0, bp and bp.y or 0, bp and bp.z or 0))
        end
        prevK, prevArm = k, armX
    end)
end
V.atFrame(360, function() V.assert(Player.GetView() ~= nil, "view exists") end)
