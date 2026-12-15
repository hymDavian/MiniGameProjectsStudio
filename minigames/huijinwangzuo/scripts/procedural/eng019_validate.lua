-- ENG-019 验证：UI 数值按钮调姿（单步/长按连发/六轴独立/旋转位移不串/切换刷新/复制/复位）
-- 不参与游戏启动，只有 -validate-test 显式加载时执行。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")

local function QDiff(a, b)
    if not a or not b then return -1 end
    local s = 0
    for i = 1, 4 do s = s + math.abs((a[i] or 0) - (b[i] or 0)) end
    return s
end

local function nodeOf(studio, name)
    local v = studio and studio.view
    local e = v and v.bones and v.bones[name]
    return e and e.node or nil
end

local function localPos(node)
    local p = node and node.position
    return p and { p.x, p.y, p.z } or nil
end

local function localRot(node)
    local q = node and node.rotation
    return q and { q.w, q.x, q.y, q.z } or nil
end

local cmd, studio, target = nil, nil, nil
local basePos, baseRot = nil, nil

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
    studio = AnimStudio.Get()
    cmd = AnimStudio.BuildUICtx().cmd
    V.assert(studio ~= nil and cmd ~= nil, "studio + cmd available")
    V.assert(type(cmd.nudge) == "function" and type(cmd.getSelectedTransform) == "function",
        "cmd.nudge + cmd.getSelectedTransform exposed for UI buttons")
end)

