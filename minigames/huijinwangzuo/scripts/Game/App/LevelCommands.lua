-- ============================================================================
-- 局内 UI 命令（UIApp 的 UICommands 经 LevelRunner 转发到这里）
--
-- 只做「UI 触发 → 业务模块调用 → HUD 刷新」；不持有游戏状态：
-- 玩家、地图、当前商店、技能施放入口都通过 getter / 回调注入（R5 / R6）。
-- 屏幕切换（复活 / 重试 / 下一关）走 AppState，用惰性 require 打破
-- AppState → LevelRunner → LevelCommands → AppState 的加载环。
-- ============================================================================

local Item = require("Game.Battle.Item")
local Shop = require("Game.Battle.Shop")
local Skill = require("Game.Battle.Skill")
local Dialogue = require("Game.Battle.Dialogue")
local Player = require("Game.Battle.Player")
local BattleState = require("Game.App.BattleState")
local BattleHud = require("Game.App.BattleHud")
local Sound = require("Game.App.Sound")
local Maps = require("Game.Data.Maps")

local LevelCommands = {}

---@class LevelCommandsDeps
---@field player fun(): Unit|nil
---@field mapDef fun(): table
---@field currentShop fun(): string|nil
---@field onSkillPressed fun(skillId: string)
---@field rebuildSkillBar fun()
---@field setPaused fun(paused: boolean)

---@type LevelCommandsDeps|nil
local deps_ = nil

--- 绑定关卡运行时访问器（Start 时调用一次；Restart / LoadMission 复用）
---@param deps LevelCommandsDeps
function LevelCommands.Bind(deps)
    deps_ = deps
end

---@return LevelCommandsDeps
local function Deps()
    if not deps_ then
        error("[LevelCommands] 未 Bind", 2)
    end
    return deps_
end

-- ============================================================================
-- 背包
-- ============================================================================

function LevelCommands.OpenBag()
    BattleHud.UIToggleBag()
end

--- 使用物品：有主动技能走施法，否则消耗充能
---@param defId string
function LevelCommands.UseItem(defId)
    local d = Deps()
    local player = d.player()
    if not player then return end

    local def = Item.GetDef(defId)
    if not def then
        BattleHud.Toast("无法使用", "warn")
        return
    end
    if def.skills and #def.skills > 0 then
        d.onSkillPressed(def.skills[1])
        return
    end
    if not def.consumable then
        BattleHud.Toast(def.name .. " 为被动效果，无需使用", "info")
        return
    end

    local ok, removed = Item.Consume(player, defId)
    if ok then
        BattleHud.RefreshInventory(player, Item)
        if removed then d.rebuildSkillBar() end
        BattleHud.Toast("已使用：" .. def.name, "success")
    else
        BattleHud.Toast("无法使用", "warn")
    end
end

---@param defId string
function LevelCommands.DropItem(defId)
    local d = Deps()
    local player = d.player()
    if not player then return end

    local def = Item.GetDef(defId)
    if def and def.discardable == false then
        BattleHud.Toast("任务物品不可丢弃", "warn")
        return
    end

    if Item.Remove(player, defId) then
        BattleHud.RefreshInventory(player, Item)
        d.rebuildSkillBar()
        BattleHud.Toast("已丢弃：" .. (def and def.name or defId), "info")
    end
end

-- ============================================================================
-- 商店
-- ============================================================================

---@param index integer
function LevelCommands.BuyItem(index)
    local d = Deps()
    local player = d.player()
    local shopId = d.currentShop()
    if not player or not shopId then return end

    local ok, reason = Shop.Buy(player, shopId, index)
    if not ok then
        local tips = { gold = "金币不足", stock = "已售罄", full = "背包已满" }
        BattleHud.Toast(tips[reason or ""] or "无法购买", "warn")
        return
    end

    Sound.UiClick()
    BattleHud.RefreshInventory(player, Item)
    d.rebuildSkillBar()
    BattleHud.RefreshShop(Shop.BuildView(player, shopId))
    BattleHud.Toast("购买成功", "success")
