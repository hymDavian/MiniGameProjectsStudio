-- ============================================================================
-- 交互物声明式效果（GDD 17.1 地图数据驱动的行为解释器）
--
-- 地图数据通过 onPickup / onDialog 字段声明交互后果，本模块解释执行。
-- 具体表现（对话、任务、HUD、随从）通过 ctx 回调注入（显式依赖），
-- 关卡层不再对特定交互物 id 做特判。
--
-- 效果表字段（全部可选）：
--   unlock        string[]     解锁交互物（如撤离点）
--   giveItem      string       给予物品
--   questProgress { type, count }   推进任务目标
--   setFlag       string       记录剧情 flag（flagValue 缺省 true）
--   flagValue     boolean|nil  setFlag 的值
--   joinFollower  string       随从 defId 加入队伍
--   trigger       string       触发器 id（TriggerSystem.Fire）
--   dialog        string       播放对话（MapDef.Dialogs 的 key）
--   toast         string       提示文字（有 dialog 时在对话结束后显示）
--   toastDuration number|nil   提示时长，缺省 3.0
--   hastenCollapse string|nil  取走主线余烬：剩余崩塌时间收到六成，并播这句旁白
-- ============================================================================

local InteractFx = {}

---@class InteractFxContext
---@field unlock fun(id: string)
---@field giveItem fun(itemId: string): boolean, string|nil
---@field questProgress fun(objType: string, amount: integer)
---@field setFlag fun(flag: string, value: any)
---@field joinFollower fun(defId: string)
---@field trigger fun(triggerId: string)|nil
---@field dialog fun(dialogId: string, onEnd: fun()|nil)
---@field toast fun(text: string, duration: number|nil)
---@field hastenCollapse fun(text: string|nil)|nil

--- 应用一张效果表
---@param fx table|nil
---@param ctx InteractFxContext
function InteractFx.Apply(fx, ctx)
    if not fx then return end
    if fx.unlock then
        for _, id in ipairs(fx.unlock) do ctx.unlock(id) end
    end
    if fx.giveItem then ctx.giveItem(fx.giveItem) end
    if fx.questProgress then
        ctx.questProgress(fx.questProgress.type, fx.questProgress.count or 1)
    end
    if fx.setFlag ~= nil then ctx.setFlag(fx.setFlag, fx.flagValue ~= false) end
    if fx.joinFollower then ctx.joinFollower(fx.joinFollower) end
    if fx.trigger and ctx.trigger then ctx.trigger(fx.trigger) end
    if fx.hastenCollapse and ctx.hastenCollapse then
        ctx.hastenCollapse(fx.hastenCollapse)
    end
    if fx.dialog then
        local after = nil
        if fx.toast then
            after = function() ctx.toast(fx.toast, fx.toastDuration or 3.0) end
        end
        ctx.dialog(fx.dialog, after)
    elseif fx.toast then
        ctx.toast(fx.toast, fx.toastDuration or 3.0)
    end
end

return InteractFx
