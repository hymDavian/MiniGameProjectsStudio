-- ============================================================================
-- UI 程序总管（UI_CODE_DESIGN §3.1）
--
-- 唯一门面：主题初始化、ScreenManager 转发、全局 Overlay 转发、
-- SafeClick 防连点包装、每帧 Update 单入口（UI 模块内部零事件订阅，H3）。
--
-- Screen 通过 require("Game.UI.UIApp") 调 Toast/Confirm 是本项目约定的合法例外（§5.1）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local Toast = require("Game.UI.Overlays.Toast")
local Confirm = require("Game.UI.Overlays.Confirm")
local Loading = require("Game.UI.Overlays.Loading")
local RewardPop = require("Game.UI.Overlays.RewardPop")
local SettingsModal = require("Game.UI.Screens.SettingsModal")

local UIApp = {}

local inited_ = false

---@type Panel|nil    Overlay 挂载层（常驻，独立于当前屏）
local overlayRoot_ = nil
---@type table|nil    UICtx（App 层组装，UI 层只读）
local ctx_ = nil

-- 按钮防连点：key = 按钮身份（widget 或调用点字符串）
---@type table<any, number>
local clickLocks_ = {}
--- 单调时钟（UIApp.Update 推进），不依赖引擎时间 API
local clock_ = 0.0

-- ---------------------------------------------------------------------------
-- 生命周期
-- ---------------------------------------------------------------------------

--- 初始化（AppState.Start 调用一次）
---@param ctx table UICtx
function UIApp.Init(ctx)
    if inited_ then
        UIApp.SetCtx(ctx)
        return
    end
    ctx_ = ctx

    UI.Init({ theme = Ember.Register(), scale = UI.Scale.DEFAULT })

    -- Overlay 层：随换根自动重挂到新根最上层（ScreenManager.AttachOverlay）
    -- 绝对定位铺满，避免参与父级 flex 布局导致子遮罩下坠
    overlayRoot_ = UI.Panel {
        position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
        width = "100%", height = "100%", pointerEvents = "box-none",
    }
    ScreenManager.SetOverlayLayer(overlayRoot_)
    Toast.Mount(overlayRoot_)
    Confirm.Mount(overlayRoot_)
    RewardPop.Mount(overlayRoot_)
    SettingsModal.Mount(overlayRoot_, {
        onClose = function() UIApp.CloseSettings() end,
        flags = ctx and ctx.settingsFlags or {},
        onSetFlag = function(key, value)
            if ctx and ctx.cmd and ctx.cmd.onSetSetting then
                ctx.cmd.onSetSetting(key, value)
            end
        end,
        onApplyAudio = function(bgm, sfx)
            if ctx and ctx.cmd and ctx.cmd.onApplyAudio then
                ctx.cmd.onApplyAudio(bgm, sfx)
            end
        end,
    })
    Loading.Mount(overlayRoot_)

    inited_ = true
end

--- 换数据源（Meta ⇄ Battle）
---@param ctx table UICtx
function UIApp.SetCtx(ctx)
    ctx_ = ctx
end

---@return table|nil
function UIApp.GetCtx()
    return ctx_
end

---@return Panel|nil
function UIApp.OverlayRoot()
    return overlayRoot_
end

--- 每帧唯一入口：当前屏 Update + Overlay Update（H3）
---@param dt number
function UIApp.Update(dt)
    if not inited_ then return end
    clock_ = clock_ + dt
    ScreenManager.Update(dt)
    Toast.Update(dt)
    Confirm.Update(dt)
    Loading.Update(dt)
    RewardPop.Update(dt)
    UI.Update(dt)
end

--- 卸载
function UIApp.Shutdown()
    if not inited_ then return end
    ScreenManager.Reset()
    Toast.Clear()
    Confirm.Clear()
    Loading.ForceHide()
    RewardPop.SkipAll()
    clickLocks_ = {}
    UI.SetRoot(UI.Panel { width = "100%", height = "100%" })
    inited_ = false
end

-- ---------------------------------------------------------------------------
-- 屏幕转发
-- ---------------------------------------------------------------------------

---@param def table ScreenDef
function UIApp.RegisterScreen(def)
    ScreenManager.Register(def)
end

