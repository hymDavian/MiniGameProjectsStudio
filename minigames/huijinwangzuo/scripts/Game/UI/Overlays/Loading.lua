-- ============================================================================
-- O03 Loading 遮罩（UI_DESIGN Overlay 规范）
--
-- 全屏 INK_900 + 关卡名（h1）+ 剧情一句（caption）+ 进度条；
-- 最短显示 600ms 防闪烁。Battle 浮层不经过它（H10）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local Loading = {}

---@class LoadingSpec
---@field title string
---@field quote string|nil

---@type Panel|nil
local overlay_ = nil
---@type Label|nil
local titleLabel_ = nil
---@type Label|nil
local quoteLabel_ = nil
---@type ProgressBar|nil
local bar_ = nil

local shownAt_ = 0.0
local elapsed_ = 0.0
local visible_ = false
local progress_ = 0.0
local hidePending_ = false

--- 构建容器（UIApp.Init 调用一次）
---@param parent Panel
function Loading.Mount(parent)
    titleLabel_ = UI.Label {
        text = "", fontSize = Ember.FONT.title, fontWeight = "bold",
        fontColor = Ember.Color("ASH_100"), textAlign = "center",
    }
    quoteLabel_ = UI.Label {
        text = "", fontSize = Ember.FONT.sub,
        fontColor = Ember.Color("ASH_300"), textAlign = "center",
        whiteSpace = "normal", maxWidth = 520,
    }
    bar_ = UI.ProgressBar {
        value = 0, width = 320, height = 4,
        fillColor = Ember.Color("EMBER_500"),
        trackBgColor = Ember.Alpha(Ember.C.ASH_600, 160),
        borderRadius = 2,
    }
    overlay_ = UI.Panel {
        position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
        width = "100%", height = "100%",
        backgroundColor = Ember.C.INK_900,
        justifyContent = "center", alignItems = "center", gap = 14,
        visible = false, pointerEvents = "auto",
        children = { titleLabel_, quoteLabel_, bar_ },
    }
    parent:AddChild(overlay_)
end

--- 显示遮罩
---@param spec LoadingSpec
function Loading.Show(spec)
    if not overlay_ then return end
    if titleLabel_ then titleLabel_:SetText(spec and spec.title or "") end
    if quoteLabel_ then
        local quote = spec and spec.quote or ""
        quoteLabel_:SetText(quote)
        quoteLabel_:SetVisible(quote ~= "")
    end
    progress_ = 0.0
    if bar_ then bar_:SetValue(0) end
    overlay_:SetVisible(true)
    visible_ = true
    elapsed_ = 0.0
    shownAt_ = 0.0
    hidePending_ = false
end

--- 进度推进（0~1；真实装载进度可用时传实际值）
---@param p number
function Loading.SetProgress(p)
    progress_ = math.max(0, math.min(1, p or 0))
    if bar_ then bar_:SetValue(progress_) end
end

--- 收起遮罩（不足最短时长时延迟到 600ms 再收起）
function Loading.Hide()
    if not visible_ then return end
    if elapsed_ < Ember.MOTION.MIN_LOADING then
        hidePending_ = true
        return
    end
    Loading.ForceHide()
end

--- 立即收起（切屏已完成且已过最短时长）
function Loading.ForceHide()
    if not overlay_ then return end
    overlay_:SetVisible(false)
    visible_ = false
    hidePending_ = false
    progress_ = 0.0
end

---@param dt number
function Loading.Update(dt)
    if not visible_ then return end
    elapsed_ = elapsed_ + dt
    shownAt_ = shownAt_ + dt
    if hidePending_ and elapsed_ >= Ember.MOTION.MIN_LOADING then
        Loading.ForceHide()
    end
end

---@return boolean
function Loading.IsVisible()
    return visible_
end

return Loading