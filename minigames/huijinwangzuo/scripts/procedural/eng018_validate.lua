-- ENG-018 简化轴拖拽调姿台验证（不参与游戏启动，只有 -validate-test 显式加载时执行）
-- 目标：
--   ① cmd 暴露 6 个调姿命令；选骨状态可从 studio / UI 两侧读到；
--   ② 横拖改 localRot、纵拖改 localPos + worldPos；
--   ③ 复制文本反映改后姿态；
--   ④ 定格态（playing=false）拖拽结果跨帧保持，不被 v:Update 覆写；
--   ⑤ 3D 点选命中最近骨、gizmo 轴命中；
--   ⑥ 复位调姿恢复定格基准并清空选中；
--   ⑦ 截图帧显示选中骨 + gizmo（人工看图）。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")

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

local function BoneOf(dump, name)
    for _, b in ipairs(dump and dump.bones or {}) do
        if b.name == name then return b end
    end
    return nil
end

local function FindBone(dump, names)
    for _, n in ipairs(names) do
        local b = BoneOf(dump, n)
        if b then return b end
    end
    return nil
end

local cmd, studio, target, headName = nil, nil, nil, nil
local baseRot, basePos, baseWPos = nil, nil, nil

-- ---------- ① 入口 + cmd 暴露 ----------
V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
    studio = AnimStudio.Get()
    V.assert(studio ~= nil, "ENG-018 AnimStudio singleton alive")
    cmd = AnimStudio.BuildUICtx().cmd
    for _, key in ipairs({ "selectBone", "getSelectedBone", "pickBone", "pickAxis", "axisDrag", "resetPose" }) do
        V.assert(type(cmd[key]) == "function", "cmd." .. key .. " exposed to UI layer")
    end
    print("[C18V] cmd API: selectBone/getSelectedBone/pickBone/pickAxis/axisDrag/resetPose all present")
end)

