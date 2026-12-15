-- ENG-023 验证：单帧关键帧带动整段（区间外最近帧 + smoothstep 距离权重衰减）
-- 不参与游戏启动，只有 -validate-test 显式加载时执行。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimKeyframeSet = require("Game.App.AnimKeyframeSet")

local studio, view = nil, nil
local A, B = "R_Upperarm", "L_Upperarm"
local qBase = { 1, 0, 0, 0 }
local q90 = { math.cos(math.rad(45)), math.sin(math.rad(45)), 0, 0 }
local TARGET_POS = { 0, 0.3, 0 }
local KEY_K = 0.12
local RADIUS = 0.5

local function QDiff(a, b)
    if not a or not b then return -1 end
    local s = 0
    for i = 1, 4 do s = s + math.abs((a[i] or 0) - (b[i] or 0)) end
    return s
end
local function VDiff(a, b)
    if not a or not b then return -1 end
    local s = 0
    for i = 1, 3 do s = s + math.abs((a[i] or 0) - (b[i] or 0)) end
    return s
end
local function State(name)
    local bone = view.bones[name]
    local q, p = bone and bone.node.rotation, bone and bone.node.position
    if not q or not p then return nil end
    return { rot = { q.w, q.x, q.y, q.z }, pos = { p.x, p.y, p.z } }
end
local function Reset(name)
    local bone = view.bones[name]
    bone.node.rotation = Quaternion(qBase[1], qBase[2], qBase[3], qBase[4])
    bone.node.position = Vector3(0, 0, 0)
end
local function Weight(d)
    local t = math.min(math.max(d / RADIUS, 0), 1)
    return 1 - t * t * (3 - 2 * t)
end
local function Expected(d)
    local w = Weight(d)
    local q = Quaternion(qBase[1], qBase[2], qBase[3], qBase[4])
        :Slerp(Quaternion(q90[1], q90[2], q90[3], q90[4]), w)
    return w, {
        rot = { q.w, q.x, q.y, q.z },
        pos = { 0, TARGET_POS[2] * w, 0 },
    }
end

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
    studio = AnimStudio.Get()
    view = studio and studio.view
    V.assert(studio and view, "studio + view available")
    V.assert(view.bones[A] and view.bones[B], "two test bones exist")
    view:SetKeyframeSet(nil)
    studio:Pause()
    print("[C23V] setup bones=" .. A .. "," .. B)
end)

-- ① 单帧命中：区间内 i1==i2 原语义，直接落该帧绝对值和位置。
local single = AnimKeyframeSet.New({})
V.atFrame(10, function()
    single.data["idle"] = { keys = {
        { k = KEY_K, bones = { [A] = { rot = q90, pos = TARGET_POS } } },
    } }
    Reset(A)
    V.assert(single:Apply(view, "idle", KEY_K) == true, "single key hit applies (returns true)")
    local s = State(A)
    V.assert(QDiff(s.rot, q90) < 0.001, "single key hit sets exact keyframe rotation")
    V.assert(VDiff(s.pos, TARGET_POS) < 0.001, "single key hit sets exact keyframe position")
    print(string.format("[C23V] hit k=%.2f qdiff=%.4f posY=%.3f", KEY_K, QDiff(s.rot, q90), s.pos[2]))
end)

-- ② 区间外半径内：k=0.05 / 0.2 部分应用，数值等于 cur:Slerp(key,w) / lerp。
V.atFrame(18, function()
    for _, k in ipairs({ 0.05, 0.2 }) do
        local d = math.abs(k - KEY_K)
        local w, want = Expected(d)
        Reset(A)
        V.assert(w > 0 and w < 1, "partial weight strictly inside (0,1) at k=" .. tostring(k))
        V.assert(single:Apply(view, "idle", k) == true, "single key out-of-range applies at k=" .. tostring(k))
        local got = State(A)
        V.assert(QDiff(got.rot, want.rot) < 0.002,
            "k=" .. tostring(k) .. " rot = cur:Slerp(key,w), w=" .. string.format("%.4f", w))
        V.assert(VDiff(got.pos, want.pos) < 0.002,
            "k=" .. tostring(k) .. " pos = cur lerp(key,w)")
        V.assert(QDiff(got.rot, q90) > 0.001 and QDiff(got.rot, qBase) > 0.001,
            "k=" .. tostring(k) .. " is partial, neither full key nor pure procedural")
        print(string.format("[C23V] partial k=%.2f w=%.4f posY=%.4f dq=%.4f",
            k, w, got.pos[2], QDiff(got.rot, q90)))
    end
end)

-- ③ 权重边界：非循环动作 d>=R 归零；与无关键帧（layer 关闭）姿态一致。
local linear = AnimKeyframeSet.New({})
V.atFrame(26, function()
    linear.data["eng023_linear"] = { keys = {
        { k = KEY_K, bones = { [A] = { rot = q90, pos = TARGET_POS } } },
    } }
    for _, k in ipairs({ 0.62, 0.75, 0.9 }) do
        Reset(A)
        V.assert(single:Apply(view, "eng023_linear", k) == false, "no key for this action returns false")
        V.assert(linear:Apply(view, "eng023_linear", k) == false, "d>=R returns false at k=" .. tostring(k))
        local got = State(A)
        V.assert(QDiff(got.rot, qBase) < 0.001 and VDiff(got.pos, { 0, 0, 0 }) < 0.001,
            "d>=R leaves procedural baseline unchanged at k=" .. tostring(k))
    end
    -- idle 循环动作：k=0.62 环形距离恰为 R，权重同样归零
    Reset(A)
    V.assert(single:Apply(view, "idle", 0.62) == false, "cyclic idle k=0.62 d=R returns false")
    V.assert(QDiff(State(A).rot, qBase) < 0.001, "cyclic idle k=0.62 unchanged")
    print("[C23V] boundary d>=R zeroed (linear 0.62/0.75/0.9, cyclic 0.62)")
end)

