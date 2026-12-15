-- ============================================================================
-- S24 Dialogue（电影条，UI_DESIGN S24）
--
-- 上下黑边 12%、对话条 30% 屏高、头像 96×96 描边、打字机 40 字/秒、
-- 点击立即补全；右上「跳过」长按 0.5s 生效（防误触）、「自动」开关（2.5s 推进）。
-- 战斗中的 Boss 台词走字幕条（顶部单行，不进对话态）——由 BattleScreen 的
-- 顶部黑边内文案承担，本模块只管电影条对话。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local Art = require("Game.Data.Art")

local DialogueBar = {}

local STRINGS = {
    SKIP = "跳过（长按）",
    AUTO = "自动",
    CONTINUE = "点击继续",
}

local AUTO_DELAY = 2.5

---@class DialogueBarCtrl
---@field Show fun(speaker: string, visibleText: string, isTyping: boolean)
---@field Hide fun()
---@field Update fun(dt: number)
---@field OnHide fun()

---@param parent Panel
---@param barTop Panel  顶部黑边（由 BattleScreen 创建，对话时一起显隐）
---@param callbacks { onAdvance: fun(), onSkip: fun() }
---@return DialogueBarCtrl
function DialogueBar.Build(parent, barTop, callbacks)
    local autoMode = false
    local autoTimer = 0.0
    local typing = false

    local speakerLabel = UI.Label {
        text = "", fontSize = Ember.FONT.h2, fontWeight = "bold",
        fontColor = Ember.Color("EMBER_200"),
    }
    local textLabel = UI.Label {
        text = "", fontSize = Ember.FONT.body, lineHeight = 1.7,
        fontColor = Ember.Color("ASH_100"), whiteSpace = "normal", maxLines = 5,
    }
    local hintLabel = UI.Label {
        text = STRINGS.CONTINUE, fontSize = Ember.FONT.caption,
        fontColor = Ember.Alpha(Ember.Color("ASH_300"), 170),
        textAlign = "right", flexGrow = 1,
    }

    local avatar = UI.Panel {
        width = 96, height = 96, borderRadius = 8,
        backgroundColor = Ember.Alpha(Ember.Color("EMBER_600"), 55),
        borderWidth = 2, borderColor = Ember.Color("EMBER_600"),
        justifyContent = "center", alignItems = "center",
        children = {
            UI.Label {
                id = "dlgAvatarGlyph", text = "？", fontSize = Ember.FONT.title,
                fontWeight = "bold", fontColor = Ember.Color("EMBER_200"),
            },
        },
    }

    -- 先声明再赋值：闭包里引用自身时，local 作用域从声明之后才生效
    ---@type Button
    local autoBtn
    autoBtn = UI.Button {
        id = "dlgAuto", text = STRINGS.AUTO, width = 92, height = 32,
        variant = "secondary", fontSize = Ember.FONT.caption,
        onClick = function()
            autoMode = not autoMode
            autoBtn:SetVariant(autoMode and "primary" or "secondary")
            autoTimer = AUTO_DELAY
        end,
    }
    local skipBtn = UI.Button {
        id = "dlgSkip", text = STRINGS.SKIP, width = 112, height = 32,
        variant = "danger", fontSize = Ember.FONT.caption,
        onLongPressEnd = function()
            if callbacks.onSkip then callbacks.onSkip() end
        end,
        onClick = function()
            -- 短按不跳过：防误触（需要长按 0.5s）
        end,
    }

    -- 对话条：位于底部黑边内（黑边 30% 屏高由外部布局决定，这里给固定高度）
    local bar = UI.Panel {
        position = "absolute", left = 0, right = 0, bottom = 0, height = 200,
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 246),
        borderTopWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 200),
        flexDirection = "row", alignItems = "center", gap = 18,
        paddingHorizontal = 32, paddingVertical = 20,
        visible = false, pointerEvents = "auto",
        onClick = function()
            if callbacks.onAdvance then callbacks.onAdvance() end
        end,
        children = {
            avatar,
            UI.Panel {
                flexDirection = "column", gap = 8, flexGrow = 1, flexShrink = 1,
                children = {
                    UI.Panel {
                        flexDirection = "row", alignItems = "center", gap = 10,
                        children = { speakerLabel, hintLabel },
                    },
                    textLabel,
                },
            },
            UI.Panel {
                flexDirection = "column", gap = 8,
                children = { autoBtn, skipBtn },
            },
        },
    }
    parent:AddChild(bar)

    ---@type DialogueBarCtrl
    local ctrl = {}

    function ctrl.Show(speaker, visibleText, isTyping)
        typing = isTyping == true
        bar:SetVisible(true)
        if barTop then barTop:SetVisible(true) end
        speakerLabel:SetText(speaker or "")
        textLabel:SetText(visibleText or "")
        local portrait = Art.SpeakerPortrait(speaker)
        if portrait then
            avatar:SetBackgroundImage(portrait)
            avatar:SetBackgroundFit("cover")
        else
            avatar:SetBackgroundImage("")
        end
        local glyph = avatar:FindById("dlgAvatarGlyph") --[[@as Label|nil]]
        if glyph then
            if portrait then
                glyph:SetVisible(false)
            else
                glyph:SetVisible(true)
                local name = speaker or "？"
                local off = utf8.offset(name, 2)
                glyph:SetText(off and string.sub(name, 1, off - 1) or name)
            end
        end

        -- 打字机未结束时不自动推进
        autoTimer = typing and 0.0 or AUTO_DELAY
        hintLabel:SetText(typing and "" or STRINGS.CONTINUE)
    end

    function ctrl.Hide()
        bar:SetVisible(false)
        if barTop then barTop:SetVisible(false) end
        autoMode = false
        autoTimer = 0
        autoBtn:SetVariant("secondary")
    end

    function ctrl.Update(dt)
        if not bar:IsVisible() then return end
        if not autoMode then return end
        autoTimer = autoTimer + dt
        if autoTimer >= AUTO_DELAY and not typing then
            autoTimer = 0
            if callbacks.onAdvance then callbacks.onAdvance() end
        end
    end

    function ctrl.OnHide()
        bar:SetVisible(false)
        if barTop then barTop:SetVisible(false) end
    end

    return ctrl
end

return DialogueBar