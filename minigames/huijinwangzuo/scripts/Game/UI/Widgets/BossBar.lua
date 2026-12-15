-- ============================================================================
-- Boss 血条（UI_DESIGN S20「Boss 血条」）
--
-- Boss 战激活时顶部中央出现：Boss 名 + 大血条（分阶段刻度线，配合触发器三阶段）。
-- 普通怪不显示。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local Art = require("Game.Data.Art")
local NvgLayout = require("Game.UI.NvgLayout")

local DEFAULT_BOSS_ART = Art.Enemies.throne_avatar

local BossBar = {}

---@class BossBarCtrl
---@field root Panel
---@field Update fun(dt: number, boss: table|nil)

---@return BossBarCtrl
function BossBar.Build()
    local nameLabel = UI.Label {
        text = "", fontSize = Ember.FONT.h2, fontWeight = "bold",
        fontColor = Ember.Color("EMBER_200"), textAlign = "center",
    }
    local portrait = UI.Panel {
        width = 56, height = 56, borderRadius = 28,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 235),
        backgroundImage = DEFAULT_BOSS_ART, backgroundFit = "cover",
        borderWidth = 2, borderColor = Ember.Color("EMBER_500"),
    }
    local pctLabel = UI.Label {
        text = "", fontSize = Ember.FONT.caption, fontWeight = "bold",
        fontColor = Ember.Alpha(Ember.Color("ASH_100"), 220),
        position = "absolute", left = 0, right = 0, top = 0, textAlign = "center",
    }
    local fill = UI.Panel {
        height = 12, borderRadius = 3,
        backgroundColor = Ember.Color("BLOOD_600"),
        position = "absolute", left = 0, top = 0,
    }
    local ghost = UI.Panel {
        height = 12, borderRadius = 3,
        backgroundColor = Ember.Alpha(Ember.Color("ASH_100"), 90),
        position = "absolute", left = 0, top = 0,
    }
    local track = UI.Panel {
        width = 420, height = 12, borderRadius = 3,
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 220),
        borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 200),
        children = { ghost, fill, pctLabel },
    }

    --- 阶段刻度线（25%/50%/75%）
    local scaleCanvas = UI.Panel {
        width = 420, height = 6, pointerEvents = "none",
    }
    local phaseThresholds = { 0.25, 0.5, 0.75 }
    ---@param nvg NVGContextWrapper
    scaleCanvas.Render = function(_self, nvg)
        local ash1 = Ember.Color("ASH_100")
        local l = NvgLayout.Abs(scaleCanvas)
        for _, t in ipairs(phaseThresholds) do
            local x = l.x + l.w * t
            nvgBeginPath(nvg)
            nvgMoveTo(nvg, x, l.y)
            nvgLineTo(nvg, x, l.y + l.h)
            nvgStrokeColor(nvg, nvgRGBA(ash1[1], ash1[2], ash1[3], 130))
            nvgStrokeWidth(nvg, 1)
            nvgStroke(nvg)
        end
    end

    local root = UI.Panel {
        position = "absolute", left = "50%", top = 18, width = 420,
        marginLeft = -210,
        flexDirection = "column", alignItems = "center", gap = 3,
        visible = false, pointerEvents = "none",
        children = { portrait, nameLabel, track, scaleCanvas },
    }

    local shownHp, ghostHp, ghostTimer = 1.0, 1.0, 0.0

    ---@type BossBarCtrl
    local ctrl = { root = root, Update = function() end }

    ---@param dt number
    ---@param boss table|nil
    function ctrl.Update(dt, boss)
        if not boss then
            if root:IsVisible() then root:SetVisible(false) end
            return
        end

        local maxHp = math.max(1, boss.maxHp or 1)
        local ratio = math.max(0, math.min(1, (boss.hp or 0) / maxHp))

        shownHp = ratio
        if ratio > ghostHp then
            ghostHp = ratio
            ghostTimer = 0
        else
            ghostTimer = ghostTimer + dt
            if ghostTimer >= 0.25 then
                ghostHp = math.max(ratio, ghostHp - dt / 0.4)
            end
        end

        fill:SetWidth(math.max(0, 420 * shownHp))
        ghost:SetWidth(math.max(0, 420 * ghostHp))
        portrait:SetBackgroundImage(boss.art or DEFAULT_BOSS_ART)
        nameLabel:SetText(boss.name or "")
        pctLabel:SetText(string.format("%d%%", math.floor(ratio * 100)))
        scaleCanvas.thresholds_ = boss.thresholds or { 0.25, 0.5, 0.75 }
        root:SetVisible(true)
    end

    return ctrl
end

return BossBar