---@param id string
---@return boolean
function UIApp.ShowScreen(id)
    return ctx_ ~= nil and ScreenManager.Show(id, ctx_)
end

---@param id string
---@return boolean
function UIApp.PushScreen(id)
    return ctx_ ~= nil and ScreenManager.Push(id, ctx_)
end

---@return boolean
function UIApp.PopScreen()
    return ScreenManager.Pop()
end

---@return string|nil
function UIApp.CurrentScreen()
    return ScreenManager.Current()
end

--- 重建当前屏（数据变更后刷新；栈深度不变）
---@param ctx table|nil 省略时用当前 ctx
---@return boolean
function UIApp.RefreshCurrentScreen(ctx)
    local c = ctx or ctx_
    if not c then return false end
    UIApp.SetCtx(c)
    return ScreenManager.Rebuild(c)
end

--- 物理返回键（浮层优先，已在 BattleScreen 内处理；这里处理全屏栈）
---@return boolean handled
function UIApp.HandleBack()
    if Confirm.IsShowing() then
        -- 危险确认不吃返回键，避免误关
        return true
    end
    return ScreenManager.HandleBack()
end

--- L3 演出跳过
---@return boolean
function UIApp.Skip()
    return ScreenManager.Skip()
end

---@param dt number
function UIApp.UpdateScreenOnly(dt)
    ScreenManager.Update(dt)
end

-- ---------------------------------------------------------------------------
-- Overlay 转发
-- ---------------------------------------------------------------------------

--- 非模态提示
---@param text string
---@param kind string|nil "info"|"success"|"warn"
function UIApp.Toast(text, kind)
    Toast.Push(text, kind)
end

--- toast 位置：战斗内底部 / Meta 顶部（UI_DESIGN Overlay 规范）
---@param position "bottom"|"top"
function UIApp.ToastSetPosition(position)
    Toast.SetPosition(position)
end

--- 危险操作二次确认
---@param spec table ConfirmSpec
function UIApp.Confirm(spec)
    Confirm.Enqueue(spec)
end

---@return boolean
function UIApp.IsConfirmShowing()
    return Confirm.IsShowing()
end

--- 全屏加载遮罩（H10：全屏切换必经；Battle 浮层不得调用）
---@param spec table LoadingSpec
function UIApp.ShowLoading(spec)
    Loading.Show(spec)
end

function UIApp.HideLoading()
    Loading.Hide()
end

---@return boolean
function UIApp.IsLoading()
    return Loading.IsVisible()
end

--- 奖励弹出队列
---@param items table RewardItem[]
function UIApp.RewardPop(items)
    RewardPop.Enqueue(items)
end

--- S02 设置浮层（Shell 级：Title / Hearth / Pause 三处入口共用）
function UIApp.OpenSettings()
    SettingsModal.Open()
end

function UIApp.CloseSettings()
    SettingsModal.Close()
end

---@return boolean
function UIApp.IsSettingsOpen()
    return SettingsModal.IsOpen()
end

-- ---------------------------------------------------------------------------
-- SafeClick（H6：全部按钮 onClick 必经）
-- ---------------------------------------------------------------------------

--- 包装 onClick：300ms 防连点 + 禁用音
--- key 省略时使用调用点描述字符串（同一按钮的多次点击共享锁）
---@param key any
---@param fn fun()
---@return fun()
function UIApp.SafeClick(key, fn)
    return function()
        local now = clock_
        local last = clickLocks_[key]
        if last and (now - last) < Ember.CLICK_LOCK then
            return
        end
        clickLocks_[key] = now
        if fn then fn() end
    end
end

--- 清除某按钮的锁（如广告回调返回后允许再点）
---@param key any
function UIApp.UnlockClick(key)
    clickLocks_[key] = nil
end

--- 长按阈值（统一封装，不允许各屏自写计时）
---@return number
function UIApp.LongPressSeconds()
    return Ember.LONG_PRESS
end

--- UI/游戏输入协调：命中 UI 返回 true（GDD / ui.md 约定）
---@param x integer
---@param y integer
---@return boolean
function UIApp.HitTest(x, y)
    local s = UI.GetScale()
    if not s or s <= 0 then return false end
    return UI.FindWidgetAt(x / s, y / s) ~= nil
end

return UIApp