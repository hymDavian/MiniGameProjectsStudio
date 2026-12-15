-- 本地 preview validate 专用：ENG-006 职业化动画量化取证（不参与游戏启动）。
-- 证据分两部分：
--   A) 跑姿对比：同一全速输入下 Warrior(tank) vs Default 的全身参与幅度；
--   B) 攻击三阶段：Warrior 抬剑→停顿→下劈→收势的关键骨骼角度轨迹。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local AnimProfiles = require("Game.Battle.AnimProfiles")

V.atFrame(2, function()
    AppState.EnterBattle("m01")
end)

local function View()
    return Player.GetView()
end

local function ResetPos()
    -- 回到出生平地，避免两段全速跑累积位移跑出地形。
    Player.SetPosition(Vector3(6, 9.0, 24))
end

-- 读取骨骼欧拉角分量 + 相对 bind pose 的夹角（度）。
-- Euler 分量带方向、rel 无符号，两者都记录以规避 ±180 wrap。
local function Angles(view, alias)
    local b = view and view.bones and view.bones[alias]
    if not b or not b.node then return nil end
    local r, i = b.node.rotation, b.initialRotation
    local e = r:EulerAngles()
    local d = r.w * i.w + r.x * i.x + r.y * i.y + r.z * i.z
    if d < -1 then d = -1 elseif d > 1 then d = 1 end
    return e.x, e.y, e.z, math.deg(2 * math.acos(math.abs(d)))
end

-- 多骨骼 min/max 采样器。specs = { {boneAlias, axis}, ... }
local function NewSampler(specs)
    local s = { specs = specs, d = {}, n = 0 }
    for _, sp in ipairs(specs) do s.d[sp[1]] = { mn = 999, mx = -999 } end
    return s
end
local function Sample(s)
    local v = View()
    if not v then return end
    s.n = s.n + 1
    for _, sp in ipairs(s.specs) do
        local x, y, z, rel = Angles(v, sp[1])
        local val = (sp[2] == "x" and x) or (sp[2] == "y" and y)
            or (sp[2] == "z" and z) or rel
        local d = s.d[sp[1]]
        if val then
            if val < d.mn then d.mn = val end
            if val > d.mx then d.mx = val end
        end
    end
end
local function Range(s, alias)
    local d = s.d[alias]
    return d and (d.mx - d.mn) or 0
end
local function Dump(label, s)
    print("[ENG006] " .. label .. " n=" .. s.n)
    for _, sp in ipairs(s.specs) do
        local d = s.d[sp[1]]
        print(string.format("[ENG006]   %-22s %s [%8.2f,%8.2f] pp=%6.2f",
            sp[1], sp[2], d.mn, d.mx, d.mx - d.mn))
    end
end

local RUN_SPECS = {
    { "Bip001 Spine",      "x" },  -- 躯干前倾
    { "Bip001 Spine1",     "x" },
    { "Bip001 L Thigh",    "x" },  -- 腿部前后摆
    { "Bip001 L Calf",     "x" },  -- 小腿折叠
    { "Bip001 L Clavicle", "y" },  -- 肩带扭转
    { "Bip001 L UpperArm", "x" },  -- 手臂大摆
}
local ATK_SPECS = {
    { "Bip001 R UpperArm", "x" },  -- 主挥（抬起→下劈）
    { "Bip001 L UpperArm", "x" },  -- 左手辅助握持
    { "Bip001 R Forearm",  "x" },
    { "Bip001 Spine",      "x" },  -- 腰马合一
    { "Bip001 L Thigh",    "x" },  -- 膝盖微弓
    { "Bip001 L Calf",     "x" },
}

local defaultRun, warriorRun = NewSampler(RUN_SPECS), NewSampler(RUN_SPECS)
local attack = NewSampler(ATK_SPECS)

-- ---------- A1: Default profile 全速跑 ----------
V.atFrame(220, function()
    ResetPos()
    local v = View()
    if v then v.animProfile = AnimProfiles.Default end
    Player.SetMoveInput(0, -1)
end)
for f = 226, 264 do V.atFrame(f, function() Sample(defaultRun) end) end
V.atFrame(266, function()
    Player.SetMoveInput(0, 0)
    Dump("RUN_DEFAULT", defaultRun)
end)

-- ---------- A2: Warrior profile 全速跑 ----------
V.atFrame(280, function()
    ResetPos()
    local v = View()
    if v then v.animProfile = AnimProfiles.Warrior end
    Player.SetMoveInput(0, -1)
end)
for f = 286, 324 do V.atFrame(f, function() Sample(warriorRun) end) end
V.atFrame(326, function()
    Player.SetMoveInput(0, 0)
    Dump("RUN_WARRIOR", warriorRun)
end)

