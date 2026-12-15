-- ============================================================================
-- 「灰烬余火」主题 token（UI_DESIGN §3）
--
-- 唯一视觉来源：色值 / 字号 / 尺寸 / 动效时长全部从这里取，UI 代码禁止裸写。
-- 字号沿用 urhox-libs 的 pt 单位（Label.fontSize 经 Theme.FontSize × 4/3 换算），
-- 设计基准 1280×720 逻辑像素，故 token 值 = 设计像素 ÷ 1.4 后取整。
-- ============================================================================

local Theme = require("urhox-libs/UI/Core/Theme")
local BaseTheme = require("urhox-libs/UI/Theme/DefaultDark")

local Ember = {}

Ember.ID = "ember"

-- ---------------------------------------------------------------------------
-- 色 token
-- ---------------------------------------------------------------------------

Ember.C = {
    INK_900 = { 14, 11, 9, 255 },
    INK_800 = { 26, 20, 16, 255 },
    INK_700 = { 36, 29, 23, 255 },
    ASH_600 = { 74, 66, 58, 255 },
    ASH_300 = { 168, 158, 146, 255 },
    ASH_100 = { 237, 229, 218, 255 },

    EMBER_600 = { 232, 116, 44, 255 },
    EMBER_500 = { 255, 154, 61, 255 },
    EMBER_200 = { 255, 201, 120, 255 },

    GOLD_500 = { 242, 185, 80, 255 },
    STAR_400 = { 155, 208, 232, 255 },
    STEEL_500 = { 91, 141, 184, 255 },
    MOSS_500 = { 107, 168, 107, 255 },
    BLOOD_600 = { 176, 58, 48, 255 },
    WILD_500 = { 138, 154, 91, 255 },
}

--- 品质色（与物品 rarity 字段一一对应，只用于稀有度表达）
Ember.RARITY = {
    common = { 181, 181, 181, 255 },
    rare = { 114, 242, 245, 255 },
    epic = { 239, 121, 255, 255 },
    legendary = { 255, 237, 0, 255 },
}

--- 取色并覆盖 alpha（0~255）
---@param color RGBAColor
---@param a integer
---@return RGBAColor
function Ember.Alpha(color, a)
    return { color[1], color[2], color[3], a }
end

--- 按 token 名取色（拼错立即报出可用名字，避免静默变灰）
---@param name string
---@return RGBAColor
function Ember.Color(name)
    local c = Ember.C[name]
    if not c then
        print("[EmberTheme] 未知色 token: " .. tostring(name))
        return { 255, 0, 255, 255 }
    end
    return c
end

---@param rarity string|nil
---@return RGBAColor
function Ember.RarityColor(rarity)
    return Ember.RARITY[rarity or "common"] or Ember.RARITY.common
end

-- ---------------------------------------------------------------------------
-- 字号 token（pt）
-- ---------------------------------------------------------------------------

Ember.FONT = {
    title = 17,     -- 设计 24px
    h1 = 14,        -- 设计 20px
    h2 = 12,        -- 设计 17px
    body = 11,      -- 设计 15px
    sub = 10,       -- 设计 13px
    caption = 8,    -- 设计 11px
    num = 10,       -- 设计 14px（数字统一 Bold）
}

-- ---------------------------------------------------------------------------
-- 尺寸 token（逻辑像素）
-- ---------------------------------------------------------------------------

Ember.SIZE = {
    SAFE = 24,
    RADIUS_PANEL = 14,
    RADIUS_CARD = 10,
    RADIUS_CTA = 8,
    RADIUS_SLOT = 8,

    HEADER_H = 44,
    CTA_H_META = 48,
    CTA_H_HUD = 56,

    SLOT_META = 56,
    SLOT_HUD = 64,
    MINIMAP = 96,

    PAD = 14,
}

-- ---------------------------------------------------------------------------
-- 动效 token（UI_DESIGN §5.1 三层模型）
-- ---------------------------------------------------------------------------

Ember.MOTION = {
    FAST = 0.09,
    PANEL = 0.22,
    SCREEN = 0.32,
    MIN_LOADING = 0.6,
    EASE_IN = "easeInCubic",
    EASE_OUT = "easeOutCubic",
    EASE_INOUT = "easeInOutCubic",
    POP = "easeOutBack",
}