-- ④ 权重随距离单调递减；idle 环形距离让 k=1 附近重新靠近首帧。
V.atFrame(34, function()
    local prevQ, prevY = nil, nil
    for _, k in ipairs({ 0.62, 0.5, 0.4, 0.3, 0.2, KEY_K }) do
        local d = math.abs(k - KEY_K)
        local w, want = Expected(d)
        Reset(A)
        linear:Apply(view, "eng023_linear", k)
        local got = State(A)
        local dq = QDiff(got.rot, q90)
        if prevQ then
            V.assert(dq <= prevQ + 0.0001, "monotonic rot influence increasing as d decreases at k=" .. tostring(k))
            V.assert(got.pos[2] >= prevY - 0.0001, "monotonic pos influence at k=" .. tostring(k))
        end
        V.assert(QDiff(got.rot, want.rot) < 0.002, "linear weight matches smoothstep at k=" .. tostring(k))
        prevQ, prevY = dq, got.pos[2]
    end
    prevQ = nil
    for _, k in ipairs({ 0.62, 0.75, 0.9, 0.99, 1.0 }) do
        local d = math.abs((k % 1) - KEY_K)
        d = math.min(d, 1 - d)
        local w, want = Expected(d)
        Reset(A)
        single:Apply(view, "idle", k)
        local got = State(A)
        local dq = QDiff(got.rot, q90)
        if prevQ then
            V.assert(dq <= prevQ + 0.0001, "cyclic influence increases toward wrap at k=" .. tostring(k))
        end
        V.assert(QDiff(got.rot, want.rot) < 0.002, "cyclic weight matches wrap distance at k=" .. tostring(k))
        prevQ = dq
    end
    print(string.format("[C23V] monotonic + wrap OK, last cyclic dq=%.4f", prevQ or -1))
end)

-- ⑤ 未编辑骨骼不被动到：区间外也只覆盖该帧编辑过的骨骼。
V.atFrame(42, function()
    Reset(A); Reset(B)
    local bState = State(B)
    V.assert(single:Apply(view, "idle", 0.05) == true, "apply for edited bone at 0.05")
    V.assert(QDiff(State(B).rot, bState.rot) < 0.001 and VDiff(State(B).pos, bState.pos) < 0.001,
        "unedited bone B stays on procedural baseline")
    print("[C23V] sparse unedited bone OK")
end)

-- ⑥ 多帧区间内插值保持原样，命中帧仍为 w=1。
local multi = AnimKeyframeSet.New({})
V.atFrame(50, function()
    local q0 = { 1, 0, 0, 0 }
    multi.data["idle"] = { keys = {
        { k = 0.2, bones = { [A] = { rot = q0, pos = { 0, 0, 0 } } } },
        { k = 0.6, bones = { [A] = { rot = q90, pos = { 0, 1, 0 } } } },
    } }
    local q45 = { math.cos(math.rad(22.5)), math.sin(math.rad(22.5)), 0, 0 }
    Reset(A)
    V.assert(multi:Apply(view, "idle", 0.4) == true, "multi key in-range applies")
    local mid = State(A)
    V.assert(QDiff(mid.rot, q45) < 0.001, "in-range midpoint still slerp(q0,q90,0.5)=45degX")
    V.assert(math.abs(mid.pos[2] - 0.5) < 0.001, "in-range midpoint posY still 0.5")
    Reset(A)
    V.assert(multi:Apply(view, "idle", 0.2) == true, "multi key endpoint applies")
    V.assert(QDiff(State(A).rot, q0) < 0.001, "endpoint hit stays w=1 (unchanged semantics)")
    print(string.format("[C23V] multi in-range unchanged, midY=%.3f", mid.pos[2]))
end)

-- ⑦ 真实 CharacterView:Update 路径：播放经过单帧时也带动非命中时刻。
V.atFrame(58, function()
    view:SetKeyframeSet(single)
    local bone = view.bones[A]
    bone.node.rotation = Quaternion(qBase[1], qBase[2], qBase[3], qBase[4])
    bone.node.position = Vector3(0, 0, 0)
    local before = State(A)
    _G.DebugAnimSeek(0.05, "idle")
    local after = State(A)
    V.assert(QDiff(before.rot, after.rot) > 0.001 or VDiff(before.pos, after.pos) > 0.001,
        "real Update path applies single key away from hit frame")
    view:SetKeyframeSet(nil)
    _G.DebugAnimSeek(0.05, "idle")
    local prog = State(A)
    V.assert(QDiff(after.rot, prog.rot) > 0.001 or VDiff(after.pos, prog.pos) > 0.001,
        "real Update path differs from no-keyframe procedural at k=0.05")
    print(string.format("[C23V] Update path dq=%.4f", QDiff(after.rot, prog.rot)))
end)

V.atFrame(66, function()
    view:SetKeyframeSet(nil)
    print("[C23V] ALL ENG-023 ASSERTIONS PASSED")
end)
