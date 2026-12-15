-- ENG-025 范围调整后验证：数据源统一 + 正式游戏生效（存档往返/Migrate 已挂起）
-- 不参与游戏启动，只有 preview validate --validate-test 显式加载时执行。

local AnimStudio = require("Game.Debug.AnimStudio")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")
local AnimKeyframes = require("Game.Data.AnimKeyframes")
local AnimKeyframeSet = require("Game.App.AnimKeyframeSet")
local CharacterView = require("Game.Battle.CharacterView")
local AnimProfiles = require("Game.Battle.AnimProfiles")
local Heroes = require("Game.Data.Heroes")

local STUDIO_HERO = "eng025_studio_probe"
local BONE = "R_Upperarm"

local studio, view, cmd = nil, nil, nil
local studioBone = nil
local savedK = nil
local baselineRot = nil
local keyQuat = nil
local heroOriginalSet = nil

local function QTab(q)
    return { q.w, q.x, q.y, q.z }
end

local function QDiff(a, b)
    if not a or not b then return -1 end
    local s = 0
    for i = 1, 4 do s = s + math.abs((a[i] or 0) - (b[i] or 0)) end
    return s
end

local function FindKey(keys, k)
    if not keys then return nil end
    for _, f in ipairs(keys) do
        if math.abs((f.k or 0) - k) < 0.0001 then return f end
    end
    return nil
end

-- 探针 hero 用默认占位骨架（Bip001*），正式 game 用 hero_knight（R_Upperarm）。
local function PickBone(v)
    if not v or not v.bones then return nil end
    if v.bones[BONE] then return BONE end
    for _, n in ipairs({ "Bip001 R UpperArm", "Bip001 R Forearm", "Bip001 Head" }) do
        if v.bones[n] then return n end
    end
    return next(v.bones)
end

local function AttackDuration(heroId)
    local profile = AnimProfiles.ForHero(heroId) or AnimProfiles.Default
    return profile.attackTime or 0.45  -- 与 CharacterView.ACTION_ATTACK_TIME 一致
end

V.atFrame(2, function()
    _G.DebugOpenAnimStudio(STUDIO_HERO)
    studio = AnimStudio.Get()
    view = studio and studio.view
    cmd = AnimStudio.BuildUICtx().cmd
    V.assert(studio and view and cmd, "studio + view + cmd available")
    V.assert(studio.heroId == STUDIO_HERO, "studio spawned probe hero")
    V.assert(getmetatable(studio:KeyframeSet()) == AnimKeyframeSet,
        "studio keyframe set is AnimKeyframeSet instance")
    V.assert(studio:KeyframeSet().data == AnimKeyframes.For(STUDIO_HERO),
        "studio working copy IS AnimKeyframes.ById[hero] (single source)")
    studio:Pause()
    studioBone = PickBone(view)
    V.assert(studioBone ~= nil, "probe view has a selectable bone")
    V.assert(cmd.selectBone(studioBone) == true, "select canonical bone for capture: " .. tostring(studioBone))
    print("[C25V] setup hero=" .. tostring(STUDIO_HERO) .. " bone=" .. tostring(studioBone))
end)

