-- ============================================================================
-- 战斗 HUD 适配器（App 层胶水）
--
-- 职责：把战斗运行时的业务状态翻译成 BattleView 纯数据，并驱动 BattleScreen 浮层。
-- 调用面与旧 HUD 保持一致（SetInfo / RefreshQuest / ...），
-- 但不再直接操作控件（R5/R7：渲染层只认 ViewData）。
--
-- 依赖方向：App → BattleView / UIApp / BattleScreen（合法；反过来禁止）。
-- ============================================================================

local Quest = require("Game.Battle.Quest")
local CastFate = require("Game.Meta.CastFate")
local Interact = require("Game.Battle.Interact")
local Skill = require("Game.Battle.Skill")
local SkillData = require("Game.Data.Skills")
local Item = require("Game.Battle.Item")
local Dialogue = require("Game.Battle.Dialogue")
local Fog = require("Game.Battle.Fog")

local BattleView = require("Game.App.BattleView")
local Art = require("Game.Data.Art")
local UIApp = require("Game.UI.UIApp")
local BattleScreen = require("Game.UI.Screens.BattleScreen")
local EnvHint = require("Game.UI.Overlays.EnvHint")

local BattleHud = {}

---@type { x: number, z: number, r: number }[]
local sourceBuf_ = {}

---@class BattleHudDeps
---@field player fun(): Unit|nil
---@field enemies fun(): EnemyUnit[]
---@field followers fun(): FollowerUnit[]
---@field mapDef fun(): table
---@field heroDef fun(): HeroDef|nil
---@field clock fun(): number, number     -- 本局用时 / 剩余时间
---@field vision fun(): number            -- 当前视野半径（米）
---@field facing fun(): Vector3|nil        -- 英雄朝向的世界方向（小地图三角用）
---@field getEnemyList fun(): EnemyUnit[]

---@type BattleHudDeps|nil
local deps_ = nil

---@param deps BattleHudDeps
function BattleHud.Bind(deps)
    deps_ = deps

    -- 对话系统 → 电影条（UI_DESIGN S24）；回调注册一次即可
    Dialogue.onShowLine = function(speaker, visible, _full, isTyping)
        BattleHud.ShowDialogueLine(speaker, visible, isTyping)
    end
    Dialogue.onShowBar = function(show)
        if not show then BattleHud.HideDialogue() end
    end
end

--- 当前 BattleScreen 控制器（未挂载时为 nil，所有调用安全降级）
---@return table|nil
local function Ctrl()
    return BattleScreen.Ctrl()
end

-- ---------------------------------------------------------------------------
-- 提示
-- ---------------------------------------------------------------------------

--- 玩家可见 toast（原 HUD.SetInfo(text, duration)）
---@param text string
---@param duration number|nil 保留兼容；Toast 时长由 Overlay 统一管理
function BattleHud.SetInfo(text, duration)
    if not text or text == "" then return end
    -- 调试常驻信息（不传 duration）不再上屏：调试面板已移除
    if duration == nil then return end
    UIApp.Toast(text, "info")
end

--- 环境描写：右侧色条。不进电影条，也不进底部 Toast。
---@param text string
---@param tint string|nil
---@param duration number|nil
function BattleHud.PushEnv(text, tint, duration)
    EnvHint.Push(text, tint, duration)
end

---@param missionId string|nil
function BattleHud.SetEnvChapter(missionId)
    EnvHint.SetChapter(missionId)
end

function BattleHud.ClearEnv()
    EnvHint.Clear()
end

--- Meta 风格提示（成功/警告着色）
---@param text string
---@param kind string|nil "info"|"success"|"warn"
function BattleHud.Toast(text, kind)
    UIApp.Toast(text, kind)
end

-- ---------------------------------------------------------------------------
-- 视图写入
-- ---------------------------------------------------------------------------

function BattleHud.RefreshQuest()
    BattleView.SetQuest(Quest.GetActive())
end

--- 命运追踪行：把剧情 flag 折成"到了炉边／还在路上"两栏。
--- 只在 UI 层呈现，不写进旁白或对话。
---@param flags table<string, any>|nil
---@param chapterId string|nil
function BattleHud.RefreshCastFate(flags, chapterId)
    BattleView.SetCastFate(CastFate.Line(flags, chapterId))
end