-- ---------- B: Warrior 攻击三阶段轨迹 ----------
-- [ENG-008 验证工具适配] 攻击时长可被调试开关放慢（attackTime 0.58→1.5），
-- 采样窗口按 attackTime 自适应，避免窗口不足导致 Spine 摆幅断言假阳性。
-- 仅调整探针采样帧数，不改任何游戏姿态参数。
local ATK_SAMPLE_FRAMES = math.ceil((AnimProfiles.Warrior.attackTime or 0.45) * 60) + 20
local trace = {}
V.atFrame(360, function()
    ResetPos()
    local v = View()
    if not v then return end
    v.animProfile = AnimProfiles.Warrior
    v:PlayAction("attack")
end)
for f = 361, 360 + ATK_SAMPLE_FRAMES do
    V.atFrame(f, function()
        Sample(attack)
        local v = View()
        if not v then return end
        local atkDur = (v.animProfile and v.animProfile.attackTime) or 0.45
        local k = v.action and (v.actionTime / atkDur) or -1
        local ru = Angles(v, "Bip001 R UpperArm")
        local lu = Angles(v, "Bip001 L UpperArm")
        local sp = Angles(v, "Bip001 Spine")
        local th = Angles(v, "Bip001 L Thigh")
        trace[#trace + 1] = string.format(
            "k=%5.2f rUA.x=%7s lUA.x=%7s spine.x=%7s thigh.x=%7s",
            k, tostring(ru), tostring(lu), tostring(sp), tostring(th))
    end)
end
-- 直接驱动 profile.pose 并捕获它输出的姿态指令，绕开骨架 bind pose / gimbal 对
-- Euler 分量的干扰，精确衡量"蓄力顶点 → 下劈终点"右臂施加的旋转跨度。
local function CaptureArmDeg(actionK, boneName)
    local sum = 0
    local function add(name, deg, axis)
        -- 只统计绕 X 的挥砍主轴；Y/Z 是辅助内收/扭转，会与主轴读数相互抵消。
        if name == boneName and axis and math.abs(axis.x - 1) < 0.001 then
            sum = sum + deg
        end
    end
    local function offset() end
    AnimProfiles.Warrior.pose({
        add = add, offset = offset,
        sinp = 0, breathe = 0, loco = 1, phase = 0, clock = 0, dt = 0.016,
        dead = false, dieK = 0, action = "attack", actionK = actionK,
    })
    return sum
end

V.atFrame(362 + ATK_SAMPLE_FRAMES, function()
    Dump("ATTACK_WARRIOR", attack)
    for i = 1, #trace do print("[ENG006] TRACE " .. trace[i]) end

    local rWind = CaptureArmDeg(0.20, "Bip001 R UpperArm")
    local rStrike = CaptureArmDeg(0.70, "Bip001 R UpperArm")
    local lWind = CaptureArmDeg(0.20, "Bip001 L UpperArm")
    local lStrike = CaptureArmDeg(0.70, "Bip001 L UpperArm")
    print(string.format("[ENG006] CMD rUpper wind=%.1f strike=%.1f span=%.1f | lUpper wind=%.1f strike=%.1f span=%.1f",
        rWind, rStrike, math.abs(rStrike - rWind), lWind, lStrike, math.abs(lStrike - lWind)))

    -- 跑姿：战士全身参与摆幅应显著大于默认四肢晃动。
    V.assert(Range(warriorRun, "Bip001 L Thigh") > Range(defaultRun, "Bip001 L Thigh") * 1.2,
        "warrior thigh swing > default")
    V.assert(Range(warriorRun, "Bip001 L UpperArm") > Range(defaultRun, "Bip001 L UpperArm") * 1.2,
        "warrior arm swing > default")
    -- 攻击：ENG-010 让手臂重新做主运动，socket 只做浅方向修正。
    -- 校验：①双臂起手高举(+X>100°)不过后脑 ②蓄力→下劈主轴跨度>60° ③左右臂同步
    --        ④腰/脊柱仍驱动下劈。手腕/剑尖轨迹由 eng010_validate.lua 专测。
    V.assert(rWind > 100 and lWind > 100, "both arms raised high on hilt at windup (ENG-010)")
    V.assert(math.abs(rStrike - rWind) > 60 and math.abs(lStrike - lWind) > 60,
        "arms actually swing down >60deg (not sword-only rotation)")
    V.assert(math.abs(rWind - lWind) < 15 and math.abs(rStrike - lStrike) < 15,
        "left/right arms synchronized on hilt (two-hand grip)")
    V.assert(Range(attack, "Bip001 Spine") > 15, "waist/spine drives the strike")
end)
