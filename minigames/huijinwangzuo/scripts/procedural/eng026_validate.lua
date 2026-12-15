-- ENG-025-final 验证：去存档 + Lua 静态表固定资产
-- 不参与游戏启动，只有 preview validate --validate-test 显式加载时执行。

local AnimKeyframes = require("Game.Data.AnimKeyframes")
local Preset = require("Game.Data.AnimKeyframesPreset")
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")
local AnimKeyframeSet = require("Game.App.AnimKeyframeSet")
local CharacterView = require("Game.Battle.CharacterView")
local AnimProfiles = require("Game.Battle.AnimProfiles")
local SaveManager = require("Game.App.SaveManager")
local Heroes = require("Game.Data.Heroes")

local BONE = "R_Upperarm"
local PRESET_HERO = "eng026_preset_probe"
local EXPORT_HERO = "eng026_export_probe"

local studio, cmd = nil, nil
local baselineRot = nil

local function QTab(q)
    return { q.w, q.x, q.y, q.z }
end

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

local function Close(a, b, tol)
    return math.abs((tonumber(a) or 0) - (tonumber(b) or 0)) <= (tol or 0.00001)
end

local function AttackDuration(heroId)
    local profile = AnimProfiles.ForHero(heroId) or AnimProfiles.Default
    return profile.attackTime or 0.45
end

V.atFrame(2, function()
    -- ① 存档线清除（运行时部分；文档残留由 Bash grep 另行审计）
    V.assert(SaveManager.VERSION == 4, "SaveManager VERSION rolled back to 4")
    V.assert(SaveManager.GetAnimKeyframes == nil and SaveManager.SetAnimKeyframes == nil,
        "SaveManager keyframe save APIs removed")
    V.assert(SaveManager.Snapshot().animKeyframes == nil, "SaveManager data has no animKeyframes field")
    V.assert(AnimKeyframes.LoadFromSave == nil and AnimKeyframes.Persist == nil,
        "AnimKeyframes save bridge removed")
    V.assert(type(AnimKeyframes.MergePreset) == "function" and type(AnimKeyframes.ExportLua) == "function",
        "preset merge + Lua export APIs available")

    _G.DebugOpenAnimStudio(Heroes.DEFAULT_HERO)
    studio = AnimStudio.Get()
    cmd = AnimStudio.BuildUICtx().cmd
    V.assert(studio and studio.view and cmd, "studio + view + cmd available")
    print("[C26V] save-line removed; preset/export APIs ready")
end)

-- ② preset 合并：直接引用 preset 表；幂等；不覆盖已有 ById action。
V.atFrame(6, function()
    local presetData = {
        idle = { keys = {
            { k = 0.25, bones = { [BONE] = { rot = QTab(Quaternion(30, Vector3(0, 1, 0))), pos = { 0.1, 0.2, 0.3 } } } },
        } },
    }
    Preset[PRESET_HERO] = presetData
    AnimKeyframes.MergePreset()
    V.assert(AnimKeyframes.For(PRESET_HERO) == presetData, "preset table merged into ById by reference")

    AnimKeyframes.MergePreset()
    V.assert(AnimKeyframes.For(PRESET_HERO) == presetData, "MergePreset idempotent (same table)")

    local custom = { attack = { keys = { { k = 0.5, bones = {} } } } }
    local customAttack = custom.attack
    AnimKeyframes.ById[PRESET_HERO] = custom
    AnimKeyframes.MergePreset()
    V.assert(AnimKeyframes.ById[PRESET_HERO] == custom, "existing ById hero table not replaced by preset")
    V.assert(custom.attack == customAttack, "existing action preserved")
    V.assert(custom.idle == presetData.idle, "missing preset action merged as base")
    print("[C26V] preset merge direct-ref + idempotent + no-overwrite OK")
end)

-- ③ 正式游戏：preset 经 ById 被不传 keyframeSet 的 view 读取并生效。
V.atFrame(12, function()
    local hero = Heroes.DEFAULT_HERO
    AnimKeyframes.ById[hero] = nil  -- baseline 纯程序化
    local dur = AttackDuration(hero)

    local baseNode = studio.scene:CreateChild("ENG026_Baseline")
    local base = CharacterView.Create(baseNode, { heroId = hero })
    V.assert(base.bones[BONE] ~= nil, "baseline view has canonical bone " .. BONE)
    base.action = "attack"
    base.actionTime = 0.4 * dur
    local okBase, errBase = pcall(function() base:Update(0) end)
    V.assert(okBase, "baseline Update(0) no error: " .. tostring(errBase))
    baselineRot = QTab(base.bones[BONE].node.rotation)

    local keyQ = Quaternion(115, Vector3(0, 1, 0))
    Preset[hero] = {
        attack = { keys = {
            { k = 0.4, bones = { [BONE] = { rot = QTab(keyQ), pos = { 0.25, 0.05, 0.15 } } } },
        } },
    }
    AnimKeyframes.MergePreset()
    V.assert(AnimKeyframes.For(hero) == Preset[hero], "preset for default hero merged into ById")

    local keyNode = studio.scene:CreateChild("ENG026_PresetKeyed")
    local keyed = CharacterView.Create(keyNode, { heroId = hero })  -- 不传 keyframeSet
    V.assert(getmetatable(keyed.keyframeSet) == AnimKeyframeSet,
        "production view keyframeSet is AnimKeyframeSet instance")
    V.assert(type(keyed.keyframeSet.Apply) == "function", "production view keyframeSet has Apply")
    keyed.action = "attack"
    keyed.actionTime = 0.4 * dur
    local okKeyed, errKeyed = pcall(function() keyed:Update(0) end)
    V.assert(okKeyed, "preset keyed Update(0) no error: " .. tostring(errKeyed))
    local got = QTab(keyed.bones[BONE].node.rotation)
    local d = QDiff(got, baselineRot)
    V.assert(d > 0.01, "preset changes production pose qdiff>0.01, got " .. string.format("%.4f", d))
    V.assert(QDiff(got, QTab(keyQ)) < 0.002, "production pose lands on preset quaternion")
    print(string.format("[C26V] preset production active qdiff=%.4f", d))
end)

