-- ============================================================================
-- 技能栏（UI_DESIGN S20「技能栏」）
--
-- 右下 4 英雄技能 + 物品槽（固定槽位，不重排，空缺留白，GDD 6.4）。
-- 三态角标：自动 ▲ / 手动 ▼ / 关闭 ✕；长按 0.5s 循环切换（首次长按 toast 教学）。
-- CD 扫圈 + 中央整秒数字。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local NvgLayout = require("Game.UI.NvgLayout")

local SkillBar = {}

local MODE_ICON = { auto = "▲", manual = "▼", off = "✕" }
local MODE_COLOR = { auto = "MOSS_500", manual = "EMBER_200", off = "ASH_300" }

local BTN = Ember.SIZE.SLOT_HUD
local CLICK_SUPPRESS = 0.25     -- 长按结束后抑制误触点击

--- 冷却扫圈：整格压暗，再按「已冷却」比例从 12 点顺时针镂空（灰随剩余 CD 缩小，不会越盖越大）
---@param nvg NVGContextWrapper
---@param l { x: number, y: number, w: number, h: number }
---@param remaining number 剩余 CD 比例 0~1（1=刚施放）
local function RenderCooldown(nvg, l, remaining)
    if remaining <= 0.01 then return end
    local ink = Ember.Color("INK_900")
    local cx = l.x + l.w * 0.5
    local cy = l.y + l.h * 0.5
    local r = math.min(l.w, l.h) * 0.5
    local elapsed = 1 - remaining
    nvgSave(nvg)
    nvgScissor(nvg, l.x, l.y, l.w, l.h)
    nvgBeginPath(nvg)
    nvgRect(nvg, l.x, l.y, l.w, l.h)
    nvgFillColor(nvg, nvgRGBA(ink[1], ink[2], ink[3], 178))
    nvgFill(nvg)
    if elapsed > 0.001 then
        nvgGlobalCompositeOperation(nvg, NVG_DESTINATION_OUT)
        nvgBeginPath(nvg)
        nvgMoveTo(nvg, cx, cy)
        local a0 = -math.pi * 0.5
        local a1 = a0 + math.pi * 2 * elapsed
        nvgArc(nvg, cx, cy, r + 2, a0, a1, 1)
        nvgClosePath(nvg)
        nvgFillColor(nvg, nvgRGBA(0, 0, 0, 255))
        nvgFill(nvg)
        nvgGlobalCompositeOperation(nvg, NVG_SOURCE_OVER)
    end
    nvgRestore(nvg)
end

---@class SkillBarCtrl
---@field root Panel
---@field Rebuild fun(skills: table[], itemSlots: integer)
---@field Update fun(dt: number, skills: table[])

