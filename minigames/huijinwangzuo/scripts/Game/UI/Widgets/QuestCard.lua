-- ============================================================================
-- 任务卡（UI_DESIGN S20「任务卡」）
--
-- 默认折叠一条（当前主线目标 + 进度）；点击展开全部主线目标。
-- 支线以角标标注 [可选]；隐藏目标不在此显示（只在结算揭示）。
-- 任务完成时折叠条闪光（§5 全局动效清单）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local QuestCard = {}

---@class QuestCardCtrl
---@field root Panel
---@field Update fun(dt: number, quest: table)
---@field SetCastFate fun(text: string|nil)

---@return QuestCardCtrl
function QuestCard.Build()
    local expanded = false
    local flashT = 0.0
    local lastSignature = ""
    local questData = nil

    local briefHintLabel = nil

    local summaryLabel = UI.Label {
        text = "（尚无行止）", fontSize = Ember.FONT.sub,
        fontColor = Ember.Color("ASH_100"), maxLines = 1,
        whiteSpace = "nowrap",
    }
    local arrowLabel = UI.Label {
        text = ">", fontSize = Ember.FONT.caption,
        fontColor = Ember.Color("ASH_300"),
    }
    local detailBox = UI.Panel {
        flexDirection = "column", gap = 3, visible = false,
        marginTop = 4,
    }

    --- 标题栏左侧 EMBER_600 竖条（面板规范 §3.4）
    local stripe = UI.Panel {
        width = 3, borderRadius = 2,
        backgroundColor = Ember.Color("EMBER_600"),
        alignSelf = "stretch",
    }

    local header = UI.Panel {
        flexDirection = "row", alignItems = "center", gap = 8,
        pointerEvents = "auto",
        onClick = function()
            expanded = not expanded
            detailBox:SetVisible(expanded)
            arrowLabel:SetText(expanded and "v" or ">")
        end,
        children = {
            stripe,
            UI.Panel {
                flexDirection = "column", flexGrow = 1, flexShrink = 1, gap = 1,
                children = {
                    UI.Label {
                        text = "本章", fontSize = Ember.FONT.caption,
                        fontColor = Ember.Color("ASH_300"),
                    },
                    summaryLabel,
                    (function()
                        briefHintLabel = UI.Label {
                            text = "箭头下面，是这一章的来路。",
                            fontSize = Ember.FONT.caption,
                            fontColor = Ember.Alpha(Ember.Color("ASH_300"), 170),
                            visible = false,
                            maxLines = 1,
                        }
                        return briefHintLabel
                    end)(),
                },
            },
            arrowLabel,
        },
    }

    -- 命运追踪：常驻一行，看谁到了炉边、谁还在路上。不进展开区，也不写进旁白。
    local castFateLabel = UI.Label {
        text = "", fontSize = Ember.FONT.caption,
        fontColor = Ember.Alpha(Ember.Color("ASH_200"), 215),
        whiteSpace = "normal", maxLines = 3, lineHeight = 1.35,
        marginTop = 5, visible = false,
    }

    local root = UI.Panel {
        width = 212, padding = 10, borderRadius = Ember.SIZE.RADIUS_CARD,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 205),
        borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 150),
        flexDirection = "column",
        children = { header, castFateLabel, detailBox },
    }

    --- 重建展开区（仅在展开时且内容变化时重建）
    ---@param quest table
    local function RebuildDetail(quest)
        detailBox:ClearChildren()
        if quest.brief and quest.brief ~= "" then
            detailBox:AddChild(UI.Label {
                text = quest.brief,
                fontSize = Ember.FONT.caption,
                fontColor = Ember.Color("ASH_200"),
                whiteSpace = "normal",
                maxLines = 4,
                lineHeight = 1.45,
            })
            detailBox:AddChild(UI.Panel {
                height = 1,
                marginTop = 4,
                marginBottom = 4,
                backgroundColor = Ember.Alpha(Ember.Color("ASH_600"), 80),
            })
        end
        if #quest.objectives == 0 then
            detailBox:AddChild(UI.Label {
                text = "没有更多交代", fontSize = Ember.FONT.caption,
                fontColor = Ember.Color("ASH_300"),
            })
            return
        end
        for _, o in ipairs(quest.objectives) do
            local done = o.done
            local text
            if o.count > 1 then
                text = string.format("%s  %d/%d", o.desc, o.current, o.count)
            else
                text = o.desc
            end
            detailBox:AddChild(UI.Label {
                text = (done and "[完成] " or "- ") .. text,
                fontSize = Ember.FONT.caption,
                fontColor = done and Ember.Color("MOSS_500") or Ember.Color("ASH_300"),
                whiteSpace = "normal", maxLines = 2, lineHeight = 1.4,
            })
        end
    end

    ---@type QuestCardCtrl
    local ctrl = { root = root }
    local lastCastFate_ = nil

    ---@param text string|nil
    function ctrl.SetCastFate(text)
        local value = (text ~= nil and text ~= "") and text or ""
        if value ~= lastCastFate_ then
            lastCastFate_ = value
            castFateLabel:SetText(value)
            castFateLabel:SetVisible(value ~= "")
        end
    end

    ---@param dt number
    ---@param quest table
    function ctrl.Update(dt, quest)
        -- 当前首要未完成目标（折叠条显示）
        local summary = "（尚无行止）"
        local objCount = 0
        local doneCount = 0
        local signatureParts = {}
        for _, o in ipairs(quest.objectives or {}) do
            objCount = objCount + 1
            if o.done then doneCount = doneCount + 1 end
            if summary == "（尚无行止）" and not o.done then
                if o.count > 1 then
                    summary = string.format("%s  %d/%d", o.desc, o.current, o.count)
                else
                    summary = o.desc
                end
            end
            signatureParts[#signatureParts + 1] =
                tostring(o.desc) .. ":" .. tostring(o.current) .. ":" .. tostring(o.done)
        end
        if objCount > 0 and doneCount == objCount then summary = "本分已尽" end
        if objCount > 0 and quest.name ~= "" then
            summary = quest.name .. " · " .. summary
        end

        summaryLabel:SetText(summary)
        if briefHintLabel then
            local showHint = not expanded and quest.brief and quest.brief ~= ""
            briefHintLabel:SetVisible(showHint)
        end

        local signature = table.concat(signatureParts, "|")
            .. "|" .. tostring(quest.name) .. "|" .. tostring(quest.brief)
        if signature ~= lastSignature then
            -- 完成目标时折叠条闪光
            if lastSignature ~= "" and doneCount > 0 then
                flashT = 0.5
            end
            lastSignature = signature
            questData = quest
            if expanded then RebuildDetail(quest) end
        end

        if flashT > 0 then
            flashT = math.max(0, flashT - dt)
            local a = math.floor(90 * (flashT / 0.5))
            root:SetBorderColor(Ember.Alpha(Ember.Color("EMBER_500"), 150 + a))
        else
            root:SetBorderColor(Ember.Alpha(Ember.Color("ASH_600"), 150))
        end

        if expanded and questData then RebuildDetailIfDirty(questData) end
    end

    -- 展开状态下内容变化才重建（避免每帧 ClearChildren）
    local lastDetailSignature = ""
    function RebuildDetailIfDirty(quest)
        local parts = {}
        for _, o in ipairs(quest.objectives or {}) do
            parts[#parts + 1] = tostring(o.current) .. tostring(o.done)
        end
        local sig = table.concat(parts, ",")
        if sig == lastDetailSignature then return end
        lastDetailSignature = sig
        RebuildDetail(quest)
    end

    return ctrl
end

return QuestCard