--- 背包视图（含 discardable，供卖回页使用）
---@param unit Unit
---@param ItemLib table
function BattleHud.RefreshInventory(unit, ItemLib)
    if not unit or not ItemLib then return end
    local view = ItemLib.BuildView(unit)
    for _, item in ipairs(view.items) do
        local def = ItemLib.GetDef(item.defId)
        item.discardable = def and def.discardable or nil
    end
    BattleView.SetBag(view)
end

--- 多区域防守视图（无区域时传 nil）
---@param list table[]|nil
function BattleHud.UpdateZones(list)
    BattleView.SetZones(list)
end

--- 交互键
---@param label string|nil
---@param actionLabel string|nil
---@param icon string|nil
function BattleHud.SetInteractPrompt(label, actionLabel, icon)
    BattleView.SetInteract(label, actionLabel, icon)
end

--- 交互被拒绝（背包满等）：交互键变红
function BattleHud.FlashInteractDenied()
    local ctrl = Ctrl()
    if ctrl and ctrl.FlashInteractDenied then ctrl.FlashInteractDenied() end
end

-- ---------------------------------------------------------------------------
-- 技能栏
-- ---------------------------------------------------------------------------

--- 构建技能栏（英雄技能 + 物品技能固定槽位）
---@param heroSkills { id: string, name: string }[]
---@param _onPress fun(skillId: string)        施放路由由 cmd.onCastSkill 承担
---@param itemSkills { id: string, name: string, defId: string, slot: integer, charges: number|nil }[]|nil
function BattleHud.BuildSkillBar(heroSkills, _onPress, itemSkills)
    local list = {}
    for _, sk in ipairs(heroSkills or {}) do
        list[#list + 1] = {
            id = sk.id, name = sk.name,
            icon = Art.SkillIcon(sk.id),
        }
    end

    local maxSlot = -1
    for _, sk in ipairs(itemSkills or {}) do
        list[#list + 1] = {
            id = sk.id, name = sk.name, slot = sk.slot,
            itemDefId = sk.defId, charges = sk.charges,
            icon = Art.ItemIcon(sk.defId) or Art.SkillIcon(sk.id),
        }
        if sk.slot > maxSlot then maxSlot = sk.slot end
    end

    BattleView.SetSkills(list, maxSlot)
    local ctrl = Ctrl()
    if ctrl and ctrl.RebuildSkills then ctrl.RebuildSkills(list) end
end

--- 每帧刷新技能栏状态（冷却/模式/可用性/充能）
---@param unit Unit
---@param SkillLib table
---@param ItemLib table|nil
function BattleHud.UpdateSkillBar(unit, SkillLib, ItemLib)
    if not unit or not SkillLib then return end
    local view = BattleView.Data()
    for _, sk in ipairs(view.skills or {}) do
        local cd = SkillLib.GetCooldown(unit, sk.id)
        local def = SkillLib.GetDef(sk.id)
        sk.cd = cd
        sk.cdMax = def and def.cooldown or 0
        sk.mode = SkillLib.GetMode(unit, sk.id)
        sk.usable = unit.mp >= (def and def.manaCost or 0)
        if sk.itemDefId and ItemLib then
            sk.charges = ItemLib.GetCharges(unit, sk.itemDefId)
        end
    end
end

-- ---------------------------------------------------------------------------
-- 商店
-- ---------------------------------------------------------------------------

---@param view table HUDShopView（Shop.BuildView 产出）
function BattleHud.ShowShop(view)
    BattleHud.AttachSellRows(view)
    local ctrl = Ctrl()
    if ctrl and ctrl.ShowShop then ctrl.ShowShop(view) end
end

---@param view table
function BattleHud.RefreshShop(view)
    BattleHud.AttachSellRows(view)
    local ctrl = Ctrl()
    if ctrl and ctrl.RefreshShop then ctrl.RefreshShop(view) end
end

--- 卖回页数据（背包内 discardable 物品，卖价 = 50% 买入价或保底 10 金）
---@param view table
function BattleHud.AttachSellRows(view)
    if not view then return end
    local bag = BattleView.Data().bag
    local rows = {}

    -- 卖价统一由 Item.SellPrice 决定（GDD 6.6：50% 基础价，无标价保底 10 金）
    for _, item in ipairs(bag.items or {}) do
        local sellable = item.discardable ~= false
        rows[#rows + 1] = {
            defId = item.defId, name = item.name, rarity = item.rarity,
            price = Item.SellPrice(item.defId), sellable = sellable,
            icon = Art.ItemIcon(item.defId),
            frame = Art.FrameRarity(item.rarity),
        }
    end
    view.sellRows = rows
