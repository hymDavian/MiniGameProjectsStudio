-- ============================================================================
-- S01 Title（UI_DESIGN S01）
--
-- 灰烬粒子背景 + 字标；「继续冒险」显示当前进度 caption；「新的旅程」；
-- 左下设置、右下版本。背景不依赖原画（决议 #2：布局不因原画调整）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")
local Art = require("Game.Data.Art")
local NvgLayout = require("Game.UI.NvgLayout")

local STRINGS = {
    TAGLINE = "余烬在黑暗中等待",
    TITLE = "灰 烬 王 座",
    CONTINUE = "继续冒险",
    NEW_JOURNEY = "新的旅程",
    SETTINGS = "设置",
    VERSION = "v0.4",
    OVERWRITE_TITLE = "覆盖当前进度",
    OVERWRITE_BODY = "「新的旅程」将清空当前战役进度，此操作不可撤销。",
    OVERWRITE_OK = "覆盖并开始",
}

local TitleScreen = {}

local EMBER_COUNT = 26

--- 灰烬粒子（程序化；缓慢上浮 + 水平漂移）
---@param nvg NVGContextWrapper
---@param l table
---@param particles table[]
---@param t number
local function RenderEmbers(nvg, l, particles, t)
    local emb = Ember.Color("EMBER_500")
    for _, p in ipairs(particles) do
        local y = l.h - ((p.y + t * p.speed) % (l.h + 60))
        local x = l.w * p.x + math.sin(t * p.sway + p.phase) * p.amp
        local a = math.floor(p.alpha * (0.4 + 0.6 * math.abs(math.sin(t * 0.6 + p.phase))))
        nvgBeginPath(nvg)
        nvgCircle(nvg, l.x + x, l.y + y, p.size)
        nvgFillColor(nvg, nvgRGBA(emb[1], emb[2], emb[3], a))
        nvgFill(nvg)
    end
end

--- 远景剪影（程序化山脊 + 王座轮廓）
---@param nvg NVGContextWrapper
---@param l table
local function RenderSilhouette(nvg, l)
    local ink9 = Ember.Color("INK_900")
    local baseY = l.y + l.h * 0.86
    nvgBeginPath(nvg)
    nvgMoveTo(nvg, l.x, l.y + l.h)
    nvgLineTo(nvg, l.x, baseY)
    local steps = 14
    for i = 1, steps do
        local t = i / steps
        local x = l.x + l.w * t
        local h = (math.sin(t * 5.2) * 0.5 + math.sin(t * 11.7) * 0.25 + 0.4) * l.h * 0.11
        nvgLineTo(nvg, x, baseY - h)
    end
    nvgLineTo(nvg, l.x + l.w, l.y + l.h)
    nvgClosePath(nvg)
    nvgFillColor(nvg, nvgRGBA(ink9[1], ink9[2], ink9[3], 235))
    nvgFill(nvg)

    -- 王座剪影（底部区域；裁切到画面下沿，避免与按钮/字标抢视觉）
    local cx = l.x + l.w * 0.5
    local tw = l.w * 0.038
    local th = l.h * 0.16
    local ty = l.y + l.h * 0.90
    nvgSave(nvg)
    nvgIntersectScissor(nvg, l.x, l.y, l.w, l.h)
    nvgBeginPath(nvg)
    nvgRect(nvg, cx - tw, ty, tw * 2, th)
    nvgRect(nvg, cx - tw * 1.7, ty - th * 0.62, tw * 0.45, th * 1.62)
    nvgRect(nvg, cx + tw * 1.25, ty - th * 0.62, tw * 0.45, th * 1.62)
    nvgRect(nvg, cx - tw * 1.7, ty - th * 0.74, tw * 3.4, th * 0.14)
    nvgFillColor(nvg, nvgRGBA(ink9[1], ink9[2], ink9[3], 250))
    nvgFill(nvg)
    nvgRestore(nvg)
end

