-- ENG-024 验证：武器插槽进关键帧 + UI 编辑目标切换
-- 不参与游戏启动，只有 -validate-test 显式加载时执行。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")
local AnimKeyframeSet = require("Game.App.AnimKeyframeSet")

local studio, view, cmd = nil, nil, nil
local BONE = "R_Upperarm"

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
local function ToQ(t)
    return Quaternion(t[1], t[2], t[3], t[4])
end
local function QTab(q)
    return { q.w, q.x, q.y, q.z }
end
local function PTab(p)
    return { p.x, p.y, p.z }
end
local function NodeState(node)
    local q, p, s = node.rotation, node.position, node.scale
    return { rot = QTab(q), pos = PTab(p), scale = s.x }
end
local function SocketState()
    return view.socket and NodeState(view.socket) or nil
end
local function BoneState()
    local b = view.bones[BONE]
    return b and NodeState(b.node) or nil
end
local function W(d)
    local t = math.min(math.max(d / 0.5, 0), 1)
    return 1 - t * t * (3 - 2 * t)
end

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
    studio = AnimStudio.Get()
    view = studio and studio.view
    cmd = AnimStudio.BuildUICtx().cmd
    V.assert(studio and view and cmd, "studio + view + cmd available")
    V.assert(view.socket ~= nil and view.socketIdleRot ~= nil, "hero has weapon socket + idle rot")
    V.assert(type(cmd.setEditTarget) == "function" and type(cmd.getEditTarget) == "function",
        "edit-target cmd exposed")
    studio:Pause()
    view:SetKeyframeSet(nil)
    print("[C24V] setup socket node=" .. tostring(view.socket) .. " idleScale=" .. tostring(view.socketIdleScale))
end)

-- ① socket 模式 Nudge 只改 socket；bone 模式只改骨骼（互不串扰）。
local baseSocket, baseBone
V.atFrame(12, function()
    V.assert(cmd.setEditTarget("socket") == true, "setEditTarget(socket)")
    V.assert(cmd.getEditTarget() == "socket", "getEditTarget returns socket")
    V.assert(cmd.selectBone(BONE) == true, "select bone still allowed in socket mode")
    baseSocket, baseBone = SocketState(), BoneState()
    V.assert(cmd.nudge("Y", "pos", 0.1) == true, "socket nudge posY +0.1 applied")
    V.assert(math.abs((SocketState().pos[2] - baseSocket.pos[2]) - 0.1) < 0.001,
        "socket posY changed by exactly 0.1m")
    V.assert(QDiff(SocketState().rot, baseSocket.rot) < 0.0001, "socket pos nudge does not touch rot")
    V.assert(QDiff(BoneState().rot, baseBone.rot) < 0.0001 and VDiff(BoneState().pos, baseBone.pos) < 0.0001,
        "socket nudge does not touch selected bone")
    V.assert(studio.socketDirty == true, "socket nudge sets dirty flag")
    local t = cmd.getSelectedTransform()
    V.assert(t ~= nil and math.abs(t.pos[2] - view.socket.position.y) < 0.0001,
        "getSelectedTransform(socket) matches socket local pos")
    local socketRot, socketPos = SocketState().rot, SocketState().pos
    V.assert(cmd.setEditTarget("bone") == true, "setEditTarget(bone)")
    V.assert(cmd.nudge("Z", "pos", 0.05) == true, "bone nudge still works")
    V.assert(math.abs((BoneState().pos[3] - baseBone.pos[3]) - 0.05) < 0.001, "bone posZ changed by 0.05m")
    V.assert(QDiff(SocketState().rot, socketRot) < 0.0001 and VDiff(SocketState().pos, socketPos) < 0.0001,
        "bone nudge does not touch socket")
    V.assert(studio.socketDirty == true, "bone nudge does not clear socket dirty")
    print(string.format("[C24V] isolation OK socketDY=%.3f boneDZ=%.3f",
        SocketState().pos[2] - baseSocket.pos[2], BoneState().pos[3] - baseBone.pos[3]))
end)