end

-- ---------------------------------------------------------------------------
-- 角色状态
-- ---------------------------------------------------------------------------

---@param unit Unit|nil
function BattleHud.UpdatePlayer(unit)
    if unit then BattleView.SetHero(unit) end
end



---@param unit Unit|nil
function BattleHud.UpdateGold(unit)
    if unit then BattleView.SetHero(unit) end
end

-- ---------------------------------------------------------------------------
-- 暂停 / 对话 / 浮层查询
-- ---------------------------------------------------------------------------

---@return boolean
function BattleHud.IsModalOpen()
    local ctrl = Ctrl()
    return ctrl ~= nil and ctrl.IsModalOpen ~= nil and ctrl.IsModalOpen()
end

---@return string|nil
function BattleHud.CurrentModal()
    local ctrl = Ctrl()
    return ctrl and ctrl.CurrentModal and ctrl.CurrentModal() or nil
end

--- 暂停面板（summary 缺省时自动从 ViewData 组装用时与完成度）
---@param summary table|nil { time, progressText }
function BattleHud.ShowPause(summary)
    local ctrl = Ctrl()
    if not ctrl or not ctrl.ShowPause then return end

    if not summary then
        local bv = BattleView.Data()
        local quest = bv.quest or { objectives = {} }
        local total, done = 0, 0
        for _, o in ipairs(quest.objectives or {}) do
            total = total + 1
            if o.done then done = done + 1 end
        end
        summary = {
            time = bv.time or 0,
            progressText = total > 0 and string.format("%d / %d", done, total) or "—",
        }
    end
    ctrl.ShowPause(summary)
end

---@return boolean
function BattleHud.IsPauseOpen()
    return BattleHud.CurrentModal() == "pause"
end

--- 对话（S24 电影条）
---@param speaker string
---@param visible string
---@param isTyping boolean
function BattleHud.ShowDialogueLine(speaker, visible, isTyping)
    local ctrl = Ctrl()
    if ctrl and ctrl.ShowDialogue then ctrl.ShowDialogue(speaker, visible, isTyping) end
end

function BattleHud.HideDialogue()
    local ctrl = Ctrl()
    if ctrl and ctrl.HideDialogue then ctrl.HideDialogue() end
end

function BattleHud.HideAllModals()
    local ctrl = Ctrl()
    if ctrl and ctrl.HideAllModals then ctrl.HideAllModals() end
end

-- ---------------------------------------------------------------------------
-- Action sheet（GDD 7.3：多行为交互的选项列表）
-- ---------------------------------------------------------------------------

--- 显示选项列表（自底部滑入的 L2 浮层，与背包/商店同属 Battle 浮层）
---@param options { kind: string, label: string, triggerId: string|nil }[]
---@param onPick fun(kind: string, triggerId: string|nil)
---@param sheetOpts { showDismiss: boolean|nil, hint: string|nil }|nil  showDismiss 默认 true（商店/多行为保留底部「取消」）；hint 为 UI 层后果提示，不写进旁白
function BattleHud.ShowActionSheet(options, onPick, sheetOpts)
    local ctrl = Ctrl()
    if ctrl and ctrl.ShowActionSheet then ctrl.ShowActionSheet(options, onPick, sheetOpts) end
end

--- 打开/关闭背包（UI_DESIGN S22：入口按钮与 B 键共用）
function BattleHud.UIToggleBag()
    local ctrl = Ctrl()
    if not ctrl then return end
    if ctrl.CurrentModal and ctrl.CurrentModal() == "bag" then
        ctrl.HideAllModals()
    elseif ctrl.ShowBag then
        ctrl.ShowBag(BattleView.Data().bag)
    end
end

-- ---------------------------------------------------------------------------
-- 每帧聚合快照
-- ---------------------------------------------------------------------------

--- Buff 是否 debuff（负向属性 or 周期伤害）
---@param def table
---@return boolean
local function IsDebuff(def)
    if def.modifiers then
        for _, v in pairs(def.modifiers) do
            if v < 0 then return true end
        end
    end
    if def.tickEffects then
        for _, e in ipairs(def.tickEffects) do
            if e.type == "damage" then return true end
        end
    end
    return false