--- 注册
function TitleScreen.Register()
    ScreenManager.Register({
        id = "title",
        Build = function(ctx)
            local meta = ctx.meta or {}
            local t = 0.0

            local particles = {}
            for i = 1, EMBER_COUNT do
                local fi = i
                particles[#particles + 1] = {
                    x = ((fi * 0.6180339887) % 1.0),
                    y = ((fi * 0.3819660113) % 1.0) * 400,
                    speed = 8 + (fi % 5) * 4,
                    sway = 0.35 + (fi % 3) * 0.17,
                    phase = fi * 0.9,
                    amp = 10 + (fi % 4) * 7,
                    size = 0.8 + (fi % 3) * 0.55,
                    alpha = 110 + (fi % 4) * 26,
                }
            end

            local artCanvas = UI.Panel {
                position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
                backgroundImage = Art.Title,
                backgroundFit = "cover", backgroundImageOpacity = 0.38,
                pointerEvents = "none",
            }

            local bgCanvas = UI.Panel {
                position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
                pointerEvents = "none",
            }
            ---@param _self Panel
            ---@param nvg NVGContextWrapper
            bgCanvas.Render = function(_self, nvg)
                local ink9 = Ember.Color("INK_900")
                local l = NvgLayout.Abs(bgCanvas)
                -- 暖黑底 + 底部余烬光（暗暖橙 = INK_800 与 EMBER_600 的中间调）
                local warm = Ember.Color("INK_700")
                local grad = nvgLinearGradient(nvg, l.x, l.y, l.x, l.y + l.h,
                    nvgRGBA(ink9[1], ink9[2], ink9[3], 205),
                    nvgRGBA(warm[1], warm[2], warm[3], 145))
                nvgBeginPath(nvg)
                nvgRect(nvg, l.x, l.y, l.w, l.h)
                nvgFillPaint(nvg, grad)
                nvgFill(nvg)

                RenderSilhouette(nvg, l)
                RenderEmbers(nvg, l, particles, t)
            end

            local hasSave = meta.hasSave == true
            local progressText = meta.progressText or ""

            local children = {}

            -- 「继续冒险」（有存档才显示）
            if hasSave then
                children[#children + 1] = UI.Button {
                    id = "btnContinue",
                    text = STRINGS.CONTINUE,
                    width = 280, height = Ember.SIZE.CTA_H_META + 8,
                    fontSize = Ember.FONT.body, fontWeight = "bold",
                    onClick = UIApp.SafeClick("title_continue", function()
                        if ctx.cmd and ctx.cmd.onContinue then ctx.cmd.onContinue() end
                    end),
                }
                if progressText ~= "" then
                    children[#children + 1] = UI.Label {
                        text = progressText, fontSize = Ember.FONT.caption,
                        fontColor = Ember.Color("ASH_300"),
                        marginBottom = 8,
                    }
                end
            end

            children[#children + 1] = UI.Button {
                id = "btnNewJourney",
                text = STRINGS.NEW_JOURNEY,
                width = 280, height = Ember.SIZE.CTA_H_META + 8,
                fontSize = Ember.FONT.body, fontWeight = "bold",
                variant = hasSave and "secondary" or "primary",
                onClick = UIApp.SafeClick("title_new", function()
                    if hasSave then
                        -- 老玩家「新的旅程」需二次确认（S02 规则：走 O02）
                        UIApp.Confirm({
                            title = STRINGS.OVERWRITE_TITLE,
                            body = STRINGS.OVERWRITE_BODY,
                            danger = true,
                            okText = STRINGS.OVERWRITE_OK,
                            onOk = function()
                                if ctx.cmd and ctx.cmd.onNewGame then ctx.cmd.onNewGame(true) end
                            end,
                        })
                    else
                        if ctx.cmd and ctx.cmd.onNewGame then ctx.cmd.onNewGame(false) end
                    end
                end),
            }

            local root = UI.Panel {
                width = "100%", height = "100%",
                backgroundColor = Ember.Color("INK_900"),
                justifyContent = "center", alignItems = "center",
                children = {
                    bgCanvas,
                    artCanvas,
                    UI.Panel {
                        flexDirection = "column", alignItems = "center", gap = 10,
                        marginTop = -40,
                        children = {
                            UI.Label {
                                text = STRINGS.TAGLINE, fontSize = Ember.FONT.sub,
                                fontColor = Ember.Alpha(Ember.Color("ASH_300"), 220),
                                marginBottom = 2,
                            },
                            UI.Label {
                                text = STRINGS.TITLE, fontSize = Ember.FONT.title + 6,
                                fontWeight = "bold", fontColor = Ember.Color("ASH_100"),
                                letterSpacing = 4,
                                textShadow = { offsetX = 0, offsetY = 0, blur = 18,
                                               color = Ember.Alpha(Ember.Color("EMBER_600"), 160) },
                                marginBottom = 22,
                            },
                        },
                    },
                    UI.Panel {
                        flexDirection = "column", alignItems = "center", gap = 4,
                        children = children,
                    },
                    -- 左下设置 / 右下版本
                    UI.Panel {
                        position = "absolute", left = Ember.SIZE.SAFE,
                        bottom = Ember.SIZE.SAFE,
                        children = {
                            UI.Button {
                                id = "btnSettings",
                                text = STRINGS.SETTINGS, width = 92, height = 36,
                                fontSize = Ember.FONT.sub, variant = "secondary",
                                onClick = UIApp.SafeClick("title_settings", function()
                                    if ctx.cmd and ctx.cmd.onOpenSettings then ctx.cmd.onOpenSettings() end
                                end),
                            },
                        },
                    },
                    UI.Label {
                        text = STRINGS.VERSION, fontSize = Ember.FONT.caption,
                        fontColor = Ember.Alpha(Ember.Color("ASH_300"), 160),
                        position = "absolute", right = Ember.SIZE.SAFE,
                        bottom = Ember.SIZE.SAFE,
                    },
                },
            }

            -- 把字标组插到按钮组之前（children 顺序已在构造时确定，这里仅记录上下文）
            return root, {
                Update = function(dt) t = t + dt end,
            }
        end,
    })
end

return TitleScreen