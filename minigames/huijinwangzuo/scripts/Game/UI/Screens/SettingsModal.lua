-- ============================================================================
-- S02 Settings（设置浮层，UI_DESIGN S02）
--
-- 分组：音频（BGM / 音效）、画面（画质档）、操作（摇杆模式）。
-- 修改即时生效并落盘（flag 持久化由 App 层回调实现）；浮层半透明 INK_900 60%，
-- 中央面板 640 宽，右上 ×。入口：Title / Hearth / Pause 三处。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local Settings = {}

local STRINGS = {
    TITLE = "设置",
    AUDIO = "音频",
    BGM = "背景音乐",
    SFX = "音效",
    VIDEO = "画面",
    QUALITY = "画质档",
    QUALITY_HIGH = "标准",
    QUALITY_LOW = "流畅",
    CONTROL = "操作",
    JOYSTICK = "摇杆模式",
    JOYSTICK_FLOAT = "浮动",
    JOYSTICK_FIXED = "固定",
    DRAG_CAST = "拖动施法",
    CLOSE = "关闭",
    NOTE = "修改即时生效",
}

---@class SettingsCtrl
---@field Show fun()
---@field Hide fun()
---@field Update fun(dt: number)
---@field OnHide fun()
---@field IsOpen fun(): boolean
---@field ApplyAudio fun()

---@class SettingsCallbacks
---@field onClose fun()|nil
---@field onSetFlag fun(key: string, value: any)|nil   持久化单个 flag（App 层实现）
---@field onApplyAudio fun(bgm: number, sfx: number)|nil
---@field flags table|nil                            初始 flag 快照

