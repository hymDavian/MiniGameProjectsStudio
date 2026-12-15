-- ENG-021 验证：关键帧 overlay 层（插值数值/边界/稀疏/交集/别名/正式view/接口）
-- 不参与游戏启动，只有 -validate-test 显式加载时执行。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimKeyframeSet = require("Game.App.AnimKeyframeSet")
local AnimKeyframes = require("Game.Data.AnimKeyframes")
local CharacterView = require("Game.Battle.CharacterView")

local studio, view, cmd = nil, nil, nil
local boneNames = {}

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
local function nodeState(v, name)
    local b = v.bones[name]
    local q, p = b and b.node.rotation, b and b.node.position
    if not q or not p then return nil end
    return { rot = { q.w, q.x, q.y, q.z }, pos = { p.x, p.y, p.z } }
end

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
    studio = AnimStudio.Get()
    view = studio.view
    cmd = AnimStudio.BuildUICtx().cmd
    V.assert(studio and view and cmd, "studio + view + cmd available")
    -- 找测试骨（真名）
    for _, n in ipairs({ "R_Upperarm", "L_Upperarm", "Spine02", "Head" }) do
        if view.bones[n] then boneNames[#boneNames + 1] = n end
    end
    V.assert(#boneNames >= 2, "found canonical test bones, got " .. tostring(#boneNames))
    print("[C21V] bones=" .. table.concat(boneNames, ","))
end)

-- ① 构造两个关键帧：A 骨 rot 从恒等到 90°X，pos 从 0 到 1mY；k=0.2/0.6
local set, A, B
V.atFrame(12, function()
    set = AnimKeyframeSet.New({})
    A, B = boneNames[1], boneNames[2]
    local q0 = { 1, 0, 0, 0 }
    local q90 = { math.cos(math.rad(45)), math.sin(math.rad(45)), 0, 0 }  -- 90° about X
    set.data["idle"] = { keys = {
        { k = 0.2, bones = { [A] = { rot = q0,  pos = { 0, 0, 0 } } } },
        { k = 0.6, bones = { [A] = { rot = q90, pos = { 0, 1, 0 } } } },
    } }
    view:SetKeyframeSet(set)
    V.assert(set:Apply(view, "idle", 0.2) == true, "apply at k=0.2")
    local s = nodeState(view, A)
    V.assert(QDiff(s.rot, q0) < 0.001, "k=0.2 sets rot to q0")
    print("[C21V] endpoint k=0.2 rot=" .. string.format("%.3f,%.3f,%.3f,%.3f", s.rot[1], s.rot[2], s.rot[3], s.rot[4]))
end)

-- ② 中点 k=0.4：Slerp(45°X) + lerp(posY=0.5)
V.atFrame(20, function()
    V.assert(set:Apply(view, "idle", 0.4) == true, "apply at k=0.4")
    local s = nodeState(view, A)
    local q45 = { math.cos(math.rad(22.5)), math.sin(math.rad(22.5)), 0, 0 }
    V.assert(QDiff(s.rot, q45) < 0.001,
        "midpoint rot = slerp(q0,q90,0.5) = 45°X (delta=" .. string.format("%.4f", QDiff(s.rot, q45)) .. ")")
    V.assert(math.abs(s.pos[2] - 0.5) < 0.001, "midpoint posY lerp = 0.5, got " .. string.format("%.4f", s.pos[2]))
    print(string.format("[C21V] mid k=0.4 rotQ=[%.3f,%.3f,%.3f,%.3f] posY=%.3f",
        s.rot[1], s.rot[2], s.rot[3], s.rot[4], s.pos[2]))
end)

-- ③ ENG-023 基线更新：区间外不再裸回退，而是最近帧按 smoothstep 距离权重部分应用。
--    半径内（k<first / k>last 且 d<0.5）Apply 返回 true，姿态为 cur→key 的加权混合；
--    d>=R 才返回 false 并保持程序化（零权重在 ENG-023 专项断言中验证）。
V.atFrame(30, function()
    local function Weight(d)
        local t = math.min(math.max(d / 0.5, 0), 1)
        return 1 - t * t * (3 - 2 * t)
    end
    for _, case in ipairs({ { k = 0.1, key = 0.2, target = { 1, 0, 0, 0 } },
                            { k = 0.7, key = 0.6, target = { math.cos(math.rad(45)), math.sin(math.rad(45)), 0, 0 } } }) do
        -- 先记程序化基准（卸载关键帧后 Update）
        view:SetKeyframeSet(nil)
        _G.DebugAnimSeek(case.k, "idle")
        local prog = nodeState(view, A)
        local qp = Quaternion(prog.rot[1], prog.rot[2], prog.rot[3], prog.rot[4])
        local qt = Quaternion(case.target[1], case.target[2], case.target[3], case.target[4])
        local w = Weight(math.abs(case.k - case.key))
        local want = qp:Slerp(qt, w)
        local wantRot = { want.w, want.x, want.y, want.z }
        view:SetKeyframeSet(set)
        V.assert(set:Apply(view, "idle", case.k) == true,
            "out-of-range k=" .. tostring(case.k) .. " applies with weight (ENG-023)")
        local got = nodeState(view, A)
        V.assert(QDiff(got.rot, wantRot) < 0.002,
            "out-of-range k=" .. tostring(case.k) .. " rot = cur:Slerp(key,w), w=" .. string.format("%.4f", w))
    end
    print("[C21V] out-of-range weighted influence OK (ENG-023 baseline updated)")
end)

-- ④ 稀疏：只编辑 A，B 仍走程序化
V.atFrame(40, function()
    _G.DebugAnimSeek(0.4, "idle")  -- v:Update(0) 内部含 set:Apply → A 被覆盖，B 程序化
    local a = nodeState(view, A)
    V.assert(QDiff(a.rot, { math.cos(math.rad(22.5)), math.sin(math.rad(22.5)), 0, 0 }) < 0.001,
        "edited bone A covered by keyframe at k=0.4")
    -- B 未被编辑：与卸载关键帧的程序化姿态一致
    local bCovered = nodeState(view, B)
    view:SetKeyframeSet(nil)
    _G.DebugAnimSeek(0.4, "idle")
    local bProg = nodeState(view, B)
    view:SetKeyframeSet(set)
    V.assert(QDiff(bCovered.rot, bProg.rot) < 0.001, "unedited bone B stays procedural")
    print("[C21V] sparse: A keyframed, B procedural OK")
end)

-- ⑤ 交集处理：k1 编辑 A/B，k2 编辑 B/C → B 插值，A/C 回退程序化
V.atFrame(50, function()
    local q90 = { math.cos(math.rad(45)), math.sin(math.rad(45)), 0, 0 }
    local set2 = AnimKeyframeSet.New({})
    local C = boneNames[3]
    local k2bones = { [B] = { rot = q90, pos = { 0, 1, 0 } } }
    if C then k2bones[C] = { rot = { 1, 0, 0, 0 }, pos = { 0, 0, 0 } } end
    set2.data["idle"] = { keys = {
        { k = 0.2, bones = { [A] = { rot = { 0,1,0,0 }, pos={0,0,0} }, [B] = { rot = { 1,0,0,0 }, pos={0,0,0} } } },
        { k = 0.6, bones = k2bones },
    } }
    view:SetKeyframeSet(set2)
    _G.DebugAnimSeek(0.4, "idle")
    local bMid = nodeState(view, B)
    local q45 = { math.cos(math.rad(22.5)), math.sin(math.rad(22.5)), 0, 0 }
    V.assert(QDiff(bMid.rot, q45) < 0.001, "intersection bone B is slerped")
    V.assert(math.abs(bMid.pos[2] - 0.5) < 0.001, "intersection bone B pos lerped")
    view:SetKeyframeSet(nil)
    _G.DebugAnimSeek(0.4, "idle")
    local aProg = nodeState(view, A)
    view:SetKeyframeSet(set2)
    V.assert(QDiff(nodeState(view, A).rot, aProg.rot) < 0.001, "A only in k1 → falls back procedural")
    print("[C21V] intersection B interpolated, A fallback OK")
end)

-- ⑥ 骨骼别名归一化：用别名 Capture 与真名 Capture 写同一 node，不重复
V.atFrame(60, function()
    local aliasSet = AnimKeyframeSet.New({})
    -- 用 Bip001 别名抓一次，真名抓一次，应归一到同一 canonical node
    local alias = "Bip001 R UpperArm"
    if not view.bones[alias] then alias = A end
    aliasSet:Capture(view, "idle", 0.3, { alias, A })
    local keys = aliasSet:Keys("idle")
    local cnt = 0
    for _ in pairs(keys[1].bones) do cnt = cnt + 1 end
    V.assert(cnt == 1, "alias+canonical capture dedups to 1 canonical bone, got " .. tostring(cnt))
    local canonical = nil
    for k in pairs(keys[1].bones) do canonical = k end
    V.assert(canonical == A, "stored key is canonical real name " .. A .. ", got " .. tostring(canonical))
    print("[C21V] alias normalization OK: canonical=" .. tostring(canonical))
end)

-- ⑦ cmd 接口：save/delete/list/goto/toggle
V.atFrame(70, function()
    -- cmd 操作 studio 工作副本（与生产路径一致），先清空再走完整 cmd 流程
    local live = studio:KeyframeSet()
    V.assert(live ~= nil, "studio holds a live keyframe set")
    live.data["idle"] = { keys = {} }
    view:SetKeyframeSet(live)
    local saved = cmd.saveKey(0.2) and cmd.saveKey(0.4) and cmd.saveKey(0.6)
    V.assert(saved == true, "cmd.saveKey works")
    local keys = cmd.listKeys()
    V.assert(#keys == 3, "saveKey adds 3 keys, listKeys sees 3, got " .. tostring(#keys))
    V.assert(cmd.deleteKey(0.6) == true, "deleteKey removes key")
    V.assert(#cmd.listKeys() == 2, "listKeys shrinks after delete")
    cmd.gotoKey(0.4)
    V.assert(math.abs(studio:GetState().k - 0.4) < 0.02, "gotoKey seeks to k=0.4")
    local on = cmd.toggleKeyLayer(false)
    V.assert(on == false, "toggleKeyLayer(false) disables layer")
    cmd.toggleKeyLayer(true)
    print("[C21V] cmd save/delete/list/goto/toggle OK")
end)

-- ⑧ 正式 view 挂载后 Update 生效（不改 Player 调用方）
V.atFrame(80, function()
    -- 用一个独立 CharacterView 验证：Create 后 SetKeyframeSet + Update(0) 即被覆盖
    local node = studio.scene:CreateChild("Eng021ProbeHero")
    local v = CharacterView.Create(node, { heroId = "hero_knight" })
    v:SetKeyframeSet(set)
    v.action = nil
    v.clock = 0.4 * 4.0  -- Seek 等价
    v:Update(0)
    local s = nodeState(v, A)
    V.assert(QDiff(s.rot, { math.cos(math.rad(22.5)), math.sin(math.rad(22.5)), 0, 0 }) < 0.001,
        "standalone view Update applies keyframe layer (no caller change)")
    print("[C21V] standalone CharacterView Update applies keyframes OK")
end)

V.atFrame(90, function()
    view:SetKeyframeSet(nil)
    print("[C21V] ALL ENG-021 ASSERTIONS PASSED")
end)