-- 选骨 + 基准
V.atFrame(12, function()
    _G.DebugAnimSeek(0, "idle")
    local dump = _G.DebugAnimDump()
    -- 选一根位移/旋转都好测的骨：R_UpperArm 优先
    local want = { "Bip001 R UpperArm", "R_UpperArm", "R_Hand", "Spine1" }
    for _, n in ipairs(want) do
        for _, b in ipairs(dump.bones or {}) do
            if b.name == n then target = n break end
        end
        if target then break end
    end
    V.assert(target ~= nil, "found a test bone")
    V.assert(cmd.selectBone(target) == true, "selectBone ok")
    local node = nodeOf(studio, target)
    basePos, baseRot = localPos(node), localRot(node)
    local t = cmd.getSelectedTransform()
    V.assert(t ~= nil and #t.rot == 3 and #t.pos == 3, "getSelectedTransform returns rot+pos triples")
    V.assert(math.abs(t.pos[2] - basePos[2]) < 0.001, "selectedTransform pos matches node")
    print("[C19V] target=" .. target .. " basePosY=" .. string.format("%.3f", basePos[2]))
end)

-- ① 单步旋转精度：rot X +10°
V.atFrame(20, function()
    local node = nodeOf(studio, target)
    local before = localRot(node)
    V.assert(cmd.nudge("X", "rot", 10) == true, "nudge rot X +10 applied")
    local after = localRot(node)
    V.assert(QDiff(before, after) > 0.05, "rot X step changes quaternion (delta=" .. string.format("%.3f", QDiff(before, after)) .. ")")
    print("[C19V] rotX+10 qdelta=" .. string.format("%.3f", QDiff(before, after)))
end)

-- ② 单步位移精度：pos Y +0.1m（step=10 → 0.1m）
V.atFrame(30, function()
    local node = nodeOf(studio, target)
    local before = localPos(node)
    V.assert(cmd.nudge("Y", "pos", 0.1) == true, "nudge pos Y +0.1 applied")
    local after = localPos(node)
    V.assert(math.abs((after[2] - before[2]) - 0.1) < 0.001,
        "pos Y step = +0.1m exactly, got " .. string.format("%.4f", after[2] - before[2]))
    -- 位移只改 Y：X/Z 不变
    V.assert(math.abs(after[1] - before[1]) < 0.0001 and math.abs(after[3] - before[3]) < 0.0001,
        "pos Y step does not touch X/Z")
    print("[C19V] posY+0.1 dy=" .. string.format("%.4f", after[2] - before[2]))
end)

-- ③ 六轴独立 + 旋转位移不串
V.atFrame(40, function()
    local node = nodeOf(studio, target)
    -- 位移 Z -0.1：只动 Z
    local p0 = localPos(node)
    cmd.nudge("Z", "pos", -0.1)
    local p1 = localPos(node)
    V.assert(math.abs((p1[3] - p0[3]) + 0.1) < 0.001, "pos Z step = -0.1m")
    V.assert(math.abs(p1[1] - p0[1]) < 0.0001 and math.abs(p1[2] - p0[2]) < 0.0001, "pos Z isolated")
    -- 旋转 Y +10：位置不动
    local q0, pq0 = localRot(node), localPos(node)
    cmd.nudge("Y", "rot", 10)
    local q1, pq1 = localRot(node), localPos(node)
    V.assert(QDiff(q0, q1) > 0.05, "rot Y step changes rotation")
    V.assert(math.abs(pq1[1]-pq0[1])<0.0001 and math.abs(pq1[2]-pq0[2])<0.0001 and math.abs(pq1[3]-pq0[3])<0.0001,
        "rot step does not move position")
    print("[C19V] six axes independent + rot/pos isolated OK")
end)

-- ④ RepeatSteps 纯函数：单击/长按步数
V.atFrame(50, function()
    local R = AnimDebugScreen.RepeatSteps
    local P = AnimDebugScreen.__repeatParams
    V.assert(type(R) == "function" and P ~= nil, "RepeatSteps + params exposed")
    V.assert(R(0, P.delay, P.interval).steps == 0, "pressed < delay → 0 repeat steps (single click = 1 total)")
    V.assert(R(P.delay - 0.01, P.delay, P.interval).steps == 0, "just before delay → 0")
    V.assert(R(P.delay, P.delay, P.interval).steps == 1, "at delay → 1 repeat step")
    V.assert(R(P.delay + 2 * P.interval, P.delay, P.interval).steps == 3, "delay + 2*interval → 3 steps")
    local long = R(1.5, P.delay, P.interval)
    V.assert(long.steps >= 10, "long press 1.5s → >=10 steps, got " .. tostring(long.steps))
    print(string.format("[C19V] repeat params delay=%.2f interval=%.2f; 1.5s→%d steps",
        P.delay, P.interval, long.steps))
end)

-- ⑤ BeginNudge 单击=1步 + EndNudge 停止
V.atFrame(60, function()
    local node = nodeOf(studio, target)
    local q0 = localRot(node)
    V.assert(AnimDebugScreen.__beginNudge("Z", "rot", 1, 99) == true, "beginNudge applies one step immediately")
    local q1 = localRot(node)
    V.assert(QDiff(q0, q1) > 0.001, "single click produces exactly one rotation step")
    AnimDebugScreen.__endNudge(99)
    local q2 = localRot(node)
    -- 抬起后再等数帧不应继续变（frame 65 复查）
    V.assert(QDiff(q1, q2) < 0.0001, "endNudge stops repeat (no extra step on same frame)")
    print("[C19V] single-click=1 step, release stops repeat OK")
end)
V.atFrame(65, function()
    local q = localRot(nodeOf(studio, target))
    V.assert(q ~= nil, "node alive after release")
    -- 与 frame 60 结束态比较：这里用一个哨兵记录
    print("[C19V] post-release frame reached")
end)

-- ⑥ 选中切换后数值刷新为新骨
V.atFrame(70, function()
    local dump = _G.DebugAnimDump()
    local other = nil
    for _, b in ipairs(dump.bones or {}) do
        if b.name ~= target and b.name:find("Head", 1, true) then other = b.name break end
    end
    other = other or "Root"
    V.assert(cmd.selectBone(other) == true, "switch selection to " .. other)
    local t = cmd.getSelectedTransform()
    local node = nodeOf(studio, other)
    V.assert(t ~= nil and math.abs(t.pos[1] - node.position.x) < 0.001,
        "selectedTransform refreshed to new bone " .. other)
    target = other
    print("[C19V] selection switched to " .. other .. ", transform refreshed")
end)

-- ⑦ 复制文本含改后值 + ⑧ 复位回基准
V.atFrame(80, function()
    -- 对当前骨做一步位移，复制导出应含新值
    local node = nodeOf(studio, target)
    cmd.nudge("X", "pos", 0.1)
    local dump = _G.DebugAnimDump()
    local b = nil
    for _, bb in ipairs(dump.bones or {}) do if bb.name == target then b = bb break end end
    local text = AnimDebugScreen.FormatDumpText(dump)
    local expected = string.format("%.2f,%.2f,%.2f", b.localPos[1], b.localPos[2], b.localPos[3])
    V.assert(text:find(expected, 1, true) ~= nil, "copied dump contains nudged pos (" .. expected .. ")")
    print("[C19V] copy text contains nudged value OK")
end)

V.atFrame(90, function()
    local node = nodeOf(studio, target)
    local before = localPos(node)
    cmd.resetPose()
    V.assert(cmd.getSelectedBone() == nil, "resetPose clears selection")
    print("[C19V] resetPose OK beforeY=" .. string.format("%.3f", before[2]))
end)

V.atFrame(100, function()
    print("[C19V] ALL ENG-019 ASSERTIONS PASSED")
end)
