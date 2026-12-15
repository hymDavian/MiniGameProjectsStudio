-- 创作工具验证（不参与游戏启动，只有 -validate-test 显式加载时执行）
-- 覆盖 AnimStudio 提速工具：姿态模板套用 / 左右镜像纯函数 / 程序化烘焙初稿 / 跨动作克隆。
-- 与 anim_debug_validate.lua 同范式：V.atFrame 排队断言，内存态不落盘。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimKeyframeSet = require("Game.App.AnimKeyframeSet")
local AnimPosePresets = require("Game.Data.AnimPosePresets")
local AnimKeyframes = require("Game.Data.AnimKeyframes")

-- ---------- ① 纯函数：左右镜像（骨名互换 + 四元数 x/z 反号） ----------
V.atFrame(2, function()
    local src = {
        ["L_Hand"] = { rot = { 1, 0.1, 0.2, 0.3 }, pos = { 0.01, 0.15, 0.0 } },
        ["Head"] = { rot = { 1, 0.0, 0.0, 0.0 } },
    }
    local mirrored = AnimKeyframeSet.MirrorBones(src)
    V.assert(type(mirrored) == "table", "MirrorBones returns a table")
    V.assert(mirrored["R_Hand"] ~= nil, "L_Hand mirrored to R_Hand")
    V.assert(mirrored["L_Hand"] == nil, "original L_Hand key removed after mirror")
    V.assert(mirrored["Head"] ~= nil, "midline bone Head keeps its name")
    local r = mirrored["R_Hand"].rot
    V.assert(math.abs(r[1] - 1) < 1e-6 and math.abs(r[2] + 0.1) < 1e-6
        and math.abs(r[3] - 0.2) < 1e-6 and math.abs(r[4] + 0.3) < 1e-6,
        "mirrored rot flips x/z, keeps w/y")
    -- 不共享引用：改镜像表不影响源表
    mirrored["R_Hand"].rot[2] = 0.999
    V.assert(math.abs(src["L_Hand"].rot[2] - 0.1) < 1e-6, "mirror result is a deep copy")
    print("[ANIMTOOLSV] mirror pure-function OK")
end)

-- ---------- ② 模板库：列表非空，已验收三帧可取出 ----------
V.atFrame(4, function()
    local list = AnimPosePresets.List()
    V.assert(#list >= 3, "preset list has the three attack poses, got " .. #list)
    local windup = AnimPosePresets.Get("attack_windup")
    V.assert(windup ~= nil and type(windup.bones) == "table", "attack_windup preset loads")
    V.assert(next(windup.bones) ~= nil, "windup preset has bone entries")
    local reset = AnimPosePresets.Get("reset_bind")
    V.assert(reset ~= nil and next(reset.bones) == nil, "reset_bind preset is empty bones")
    print("[ANIMTOOLSV] preset library OK: " .. #list .. " presets")
end)

-- ---------- ③ 打开调试场景，模板套用命中真实骨骼 ----------
V.atFrame(10, function()
    local studio = _G.DebugOpenAnimStudio and _G.DebugOpenAnimStudio("hero_knight")
        or AnimStudio.Open("hero_knight")
    V.assert(studio ~= nil, "AnimStudio opened for hero_knight")
    studio:Seek(0, "attack")
    local hit = studio:ApplyPosePreset("attack_windup")
    V.assert(hit > 10, "windup preset applies to >10 bones, got " .. tostring(hit))
    local resetHit = studio:ApplyPosePreset("reset_bind")
    V.assert(resetHit == -1, "reset_bind returns reset marker (-1)")
    print("[ANIMTOOLSV] apply preset hit=" .. tostring(hit))
end)

-- ---------- ④ 跨动作克隆：attack 三帧深拷贝到 idle ----------
V.atFrame(20, function()
    local studio = AnimStudio.Get()
    V.assert(studio ~= nil, "studio instance alive")
    studio:Seek(0, "idle")
    local n = studio:CloneAction("hero_knight", "attack")
    V.assert(n == 3, "clone copies 3 attack frames to idle, got " .. tostring(n))
    local idleSet = AnimKeyframes.For("hero_knight")
    local idleKeys = idleSet and idleSet["idle"] and idleSet["idle"].keys
    V.assert(idleKeys and #idleKeys == 3, "idle action now holds 3 cloned frames")
    -- 深拷贝：改目标帧不能串回源 attack 帧
    local dst = idleKeys[1].bones["L_Upperarm"]
    local srcEntry = AnimKeyframes.For("hero_knight")["attack"].keys[1].bones["L_Upperarm"]
    if dst and dst.rot then dst.rot[2] = 0.777 end
    V.assert(srcEntry and math.abs(srcEntry.rot[2] - 0.777) > 1e-6,
        "cloned frame does not share rot table with source")
    print("[ANIMTOOLSV] clone OK frames=" .. tostring(n))
end)

-- ---------- ⑤ 烘焙初稿：程序化曲线均匀采样成 N 帧 ----------
V.atFrame(30, function()
    local studio = AnimStudio.Get()
    studio:Seek(0, "idle")
    local n = studio:BakeAction(5)
    V.assert(n == 5, "bake produces 5 frames, got " .. tostring(n))
    local idleKeys = AnimKeyframes.For("hero_knight")["idle"].keys
    local prevK = -1
    for _, f in ipairs(idleKeys) do
        V.assert(f.k >= 0 and f.k <= 1, "baked k in [0,1]")
        V.assert((f.k or 0) > prevK, "baked frames are ascending")
        prevK = f.k
    end
    V.assert(math.abs(idleKeys[1].k) < 1e-6 and math.abs(idleKeys[#idleKeys].k - 1) < 1e-6,
        "bake covers k=0 and k=1")
    print("[ANIMTOOLSV] bake OK frames=" .. tostring(n))
    print("[ANIMTOOLSV] ALL ASSERTIONS PASSED")
end)