--- 长按阈值（秒），技能三态 / 对话跳过 / 遗物槽卸下共用
Ember.LONG_PRESS = 0.5

--- 按钮防连点锁（秒）
Ember.CLICK_LOCK = 0.3

-- ---------------------------------------------------------------------------
-- urhox-libs 主题表（颜色映射到原生控件的语义槽）
-- ---------------------------------------------------------------------------

local colors = {}
for name, value in pairs(Ember.C) do colors[name] = value end

Ember.ThemeTable = Theme.ExtendTheme(BaseTheme, {
    colors = {
        primary = Ember.C.EMBER_600,
        primaryHover = Ember.C.EMBER_500,
        primaryPressed = { 196, 92, 30, 255 },
        primaryDeep = { 160, 74, 24, 255 },
        primarySoft = Ember.C.EMBER_200,
        primaryShadow = { 120, 54, 16, 255 },

        secondary = Ember.C.ASH_600,
        secondaryHover = { 96, 86, 76, 255 },
        secondaryPressed = { 58, 51, 45, 255 },
        secondaryDeep = Ember.C.INK_800,
        secondaryShadow = Ember.C.INK_900,

        background = Ember.C.INK_900,
        surface = Ember.C.INK_800,
        surfaceAlt = Ember.C.INK_700,
        surfaceRaised = { 46, 38, 30, 255 },
        overlay = { 14, 11, 9, 200 },

        text = Ember.C.ASH_100,
        textSecondary = Ember.C.ASH_300,
        textMuted = { 132, 123, 112, 255 },
        textPlaceholder = { 132, 123, 112, 255 },
        textInverse = Ember.C.INK_900,
        textDisabled = { 118, 110, 100, 255 },

        border = Ember.C.ASH_600,
        borderStrong = { 96, 86, 76, 255 },
        borderFocus = Ember.C.EMBER_500,
        divider = Ember.C.ASH_600,
        disabled = Ember.C.ASH_600,
        disabledBorder = { 62, 55, 48, 255 },
        disabledText = { 118, 110, 100, 255 },

        success = Ember.C.MOSS_500,
        successHover = { 128, 190, 128, 255 },
        successPressed = { 84, 138, 84, 255 },
        successShadow = { 62, 104, 62, 255 },

        warning = Ember.C.EMBER_200,
        warningPressed = { 214, 160, 88, 255 },
        error = Ember.C.BLOOD_600,
        errorHover = { 200, 74, 62, 255 },
        errorPressed = { 140, 44, 36, 255 },
        info = Ember.C.STEEL_500,

        hover = { 255, 255, 255, 22 },
        transparent = { 0, 0, 0, 0 },
    },
    typography = {
        fontFamily = "sans",
        h1 = { fontSize = Ember.FONT.title },
        h2 = { fontSize = Ember.FONT.h1 },
        h3 = { fontSize = Ember.FONT.h2 },
        body = { fontSize = Ember.FONT.body },
        bodySmall = { fontSize = Ember.FONT.sub },
        caption = { fontSize = Ember.FONT.caption },
    },
    spacing = { xs = 4, sm = 8, md = 16, lg = 24, xl = 32, xxl = 48 },
    radius = { none = 0, xs = 2, sm = 4, md = 8, lg = 14, xl = 24, full = 9999 },
    components = {
        Button = {
            height = Ember.SIZE.CTA_H_META,
            borderRadius = Ember.SIZE.RADIUS_CTA,
            fontSize = Ember.FONT.body,
            paddingHorizontal = 16,
        },
        ProgressBar = { height = 8, borderRadius = 4 },
        Toast = { borderRadius = 10 },
        Modal = { borderRadius = Ember.SIZE.RADIUS_PANEL },
    },
})

Theme.RegisterTheme(Ember.ID, Ember.ThemeTable)

--- 注册并返回主题名（供 UI.Init 使用）
---@return string
function Ember.Register()
    Theme.RegisterTheme(Ember.ID, Ember.ThemeTable)
    return Ember.ID
end

return Ember