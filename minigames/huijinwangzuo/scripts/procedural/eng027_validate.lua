-- ENG-027 验证：复制当前帧到指定时间点（数据层 / layer / 真实 UI 回调）
-- 不参与游戏启动，只有 preview validate --validate-test 显式加载时执行。

local AnimStudio = require("Game.Debug.AnimStudio")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")
local AnimKeyframeSet = require("Game.App.AnimKeyframeSet")
local AnimKeyframes = require("Game.Data.AnimKeyframes")

local studio, view, cmd, live = nil, nil, nil, nil
local boneNames = {}
local srcFrame = nil

local function QTab(q) return { q.w, q.x, q.y, q.z } end
local function PTab(p) return { p.x, p.y, p.z } end
local function ArrDiff(a, b)
    if not a or not b or #a ~= #b then return -1 end
    local s = 0
    for i = 1, #a do s = s + math.abs((a[i] or 0) - (b[i] or 0)) end
    return s
end
local function Close(a, b, tol) return math.abs((a or 0) - (b or 0)) <= (tol or 0.00001) end
local function FrameByK(keys, k)
    for _, f in ipairs(keys or {}) do
        if Close(f.k, k, 0.0001) then return f end
    end
    return nil
end
local function HasK(keys, k) return FrameByK(keys, k) ~= nil end
local function HasListK(list, k)
    for _, v in ipairs(list or {}) do
        if Close(tonumber(v), k, 0.0001) then return true end
    end
    return false
end
local function SortedAscending(keys)
    for i = 2, #keys do
        if (keys[i - 1].k or 0) > (keys[i].k or 0) + 0.000001 then return false end
    end
    return true
end
local function MakeSrcFrame()
    return {
        k = 0.0,
        bones = {
            [boneNames[1]] = { rot = { 0.11, 0.22, 0.33, 0.94 }, pos = { 0.1, -0.2, 0.3 } },
            [boneNames[2]] = { rot = { -0.31, 0.42, -0.53, 0.71 }, pos = { -1.25, 0.5, 2.75 } },
        },
        socket = { rot = { 0.51, -0.12, 0.23, 0.83 }, pos = { 0.02, -0.04, 0.06 }, scale = 1.35 },
    }
end
local function FrameEquals(f, ref)
    if not f or not ref then return false end
    -- 调用的 k 已另行断言；这里只比 bones/socket 数据（dst.k 本就不同于 src.k）。
    for name, v in pairs(ref.bones) do
        local got = f.bones and f.bones[name]
        if not got then return false end
        if ArrDiff(got.rot, v.rot) > 0.000001 or ArrDiff(got.pos, v.pos) > 0.000001 then return false end
    end
    local count = 0
    for _ in pairs(f.bones or {}) do count = count + 1 end
    if count ~= 2 then return false end
    if not ref.socket then return f.socket == nil end
    if not f.socket then return false end
    return ArrDiff(f.socket.rot, ref.socket.rot) < 0.000001
        and ArrDiff(f.socket.pos, ref.socket.pos) < 0.000001
        and Close(f.socket.scale, ref.socket.scale)
end
local function SnapExpected(view_)
    local bones, seen = {}, {}
    for name, bone in pairs(view_.bones) do
        if bone and bone.node and not seen[bone.node] then
            seen[bone.node] = true
            bones[bone.name or name] = { rot = QTab(bone.node.rotation), pos = PTab(bone.node.position) }
        end
    end
    local socket = nil
    if view_.socket then
        local q, p, s = view_.socket.rotation, view_.socket.position, view_.socket.scale
        socket = { rot = QTab(q), pos = PTab(p), scale = s.x }
    end
    return bones, socket