---@param onPress fun(skillId: string)          点击施放
---@param onLongPress fun(skillId: string)      长按切换三态
---@param onFirstLongPress fun()|nil            首次长按教学
---@return SkillBarCtrl
function SkillBar.Build(onPress, onLongPress, onFirstLongPress)
    ---@type table<string, table>
    local byId = {}
    local tutorialShown = false

    local root = UI.Panel {
        flexDirection = "row", gap = 6, alignItems = "flex-end",
    }

    --- 创建一个技能按钮列
    ---@param id string
    ---@param name string
    ---@param itemDefId string|nil
    ---@param icon string|nil
    ---@return Panel col, table entry
    local function MakeCol(id, name, itemDefId, icon)
        local cdLabel = UI.Label {
            text = "", fontSize = Ember.FONT.h1, fontWeight = "bold",
            fontColor = Ember.Color("ASH_100"), textAlign = "center",
            visible = false,
        }
        local modeLabel = UI.Label {
            text = "", fontSize = Ember.FONT.caption, fontWeight = "bold",
            fontColor = Ember.Color("MOSS_500"),
            position = "absolute", left = 3, top = 1,
        }
        local iconLabel = UI.Label {
            text = itemDefId and "物" or "技", fontSize = Ember.FONT.caption,
            fontColor = itemDefId
                and Ember.Alpha(Ember.Color("STAR_400"), 200)
                or Ember.Alpha(Ember.Color("ASH_300"), 190),
            textAlign = "center",
            position = "absolute", right = 4, top = 2,
            visible = icon == nil or icon == "",
        }
        local nameLabel = UI.Label {
            text = name, fontSize = Ember.FONT.sub, maxLines = 1,
            fontColor = Ember.Alpha(Ember.Color("ASH_100"), 240),
            textAlign = "center",
        }

        ---@type Label|nil
        local chargeLabel = nil
        if itemDefId then
            chargeLabel = UI.Label {
                text = "", fontSize = Ember.FONT.caption, fontWeight = "bold",
                fontColor = Ember.Color("GOLD_500"),
                position = "absolute", right = 3, bottom = 1,
            }
        end

        local cdOverlay = UI.Panel {
            position = "absolute", left = 0, top = 0, width = "100%", height = "100%",
            pointerEvents = "none",
        }

        local children = { cdOverlay, iconLabel, cdLabel, modeLabel }
        if chargeLabel then children[#children + 1] = chargeLabel end

        local entry = {
            cdLabel = cdLabel, modeLabel = modeLabel,
            chargeLabel = chargeLabel, itemDefId = itemDefId,
            suppressTimer = 0,
        }

        local btn = UI.Panel {
            width = BTN, height = BTN, borderRadius = Ember.SIZE.RADIUS_SLOT,
            backgroundColor = itemDefId
                and Ember.Alpha({ 84, 61, 115, 255 }, 235)
                or Ember.Alpha({ 56, 77, 122, 255 }, 232),
            backgroundImage = icon,
            backgroundFit = "cover",
            backgroundImageOpacity = icon and 0.92 or 0,
            justifyContent = "center", alignItems = "center",
            pointerEvents = "auto",
            onClick = function()
                -- 长按后系统可能再派发一次 click，抑制窗口内吞掉
                if entry.suppressTimer > 0 then return end
                onPress(id)
            end,
            onLongPressStart = function()
                if not tutorialShown then
                    tutorialShown = true
                    if onFirstLongPress then onFirstLongPress() end
                end
            end,
            onLongPressEnd = function()
                entry.suppressTimer = CLICK_SUPPRESS
                onLongPress(id)
            end,
            children = children,
        }
        entry.btn = btn
        entry.cdProgress = 0

        ---@param _self Panel
        ---@param nvg NVGContextWrapper
        cdOverlay.Render = function(_self, nvg)
            if entry.cdProgress <= 0.01 then return end
            local l = NvgLayout.Abs(cdOverlay)
            RenderCooldown(nvg, l, entry.cdProgress)
        end

        local col = UI.Panel {
            flexDirection = "column", alignItems = "center", gap = 2,
            width = BTN + 2,
            children = { btn, nameLabel },
        }
        return col, entry
    end

    ---@type SkillBarCtrl
    local ctrl = { root = root }

    --- 重建技能栏
    ---@param skills table[] { id, name, slot?, itemDefId? }
    ---@param itemSlots integer 最大物品槽位（-1 = 无物品技能）
    function ctrl.Rebuild(skills, itemSlots)
        root:ClearChildren()
        byId = {}

        for _, sk in ipairs(skills) do
            if not sk.slot or sk.slot < 0 then
                local col, entry = MakeCol(sk.id, sk.name, nil, sk.icon)
                byId[sk.id] = entry
                root:AddChild(col)
            end
        end

        ---@type table<integer, table>
        local bySlot = {}
        local maxSlot = itemSlots or -1
        for _, sk in ipairs(skills) do
            if sk.slot and sk.slot >= 0 then
                bySlot[sk.slot] = sk
                if sk.slot > maxSlot then maxSlot = sk.slot end
            end
        end
        for slot = 0, maxSlot do
            local sk = bySlot[slot]
            if sk then
                local col, entry = MakeCol(sk.id, sk.name, sk.itemDefId or "item", sk.icon)
                byId[sk.id] = entry
                root:AddChild(col)
            else
                -- 空缺槽位留白，保证后续按钮不位移
                root:AddChild(UI.Panel { width = BTN + 2, height = BTN + 22 })
            end
        end
    end

    --- 每帧刷新冷却 / 模式 / 充能 / 可用性
    ---@param dt number
    ---@param skills table[]
    function ctrl.Update(dt, skills)
        for _, sk in ipairs(skills) do
            local entry = byId[sk.id]
            if entry then
                local cd = sk.cd or 0
                local cdMax = sk.cdMax or 0
                local remaining = (cdMax > 0) and math.max(0, math.min(1, cd / cdMax)) or 0
                entry.cdProgress = remaining

                if cd > 0.05 then
                    entry.cdLabel:SetText(tostring(math.ceil(cd)))
                    entry.cdLabel:SetVisible(true)
                else
                    entry.cdLabel:SetVisible(false)
                end

                local mode = sk.mode or "auto"
                if entry.itemDefId then
                    entry.modeLabel:SetText("固")
                    entry.modeLabel:SetStyle({ fontColor = Ember.Color("ASH_300") })
                else
                    entry.modeLabel:SetText(MODE_ICON[mode] or MODE_ICON.auto)
                    entry.modeLabel:SetStyle({ fontColor = Ember.Color(MODE_COLOR[mode] or "MOSS_500") })
                end

                if entry.chargeLabel then
                    local ch = sk.charges
                    if ch == nil then
                        entry.chargeLabel:SetText("")
                    elseif ch < 0 then
                        entry.chargeLabel:SetText("∞")
                    else
                        entry.chargeLabel:SetText(tostring(ch))
                    end
                end

                local bg
                if cd > 0.05 then
                    bg = Ember.Alpha({ 41, 41, 51, 255 }, 235)
                elseif mode == "off" then
                    bg = Ember.Alpha({ 36, 36, 41, 255 }, 191)
                elseif not sk.usable then
                    bg = Ember.Alpha({ 64, 51, 46, 255 }, 217)
                elseif entry.itemDefId then
                    bg = Ember.Alpha({ 84, 61, 115, 255 }, 240)
                else
                    bg = Ember.Alpha({ 56, 107, 158, 255 }, 242)
                end
                entry.btn:SetBackgroundColor(bg)

                -- 长按抑制点击的窗口期随帧衰减
                if entry.suppressTimer > 0 then
                    entry.suppressTimer = math.max(0, entry.suppressTimer - dt)
                end
            end
        end
    end

    return ctrl
end

return SkillBar