---@param parent Panel
---@param callbacks SettingsCallbacks
---@return SettingsCtrl
function Settings.Build(parent, callbacks)
    callbacks = callbacks or {}
    local flags = callbacks.flags or {} --[[@as table]]

    --- 持久化单个 flag（即时生效并落盘；落盘由 App 层负责 —— H1）
    ---@param key string
    ---@param value any
    local function Persist(key, value)
        flags[key] = value
        if callbacks.onSetFlag then callbacks.onSetFlag(key, value) end
    end

    -- ---------------------------------------------------------------------
    -- 分组构件
    -- ---------------------------------------------------------------------

    ---@param title string
    ---@param children Widget[]
    ---@return Panel
    local function Group(title, children)
        return UI.Panel {
            width = "100%", flexDirection = "column", gap = 8,
            padding = 12, borderRadius = Ember.SIZE.RADIUS_CARD,
            backgroundColor = Ember.Alpha(Ember.C.INK_700, 220),
            children = {
                UI.Panel {
                    flexDirection = "row", alignItems = "center", gap = 8,
                    children = {
                        UI.Panel {
                            width = 3, height = 14, borderRadius = 2,
                            backgroundColor = Ember.Color("EMBER_600"),
                        },
                        UI.Label {
                            text = title, fontSize = Ember.FONT.sub, fontWeight = "bold",
                            fontColor = Ember.Color("ASH_100"),
                        },
                    },
                },
                UI.Panel {
                    width = "100%", flexDirection = "column", gap = 10,
                    children = children,
                },
            },
        }
    end

    ---@param label string
    ---@param control Widget
    ---@return Panel
    local function Row(label, control)
        return UI.Panel {
            width = "100%", flexDirection = "row", alignItems = "center", gap = 12,
            children = {
                UI.Label {
                    text = label, fontSize = Ember.FONT.body, width = 110,
                    fontColor = Ember.Color("ASH_300"),
                },
                control,
            },
        }
    end

    -- 音频
    local bgmValue = flags.bgmVolume or 0.8
    local sfxValue = flags.sfxVolume or 1.0
    local bgmSlider = UI.Slider {
        id = "bgmSlider", width = 320, min = 0, max = 1, value = bgmValue,
        trackBgColor = Ember.Alpha(Ember.Color("ASH_600"), 200),
        trackFillColor = Ember.Color("EMBER_600"),
        thumbColor = Ember.Color("EMBER_500"),
        onChange = function(_, v)
            Persist("bgmVolume", v)
            if callbacks.onApplyAudio then callbacks.onApplyAudio(v, sfxValue) end
        end,
    }
    local sfxSlider = UI.Slider {
        id = "sfxSlider", width = 320, min = 0, max = 1, value = sfxValue,
        trackBgColor = Ember.Alpha(Ember.Color("ASH_600"), 200),
        trackFillColor = Ember.Color("EMBER_600"),
        thumbColor = Ember.Color("EMBER_500"),
        onChange = function(_, v)
            Persist("sfxVolume", v)
            if callbacks.onApplyAudio then callbacks.onApplyAudio(bgmValue, v) end
        end,
    }

    -- 画面
    local highQuality = flags.qualityHigh ~= false
    -- 先声明再赋值：闭包里引用自身时，local 作用域从声明之后才生效
    ---@type Button
    local qualityBtn
    qualityBtn = UI.Button {
        id = "qualityBtn",
        text = highQuality and STRINGS.QUALITY_HIGH or STRINGS.QUALITY_LOW,
        width = 120, height = 36, variant = "secondary",
        fontSize = Ember.FONT.sub,
        onClick = function()
            highQuality = not highQuality
            qualityBtn:SetText(highQuality and STRINGS.QUALITY_HIGH or STRINGS.QUALITY_LOW)
            Persist("qualityHigh", highQuality)
            -- 画质档落盘生效；阴影/后效开关在渲染管线接入后读取该 flag
        end,
    }

    -- 操作
    local fixedJoystick = flags.joystickFixed == true
    ---@type Button
    local joystickBtn
    joystickBtn = UI.Button {
        id = "joystickBtn",
        text = fixedJoystick and STRINGS.JOYSTICK_FIXED or STRINGS.JOYSTICK_FLOAT,
        width = 120, height = 36, variant = "secondary",
        fontSize = Ember.FONT.sub,
        onClick = function()
            fixedJoystick = not fixedJoystick
            joystickBtn:SetText(fixedJoystick and STRINGS.JOYSTICK_FIXED or STRINGS.JOYSTICK_FLOAT)
            Persist("joystickFixed", fixedJoystick)
        end,
    }

    local panel = UI.Panel {
        width = 620, padding = 20, borderRadius = Ember.SIZE.RADIUS_PANEL,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 250),
        borderWidth = 1, borderColor = Ember.Color("ASH_600"),
        flexDirection = "column", gap = 12, pointerEvents = "auto",
        onClick = function() end,
        children = {
            UI.Panel {
                width = "100%", flexDirection = "row",
                justifyContent = "space-between", alignItems = "center",
                children = {
                    UI.Label {
                        text = STRINGS.TITLE, fontSize = Ember.FONT.h1,
                        fontWeight = "bold", fontColor = Ember.Color("ASH_100"),
                        letterSpacing = 2,
                    },
                    UI.Button {
                        id = "settingsClose", text = "X", width = 32, height = 30,
                        variant = "secondary", fontSize = Ember.FONT.body,
                        paddingHorizontal = 0,
                        onClick = function()
                            if callbacks and callbacks.onClose then callbacks.onClose() end
                        end,
                    },
                },
            },
            Group(STRINGS.AUDIO, {
                Row(STRINGS.BGM, bgmSlider),
                Row(STRINGS.SFX, sfxSlider),
            }),
            Group(STRINGS.VIDEO, {
                Row(STRINGS.QUALITY, qualityBtn),
            }),
            Group(STRINGS.CONTROL, {
                Row(STRINGS.JOYSTICK, joystickBtn),
            }),
            UI.Label {
                text = STRINGS.NOTE, fontSize = Ember.FONT.caption,
                fontColor = Ember.Alpha(Ember.Color("ASH_300"), 180),
                textAlign = "center", width = "100%",
            },
        },
    }

    -- 全屏遮罩：显式 width/height 100% + 居中，避免父层未撑满时内容下坠
    local overlay = UI.Panel {
        position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
        width = "100%", height = "100%",
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 153),
        justifyContent = "center", alignItems = "center",
        visible = false, pointerEvents = "auto",
        children = { panel },
    }
    parent:AddChild(overlay)

    ---@type SettingsCtrl
    local ctrl = {}

    function ctrl.Show()
        overlay:SetVisible(true)
        panel:Animate({
            keyframes = {
                [0] = { scale = 0.92, opacity = 0 },
                [1] = { scale = 1.0, opacity = 1 },
            },
            duration = Ember.MOTION.PANEL,
            easing = Ember.MOTION.EASE_OUT,
            fillMode = "both",
        })
    end

    function ctrl.Hide()
        overlay:SetVisible(false)
        panel:StopAnimation()
    end

    function ctrl.Update(_dt) end

    function ctrl.OnHide()
        panel:StopAnimation()
        overlay:SetVisible(false)
    end

    function ctrl.IsOpen()
        return overlay:IsVisible()
    end

    --- 应用已保存的音量（启动时调用）
    function ctrl.ApplyAudio()
        if callbacks.onApplyAudio then callbacks.onApplyAudio(bgmValue, sfxValue) end
    end

    return ctrl
end

-- ---------------------------------------------------------------------------
-- 模块级门面（UIApp 挂载一次，任意屏调 Open/Close）
-- ---------------------------------------------------------------------------

---@type SettingsCtrl|nil
local instance_ = nil

--- 挂载到浮层根（UIApp.Init 调用一次）
---@param parent Panel
---@param callbacks SettingsCallbacks
function Settings.Mount(parent, callbacks)
    instance_ = Settings.Build(parent, callbacks)
    instance_.ApplyAudio()
end

function Settings.Open()
    if instance_ then instance_.Show() end
end

function Settings.Close()
    if instance_ then instance_.Hide() end
end

---@return boolean
function Settings.IsOpen()
    return instance_ ~= nil and instance_.IsOpen()
end

return Settings