end

--- 每帧写快照（LevelRunner 主循环末尾调用一次）
---@param dt number
function BattleHud.Update(dt)
    -- 打字机推进（对话文本逐字显示 + 自动推进的前提）
    Dialogue.Update(dt)

    if not deps_ then return end

    local player = deps_.player()
    if player then
        BattleView.SetHero(player)

        ---@type { id: string, name: string, stacks: integer, remain: number, duration: number, debuff: boolean }[]
        local buffs = {}
        for _, b in ipairs(player._buffs or {}) do
            local def = (b.def or {}) --[[@as table]]
            buffs[#buffs + 1] = {
                id = b.id,
                name = def.name or b.id,
                stacks = b.stacks or 1,
                remain = b.remaining or 0,
                duration = def.duration or 0,
                debuff = IsDebuff(def),
                icon = Art.BuffIcon(b.id),
            }
        end
        BattleView.SetBuffs(buffs)

        -- 随从存活数
        local alive, total = 0, 0
        for _, f in ipairs(deps_.followers()) do
            total = total + 1
            local unit = f.unit
            if unit and unit.alive then alive = alive + 1 end
        end
        BattleView.SetFollowers(alive, total)

        -- Boss 血条
        local boss = nil
        for _, e in ipairs(deps_.getEnemyList and deps_.getEnemyList() or {}) do
            local tag = e.tag
            if e.unit.alive and tag == "boss" then
                boss = {
                    name = e.unit.name,
                    hp = e.unit.hp,
                    maxHp = e.unit:GetStat("maxHp"),
                    art = e.art,
                    thresholds = { 0.25, 0.5, 0.75 },
                }
                break
            end
        end
        BattleView.SetBoss(boss)

        local target = nil
        for _, e in ipairs(deps_.getEnemyList and deps_.getEnemyList() or {}) do
            local u = e.unit
            if u.alive and player.target == u then
                target = {
                    name = u.name,
                    hp = u.hp,
                    maxHp = u:GetStat("maxHp"),
                    level = u.level,
                    art = e.art,
                }
                break
            end
        end
        BattleView.SetTarget(target)

        -- 小地图
        local enemies = {}
        for _, e in ipairs(deps_.enemies()) do
            if e.unit.alive then
                enemies[#enemies + 1] = {
                    x = e.unit.pos.x, z = e.unit.pos.z,
                    kind = e.tag == "boss" and "boss" or "enemy",
                }
            end
        end

        local marks = Interact.GetMinimapMarks()

        local pos = player.pos
        -- 朝向直接取世界方向分量，避免角度换算再引入一次符号错误
        ---@type number
        local fx = 0.0
        ---@type number
        local fz = 1.0
        local f = deps_.facing()
        if f then
            fx = tonumber(f.x) or 0.0
            fz = tonumber(f.z) or 1.0
        end
        -- 探索记忆跟全部视野源走（英雄 + 随从），不是只看英雄脚下那一圈
        local vision = deps_.vision()
        local nSrc = Fog.CopyEnabled(sourceBuf_)
        if nSrc == 0 then
            nSrc = 1
            local s = sourceBuf_[1]
            if not s then
                s = { x = 0.0, z = 0.0, r = 0.0 }
                sourceBuf_[1] = s
            end
            s.x, s.z, s.r = pos.x, pos.z, vision
        end
        BattleView.SetMinimap(pos.x, pos.z, fx, fz, vision, enemies, marks, sourceBuf_, nSrc)
    end

    -- 时钟
    local t, left = deps_.clock()
    BattleView.SetClock(t, left)

    -- 技能栏每帧刷新（冷却数字/模式角标）
    if player then BattleHud.UpdateSkillBar(player, Skill, Item) end
end

--- 英雄技能列表（技能栏重建用）
---@param heroDef HeroDef|nil
---@param level integer
---@return { id: string, name: string }[]
function BattleHud.HeroSkills(heroDef, level)
    local out = {}
    if not heroDef then return out end
    for _, id in ipairs(SkillData.SkillsAt(heroDef, level)) do
        local def = Skill.GetDef(id)
        if def then out[#out + 1] = { id = id, name = def.name } end
    end
    return out
end

return BattleHud