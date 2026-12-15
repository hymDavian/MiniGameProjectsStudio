-- ============================================================================
-- 全屏栈（UI_CODE_DESIGN §3.2）
--
-- 只负责「全屏替换 / 推栈 / 出栈 / 物理返回键」四种语义；
-- 战斗内浮层（暂停/背包/商店/对话）不入栈，由 BattleScreen 自持。
--
-- 生命周期纪律：
--   OnHide 必须 CancelAll 自有动效并清引用（防 GC 悬挂与残留动画）
--   Build 幂等：同一 ctx 重复 Build 结果一致
-- ============================================================================

local UI = require("urhox-libs/UI")

local ScreenManager = {}

---@class ScreenCtrl
---@field OnShow fun()|nil
---@field OnPause fun()|nil        -- 被覆盖 / 推栈时
---@field OnResume fun()|nil
---@field OnHide fun()|nil         -- 卸载前
---@field Update fun(dt: number)|nil
---@field Skip fun()|nil           -- L3 演出跳过（有演出的屏提供）

---@class ScreenDef
---@field id string
---@field Build fun(ctx: table): Panel, ScreenCtrl|nil
---@field IsRoot boolean|nil       -- true = 可作为栈底（hearth / battle_hud）

---@type table<string, ScreenDef>
local registry_ = {}

---@type { id: string, root: Panel, ctrl: ScreenCtrl|nil }[]
local stack_ = {}

--- Overlay 层挂载点（UIApp 提供；换根时自动重挂到新根最上层）
---@type Panel|nil
local overlayLayer_ = nil
---@type Panel|nil
local overlayOwner_ = nil

--- 注册常驻 Overlay 层（UIApp.Init 调用一次）
---@param layer Panel
function ScreenManager.SetOverlayLayer(layer)
    overlayLayer_ = layer
end

--- 换根后把 Overlay 层重挂到当前根的最上层（AddChild 会自动从旧父节点摘除）
local function AttachOverlay(root)
    if not overlayLayer_ or not root then return end
    if overlayOwner_ == root and overlayLayer_.parent == root then return end
    root:AddChild(overlayLayer_)
    overlayOwner_ = root
end

--- 注册一屏
---@param def ScreenDef
function ScreenManager.Register(def)
    assert(def and def.id and def.Build, "[ScreenManager] Register 需要 id 与 Build")
    registry_[def.id] = def
end

---@param id string
---@return boolean
function ScreenManager.Exists(id)
    return registry_[id] ~= nil
end

--- 当前屏 id（栈空返回 nil）
---@return string|nil
function ScreenManager.Current()
    local top = stack_[#stack_]
    return top and top.id or nil
end

---@return integer
function ScreenManager.Depth()
    return #stack_
end

--- 卸载栈顶（触发 OnHide 并清引用）
---@return string|nil id 被卸载的屏 id
function ScreenManager.Unmount()
    local top = stack_[#stack_]
    if not top then return nil end
    if top.ctrl and top.ctrl.OnHide then top.ctrl.OnHide() end
    table.remove(stack_)
    return top.id
end

--- 全屏替换：清栈 + 挂载（不经过 Loading，由调用方决定是否 ShowLoading）
---@param id string
---@param ctx table UICtx
---@return boolean ok
function ScreenManager.Show(id, ctx)
    local def = registry_[id]
    if not def then
        print("[ScreenManager] 未注册的屏: " .. tostring(id))
        return false
    end

    while #stack_ > 0 do
        ScreenManager.Unmount()
    end

    local root, ctrl = def.Build(ctx)
    stack_[#stack_ + 1] = { id = id, root = root, ctrl = ctrl }
    UI.SetRoot(root)
    AttachOverlay(root)
    if ctrl and ctrl.OnShow then ctrl.OnShow() end
    return true
end

--- 推栈：当前屏 OnPause，新屏入栈（栈深 ≤2，meta 子页最多 1 层）
---@param id string
---@param ctx table UICtx
---@return boolean ok
function ScreenManager.Push(id, ctx)
    if #stack_ >= 2 then
        print("[ScreenManager] 栈深已达上限 2，拒绝 push: " .. tostring(id))
        return false
    end
    local def = registry_[id]
    if not def then
        print("[ScreenManager] 未注册的屏: " .. tostring(id))
        return false
    end

    local top = stack_[#stack_]
    if top and top.ctrl and top.ctrl.OnPause then top.ctrl.OnPause() end

    local root, ctrl = def.Build(ctx)
    stack_[#stack_ + 1] = { id = id, root = root, ctrl = ctrl }
    UI.SetRoot(root)
    AttachOverlay(root)
    if ctrl and ctrl.OnShow then ctrl.OnShow() end
    return true
end

--- 出栈：前屏 OnResume；栈底不允许弹出
---@return boolean handled
function ScreenManager.Pop()
    if #stack_ <= 1 then return false end
    ScreenManager.Unmount()

    local top = stack_[#stack_]
    if top then
        UI.SetRoot(top.root)
        AttachOverlay(top.root)
        if top.ctrl and top.ctrl.OnResume then top.ctrl.OnResume() end
    end
    return true
end

--- 物理返回键语义（UI_DESIGN §2.2）
--- 浮层由 BattleScreen 先行处理；这里只处理全屏栈。
---@return boolean handled 已处理返回 true
function ScreenManager.HandleBack()
    if #stack_ > 1 then
        return ScreenManager.Pop()
    end
    return false
end

--- 每帧更新栈顶屏（被暂停的屏不更新）
---@param dt number
function ScreenManager.Update(dt)
    local top = stack_[#stack_]
    if top and top.ctrl and top.ctrl.Update then top.ctrl.Update(dt) end
end

--- L3 演出跳过（当前屏无演出时返回 false）
---@return boolean skipped
function ScreenManager.Skip()
    local top = stack_[#stack_]
    if top and top.ctrl and top.ctrl.Skip then
        top.ctrl.Skip()
        return true
    end
    return false
end

--- 取当前屏的 ctrl（BattleScreen 暴露浮层查询用）
---@return ScreenCtrl|nil
function ScreenManager.CurrentCtrl()
    local top = stack_[#stack_]
    return top and top.ctrl or nil
end

--- 重建栈顶屏（数据变更后刷新；栈深度与位置不变）
---@param ctx table UICtx
---@return boolean ok
function ScreenManager.Rebuild(ctx)
    local top = stack_[#stack_]
    if not top then return false end
    local def = registry_[top.id]
    if not def then return false end

    if top.ctrl and top.ctrl.OnHide then top.ctrl.OnHide() end
    table.remove(stack_)

    local root, ctrl = def.Build(ctx)
    stack_[#stack_ + 1] = { id = top.id, root = root, ctrl = ctrl }
    UI.SetRoot(root)
    AttachOverlay(root)
    if ctrl and ctrl.OnShow then ctrl.OnShow() end
    return true
end

--- 全部卸载（Shutdown / 换根前）
function ScreenManager.Reset()
    while #stack_ > 0 do ScreenManager.Unmount() end
end

return ScreenManager