end

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
    studio = AnimStudio.Get()
    view = studio and studio.view
    cmd = AnimStudio.BuildUICtx().cmd
    V.assert(studio and view and cmd, "studio + view + cmd available")
    studio:Pause()
    live = studio:KeyframeSet()
    V.assert(live ~= nil and getmetatable(live) == AnimKeyframeSet, "live keyframeSet is AnimKeyframeSet")
    for name in pairs(view.bones) do boneNames[#boneNames + 1] = name end
    table.sort(boneNames)
    V.assert(#boneNames >= 2, "view has at least two bones, got " .. tostring(#boneNames))
    srcFrame = MakeSrcFrame()
    print("[C27V] setup bones=" .. tostring(#boneNames) .. " socket=" .. tostring(view.socket ~= nil))
end)

-- ① 数据层：已存帧复制 → 逐字段相等、非同一表引用、排序、改目标不串源。
V.atFrame(8, function()
    local set = AnimKeyframeSet.New({})
    set.data["idle"] = { keys = { MakeSrcFrame(), { k = 0.83, bones = {} } } }
    V.assert(set:CopyFrame(view, "idle", 0.0, 0.5) == true, "CopyFrame stored frame returns true")
    local keys = set:Keys("idle")
    V.assert(#keys == 3 and HasK(keys, 0.0) and HasK(keys, 0.5) and HasK(keys, 0.83),
        "CopyFrame inserts dst key 0.50, keeps existing keys")
    V.assert(SortedAscending(keys), "keys sorted ascending by k")
    local dst = FrameByK(keys, 0.5)
    local src = FrameByK(keys, 0.0)
    V.assert(FrameEquals(dst, srcFrame), "copied frame equals source frame field-by-field")
    V.assert(dst ~= src and dst.bones ~= src.bones and dst.socket ~= src.socket,
        "dst frame does not share bones/socket table refs with src")
    V.assert(dst.bones[boneNames[1]] ~= src.bones[boneNames[1]]
        and dst.bones[boneNames[1]].rot ~= src.bones[boneNames[1]].rot,
        "nested bone rot table deep copied")
    dst.bones[boneNames[1]].rot[1] = 99
    dst.socket.scale = 99
    V.assert(src.bones[boneNames[1]].rot[1] ~= 99 and src.socket.scale ~= 99,
        "mutating dst bone/socket does not leak into src")
    dst.bones[boneNames[1]].rot[1] = srcFrame.bones[boneNames[1]].rot[1]
    dst.socket.scale = srcFrame.socket.scale
    print("[C27V] stored-frame deep copy + sort OK")
end)

-- ② 目标已有帧覆盖（不新增）；srcK 无帧时从 view 实时姿态快照。
local snapSet
V.atFrame(14, function()
    local set = AnimKeyframeSet.New({})
    set.data["idle"] = { keys = { MakeSrcFrame(), { k = 0.5, bones = { dummy = { rot = { 9, 9, 9, 9 }, pos = { 9, 9, 9 } } } } } }
    V.assert(set:CopyFrame(view, "idle", 0.0, 0.5) == true, "CopyFrame overwrites existing dst")
    local keys = set:Keys("idle")
    V.assert(#keys == 2, "overwrite does not append duplicate frame")
    V.assert(FrameEquals(FrameByK(keys, 0.5), srcFrame) and FrameByK(keys, 0.5).bones.dummy == nil,
        "dst frame fully replaced by deep-copied source")

    studio:Pause()
    V.assert(cmd.selectBone(boneNames[1]) == true, "select bone for live pose edit")
    V.assert(cmd.nudge("Y", "pos", 0.07) == true, "nudge live bone pose before copy")
    local expectedBones, expectedSocket = SnapExpected(view)
    snapSet = AnimKeyframeSet.New({})
    V.assert(snapSet:CopyFrame(view, "attack", 0.37, 0.62) == true,
        "CopyFrame from k without stored frame uses live view snapshot")
    local f = FrameByK(snapSet:Keys("attack"), 0.62)
    V.assert(f ~= nil, "live snapshot written at dst k=0.62")
    local n, expectedCount = 0, 0
    for _ in pairs(f.bones) do n = n + 1 end
    for _ in pairs(expectedBones) do expectedCount = expectedCount + 1 end
    V.assert(n == expectedCount and n > 0, "live snapshot records all canonical bones")
    for name, want in pairs(expectedBones) do
        local got = f.bones[name]
        V.assert(got ~= nil and ArrDiff(got.rot, want.rot) < 0.000001
            and ArrDiff(got.pos, want.pos) < 0.000001, "live snapshot bone matches view: " .. tostring(name))
    end
    if expectedSocket then
        V.assert(f.socket ~= nil and ArrDiff(f.socket.rot, expectedSocket.rot) < 0.000001
            and ArrDiff(f.socket.pos, expectedSocket.pos) < 0.000001
            and Close(f.socket.scale, expectedSocket.scale), "live snapshot socket matches view")
    end
    print("[C27V] overwrite + live snapshot OK bones=" .. tostring(n))
end)

-- ③ layer：cmd.copyKey 成功自动启用关键帧层；srcK 省略取当前定格 k。
V.atFrame(22, function()
    live.data["idle"] = { keys = { MakeSrcFrame() } }
    view:SetKeyframeSet(live)
    live:SetEnabled(false)
    V.assert(cmd.getKeyLayerEnabled() == false, "layer disabled before copy")
    V.assert(cmd.copyKey(0.66, 0.0) == true, "cmd.copyKey(dst, src) returns true")
    V.assert(live:IsEnabled() == true and cmd.getKeyLayerEnabled() == true,
        "copy auto-enables keyframe layer (ENG-022 semantics)")
    V.assert(HasK(live:Keys("idle"), 0.66), "cmd.copyKey writes dst frame")
    V.assert(FrameEquals(FrameByK(live:Keys("idle"), 0.66), srcFrame), "cmd.copyKey deep-copies source")
    studio:Seek(0.0, "idle")
    V.assert(math.abs(studio:GetState().k) < 0.001, "studio current k is 0.00 for implicit src")
    live:SetEnabled(false)
    V.assert(cmd.copyKey(0.77) == true, "cmd.copyKey(dst) uses current k as src")
    V.assert(live:IsEnabled() and HasK(live:Keys("idle"), 0.77), "implicit-src copy writes frame + enables layer")
    print("[C27V] cmd.copyKey explicit + implicit src + layer auto-enable OK")
end)

-- ④ 真实 UI：复制按钮 → 弹窗 → 合法输入 → 列表新增 + 状态文案 + 弹窗关闭。
V.atFrame(32, function()
    V.assert(type(AnimDebugScreen.__copyKeyClick) == "function"
        and type(AnimDebugScreen.__copyInputField) == "table"
        and type(AnimDebugScreen.__confirmCopyClick) == "function"
        and type(AnimDebugScreen.__cancelCopyClick) == "function"
        and type(AnimDebugScreen.__isCopyDialogVisible) == "function", "ENG-027 UI evidence hooks exposed")
    live.data["idle"] = { keys = { MakeSrcFrame() } }
    view:SetKeyframeSet(live)
    live:SetEnabled(false)
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == false, "dialog initially hidden")
    AnimDebugScreen.__copyKeyClick()
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == true, "real copy button opens modal dialog")
end)

V.atFrame(55, function()
    AnimDebugScreen.__copyInputField:SetValue("0.50")
    AnimDebugScreen.__confirmCopyClick()
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == false, "confirm closes dialog after valid input")
    local status = AnimDebugScreen.__getKeyStatus()
    V.assert(status ~= nil and status:find("已复制到", 1, true) ~= nil and status:find("0.50", 1, true) ~= nil,
        "UI status caption confirms copy to 0.50, got " .. tostring(status))
    V.assert(HasListK(cmd.listKeys(), 0.5), "real UI confirm adds k=0.50 to key list")
    V.assert(cmd.getKeyLayerEnabled() == true, "real UI copy enables keyframe layer")
    print("[C27V] UI valid copy status=" .. tostring(status))
end)

-- ⑤ 非法输入：abc / 空 / 超范围 → 提示且不关闭弹窗。
V.atFrame(80, function()
    AnimDebugScreen.__copyKeyClick()
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == true, "dialog reopened for bad input")
    AnimDebugScreen.__copyInputField:SetValue("abc")
    AnimDebugScreen.__confirmCopyClick()
    local hint = AnimDebugScreen.__getCopyHint()
    V.assert(hint ~= nil and hint:find("请输入 0~1 的数字", 1, true) ~= nil,
        "non-numeric input shows bad-input hint, got " .. tostring(hint))
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == true, "bad input does not close dialog")
end)

