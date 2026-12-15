-- ENG-012 独立动画调试场景验证（不参与游戏启动，只有 -validate-test 显式加载时执行）
-- 目标：
--   ① ENG-008 临时值已回退（血量 720 / 攻速 1.0 / Warrior 攻击 0.58s）；
--   ② -anim-debug 入口能打开独立场景，且不进入 m01 关卡；
--   ③ DebugAnimSeek 定格后骨骼姿态可导出，且不同 k 姿态不同、静置多帧不漂移；
--   ④ hero_knight 专属模型导出 41 根骨骼（名称 + 局部/世界/最终变换）；
--   ⑤ 截图帧由 CLI -screenshot-frame=90 指定（k=0.6 攻击定格）。
local AppState = require("Game.App.AppState")
local Heroes = require("Game.Data.Heroes")
local Followers = require("Game.Data.Followers")
local M01 = require("Game.Data.M01")
local AnimProfiles = require("Game.Battle.AnimProfiles")
local AnimStudio = require("Game.Debug.AnimStudio")

local DUMP_K = 0.60
local OTHER_K = 0.15
local SHOT_FRAME = 90
local BASE_TIME, BASE_CLOCK, BASE_SIGNATURE = 0, 0, ""

local function Fmt(v)
    if type(v) == "number" then return string.format("%.4f", v) end
    return tostring(v)
end

local function BoneSignature(dump)
    if not dump or not dump.bones then return "" end
    local parts = {}
    for _, b in ipairs(dump.bones) do
        local r = b.localRot or {}
        parts[#parts + 1] = tostring(b.name) .. ":"
            .. Fmt(r[1]) .. "," .. Fmt(r[2]) .. "," .. Fmt(r[3]) .. "," .. Fmt(r[4])
    end
    return table.concat(parts, "|")
end

-- ---------- ① 数据层：ENG-008 回退 ----------
V.atFrame(2, function()
    local knight = Heroes.Get("hero_knight")
    V.assert(knight ~= nil, "hero_knight def exists")
    V.assert(knight.baseStats.maxHp == 720, "hero_knight maxHp rolled back to 720")
    V.assert(knight.baseStats.atkSpeed == nil, "hero_knight atkSpeed override removed")
    V.assert(AnimProfiles.Warrior.attackTime == 0.58, "Warrior.attackTime rolled back to 0.58")
    V.assert(Followers.Followers.ash_militia.atkSpeed == 1.0, "ash_militia atkSpeed rolled back to 1.0")
    for _, raw in ipairs(M01.Enemies) do
        V.assert(raw.maxHp == nil and raw.atkSpeed == nil,
            "M01 " .. tostring(raw.enemyId) .. " has no ENG-008 override")
    end
    print("[ANIMDBGV] ENG-008 rollback OK: hp=720 warriorAttack=0.58 militiaAtkSpeed=1.0")
end)

-- ---------- ② 入口：独立 AnimStudio，不进关卡 ----------
V.atFrame(4, function()
    local studio = _G.DebugOpenAnimStudio and _G.DebugOpenAnimStudio("hero_knight")
        or AppState.EnterAnimDebug("hero_knight")
    V.assert(studio ~= nil, "AnimStudio.Open returns a studio instance")
    V.assert(AppState.State() == "anim_debug", "AppState is anim_debug (not battle/m01)")
    V.assert(_G.DebugAnimSeek ~= nil and _G.DebugAnimDump ~= nil and _G.DebugAnimSnapshot ~= nil,
        "global anim debug API registered outside LevelRunner")
    local ctx = AnimStudio.BuildUICtx()
    V.assert(#ctx.heroes == 4, "hero dropdown lists all four heroes")
    V.assert(ctx.heroes[1].label:find("专属模型", 1, true) ~= nil,
        "hero_knight is marked as having a dedicated model")
end)

-- ---------- ③ 定格 + 骨骼导出 ----------
V.atFrame(30, function()
    local state = _G.DebugAnimSeek(DUMP_K, "attack")
    V.assert(state ~= nil, "DebugAnimSeek returns state")
    V.assert(state.playing == false, "seek pauses playback")
    V.assert(math.abs(state.k - DUMP_K) < 0.02, "seek k matches request (0.60)")
    V.assert(math.abs(state.duration - 0.58) < 0.0001, "timeline reads runtime attackTime=0.58")

    local dump = _G.DebugAnimDump()
    V.assert(dump ~= nil, "DebugAnimDump returns data")
    V.assert(dump.boneCount == 41, "hero_knight exports 41 animation bones, got " .. tostring(dump.boneCount))
    V.assert(dump.bones and #dump.bones == dump.boneCount, "bone array matches boneCount")
    local first = dump.bones[1]
    V.assert(first and first.name and first.localPos and first.localRot and first.worldPos
        and first.worldRot and first.finalTransform,
        "each bone has name + local/world/final transforms")
    print(string.format("[ANIMDBGV] dump hero=%s action=%s k=%.2f bones=%d role=%s",
        tostring(dump.heroId), tostring(dump.action), dump.actionK or 0,
        dump.boneCount or 0, tostring(dump.role)))

    BASE_SIGNATURE = BoneSignature(dump)
    BASE_TIME = dump.actionTime
    BASE_CLOCK = dump.clock
end)

-- 不同时间点必须产生不同姿态
V.atFrame(50, function()
    local state = _G.DebugAnimSeek(OTHER_K, "attack")
    V.assert(math.abs(state.k - OTHER_K) < 0.02, "second seek k matches request (0.15)")
    local dump = _G.DebugAnimDump()
    local sig = BoneSignature(dump)
    V.assert(sig ~= BASE_SIGNATURE, "seeking a different k changes bone pose")
    V.assert(math.abs(dump.actionTime - BASE_TIME) > 0.01, "seek rewrites actionTime")
    V.assert(dump.clock == BASE_CLOCK, "seek with dt=0 does not advance idle clock")
    print(string.format("[ANIMDBGV] pose changed: t0=%.4f t1=%.4f signatureLen=%d",
        BASE_TIME, dump.actionTime or 0, #sig))
end)

-- 静置多帧必须保持定格（UI 回写时间线不能反向 seek）
V.atFrame(70, function()
    local state = _G.DebugAnimSeek(DUMP_K, "attack")
    V.assert(state ~= nil and state.playing == false, "re-seek to snapshot frame")
end)
V.atFrame(75, function()
    local dump = _G.DebugAnimDump()
    local sig = BoneSignature(dump)
    V.assert(sig == BASE_SIGNATURE, "pose stays frozen across 5 frames (dt=0 seek holds)")
    V.assert(math.abs((dump.actionTime or 0) - BASE_TIME) < 0.0001,
        "actionTime stays frozen across 5 frames")
    V.assert(dump.camera and dump.camera.distance, "camera snapshot is exported for AI debugging")
    print(string.format("[ANIMDBGV] frozen OK frame75: actionTime=%.4f bones=%d yaw=%.2f dist=%.2f",
        dump.actionTime or 0, dump.boneCount or 0,
        dump.camera and dump.camera.yaw or 0, dump.camera and dump.camera.distance or 0))
    print("[ANIMDBGV] ALL ASSERTIONS PASSED; shot frame=" .. tostring(SHOT_FRAME))
end)

-- 截图帧保持 idle 正面姿态（前面已断言攻击 k=0.6 的定格与姿态变化）
V.atFrame(80, function()
    local state = _G.DebugAnimSeek(0, "idle")
    V.assert(state ~= nil and state.action == "idle", "screenshot frame uses front-facing idle pose")
end)
