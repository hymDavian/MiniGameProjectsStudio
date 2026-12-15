-- ============================================================================
-- 音效（程序化合成）+ BGM（《暗黑回响》存量 OGG）
--
-- SoundSynth 内置预设 + 一个自定义拾取音。SoundPlayer 负责语音池与抢占。
-- BGM 用独立常驻 SoundSource（SOUND_MUSIC），不占 SoundPlayer 的 voice 池。
-- 无音频设备（headless / 部分环境）时 Init 失败但不崩，所有播放静默降级。
-- 业务层只调 Sound.Xxx()，不直接依赖音频库。
-- ============================================================================

local SoundSynth = require("urhox-libs/Audio/SoundSynth")
local SoundPlayer = require("urhox-libs/Audio/SoundPlayer")

local Sound = {}

local ready_ = false
local lastHit_ = -1.0

--- BGM 常驻状态（Scene 只在战斗首次启动时创建；scene_ 一旦拿到就长期复用）
---@type table|nil
local scene_ = nil
---@type table|nil
local bgmSource_ = nil
---@type string|nil
local bgmPath_ = nil
--- 冷启动 Title/Meta 时 Scene 尚未创建，先记住最后一次请求，Init 后补播。
---@type string|nil
local pendingBgm_ = nil

--- 自定义拾取音（一声上行 chirp + 高频噪声 tick）
local function DefineCustom()
    SoundSynth.Define("pickup_coin", {
        sampleRate = 32000, variants = 2, peak = 0.6,
        build = function(ctx)
            local T = ctx.toolbox
            local rate = ctx.sampleRate
            local buf = AudioBuffer(rate, 0.25)
            buf:Mix(T.Chirp(rate, 0.12, 880, 1760 * (1 + 0.05 * ctx.variant)), 0, 1)
            buf:Mix(T.Burst(rate, ctx.rng, 0.03, 0.006, { highpass = 4000 }), 0, 0.3)
            return buf:Decay(0.08)
        end,
    })
end

--- 初始化音频（可重复调用，仅首次生效）
---@param scene Scene
---@param listenerNode Node|nil 3D 听者（一般放相机或玩家）
function Sound.Init(scene, listenerNode)
    -- Scene 只在 LevelRunner 首次启动时创建；重开关卡会换 Scene，
    -- 此时旧 SoundSource 失效，必须丢弃让下次 PlayBgm 重建。
    if scene and scene ~= scene_ then
        -- 重开关卡时把当前曲目记为待补播，避免 BGM 断在空档。
        local resume = bgmPath_
        scene_ = scene
        bgmSource_ = nil
        bgmPath_ = nil
        if resume then pendingBgm_ = resume end
    end
    -- 补播 Scene 创建前最后一次 BGM 请求（冷启动 Title/Meta 的请求会被 EnterBattle 覆盖）。
    if pendingBgm_ then
        local path = pendingBgm_
        pendingBgm_ = nil
        Sound.PlayBgm(path)
    end
    if ready_ then return end
    local ok = pcall(function()
        DefineCustom()
        SoundSynth.Prepare({
            "ui_click", "body_hit", "impact_armor",
            "energy_shot", "explosion", "charge_up_high", "pickup_coin",
        })

        if listenerNode then
            local l = listenerNode:GetComponent("SoundListener")
            if not l then l = listenerNode:CreateComponent("SoundListener") end
            audio:SetListener(l)
        end

        SoundPlayer.Init({ scene = scene, voices = { World = 16, Near = 8, Dry = 6 } })

        SoundPlayer.Register("ui_click", { bus = "Dry", max = 4, priority = 5 })
        SoundPlayer.Register("body_hit", { bus = "World", max = 8, priority = 4 })
        SoundPlayer.Register("impact_armor", { bus = "World", max = 6, priority = 4 })
        SoundPlayer.Register("energy_shot", { bus = "World", max = 6, priority = 6 })
        SoundPlayer.Register("explosion", { bus = "World", max = 3, priority = 9 })
        SoundPlayer.Register("charge_up_high", { bus = "Dry", max = 2, priority = 8 })
        SoundPlayer.Register("pickup_coin", { bus = "Dry", max = 3, priority = 7 })
    end)
    ready_ = ok
    if not ok then
        print("[Sound] 音频初始化失败（无音频设备时正常，播放将静默）")
    end
end

--- 播放已注册音效
---@param name string
---@param opts table|nil
function Sound.Play(name, opts)
    if not ready_ then return end
    pcall(SoundPlayer.Play, name, opts)
end

--- 命中音（按伤害类型，0.1s 节流避免普攻刷屏）
---@param element string|nil physical / magic
function Sound.Hit(element)
    if not ready_ then return end
    local t = time.elapsedTime
    if t - lastHit_ < 0.1 then return end
    lastHit_ = t
    pcall(SoundPlayer.Play, element == "magic" and "impact_armor" or "body_hit")
end

function Sound.UiClick() Sound.Play("ui_click") end
function Sound.Cast() Sound.Play("energy_shot") end
function Sound.Pickup() Sound.Play("pickup_coin") end
function Sound.LevelUp() Sound.Play("charge_up_high") end

--- 播放 BGM（存量 OGG，独立 SOUND_MUSIC 通道；相同路径重复调用不重播）
--- 无 Scene（冷启动 Title）或无音频设备时静默降级，不影响游戏流程。
---@param path string 资源路径，如 "audio/legacy/bgm_menu_loop.ogg"
---@param opts table|nil opts.gain 播放增益，默认 0.6（低于 SFX，避免盖过音效）
function Sound.PlayBgm(path, opts)
    if not path then return end
    if not scene_ then
        pendingBgm_ = path
        return
    end
    if bgmPath_ == path and bgmSource_ then return end
    local ok = pcall(function()
        local sound = cache:GetResource("Sound", path)
        if not sound then
            print("[Sound] BGM 资源缺失：" .. tostring(path))
            return
        end
        -- looped 是 Sound（共享资源）的属性；这里的素材只用作 BGM。
        sound.looped = true
        if not bgmSource_ then
            bgmSource_ = scene_:CreateComponent("SoundSource")
            bgmSource_:SetSoundType(SOUND_MUSIC)
        end
        bgmSource_:Play(sound, 0, (opts and opts.gain) or 0.6)
        bgmPath_ = path
    end)
    if not ok then
        print("[Sound] BGM 播放失败，静默降级：" .. tostring(path))
    end
end

--- 停止 BGM（保留 SoundSource 供下次复用）
function Sound.StopBgm()
    if not bgmSource_ then return end
    pcall(function() bgmSource_:Stop() end)
    bgmPath_ = nil
end

return Sound