-- ---------- 选骨 + 记录定格基准 ----------
V.atFrame(12, function()
    _G.DebugAnimSeek(0, "idle")
    local dump = _G.DebugAnimDump()
    V.assert(dump and dump.boneCount >= 40, "dump has animation bones, got " .. tostring(dump and dump.boneCount))
    -- ENG-018 打回修复：进入调姿台即可自动填表（不依赖点“输出信息”），行数==41
    local rows = AnimDebugScreen.BuildBoneRows(dump)
    V.assert(#rows == 41, "auto-filled bone table has 41 rows without pressing dump, got " .. tostring(#rows))
    V.assert(rows[1] and rows[1].name and rows[1].localPos,
        "auto-filled rows carry name + localPos for row-click selection")
    local t = FindBone(dump, { "R_Hand", "Bip001 R Hand", "Spine1", "Bip001 Spine1" }) or dump.bones[5]
    local h = FindBone(dump, { "Head", "Bip001 Head" })
    V.assert(t ~= nil and h ~= nil, "found test bone and head bone in dump")
    target, headName = t.name, h.name
    V.assert(cmd.selectBone(target) == true, "selectBone(" .. target .. ") returns true")
    V.assert(cmd.getSelectedBone() == target, "getSelectedBone reflects selection")
    baseRot, basePos, baseWPos = t.localRot, t.localPos, t.worldPos
    print(string.format("[C18V] base bone=%s localRot=%s localPos=%s worldPos=%s",
        target,
        string.format("%.3f,%.3f,%.3f,%.3f", baseRot[1], baseRot[2], baseRot[3], baseRot[4]),
        string.format("%.3f,%.3f,%.3f", basePos[1], basePos[2], basePos[3]),
        string.format("%.3f,%.3f,%.3f", baseWPos[1], baseWPos[2], baseWPos[3])))
end)

-- ---------- ② 横拖改旋转 ----------
V.atFrame(20, function()
    V.assert(cmd.axisDrag("X", 40, 0) == true, "axisDrag X applied")
    local b = BoneOf(_G.DebugAnimDump(), target)
    V.assert(QDiff(baseRot, b.localRot) > 0.05,
        "horizontal drag changes localRot (delta=" .. string.format("%.3f", QDiff(baseRot, b.localRot)) .. ")")
    print(string.format("[C18V] rot after X+40px: %s",
        string.format("%.3f,%.3f,%.3f,%.3f", b.localRot[1], b.localRot[2], b.localRot[3], b.localRot[4])))
end)

-- ---------- ② 纵拖改位移 + ③ 复制文本反映改后姿态 ----------
V.atFrame(30, function()
    V.assert(cmd.axisDrag("Y", 0, 40) == true, "axisDrag Y applied")
    local dump = _G.DebugAnimDump()
    local b = BoneOf(dump, target)
    V.assert(VDiff(basePos, b.localPos) > 0.01,
        "vertical drag changes localPos (delta=" .. string.format("%.3f", VDiff(basePos, b.localPos)) .. ")")
    V.assert(VDiff(baseWPos, b.worldPos) > 0.01,
        "vertical drag changes worldPos (delta=" .. string.format("%.3f", VDiff(baseWPos, b.worldPos)) .. ")")
    local text = AnimDebugScreen.FormatDumpText(dump)
    local expected = string.format("%.2f,%.2f,%.2f", b.localPos[1], b.localPos[2], b.localPos[3])
    V.assert(text:find(expected, 1, true) ~= nil, "copied dump text contains dragged localPos (" .. expected .. ")")
    print(string.format("[C18V] pos after Y+40px: %s worldDelta=%.3f",
        expected, VDiff(baseWPos, b.worldPos)))
end)

-- ---------- ④ 定格态跨帧保持（AnimStudio.Update 不覆写手动改动）----------
V.atFrame(52, function()
    local b = BoneOf(_G.DebugAnimDump(), target)
    V.assert(VDiff(basePos, b.localPos) > 0.01,
        "manual drag persists across frames while paused (no CharacterView override)")
    print("[C18V] pose frozen across frames OK")
end)

local function toPx(uv)
    local W, H = graphics:GetWidth(), graphics:GetHeight()
    return uv.x * W, uv.y * H
end

-- ---------- ⑤ 3D 点选最近骨（像素坐标，与世界投影 UV 统一）----------
V.atFrame(60, function()
    local node = studio.view.bones[headName] and studio.view.bones[headName].node
    local cam = studio.orbit and studio.orbit.camera
    V.assert(node ~= nil and cam ~= nil, "head bone node + camera available for pickBone")
    local uv = cam:WorldToScreenPoint(node:GetWorldPosition())
    V.assert(uv ~= nil, "WorldToScreenPoint returns screen position")
    local px, py = toPx(uv)
    local hit = cmd.pickBone(px, py)
    V.assert(hit ~= nil, "pickBone hits a bone at projected head position, got " .. tostring(hit))
    -- rig 里 Head 与 Bip001 Head 并存，投影点最近者可能是任一，均为正确命中
    V.assert(hit == "Head" or hit == "Bip001 Head",
        "pickBone returns a head bone, got " .. tostring(hit))
    print(string.format("[C18V] pickBone(px=%.1f,py=%.1f) -> %s", px, py, tostring(hit)))
end)

-- ---------- ⑤ gizmo 实体 + 轴命中 + ⑥ 复位调姿（像素坐标）----------
V.atFrame(70, function()
    cmd.selectBone(target)
    local node = studio.view.bones[target].node
    -- gizmo 用彩色实体 Box（DebugRenderer 线被吞色），挂在选中骨下
    local g = studio.gizmoNode
    V.assert(g ~= nil and g.parent == node, "colored gizmo built and parented to selected bone")
    local axisCount = 0
    if g then
        for _, ch in ipairs(g:GetChildren(false)) do
            if ch.name and ch.name:find("Axis", 1, true) then axisCount = axisCount + 1 end
        end
    end
    V.assert(axisCount == 3, "gizmo has 3 colored axes, got " .. tostring(axisCount))

    -- 轴命中：X 轴端点为骨骼局部 X 经世界旋转换算（与 gizmo 视觉一致）
    local p = node:GetWorldPosition()
    local wr = node:GetWorldRotation()
    local cam = studio.orbit.camera
    local spx, spy = toPx(cam:WorldToScreenPoint(p))
    local xWorld = wr * Vector3(1, 0, 0)
    local tip = p + xWorld * 0.42
    local tpx, tpy = toPx(cam:WorldToScreenPoint(tip))
    local ax = cmd.pickAxis((spx + tpx) * 0.5, (spy + tpy) * 0.5)
    V.assert(ax == "X", "pickAxis hits X at its midpoint, got " .. tostring(ax))

    cmd.resetPose()
    V.assert(cmd.getSelectedBone() == nil, "resetPose clears bone selection")
    local b = BoneOf(_G.DebugAnimDump(), target)
    V.assert(QDiff(baseRot, b.localRot) < 0.001,
        "resetPose restores localRot to frozen baseline (delta=" .. string.format("%.4f", QDiff(baseRot, b.localRot)) .. ")")
    V.assert(VDiff(basePos, b.localPos) < 0.001,
        "resetPose restores localPos to frozen baseline (delta=" .. string.format("%.4f", VDiff(basePos, b.localPos)) .. ")")
    print("[C18V] pickAxis=X, resetPose restored baseline")
end)

-- ---------- ⑥ 复位后 gizmo 随选中清空而隐藏 ----------
V.atFrame(75, function()
    local g = studio.gizmoNode
    V.assert(g == nil or g.enabled == false, "gizmo hidden after resetPose clears selection")
end)

-- ---------- ⑦ 截图帧：idle 正面 + 选中手臂骨显示三轴 gizmo ----------
V.atFrame(80, function()
    _G.DebugAnimSeek(0, "idle")
    if target then cmd.selectBone(target) end
    print("[C18V] ALL ENG-018 ASSERTIONS PASSED; shot frame=80 bone=" .. tostring(target))
end)