V.atFrame(105, function()
    AnimDebugScreen.__copyInputField:SetValue("")
    AnimDebugScreen.__confirmCopyClick()
    V.assert(AnimDebugScreen.__getCopyHint() == "请输入 0~1 的数字", "empty input shows bad-input hint")
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == true, "empty input does not close dialog")
end)

V.atFrame(130, function()
    AnimDebugScreen.__copyInputField:SetValue("1.5")
    AnimDebugScreen.__confirmCopyClick()
    V.assert(AnimDebugScreen.__getCopyHint() == "请输入 0~1 的数字", "out-of-range input shows bad-input hint")
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == true, "out-of-range input does not close dialog")
end)

-- ⑥ 取消：关闭弹窗且列表不变。
V.atFrame(155, function()
    AnimDebugScreen.__copyInputField:SetValue("0.9")
    local before = #cmd.listKeys()
    AnimDebugScreen.__cancelCopyClick()
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == false, "cancel closes dialog")
    V.assert(#cmd.listKeys() == before and not HasListK(cmd.listKeys(), 0.9), "cancel leaves key list unchanged")
    print("[C27V] invalid input + cancel OK keys=" .. tostring(before))
end)

V.atFrame(170, function()
    view:SetKeyframeSet(live)
    studio:Seek(0, "idle")
    -- 卫生：本脚本直接改过 AnimKeyframes.ById["hero_knight"]（debug studio 与正式游戏同源），
    -- 测完清掉，避免同进程内后续验证读到本脚本写入的 idle/attack 帧。
    AnimKeyframes.Clear("hero_knight")
    V.assert(AnimKeyframes.For("hero_knight") == nil, "test-written ById hero cleaned after ENG-027 validation")
    print("[C27V] ALL ENG-027 ASSERTIONS PASSED")
end)
