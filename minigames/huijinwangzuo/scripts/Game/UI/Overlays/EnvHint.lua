-- ============================================================================
-- 环境提示（战斗 HUD 右侧短句）
--
-- 旁白在讲世界正在发生的变化时走这里，不进电影条、不打字、不带头像。
-- 新的一句贴在这一列最下方，旧句向上顶；同时大约 4 行，更老的淡出后移除。
-- 字色按这句话的意象，章默认色作底（左侧色条）。颜色只从 EmberTheme 里取。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local EnvHint = {}

local MAX_LINES = 4
local DEFAULT_LIFE = 3.5
local FADE_IN = 0.18
local FADE_OUT = 0.5
-- 交互键贴在 right=24、垂直约 40% 处；技能栏和电影条黑边都在底部约 200 逻辑像素内。
-- 这一列靠右，但右缘让开交互键，底缘抬到黑边和技能栏之上。
local RIGHT_INSET = 168
local BOTTOM_INSET = 216
local LINE_W = 260

---@class ChapterTint
---@field family string
---@field token string
---@field shade number|nil  向墨色压暗（0~1）
---@field wash number|nil   向灰白提亮（0~1）

---@type table<string, ChapterTint>
local CHAPTER = {
    m01 = { family = "fire", token = "EMBER_600" },             -- 暖红橙
    m02 = { family = "forest", token = "WILD_500" },            -- 灰绿
    m03 = { family = "fire", token = "EMBER_600", shade = 0.30 }, -- 暗橙
    m04 = { family = "snow", token = "STAR_400" },              -- 冷白蓝
    m05 = { family = "sand", token = "EMBER_200" },             -- 沙黄
    m06 = { family = "fire", token = "BLOOD_600" },             -- 熔铁红
    m07 = { family = "rift", token = "EPIC", shade = 0.35 },    -- 紫黑
    m08 = { family = "memory", token = "STAR_400", wash = 0.42 }, -- 淡青白
    m09 = { family = "hall", token = "GOLD_500" },              -- 灰金
    m10 = { family = "fire", token = "EMBER_500" },             -- 余烬金红
}

--- 一句里若明显是另一种意象，盖过章默认色。键按长到短，避免短词抢长词。
local IMAGERY = {
    { family = "fire", token = "EMBER_600", keys = { "热浪", "铁水", "炉口", "炉心", "炉", "烫", "熔", "火", "热" } },
    { family = "forest", token = "WILD_500", keys = { "林", "叶", "苔", "树" } },
    { family = "snow", token = "STAR_400", keys = { "白塔", "雪", "霜" } },
    { family = "sand", token = "EMBER_200", keys = { "沙" } },
    { family = "rift", token = "EPIC", keys = { "裂隙", "虚空", "渗" } },
    { family = "memory", token = "STAR_400", keys = { "海心", "海合", "记忆" } },
    { family = "hall", token = "GOLD_500", keys = { "厅柱", "前厅" } },
}

---@class EnvLine
---@field text string
---@field textColor RGBAColor
---@field baseColor RGBAColor
---@field token string
---@field remain number
---@field life number
---@field panel Panel|nil

---@type EnvLine[]
local lines_ = {}
---@type Panel|nil
local root_ = nil
---@type Panel|nil
local column_ = nil

local chapterKey_ = "m01"
local chapterFamily_ = "fire"
local chapterToken_ = "EMBER_600"
---@type RGBAColor
local chapterColor_ = Ember.C.EMBER_600

---@param token string
---@return RGBAColor
local function TokenColor(token)
    if token == "EPIC" then
        return Ember.RarityColor("epic")
    end
    return Ember.Color(token)
end

---@param a RGBAColor
---@param b RGBAColor
---@param t number
---@return RGBAColor
local function Mix(a, b, t)
    ---@param i integer
    ---@return integer
    local function Channel(i)
        return math.floor(a[i] + (b[i] - a[i]) * t + 0.5)
    end
    return { Channel(1), Channel(2), Channel(3), 255 }
end

---@param spec ChapterTint
---@return RGBAColor
local function ColorOf(spec)
    local base = TokenColor(spec.token)
    if spec.shade and spec.shade > 0 then
        return Mix(base, Ember.C.INK_900, spec.shade)
    end
    if spec.wash and spec.wash > 0 then
        return Mix(base, Ember.C.ASH_100, spec.wash)
    end
    return base
end

---@param text string
---@param key string
---@return integer
local function Count(text, key)
    local n = 0
    local i = 1
    while true do
        local j = string.find(text, key, i, true)
        if not j then return n end
        n = n + 1
        i = j + #key
    end
end