-- ② 真实 cmd.saveKey：仅 socket 编辑过的帧带 socket；未编辑 socket 的帧不带。
local live
V.atFrame(22, function()
    live = studio:KeyframeSet()
    live.data["idle"] = { keys = {} }
    view:SetKeyframeSet(live)
    cmd.setEditTarget("socket")
    cmd.nudge("X", "rot", 10)
    V.assert(studio.socketDirty == true, "socket dirty set before first save")
    V.assert(cmd.saveKey(0.12) == true, "saveKey after socket-only nudge")
    local keys = live:Keys("idle")
    V.assert(#keys == 1 and keys[1].socket ~= nil, "frame 0.12 contains socket data")
    V.assert(keys[1].socket.scale ~= nil and #keys[1].socket.rot == 4 and #keys[1].socket.pos == 3,
        "socket snapshot has rot/pos/scale")
    V.assert(studio.socketDirty == false, "socketDirty cleared after save")
    cmd.setEditTarget("bone")
    cmd.nudge("Z", "pos", 0.02)
    V.assert(cmd.saveKey(0.4) == true, "saveKey after bone-only nudge")
    keys = live:Keys("idle")
    V.assert(#keys == 2 and keys[2].socket == nil, "bone-only frame 0.4 has NO socket data")
    V.assert(keys[2].bones ~= nil, "bone-only frame still snapshots bones")
    print("[C24V] dirty-gated Capture OK: frame0.12 socket=yes frame0.4 socket=no")
end)

-- ③ 真实 UI 回调钩子：目标切换按钮 / 六轴读数 / 存帧状态文案。
V.atFrame(32, function()
    V.assert(type(AnimDebugScreen.__targetSocketClick) == "function"
        and type(AnimDebugScreen.__targetBoneClick) == "function"
        and type(AnimDebugScreen.__getAdjustTexts) == "function"
        and type(AnimDebugScreen.__getKeyStatus) == "function", "UI evidence hooks exposed")
    AnimDebugScreen.__targetSocketClick()
    V.assert(cmd.getEditTarget() == "socket", "real target button switches to socket")
    cmd.nudge("Y", "pos", 0.01)
    AnimDebugScreen.__refreshAdjust()
    local t = cmd.getSelectedTransform()
    local texts = AnimDebugScreen.__getAdjustTexts()
    V.assert(texts.rotX == string.format("%.1f", t.rot[1])
        and texts.rotY == string.format("%.1f", t.rot[2])
        and texts.rotZ == string.format("%.1f", t.rot[3]), "socket rot readouts X/Y/Z via real UI labels")
    V.assert(texts.posX == string.format("%.1f", t.pos[1])
        and texts.posY == string.format("%.1f", t.pos[2])
        and texts.posZ == string.format("%.1f", t.pos[3]), "socket pos readouts X/Y/Z via real UI labels")
    AnimDebugScreen.__saveKeyClick()
    local status = AnimDebugScreen.__getKeyStatus()
    V.assert(status ~= nil and string.find(status, "已存当前帧", 1, true) ~= nil,
        "real save button status caption: 已存当前帧, got " .. tostring(status))
    local kNow = studio:GetState().k
    local saved = nil
    for _, f in ipairs(live:Keys("idle") or {}) do
        if math.abs((f.k or 0) - kNow) < 0.001 then saved = f end
    end
    V.assert(saved ~= nil and saved.socket ~= nil, "real save button stored socket frame at current k")
    AnimDebugScreen.__targetBoneClick()
    V.assert(cmd.getEditTarget() == "bone", "real target button switches back to bone")
    print("[C24V] UI callbacks + socket readouts + caption OK: " .. tostring(status))
end)

-- ④ Apply：带 socket 的帧接管并置 active；不带 socket 的帧保持 false（profile 照常）。
V.atFrame(42, function()
    local set = AnimKeyframeSet.New({})
    set:Capture(view, "idle", 0.12, nil, true)
    set:Capture(view, "idle", 0.4, nil, false)
    local keys = set:Keys("idle")
    V.assert(#keys == 2 and keys[1].socket ~= nil and keys[2].socket == nil,
        "direct Capture dirty gate: only edited frame has socket")
    view:SetKeyframeSet(set)
    V.assert(set:Apply(view, "idle", 0.12) == true and view.socketKeyframeActive == true,
        "socket frame Apply sets socketKeyframeActive=true")
    V.assert(set:Apply(view, "idle", 0.4) == true and view.socketKeyframeActive == false,
        "frame without socket leaves socketKeyframeActive=false")
    print("[C24V] Apply flag gating OK")
end)

-- ⑤ 播放态 socket 插值 + profile 覆盖被跳过（用真实 Update 路径）。
local interpSet, qMidWant, posMidWant, scaleMidWant
V.atFrame(52, function()
    local qA = Quaternion(170, Vector3(0, 1, 0))
    local qB = Quaternion(10, Vector3(0, 1, 0))
    local sA, sB = 0.8, 1.2
    interpSet = AnimKeyframeSet.New({})
    interpSet.data["attack"] = { keys = {
        { k = 0.2, bones = {}, socket = { rot = QTab(qA), pos = { 0.01, 0, 0 }, scale = sA } },
        { k = 0.6, bones = {}, socket = { rot = QTab(qB), pos = { 0.05, 0, 0 }, scale = sB } },
    } }
    local qm = qA:Slerp(qB, 0.5)
    qMidWant, posMidWant, scaleMidWant = QTab(qm), { 0.03, 0, 0 }, 1.0
    view:SetKeyframeSet(interpSet)
    studio:Seek(0.4, "attack")  -- 内部 view:Update(0)：Apply → SyncSocketForAction
    local got = SocketState()
    V.assert(view.socketKeyframeActive == true, "attack playback socket keyframe active")
    V.assert(QDiff(got.rot, qMidWant) < 0.002, "attack playback socket rot = slerp endpoint sockets")
    V.assert(VDiff(got.pos, posMidWant) < 0.002, "attack playback socket pos = lerp endpoint sockets")
    V.assert(math.abs(got.scale - scaleMidWant) < 0.002, "attack playback socket scale lerped")
    print(string.format("[C24V] interp qdiff=%.4f posY=%.3f scale=%.3f",
        QDiff(got.rot, qMidWant), got.pos[2], got.scale))
end)

V.atFrame(58, function()
    local keyRot = SocketState().rot
    -- 无关键帧时 profile.attackBladeDir 照常覆盖 socket
    view:SetKeyframeSet(nil)
    studio:Seek(0.4, "attack")
    local profileRot = SocketState().rot
    V.assert(view.socketKeyframeActive == false, "no keyframe set → socket flag false")
    V.assert(QDiff(profileRot, keyRot) > 0.05, "without keyframe socket, profile correction applies (differs from key rot)")
    -- 有 key set 但该帧无 socket 数据时，profile 同样照常
    local noSocket = AnimKeyframeSet.New({})
    noSocket.data["attack"] = { keys = { { k = 0.4, bones = {} } } }
    view:SetKeyframeSet(noSocket)
    studio:Seek(0.4, "attack")
    V.assert(view.socketKeyframeActive == false, "frame without socket does not lock profile")
    V.assert(QDiff(SocketState().rot, profileRot) < 0.002, "socket rotation matches profile baseline when frame has no socket")
    print(string.format("[C24V] profile skip/restore OK qdiff=%.4f", QDiff(profileRot, keyRot)))
end)

-- ⑥ w<1 固定用 socketIdle* 基准；连续多帧不漂移。
V.atFrame(66, function()
    local keyQ = Quaternion(45, Vector3(0, 1, 0))
    local keyRot = QTab(keyQ)
    local single = AnimKeyframeSet.New({})
    single.data["idle"] = { keys = {
        { k = 0.12, bones = {}, socket = { rot = keyRot, pos = { 0.09, 0.04, -0.02 }, scale = 1.4 } },
    } }
    view:SetKeyframeSet(single)
    view.action = nil
    view.actionTime = 0
    view.loco = 0
    local k = 0.05
    local w = W(math.abs(k - 0.12))
    V.assert(w > 0 and w < 1, "decay weight strictly inside (0,1) at k=0.05")
    local idleRot = QTab(view.socketIdleRot)
    local idlePos = PTab(view.socketIdlePos)
    local idleScale = view.socketIdleScale
    -- 故意先写一个远离 idle 的 socket 值；Apply 必须从 idle 基准而非上一帧值起算
    view.socket:SetTransform(Vector3(2, 2, 2), Quaternion(160, Vector3(1, 0, 0)), Vector3(3, 3, 3))
    view.clock = k * 4.0
    view:Update(0)
    local got = SocketState()
    local qWant = QTab(view.socketIdleRot:Slerp(keyQ, w))
    local pWant = {
        idlePos[1] + (0.09 - idlePos[1]) * w,
        idlePos[2] + (0.04 - idlePos[2]) * w,
        idlePos[3] + (-0.02 - idlePos[3]) * w,
    }
    local sWant = idleScale + (1.4 - idleScale) * w
    V.assert(view.socketKeyframeActive == true, "decay frame still activates socket lock")
    V.assert(QDiff(got.rot, qWant) < 0.002, "w<1 rot baseline = socketIdleRot, not previous socket value")
    V.assert(VDiff(got.pos, pWant) < 0.002, "w<1 pos baseline = socketIdlePos")
    V.assert(math.abs(got.scale - sWant) < 0.002, "w<1 scale baseline = socketIdleScale")
    local wildQ = QTab(Quaternion(160, Vector3(1, 0, 0)):Slerp(keyQ, w))
    V.assert(QDiff(got.rot, wildQ) > 0.05, "previous-socket baseline would differ (proves idle baseline used)")
    local first = SocketState()
    for _ = 1, 10 do view:Update(0) end
    local later = SocketState()
    V.assert(QDiff(first.rot, later.rot) < 0.001 and VDiff(first.pos, later.pos) < 0.001
        and math.abs(first.scale - later.scale) < 0.001,
        "10 consecutive Update frames do not drift (socket rot/pos/scale)")
    V.assert(QDiff(later.rot, idleRot) > 0.01, "decayed socket differs from idle baseline")
    print(string.format("[C24V] decay w=%.4f qdiff=%.4f drift=%.5f",
        w, QDiff(got.rot, qWant), QDiff(first.rot, later.rot)))
end)

V.atFrame(76, function()
    view:SetKeyframeSet(nil)
    cmd.setEditTarget("bone")
    studio:Seek(0, "idle")
    print("[C24V] ALL ENG-024 ASSERTIONS PASSED")
end)