-- ④ Lua 序列化往返：复杂帧 + 多骨 + socket + 多 k，load 回表逐字段比对。
V.atFrame(18, function()
    local complex = {
        attack = { keys = {
            { k = 0.2,
              bones = {
                  ["Bip001 R UpperArm"] = { rot = { 0.1, 0.2, 0.3, 0.4 }, pos = { 1.25, -2.5, 3.75 } },
                  ["Bip001 Head"] = { rot = { 0.9, 0.1, -0.2, 0.3 }, pos = { -0.5, 1.125, 0.25 } },
              },
              socket = { rot = { 0.5, -0.25, 0.125, 0.75 }, pos = { 0.02, -0.04, 0.06 }, scale = 1.25 },
            },
            { k = 0.8,
              bones = {
                  ["Bip001 R UpperArm"] = { rot = { 0.7, 0.05, -0.1, 0.2 }, pos = { 0.75, 1.5, -2.25 } },
              },
            },
        } },
    }
    AnimKeyframes.ById[EXPORT_HERO] = complex
    local text = AnimKeyframes.ExportLua(EXPORT_HERO)
    V.assert(type(text) == "string" and #text > 0, "ExportLua returns non-empty text")
    V.assert(text:find("return {", 1, true) == 1, "export text starts with return {")
    V.assert(text:find(EXPORT_HERO, 1, true) ~= nil, "export text contains hero id")
    V.assert(type(load) == "function", "Lua load() available for roundtrip")
    local chunk, loadErr = load(text, "eng026_export", "t")
    V.assert(chunk ~= nil, "export text compiles as Lua: " .. tostring(loadErr))
    local okCall, exported = pcall(chunk)
    V.assert(okCall and type(exported) == "table", "export chunk returns table")
    local gotHero = exported[EXPORT_HERO]
    V.assert(gotHero ~= nil and gotHero.attack ~= nil and #gotHero.attack.keys == 2,
        "roundtrip keeps 2 keys in attack")
    local f1, f2 = gotHero.attack.keys[1], gotHero.attack.keys[2]
    V.assert(Close(f1.k, 0.2, 0.0001) and Close(f2.k, 0.8, 0.0001), "roundtrip k values preserved")
    V.assert(QDiff(f1.bones["Bip001 R UpperArm"].rot, { 0.1, 0.2, 0.3, 0.4 }) < 0.00001,
        "roundtrip bone rot (4 elements) preserved")
    V.assert(VDiff(f1.bones["Bip001 R UpperArm"].pos, { 1.25, -2.5, 3.75 }) < 0.00001,
        "roundtrip bone pos preserved")
    V.assert(f1.bones["Bip001 Head"] ~= nil, "roundtrip keeps second bone")
    V.assert(#f1.socket.rot == 4 and QDiff(f1.socket.rot, { 0.5, -0.25, 0.125, 0.75 }) < 0.00001,
        "roundtrip socket.rot is 4-array and equal")
    V.assert(VDiff(f1.socket.pos, { 0.02, -0.04, 0.06 }) < 0.00001, "roundtrip socket.pos preserved")
    V.assert(Close(f1.socket.scale, 1.25), "roundtrip socket.scale preserved")
    V.assert(f2.socket == nil, "frame without socket stays without socket")
    print("[C26V] ExportLua -> load() roundtrip OK")
end)

-- ⑤ 真实 UI 导出按钮：走 __exportPresetClick，回读剪贴板。
V.atFrame(24, function()
    V.assert(type(AnimDebugScreen.__exportPresetClick) == "function", "UI export hook exposed")
    AnimDebugScreen.__exportPresetClick()
    local uiSys = (type(ui) == "table" and ui) or GetUI()
    local clip = uiSys and uiSys:GetClipboardText() or nil
    V.assert(type(clip) == "string" and #clip > 0, "clipboard has exported text")
    V.assert(clip:find("return {", 1, true) == 1, "clipboard text starts with return {")
    V.assert(clip:find(EXPORT_HERO, 1, true) ~= nil, "clipboard text contains exported hero")
    V.assert(clip:find("Bip001 R UpperArm", 1, true) ~= nil, "clipboard text contains bone data")
    local status = AnimDebugScreen.__getKeyStatus()
    V.assert(status ~= nil and status:find("已复制 AnimKeyframesPreset.lua", 1, true) ~= nil,
        "UI status caption confirms preset export, got " .. tostring(status))
    print("[C26V] UI export clipboard OK bytes=" .. tostring(#clip))
end)

-- ⑥ 清理临时 preset / ById 数据。
V.atFrame(28, function()
    Preset[PRESET_HERO] = nil
    Preset[Heroes.DEFAULT_HERO] = nil
    AnimKeyframes.Clear(PRESET_HERO)
    AnimKeyframes.Clear(EXPORT_HERO)
    AnimKeyframes.Clear(Heroes.DEFAULT_HERO)
    V.assert(AnimKeyframes.For(PRESET_HERO) == nil, "temp preset hero cleaned from ById")
    V.assert(AnimKeyframes.For(EXPORT_HERO) == nil, "export probe hero cleaned from ById")
    studio:SpawnHero(Heroes.DEFAULT_HERO)
    print("[C26V] ALL ENG-025-FINAL ASSERTIONS PASSED")
end)