---@param text string
---@param tint string|RGBAColor|nil
---@return RGBAColor textColor
---@return RGBAColor baseColor
---@return string token
local function Resolve(text, tint)
    local base = chapterColor_
    if type(tint) == "string" and tint ~= "" then
        return TokenColor(tint), base, tint
    end
    if type(tint) == "table" then
        return tint, base, chapterToken_
    end
    -- 炉心那团没温度的火：意象是冷的，不再用熔铁红。
    if string.find(text, "没有温度", 1, true) then
        return TokenColor("EMBER_200"), base, "EMBER_200"
    end

    local chapterN = 0
    local topN = 0
    local topCount = 0
    local topToken = chapterToken_
    for _, im in ipairs(IMAGERY) do
        local n = 0
        for _, key in ipairs(im.keys) do
            n = n + Count(text, key)
        end
        if im.family == chapterFamily_ then
            chapterN = n
        elseif n > 0 then
            if n > topN then
                topN = n
                topCount = 1
                topToken = im.token
            elseif n == topN then
                topCount = topCount + 1
            end
        end
    end
    if topCount == 1 and topN > chapterN then
        return TokenColor(topToken), base, topToken
    end
    return base, base, chapterToken_
end

---@param item EnvLine
local function ApplyOpacity(item)
    if not item.panel then return end
    local shown = item.life - item.remain
    local alpha = 1.0
    if shown < FADE_IN then
        alpha = 0.25 + 0.75 * (shown / FADE_IN)
    end
    if item.remain < FADE_OUT then
        local out = item.remain / FADE_OUT
        if out < 0 then out = 0 end
        if out < alpha then alpha = out end
    end
    item.panel:SetOpacity(alpha)
end

local function Rebuild()
    if not column_ or not root_ then return end
    column_:ClearChildren()
    for _, item in ipairs(lines_) do
        local chip = UI.Panel {
            flexDirection = "row", alignItems = "stretch", gap = 8,
            paddingVertical = 3, paddingRight = 2,
            backgroundColor = Ember.Alpha(Ember.C.INK_900, 148),
            borderRadius = 4, pointerEvents = "none",
            children = {
                UI.Panel {
                    width = 3, height = "100%", borderRadius = 2,
                    pointerEvents = "none",
                    backgroundColor = item.baseColor,
                },
                UI.Label {
                    text = item.text, width = LINE_W,
                    fontSize = Ember.FONT.body, fontColor = item.textColor,
                    textAlign = "right", whiteSpace = "normal", maxLines = 3,
                },
            },
        }
        item.panel = chip
        column_:AddChild(chip)
        ApplyOpacity(item)
    end
    root_:SetVisible(#lines_ > 0)
end

--- 当前章节（missionId 前三段，如 m01_awakening → m01）。决定默认色。
---@param missionId string|nil
function EnvHint.SetChapter(missionId)
    local key = "m01"
    if type(missionId) == "string" and #missionId >= 3 then
        key = missionId:sub(1, 3)
    end
    local spec = CHAPTER[key]
    if not spec then
        key = "m01"
        spec = CHAPTER.m01
    end
    chapterKey_ = key
    chapterFamily_ = spec.family
    chapterToken_ = spec.token
    chapterColor_ = ColorOf(spec)
end

--- 挂到战斗 HUD（只建一次容器；换屏时先 Unmount）
---@param parent Panel
function EnvHint.Mount(parent)
    if root_ then EnvHint.Unmount() end
    column_ = UI.Panel {
        flexDirection = "column", justifyContent = "flex-end",
        alignItems = "flex-end", gap = 6, pointerEvents = "none",
    }
    root_ = UI.Panel {
        position = "absolute", right = RIGHT_INSET, bottom = BOTTOM_INSET,
        width = LINE_W + 24, pointerEvents = "none", visible = false,
        children = { column_ },
    }
    parent:AddChild(root_)
    Rebuild()
end

function EnvHint.Unmount()
    lines_ = {}
    column_ = nil
    root_ = nil
end

--- 推入一句环境描写。tint 为 Ember 色 token 或 RGBA；缺省按章节和句子意象解析。
---@param text string
---@param tint string|RGBAColor|nil
---@param duration number|nil
function EnvHint.Push(text, tint, duration)
    if not text or text == "" then return end
    local life = duration
    if type(life) ~= "number" or life <= 0 then life = DEFAULT_LIFE end
    local textColor, baseColor, token = Resolve(text, tint)
    while #lines_ >= MAX_LINES do
        table.remove(lines_, 1)
    end
    lines_[#lines_ + 1] = {
        text = text,
        textColor = textColor,
        baseColor = baseColor,
        token = token,
        remain = life,
        life = life,
        panel = nil,
    }
    print(string.format("[EnvHint] %s %s %s", chapterKey_, token, text))
    Rebuild()
end

function EnvHint.Clear()
    lines_ = {}
    Rebuild()
end

---@param dt number
function EnvHint.Update(dt)
    if #lines_ == 0 then return end
    local dropped = false
    for i = #lines_, 1, -1 do
        local item = lines_[i]
        item.remain = item.remain - dt
        if item.remain <= 0 then
            table.remove(lines_, i)
            dropped = true
        else
            ApplyOpacity(item)
        end
    end
    if dropped then Rebuild() end
end

EnvHint.SetChapter("m01")

return EnvHint
