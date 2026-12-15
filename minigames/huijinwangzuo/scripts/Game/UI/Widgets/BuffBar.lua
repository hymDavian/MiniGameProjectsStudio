-- ============================================================================
-- Buff / Debuff 栏（UI_DESIGN S20「Buff/Debuff 栏」）
--
-- 状态卡下方横排：玩家 buff 在左、debuff 在右；
-- 图标 + 叠层数字 + 剩余时间环；点击图标显示 tooltip（名称/效果/来源）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local NvgLayout = require("Game.UI.NvgLayout")

local BuffBar = {}

local ICON = 28

---@class BuffBarCtrl
---@field root Panel
---@field Update fun(dt: number, buffs: table[]|nil)

---@return BuffBarCtrl
function BuffBar.Build()
    local buffRow = UI.Panel { flexDirection = "row", gap = 4 }
    local debuffRow = UI.Panel { flexDirection = "row", gap = 4 }

    local root = UI.Panel {
        width = 212, flexDirection = "row", gap = 10,
        alignItems = "flex-start", visible = false,
        children = { buffRow, debuffRow },
    }

    local tipLabel = UI.Label {
        text = "", fontSize = Ember.FONT.caption, maxLines = 4,
        whiteSpace = "normal", lineHeight = 1.4,
        fontColor = Ember.Color("ASH_100"),
    }
    local tipPanel = UI.Panel {
        position = "absolute", left = 0, top = 34, width = 200,
        padding = 8, borderRadius = 8,
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 236),
        borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 200),
        pointerEvents = "none", visible = false,
        children = { tipLabel },
    }
    root:AddChild(tipPanel)

    local tipTimer = 0.0
    local lastSignature = ""

    --- 剩余时间环
    ---@param nvg NVGContextWrapper
    ---@param l table
    ---@param ratio number 0~1
    local function RenderTimerRing(nvg, l, ratio)
        if ratio >= 0.999 then return end
        local cx = l.x + l.w * 0.5
        local cy = l.y + l.h * 0.5
        local r = math.min(l.w, l.h) * 0.5 - 1
        local a0 = -math.pi * 0.5
        local a1 = a0 + math.pi * 2 * math.max(0, ratio)
        nvgBeginPath(nvg)
        nvgArc(nvg, cx, cy, r, a0, a1, 0)
        local rc = Ember.Color("ASH_100")
        nvgStrokeColor(nvg, nvgRGBA(rc[1], rc[2], rc[3], 150))
        nvgStrokeWidth(nvg, 2)
        nvgStroke(nvg)
    end

    ---@type table<Panel, number>
    local ringRatioByIcon = {}

    --- 单个图标
    ---@param buff table
    ---@return Panel
    local function MakeIcon(buff)
        local stackLabel = UI.Label {
            text = buff.stacks and buff.stacks > 1 and tostring(buff.stacks) or "",
            fontSize = Ember.FONT.caption, fontWeight = "bold",
            fontColor = Ember.Color("ASH_100"),
            position = "absolute", right = 1, bottom = 0,
        }
        local hasArt = buff.icon and buff.icon ~= ""
        local glyph = UI.Label {
            text = buff.debuff and "减" or "增",
            fontSize = Ember.FONT.body, fontWeight = "bold",
            fontColor = buff.debuff and Ember.Color("BLOOD_600") or Ember.Color("MOSS_500"),
            textAlign = "center",
            visible = not hasArt,
        }
        local icon = UI.Panel {
            width = ICON, height = ICON,
            borderRadius = 6, pointerEvents = "auto",
            backgroundColor = buff.debuff
                and Ember.Alpha(Ember.Color("BLOOD_600"), 60)
                or Ember.Alpha(Ember.Color("MOSS_500"), 55),
            backgroundImage = hasArt and buff.icon or nil,
            backgroundFit = "cover",
            backgroundImageOpacity = hasArt and 0.95 or 0,
            borderWidth = 1,
            borderColor = buff.debuff and Ember.Color("BLOOD_600") or Ember.Color("MOSS_500"),
            justifyContent = "center", alignItems = "center",
            onClick = function()
                tipLabel:SetText(string.format("%s\n剩余 %.1fs", buff.name, math.max(0, buff.remain)))
                tipPanel:SetVisible(true)
                tipTimer = 2.5
            end,
            children = { glyph, stackLabel },
        }
        ringRatioByIcon[icon] = 1.0
        ---@param _self Panel
        ---@param nvg NVGContextWrapper
        icon.Render = function(_self, nvg)
            local l = NvgLayout.Abs(icon)
            ---@cast icon Widget
            icon:RenderFullBackground(nvg)
            RenderTimerRing(nvg, l, ringRatioByIcon[icon] or 1.0)
        end
        return icon
    end

    ---@type BuffBarCtrl
    local ctrl = { root = root }

    ---@param dt number
    ---@param buffs table[]|nil
    function ctrl.Update(dt, buffs)
        if tipTimer > 0 then
            tipTimer = math.max(0, tipTimer - dt)
            if tipTimer <= 0 then tipPanel:SetVisible(false) end
        end

        local signatureParts = {}
        for _, b in ipairs(buffs or {}) do
            signatureParts[#signatureParts + 1] = b.id .. ":" .. tostring(b.stacks)
        end
        local signature = table.concat(signatureParts, ",")

        if signature ~= lastSignature then
            lastSignature = signature
            buffRow:ClearChildren()
            debuffRow:ClearChildren()
            for _, b in ipairs(buffs or {}) do
                local icon = MakeIcon(b)
                if b.debuff then
                    debuffRow:AddChild(icon)
                else
                    buffRow:AddChild(icon)
                end
            end
        end

        -- 时间环保留：buff 行在前、debuff 行在后，与 ordered 顺序一一对应
        local ordered = {}
        for _, b in ipairs(buffs or {}) do
            if not b.debuff then ordered[#ordered + 1] = b end
        end
        for _, b in ipairs(buffs or {}) do
            if b.debuff then ordered[#ordered + 1] = b end
        end
        local idx = 0
        local function RefreshRing(row)
            for _, icon in ipairs(row:GetChildren()) do
                idx = idx + 1
                local b = ordered[idx]
                if b and b.duration and b.duration > 0 then
                    ringRatioByIcon[icon] = math.max(0, math.min(1, b.remain / b.duration))
                else
                    ringRatioByIcon[icon] = 1.0
                end
            end
        end
        RefreshRing(buffRow)
        RefreshRing(debuffRow)

        root:SetVisible(#buffRow:GetChildren() > 0 or #debuffRow:GetChildren() > 0)
    end

    return ctrl
end

return BuffBar