-- ① 真实 UI 存帧按钮：For(hero) 立即见帧，工作副本与 ById 同一引用（单一数据源）。
V.atFrame(8, function()
    local before = AnimKeyframes.For(STUDIO_HERO)
    V.assert(before ~= nil and before.idle == nil, "probe hero starts with no idle keys")
    V.assert(cmd.nudge("X", "rot", 24) == true, "nudge selected bone before real save click")
    savedK = studio:GetState().k
    AnimDebugScreen.__saveKeyClick()
    local set = AnimKeyframes.For(STUDIO_HERO)
    V.assert(set ~= nil and set.idle ~= nil and #set.idle.keys >= 1,
        "AnimKeyframes.For(hero) sees key immediately after real save click")
    local f = FindKey(set.idle.keys, savedK)
    V.assert(f ~= nil and f.bones[studioBone] ~= nil,
        "saved frame contains selected canonical bone: " .. tostring(studioBone))
    V.assert(studio:KeyframeSet().data == set, "studio set data still same ById reference after capture")
    local status = AnimDebugScreen.__getKeyStatus()
    V.assert(status ~= nil and string.find(status, "已存当前帧", 1, true) ~= nil,
        "real save button status caption, got " .. tostring(status))
    print(string.format("[C25V] single-source capture OK k=%.4f keys=%d", savedK, #set.idle.keys))
end)

-- ② 正式游戏接线：不传 keyframeSet，created view 也是可 Apply 的实例，姿态真实改变。
V.atFrame(20, function()
    local hero = Heroes.DEFAULT_HERO
    heroOriginalSet = AnimKeyframes.ById[hero]
    AnimKeyframes.ById[hero] = nil  -- 保证 baseline 是纯程序化姿态

    local function MakeView(name, opts)
        local node = studio.scene:CreateChild(name)
        return CharacterView.Create(node, opts)
    end

    local dur = AttackDuration(hero)
    local base = MakeView("ENG025_Baseline", { heroId = hero })
    V.assert(base.bones[BONE] ~= nil, "baseline view has canonical bone " .. BONE)
    base.action = "attack"
    base.actionTime = 0.4 * dur
    local okBase, errBase = pcall(function() base:Update(0) end)
    V.assert(okBase, "baseline Update(0) no error: " .. tostring(errBase))
    baselineRot = QTab(base.bones[BONE].node.rotation)

    keyQuat = Quaternion(115, Vector3(0, 1, 0))
    AnimKeyframes.ById[hero] = {
        attack = { keys = {
            { k = 0.4, bones = { [BONE] = { rot = QTab(keyQuat), pos = { 0.25, 0.05, 0.15 } } } },
        } },
    }
    local keyed = MakeView("ENG025_Keyed", { heroId = hero })  -- 关键：不传 keyframeSet
    V.assert(getmetatable(keyed.keyframeSet) == AnimKeyframeSet,
        "production view keyframeSet is AnimKeyframeSet instance")
    V.assert(type(keyed.keyframeSet.Apply) == "function",
        "production view keyframeSet has Apply (no method nil)")
    keyed.action = "attack"
    keyed.actionTime = 0.4 * dur
    local okKeyed, errKeyed = pcall(function() keyed:Update(0) end)
    V.assert(okKeyed, "keyed Update(0) no error: " .. tostring(errKeyed))
    local keyedRot = QTab(keyed.bones[BONE].node.rotation)
    V.assert(QDiff(keyedRot, baselineRot) > 0.01,
        "saved key changes production pose qdiff>0.01, got " .. string.format("%.4f", QDiff(keyedRot, baselineRot)))
    V.assert(QDiff(keyedRot, QTab(keyQuat)) < 0.002,
        "production pose lands on saved key quaternion")
    print(string.format("[C25V] production keyframe active qdiff=%.4f", QDiff(keyedRot, baselineRot)))
end)

-- ③ 裸表防护：opts.keyframeSet 传裸数据表也包装成实例并生效。
V.atFrame(24, function()
    local bare = { attack = { keys = {
        { k = 0.4, bones = { [BONE] = { rot = QTab(keyQuat), pos = { 0.3, 0.1, 0.2 } } } },
    } } }
    local node = studio.scene:CreateChild("ENG025_BareTable")
    local bareView = CharacterView.Create(node, {
        heroId = Heroes.DEFAULT_HERO,
        keyframeSet = bare,
    })
    V.assert(getmetatable(bareView.keyframeSet) == AnimKeyframeSet, "bare data table wrapped into instance")
    V.assert(type(bareView.keyframeSet.Apply) == "function", "wrapped bare table has Apply")
    V.assert(bareView.keyframeSet.data == bare, "wrapper keeps bare table by reference")
    bareView.action = "attack"
    bareView.actionTime = 0.4 * AttackDuration(Heroes.DEFAULT_HERO)
    local ok, err = pcall(function() bareView:Update(0) end)
    V.assert(ok, "wrapped bare table Update(0) no error: " .. tostring(err))
    local got = QTab(bareView.bones[BONE].node.rotation)
    V.assert(QDiff(got, baselineRot) > 0.01, "wrapped bare table keyframe applies in production view")

    local nilNode = studio.scene:CreateChild("ENG025_NilData")
    local nilView = CharacterView.Create(nilNode, { heroId = "eng025_no_data_hero" })
    V.assert(getmetatable(nilView.keyframeSet) == AnimKeyframeSet, "nil keyframeSet becomes empty instance")
    nilView.action = "attack"
    nilView.actionTime = 0.2
    local okNil, errNil = pcall(function() nilView:Update(0) end)
    V.assert(okNil, "empty instance Update(0) no error: " .. tostring(errNil))
    print("[C25V] bare-table + nil wrapper OK")
end)

-- ④ 清理探针数据（只动内存 ById，不碰存档）。
V.atFrame(36, function()
    AnimKeyframes.Clear(STUDIO_HERO)
    AnimKeyframes.Clear("eng025_no_data_hero")
    AnimKeyframes.ById[Heroes.DEFAULT_HERO] = heroOriginalSet
    studio:SpawnHero(Heroes.DEFAULT_HERO)
    print("[C25V] ALL ENG-025 C/D ASSERTIONS PASSED")
end)