end

--- 卖回（GDD 6.6：50% 基础价，无标价保底 10 金；任务物品不可卖）
---@param defId string
function LevelCommands.SellItem(defId)
    local d = Deps()
    local player = d.player()
    if not player then return end

    local def = Item.GetDef(defId)
    if not def then return end
    if def.discardable == false then
        BattleHud.Toast("任务物品不可卖出", "warn")
        return
    end

    local price = Item.SellPrice(defId)
    if not Item.Remove(player, defId) then
        BattleHud.Toast("卖出失败", "warn")
        return
    end

    player:AddGold(price)
    BattleHud.RefreshInventory(player, Item)
    d.rebuildSkillBar()
    local shopId = d.currentShop()
    if shopId then
        BattleHud.RefreshShop(Shop.BuildView(player, shopId))
    end
    BattleHud.Toast(string.format("已卖出 %s（+%d 金）", def.name, price), "success")
    Sound.Pickup()
end

-- ============================================================================
-- 对话
-- ============================================================================

function LevelCommands.DialogueAdvance()
    if Dialogue.IsActive() then Dialogue.Advance() end
end

function LevelCommands.DialogueSkip()
    if Dialogue.IsActive() then
        Dialogue.Stop()
        BattleHud.HideDialogue()
        -- 跳过也要收尾，否则取烬旁白后的胜利会被跳过吃掉
        Dialogue.RunFinish()
    end
end

-- ============================================================================
-- 技能模式（三态：自动 / 手动 / 关闭，GDD 5.5）
-- ============================================================================

--- 长按循环切换
---@param skillId string
function LevelCommands.CycleSkillMode(skillId)
    local player = Deps().player()
    if not player then return end
    -- 物品技能固定手动，不参与三态切换
    if Item.ItemSkillOwner(player, skillId) then
        BattleHud.Toast("物品技能固定为手动", "info")
        return
    end
    local order = {
        [Skill.AUTO] = Skill.MANUAL,
        [Skill.MANUAL] = Skill.OFF,
        [Skill.OFF] = Skill.AUTO,
    }
    local cur = Skill.GetMode(player, skillId)
    Skill.SetMode(player, skillId, order[cur] or Skill.AUTO)
    Sound.UiClick()
end

---@param skillId string
---@return string
function LevelCommands.SkillMode(skillId)
    local player = Deps().player()
    if not player then return "auto" end
    return Skill.GetMode(player, skillId)
end

-- ============================================================================
-- 结算 / 复活
-- ============================================================================

--- 胜利结算后的去向：混战回混战、有下一关进下一关、否则回回廊
function LevelCommands.NextOrReplay()
    local meta = Deps().mapDef().Meta
    if meta.mode == "arena" then
        require("Game.App.AppState").EnterArena()
        return
    end
    local nextMission = meta.nextMission
    if nextMission and Maps.Exists(nextMission) then
        require("Game.App.AppState").EnterBattle(nextMission)
    else
        require("Game.App.AppState").EnterMeta()
    end
end

--- 看广告复活：恢复 50% 血，原地继续本局（GDD 12.5，不重开地图）
function LevelCommands.Revive()
    local d = Deps()
    local player = d.player()
    if not player then return end

    player.alive = true
    player.hp = player:GetStat("maxHp") * 0.5
    local v = Player.GetView()
    if v then v:SetDead(false) end

    BattleState.Reset(true)     -- 保留本局广告额度（ADS_LIMIT 按局计）
    d.setPaused(false)
    require("Game.App.AppState").ResumeBattle()
    BattleHud.Toast("你在灰烬中重新站了起来", "success")
end

--- 重试本图（保留局外遗物与等级，重置局内进度）
--- 只走 EnterBattle → LoadMission 一条重建路径，避免重复构建关卡
function LevelCommands.RetryMission()
    local d = Deps()
    BattleState.Reset()
    d.setPaused(false)
    require("Game.App.AppState").EnterBattle(d.mapDef().Meta.missionId)
end

return LevelCommands
