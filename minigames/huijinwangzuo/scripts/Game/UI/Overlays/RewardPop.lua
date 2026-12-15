-- ============================================================================
-- O04 RewardPop（UI_DESIGN Overlay 规范）
--
-- 奖励卡缩放弹入（easeOutBack）+ 品质色光效；队列逐条；点击跳过 = 全队列置终态。
-- 纯展示 Overlay：不发命令。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local RewardPop = {}

---@class RewardItem
---@field name string
---@field amount string|nil     "+120" 等已格式化数量
---@field rarity string|nil     common/rare/epic/legendary
---@field tag string|nil        "NEW" 等角标

local DWELL = 1.0        -- 每条停留（秒）
local POP_IN = 0.32

---@type RewardItem[]
local queue_ = {}

---@type Panel|nil
local overlay_ = nil
---@type Panel|nil
local card_ = nil
---@type Label|nil
local nameLabel_ = nil
---@type Label|nil
local amountLabel_ = nil
---@type Label|nil
local tagLabel_ = nil

local timer_ = 0.0
local active_ = false

---@param parent Panel
function RewardPop.Mount(parent)
    nameLabel_ = UI.Label {
        text = "", fontSize = Ember.FONT.h2, fontWeight = "bold",
        fontColor = Ember.Color("ASH_100"), textAlign = "center",
    }
    amountLabel_ = UI.Label {
        text = "", fontSize = Ember.FONT.num, fontWeight = "bold",
        fontColor = Ember.Color("GOLD_500"), textAlign = "center",
    }
    tagLabel_ = UI.Label {
        text = "", fontSize = Ember.FONT.caption, fontWeight = "bold",
        fontColor = Ember.Color("INK_900"), textAlign = "center",
        backgroundColor = Ember.Color("GOLD_500"),
        borderRadius = 4, paddingHorizontal = 6, paddingVertical = 1,
        visible = false,
    }
    card_ = UI.Panel {
        width = 320, padding = 20, borderRadius = Ember.SIZE.RADIUS_PANEL,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 250),
        borderWidth = 2, borderColor = Ember.Color("GOLD_500"),
        flexDirection = "column", gap = 8, alignItems = "center",
        pointerEvents = "none",
        children = { tagLabel_, nameLabel_, amountLabel_ },
    }
    overlay_ = UI.Panel {
        position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
        width = "100%", height = "100%",
        justifyContent = "center", alignItems = "center",
        visible = false, pointerEvents = "auto",
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 96),
        onClick = function() RewardPop.SkipAll() end,
        children = { card_ },
    }
    parent:AddChild(overlay_)
end

--- 入队一组奖励（逐条弹出）
---@param items RewardItem[]
function RewardPop.Enqueue(items)
    if not items or #items == 0 then return end
    for _, it in ipairs(items) do queue_[#queue_ + 1] = it end
    if not active_ then RewardPop.ShowNext() end
end

--- 弹下一条
function RewardPop.ShowNext()
    local item = table.remove(queue_, 1)
    if not item then
        active_ = false
        if overlay_ then overlay_:SetVisible(false) end
        return
    end

    active_ = true
    timer_ = DWELL

    local color = Ember.RarityColor(item.rarity)
    if nameLabel_ then
        nameLabel_:SetText(item.name)
        nameLabel_:SetStyle({ fontColor = color })
    end
    if amountLabel_ then
        amountLabel_:SetText(item.amount or "")
        amountLabel_:SetVisible((item.amount or "") ~= "")
    end
    if tagLabel_ then
        tagLabel_:SetText(item.tag or "")
        tagLabel_:SetVisible((item.tag or "") ~= "")
    end
    if card_ then
        card_:SetBorderColor(color)
        card_:Animate({
            keyframes = {
                [0] = { scale = 0.86, opacity = 0 },
                [1] = { scale = 1.0, opacity = 1 },
            },
            duration = POP_IN,
            easing = Ember.MOTION.POP,
            fillMode = "both",
        })
    end
    if overlay_ then overlay_:SetVisible(true) end
end

--- 跳过整个队列（点击 = 全队列置终态）
function RewardPop.SkipAll()
    queue_ = {}
    active_ = false
    timer_ = 0.0
    if card_ then card_:StopAnimation() end
    if overlay_ then overlay_:SetVisible(false) end
end

---@param dt number
function RewardPop.Update(dt)
    if not active_ then return end
    timer_ = timer_ - dt
    if timer_ <= 0 then RewardPop.ShowNext() end
end

---@return boolean
function RewardPop.IsActive()
    return active_
end

return RewardPop