-- ENG-022 验证：layer 关闭后 存帧/跳帧/列表点击 自动重新启用
-- 不参与游戏启动，只有 -validate-test 显式加载时执行。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimKeyframeSet = require("Game.App.AnimKeyframeSet")

local studio, view, cmd, live = nil, nil, nil, nil
local bone = "R_Upperarm"

local function qState()
    local b = view.bones[bone]
    local q = b and b.node.rotation
    return q and { q.w, q.x, q.y, q.z } or nil
end
local function qDiff(a, b)
    if not a or not b then return -1 end
    local s = 0
    for i = 1, 4 do s = s + math.abs((a[i] or 0) - (b[i] or 0)) end
    return s
end

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
    studio = AnimStudio.Get()
    view = studio.view
    cmd = AnimStudio.BuildUICtx().cmd
    live = studio:KeyframeSet()
    V.assert(studio and view and cmd and live, "studio/view/cmd/live set available")
    V.assert(view.bones[bone] ~= nil, "test bone exists")
end)

-- ① layer 关闭 → saveKey 自动启用
V.atFrame(12, function()
    cmd.toggleKeyLayer(false)
    V.assert(cmd.getKeyLayerEnabled() == false, "layer manually disabled")
    -- 调姿态后存帧（先选中骨，否则 nudge 无效）
    V.assert(cmd.selectBone(bone) == true, "select bone before nudge")
    V.assert(cmd.nudge("X", "rot", 30) == true, "nudge applied to selected bone")
    local ok = cmd.saveKey(0.35)
    V.assert(ok == true, "saveKey succeeded while layer was off")
    V.assert(cmd.getKeyLayerEnabled() == true, "saveKey auto-enabled layer")
    print("[C22V] saveKey auto-enabled layer OK")
end)

-- ② layer 关闭 → gotoKey 自动启用 + 跳回得关键帧姿态（数值）
local savedPoseAt035 = nil
V.atFrame(22, function()
    -- 记录 0.35 帧姿态（layer 开，Seek 到 0.35）
    cmd.gotoKey(0.35)
    savedPoseAt035 = qState()
    V.assert(savedPoseAt035 ~= nil, "captured keyframe pose at k=0.35")
    -- 手动关闭 layer，跳到别处（姿态应回程序化）
    cmd.toggleKeyLayer(false)
    V.assert(cmd.getKeyLayerEnabled() == false, "layer manually disabled again")
    cmd.gotoKey(0.0)  -- 此 gotoKey 会自动启用 layer，故先测自动启用
    V.assert(cmd.getKeyLayerEnabled() == true, "gotoKey auto-enabled layer")
end)

-- ③ 关闭态不触发入口 → 保持 disabled（手动关闭能力）
V.atFrame(32, function()
    cmd.toggleKeyLayer(false)
    V.assert(cmd.getKeyLayerEnabled() == false, "manually disabled for persistence test")
end)
V.atFrame(36, function()
    -- 中间数帧不触发 save/goto，layer 应保持关闭
    V.assert(cmd.getKeyLayerEnabled() == false, "layer stays disabled when no save/goto triggered")
    print("[C22V] manual disable persists OK")
end)

-- ④ 列表点击（onRowClick 走 cmd.gotoKey）自动启用 + 跳回关键帧姿态数值
V.atFrame(46, function()
    cmd.toggleKeyLayer(false)  -- 再关
    V.assert(cmd.getKeyLayerEnabled() == false, "layer off before list-click simulation")
    -- 模拟 UI 列表 onRowClick：cmd.gotoKey(0.35)
    cmd.gotoKey(0.35)
    V.assert(cmd.getKeyLayerEnabled() == true, "list-click got key auto-enabled layer")
    local pose = qState()
    V.assert(qDiff(pose, savedPoseAt035) < 0.001,
        "goto saved key returns KEYFRAME pose (not procedural), qdiff=" .. string.format("%.4f", qDiff(pose, savedPoseAt035)))
    -- 与程序化对比：关闭 layer 并 Seek 到 0.35，应明显不同
    cmd.toggleKeyLayer(false)
    studio:Seek(0.35)  -- 直接 Seek（不自动开 layer）→ 程序化姿态
    local progPose = qState()
    studio:EnsureKeyLayerEnabled()
    V.assert(qDiff(savedPoseAt035, progPose) > 0.01,
        "keyframe pose differs from procedural (overlay actually applied), qdiff=" .. string.format("%.4f", qDiff(savedPoseAt035, progPose)))
    print("[C22V] goto key returns keyframe pose, differs from procedural OK")
end)

-- ⑤ CaptureKey 直接调用（不经 cmd）也自动启用
V.atFrame(56, function()
    cmd.toggleKeyLayer(false)
    V.assert(studio:EnsureKeyLayerEnabled() == true, "EnsureKeyLayerEnabled flips off→on")
    V.assert(cmd.getKeyLayerEnabled() == true, "enabled after Ensure")
    cmd.toggleKeyLayer(false)
    studio:CaptureKey(0.5)
    V.assert(cmd.getKeyLayerEnabled() == true, "CaptureKey direct call auto-enabled layer")
    print("[C22V] CaptureKey direct auto-enable OK")
end)

V.atFrame(66, function()
    print("[C22V] ALL ENG-022 ASSERTIONS PASSED")
end)
