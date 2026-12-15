-- ============================================================================
-- 关卡装载器：场景装配 + 主循环编排 + 交互分发
--
-- 只读取 MapDef 的通用 schema（Meta / Victory / Interactables / ...），
-- 不对特定地图 id 或交互物 id 做特判；交互后果由 InteractFx 解释声明式效果表；
-- 敌人条目支持内联 def 或 enemyId 引用（Data/Enemies 展开）。
-- 胜负结算交给 BattleState，状态切换交给 AppState，
-- 调试接口交给 LevelRunnerDebug（组装 DebugContext），商店视图由 Shop.BuildView 产出。
-- ============================================================================

local VirtualControls = require("urhox-libs.UI.VirtualControls")
local UILib = require("urhox-libs/UI")

local Terrain = require("Game.Battle.Terrain")
local NavGrid = require("Game.Battle.NavGrid")
local ZoneControl = require("Game.Battle.ZoneControl")
local Fog = require("Game.Battle.Fog")
local Player = require("Game.Battle.Player")
local Enemy = require("Game.Battle.Enemy")
local Follower = require("Game.Battle.Follower")
local Unit = require("Game.Battle.Unit")
local UnitRegistry = require("Game.Battle.UnitRegistry")
local Targeting = require("Game.Battle.Targeting")
local Interact = require("Game.Battle.Interact")
local Art = require("Game.Data.Art")
local InteractFx = require("Game.Battle.InteractFx")
local Relic = require("Game.Battle.Relic")
local Quest = require("Game.Battle.Quest")
local Dialogue = require("Game.Battle.Dialogue")
local TriggerSystem = require("Game.Battle.TriggerSystem")
local HiddenTask = require("Game.Battle.HiddenTask")
local TargetSelect = require("Game.Battle.TargetSelect")
local Skill = require("Game.Battle.Skill")
local Buff = require("Game.Battle.Buff")
local Item = require("Game.Battle.Item")
local Shop = require("Game.Battle.Shop")
local FollowCamera = require("Game.Battle.FollowCamera")
local SkillData = require("Game.Data.Skills")
local ItemData = require("Game.Data.Items")
local HeroesData = require("Game.Data.Heroes")
local Perf = require("Game.Battle.Perf")
local RelicData = require("Game.Data.Relics")
local RelicCollection = require("Game.Meta.RelicCollection")
local TalentTree = require("Game.Meta.TalentTree")
local BattleState = require("Game.App.BattleState")
local SaveManager = require("Game.App.SaveManager")
local CampaignRun = require("Game.App.CampaignRun")
local LevelTerrain = require("Game.App.LevelTerrain")
local LevelSpawner = require("Game.App.LevelSpawner")
local LevelCommands = require("Game.App.LevelCommands")
local LevelOutcome = require("Game.App.LevelOutcome")
local PerfectRoute = require("Game.Meta.PerfectRoute")
local CastFate = require("Game.Meta.CastFate")
local Achievements = require("Game.Meta.Achievements")
local LevelRunnerDebug = require("Game.App.LevelRunnerDebug")
local Sound = require("Game.App.Sound")
local LegacyArt = require("Game.Data.LegacyArt")
local RNG = require("Game.Core.RNG")
local TableUtil = require("Game.Core.TableUtil")

local BattleHud = require("Game.App.BattleHud")
local BattleView = require("Game.App.BattleView")
local Maps = require("Game.Data.Maps")

local LevelRunner = {}

-- 当前关卡数据（由 LoadMission 切换）
local MapDef = Maps.Default()

--- 当前打开的商店 id（UIBuyItem / UISellItem 的上下文）
---@type string|nil
local currentShopId_ = nil

--- 暂停标志：暂停时冻结一切逻辑更新（单机语义，UI_DESIGN S21）
local paused_ = false
--- 炉边静场正在播：胜利已判定但结算屏还没弹出，需要用门闩挡住重复触发
local victoryPending_ = false

-- ============================================================================
-- 运行时状态
-- ============================================================================

---@type Scene
local scene_
---@type Unit
local playerUnit_
---@type EnemyUnit[]
local enemies_ = {}
---@type FollowerUnit[]
local followers_ = {}

local heroFogIndex_ = 0
local joystick_ = nil
local openingDialogPending_ = false
--- 对话结束的下一帧再开选项或商店，避免收尾那一下点击穿透
---@type fun()|nil
local pendingAfterDialog_ = nil
--- 救援承诺面板：玩家点「拒绝」时的缺省叙事文案（可被 InteractableDef.rescueDeclineLabel 覆盖）
local RESCUE_DECLINE_DEFAULT = "暂且不理"
--- 后果提示（UI 浮层专用，不写进旁白/对话/brief）：只点明"有后果、会延期结算"，不剧透具体是什么
local CONSEQUENCE_HINT_RESCUE = "这一停，会一路记到王座厅。"
local CONSEQUENCE_HINT_GENERIC = "这一手，后面会有人认。"
--- 救援承诺面板的后果提示本局只显示一次，救多人时不复读
local rescueHintShown_ = false
local collapseRemaining_ = 0.0
--- 本局开始时的崩塌秒数。75/50/25 旁白仍按这个绝对秒触发，不随取烬改写。
local collapseOrigin_ = 0.0
--- 取走本章主线余烬后已收紧过一次
local collapseHastenUsed_ = false
--- 取烬旁白播完前暂停倒计时，避免刚取走就在读句子时被判负
local collapseHold_ = false
local COLLAPSE_HASTEN_FACTOR = 0.6
local COLLAPSE_HASTEN_MIN = 20.0
local killCount_ = 0
local rescuedCount_ = 0
---@type table<string, boolean>   已解锁（unlocked 效果）的交互物 id
local unlockedIds_ = {}
---@type table<string, boolean>   本局已死亡的单位名（onUnitDeath 触发器查询）
local deadNames_ = {}
---@type table<string, any>       剧情 flag（setFlag 效果写入，P1 交 CampaignRun）
local flags_ = {}
---@type table<string, integer>   按 tag 统计的击杀数（隐藏目标判定）
local tagKills_ = {}
---@type table<string, boolean>   已查看过的可交互物 id（inspect 类隐藏目标）
local inspectedIds_ = {}
---@type table<string, boolean>   靠近禁用交互物时是否已提示过
local disabledInteractHints_ = {}
local heroBaseVision_ = 12
local lastVision_ = -1
local runTime_ = 0.0
local frameCount_ = 0
---@type CampaignCarry|nil   本局进入时继承的快照（重试时原样复用，失败不推进）
local entryCarry_ = nil
---@type string             本局出战英雄 id
local heroId_ = nil
-- 临时战力演练：entryLevel_ 为进入本局时的真实等级，tempLevelActive_ 标记本局是否被临时提升
local entryLevel_ = 1
local tempLevelActive_ = false
-- 多区域防守：全部失守累计时间（超过宽限触发失败）
local zoneAllLostTimer_ = 0.0
local zoneAllLostWarned_ = false
---@type HeroDef|nil         本局出战英雄定义（升级解锁技能用）
local heroDef_ = nil
---@type integer            本局随从死亡（倒地/阵亡）次数，混战评级用
local followerDeaths_ = 0

local function Log(m) print("[Level] " .. m) end

--- 取走本章主线余烬：剩余崩塌时间收到六成（至少留 20 秒），并播一句旁白。只生效一次。
--- 自由混战不收紧。被这次缩短跨过的 75/50/25 旁白不再补播；归零句仍等真正归零。
---@param text string|nil
local function HastenCollapse(text)
    if MapDef.Meta.mode == "arena" then return end
    if collapseHastenUsed_ then return end
    if collapseOrigin_ <= 0 or collapseRemaining_ <= 0 then return end
    collapseHastenUsed_ = true
    local before = collapseRemaining_
    local scaled = before * COLLAPSE_HASTEN_FACTOR
    if scaled < COLLAPSE_HASTEN_MIN then scaled = COLLAPSE_HASTEN_MIN end
    if scaled > before then scaled = before end
    collapseRemaining_ = scaled
    TriggerSystem.SuppressPassedCollapse(collapseOrigin_ - collapseRemaining_, collapseOrigin_)
    if text and text ~= "" then
        BattleHud.PushEnv(text, nil, 3.5)
    end
    Log(string.format("取走余烬，崩塌收紧：%.0f -> %.0f", before, collapseRemaining_))
end

--- 玩家施法表现（攻击/施法动画）
---@param kind string attack / cast
local function PlayPlayerAction(kind)
    local v = Player.GetView()
    if v then v:PlayAction(kind) end
end

-- ============================================================================
-- 场景
-- ============================================================================

--- 装配场景公共组件（Octree / 调试渲染 / 物理）—— 只随 Scene 建一次
local function AssembleSceneRoot()
    scene_:CreateComponent("Octree")
    scene_:CreateComponent("DebugRenderer")
    local physics = scene_:CreateComponent("PhysicsWorld")
    physics:SetGravity(Vector3(0, -9.81, 0))
end

--- 创建/重建光照组（Scene 子节点，会被 RemoveAllChildren 清掉，每次装配关卡都要重建）
local function EnsureLightGroup()
    if not scene_ then return end
    if scene_:GetChild("LightGroup", false) then return end
    local lg = cache:GetResource("XMLFile", "LightGroup/Daytime.xml")
    if lg then
        local node = scene_:CreateChild("LightGroup")
        node:LoadXML(lg:GetRoot())
        -- [ENG-011] 过曝最小修复：Daytime.xml 预设的 Toon 边缘光实测 rimTint=(1,1,1)、
        -- rimIntensity=6.0，掠射角地形被白色边缘光推成死白。这里只关边缘光；
        -- 回退：删除下面 if zone 块（恢复 rimIntensity=6.0）。不改曝光/Bloom/主光。
        ---@type Zone
        local zone = node:GetComponent("Zone", true)
        if zone then
            local toon = zone:GetToonShadingParams()
            toon.rimIntensity = 0.0
            zone:SetToonShadingParams(toon)
        end
    end
end

local function CreateScene()
    scene_ = Scene()
    AssembleSceneRoot()
end

-- ============================================================================
-- 交互处理
-- ============================================================================

-- 前向声明
local TriggerVictory
local TriggerDefeat
local RebuildSkillBar
local OpenShop
local TriggerCtx

--- 推进任务并刷新任务卡（进度与 UI 永远成对更新）
local function ProgressQuest(objType, amount)
    Quest.ProgressByType(objType, amount)
    BattleHud.RefreshQuest()
end

--- 给玩家入包一件物品并刷新背包/技能栏；失败时弹对应提示
---@param itemId string
---@return boolean ok
---@return string|nil reason
local function GrantItem(itemId)
    local ok, reason = Item.Add(playerUnit_, itemId)
    if ok then
        BattleHud.RefreshInventory(playerUnit_, Item)
        RebuildSkillBar()
    else
        BattleHud.SetInfo(reason == "full" and "背包已满" or "无法拾取", 2.0)
    end
    return ok, reason
end

--- 交互效果上下文（InteractFx 与触发器动作共用，复用同一张表）
---@type InteractFxContext|nil
local fxCtx_ = nil
local function FxCtx()
    if not fxCtx_ then
        fxCtx_ = {
            unlock = function(id)
                unlockedIds_[id] = true
                Interact.SetDisabled(id, false)
            end,
            giveItem = function(itemId)
                return GrantItem(itemId)
            end,
            questProgress = function(objType, amount)
                ProgressQuest(objType, amount)
            end,
            setFlag = function(flag, value)
                flags_[flag] = value
                BattleHud.RefreshCastFate(flags_, MapDef.Meta.missionId)
            end,
            joinFollower = function(defId) LevelSpawner.SpawnFollower(defId) end,
            trigger = function(triggerId) TriggerSystem.Fire(triggerId, TriggerCtx()) end,
            dialog = function(dialogId, onEnd)
                local lines = MapDef.Dialogs[dialogId]
                if lines then Dialogue.Play(lines, onEnd) end
            end,
            toast = function(text, duration) BattleHud.SetInfo(text, duration or 3.0) end,
            hastenCollapse = function(text) HastenCollapse(text) end,
        }
    end
    return fxCtx_
end

---@param def table|nil
---@return string
local function RescueDeclineLabel(def)
    if def and def.rescueDeclineLabel and def.rescueDeclineLabel ~= "" then
        return def.rescueDeclineLabel
    end
    return RESCUE_DECLINE_DEFAULT
end

--- 按剧情 flag 解析对话变体（无配置时用 dialogId）
---@param it table
---@return string|nil
local function ResolveDialogId(it)
    local cfg = it.dialogByFlag
    if cfg then
        local v = flags_[cfg.flag]
        local id = cfg.values and cfg.values[v]
        return id or cfg.default or it.dialogId
    end
    return it.dialogId
end

--- 对话收尾。countRescue 为真且交互物声明了 rescue 时才 +1，并收起 NPC；
--- 无 rescue 计数但点了 rescueChoice 时同样收起并执行 onDialog。
---@param it table
---@param countRescue boolean
local function CommitRescue(it, countRescue)
    if countRescue and not it.used then
        it.used = true
        if it.node then it.node:SetDeepEnabled(false) end
        if it.def and it.def.rescue then
            rescuedCount_ = rescuedCount_ + 1
            -- 具名 flag：同类救援共用一人名册条目，重复写同值无害
            if it.def.carryFlag and it.def.carryFlag ~= "" then
                flags_[it.def.carryFlag] = true
            end
            Log("已救援：" .. tostring(it.label) .. " (" .. rescuedCount_ .. ")")
            BattleHud.RefreshQuest()
            BattleHud.RefreshCastFate(flags_, MapDef.Meta.missionId)
        end
    end
    InteractFx.Apply(it.def and it.def.onDialog, FxCtx())
end

---@param it table
---@param kind string
---@param triggerId string|nil 多分支选择时指定要触发的触发器
local function ExecuteAction(it, kind, triggerId)
    local function GateRequires()
        local reqOk, missingId, missingCount = Interact.CheckRequires(it, playerUnit_, Item)
        if reqOk then return true end
        local noItemId = it.def and it.def.dialogIdNoItem
        if noItemId then
            local lines = MapDef.Dialogs[noItemId]
            if lines then
                Dialogue.Play(lines)
                return false
            end
        end
        local hint = it.def and it.def.requiresItemHint
        if hint and hint ~= "" then
            BattleHud.SetInfo(hint, 2.5)
            return false
        end
        local def = Item.GetDef(missingId or "")
        BattleHud.SetInfo("还差 " .. tostring(missingCount) .. " 个" .. (def and def.name or "物品"), 2.0)
        return false
    end

    if kind == "pickup" or kind == "shop" or kind == "escape" then
        if not GateRequires() then return end
    end

    if kind == "pickup" then
        if it.itemId then
            local ok = GrantItem(it.itemId)
            if not ok then return end
            Log("入包：" .. it.itemId)
        end
        if it.gold and it.gold > 0 then
            playerUnit_:AddGold(it.gold)
            BattleHud.UpdateGold(playerUnit_)
            BattleHud.SetInfo("获得金币 " .. it.gold, 1.5)
            Log("金币 +" .. it.gold)
        end
        it.used = true
        if it.node then it.node:SetDeepEnabled(false) end
        Log("拾取：" .. it.id)
        Sound.Pickup()

        InteractFx.Apply(it.def and it.def.onPickup, FxCtx())

    elseif kind == "dialog" then
        local hasItem = Interact.CheckRequires(it, playerUnit_, Item)
        local dialogId = ResolveDialogId(it)
        local noItemId = it.def and it.def.dialogIdNoItem
        if not hasItem and noItemId then
            dialogId = noItemId
        end
        local lines = dialogId and MapDef.Dialogs[dialogId]
        if not lines then return end
        Dialogue.Play(lines, function()
            local choiceLabel = it.def and it.def.rescueChoice
            -- 有 rescueChoice 时，播完不生效；点选项后先播 rescueConfirmDialog，再收尾
            if choiceLabel and hasItem and not it.used then
                pendingAfterDialog_ = function()
                    local declineLabel = RescueDeclineLabel(it.def)
                    -- 后果提示：本局首次弹救援承诺时才显示，救多人不复读
                    local hint = nil
                    if not rescueHintShown_ then
                        hint = (it.def and it.def.consequenceHint) or CONSEQUENCE_HINT_RESCUE
                        rescueHintShown_ = true
                    end
                    BattleHud.ShowActionSheet({
                        { kind = "accept", label = choiceLabel },
                        { kind = "decline", label = declineLabel },
                    }, function(kind)
                        if kind == "accept" then
                            local confirmId = it.def and it.def.rescueConfirmDialog
                            local confirmLines = confirmId and MapDef.Dialogs[confirmId]
                            if confirmLines then
                                Dialogue.Play(confirmLines, function()
                                    CommitRescue(it, true)
                                end)
                            else
                                CommitRescue(it, true)
                            end
                        elseif kind == "decline" then
                            -- 拒绝：不收起 NPC、不计 rescue、不跑 onDialog；可再次交谈
                        end
                    end, { showDismiss = false, hint = hint })
                end
            else
                CommitRescue(it, hasItem)
            end
        end)

    elseif kind == "trigger" then
        local function FireTrigger()
            if not GateRequires() then return end
            inspectedIds_[it.id] = true
            local fireId = triggerId or it.triggerId
            Log("触发机关：" .. tostring(fireId or it.id))
            local fired = false
            if triggerId then
                fired = TriggerSystem.Fire(triggerId, TriggerCtx())
            elseif it.triggerId then
                fired = TriggerSystem.Fire(it.triggerId, TriggerCtx())
            else
                fired = TriggerSystem.FireByInteract(it.id, TriggerCtx())
            end
            if not fired then
                local hint = "现在无法启动"
                if fireId then
                    local preview = TriggerSystem.PreviewFire(fireId, TriggerCtx())
                    if preview == "already" then
                        hint = "这里已经处理过了"
                        it.used = true
                        if it.node then it.node:SetDeepEnabled(false) end
                    elseif preview == "gate" then
                        hint = "条件尚未满足"
                    end
                end
                BattleHud.SetInfo(hint, 2.0)
                return
            end
            it.used = true
            if it.node then
                local sm = it.node:GetComponent("StaticModel")
                local mat = sm and sm:GetMaterial(0)
                if mat then
                    LevelSpawner.TintMaterial(sm, mat, Vector4(0.3, 0.9, 0.4, 1))
                end
            end
        end
        local introId = it.def and it.def.dialogBeforeTrigger
        if introId and not it.introDone then
            local lines = MapDef.Dialogs[introId]
            if lines then
                Dialogue.Play(lines, function()
                    it.introDone = true
                    FireTrigger()
                end)
                return
            end
        end
        FireTrigger()

    elseif kind == "shop" then
        local introId = it.def and it.def.dialogBeforeShop
        if introId and not it.introDone then
            local lines = MapDef.Dialogs[introId]
            if lines then
                Dialogue.Play(lines, function()
                    it.introDone = true
                    pendingAfterDialog_ = function()
                        if it.shopId then OpenShop(it.shopId) end
                    end
                end)
                return
            end
        end
        if it.shopId then OpenShop(it.shopId) end

    elseif kind == "escape" then
        if it.disabled then return end
        TriggerVictory(MapDef.Victory and MapDef.Victory.reason or "escape")
    end
end

--- 点击技能按钮：英雄技能直接施放；物品技能施放成功后扣一次充能
---@param skillId string
local function OnSkillPressed(skillId)
    -- 物品技能先校验充能，避免「施法成功但扣充能失败」的白嫖
    local owner = Item.ItemSkillOwner(playerUnit_, skillId)
    if owner then
        local charges = Item.GetCharges(playerUnit_, owner)
        if charges ~= nil and charges <= 0 then
            BattleHud.SetInfo("物品充能不足", 2.0)
            return
        end
    end

    local units = UnitRegistry.Alive()
    local ok, reason = Skill.CastManual(playerUnit_, skillId,
        { enemies = units, allies = units })
    if not ok then
        local def = Skill.GetDef(skillId)
        local name = def and def.name or skillId
        local tail = Skill.FAIL_REASON[reason or ""] or "无法释放"
        local msg = name .. "：" .. tail
        if reason == "no_target" then
            msg = msg .. "。点选敌人，或靠近可攻击目标"
        end
        BattleHud.SetInfo(msg, 2.5)
        return
    end
    PlayPlayerAction("cast")
    Sound.Cast()

    local _, removed, ownerDefId = Item.ConsumeSkillCharge(playerUnit_, skillId)
    if not ownerDefId then return end

    BattleHud.RefreshInventory(playerUnit_, Item)
    if removed then
        local def = Item.GetDef(ownerDefId)
        RebuildSkillBar()
        BattleHud.SetInfo((def and def.name or ownerDefId) .. " 已耗尽", 2.0)
    end
end

--- 构建技能栏（英雄技能 + 物品技能）
function RebuildSkillBar()
    if not playerUnit_ then return end

    local heroSkills = {}
    for _, id in ipairs(SkillData.SkillsAt(heroDef_, playerUnit_.level)) do
        local def = Skill.GetDef(id)
        if def then
            heroSkills[#heroSkills + 1] = { id = id, name = def.name }
        end
    end

    local itemSkills = Item.ListSkillButtons(playerUnit_)

    BattleHud.BuildSkillBar(heroSkills, OnSkillPressed, itemSkills)
end

--- 打开商店（视图数据由 Shop.BuildView 产出；购买/卖回统一走 LevelCommands）
---@param shopId string
function OpenShop(shopId)
    currentShopId_ = shopId
    BattleHud.ShowShop(Shop.BuildView(playerUnit_, shopId))
end

--- 玩家按下交互键
local function OnInteractPressed()
    if Dialogue.IsActive() then
        Dialogue.Advance()
        return
    end
    -- 任一 Battle 浮层打开时，交互键先用于关闭浮层
    if BattleHud.IsModalOpen() then
        BattleHud.HideAllModals()
        return
    end

    local it = Interact.GetNearest()
    if not it then return end

    ---@type { kind: string, label: string, triggerId: string|nil }[]
    local opts = Interact.BuildOptions(it)
    if #opts == 0 then return end

    if #opts == 1 then
        ExecuteAction(it, opts[1].kind, opts[1].triggerId)
    else
        -- 多行为：直接弹出选项（action sheet 的正式化实现由 BattleScreen 承担）
        -- 后果提示读交互物声明；未声明时用通用文案，纯 UI 层，不进旁白
        local hint = (it.def and it.def.consequenceHint) or CONSEQUENCE_HINT_GENERIC
        -- 灾厄/商店等多行为也会走这里，没有 choices 时不显示提示
        if not it.choices then hint = nil end
        BattleHud.ShowActionSheet(opts, function(kind, triggerId)
            local cur = Interact.GetNearest()
            if cur then ExecuteAction(cur, kind, triggerId) end
        end, { hint = hint })
    end
end

--- 随从指令（GDD 9.5）
---@param cmd string regroup / guard / hold
local function OnFollowerCommand(cmd)
    for _, f in ipairs(followers_) do
        Follower.SetCommand(f, cmd)
    end
    local tips = { regroup = "随从：集合", guard = "随从：警戒", hold = "随从：停手" }
    BattleHud.SetInfo(tips[cmd] or cmd, 1.5)
end

-- ============================================================================
-- 胜负判定（结算展示交给 BattleState）
-- ============================================================================

---@return BattleSnapshot
local function Snapshot(reason)
    ---@type MapMeta
    local meta = MapDef.Meta
    return LevelOutcome.Snapshot({
        time = runTime_,
        rescued = rescuedCount_,
        meta = meta,
        kills = killCount_,
        tempLevelActive = tempLevelActive_,
        entryLevel = entryLevel_,
        playerLevel = playerUnit_ and playerUnit_.level or 1,
        reason = reason,
        followerDeaths = followerDeaths_,
        flags = flags_,
        hiddenDone = Quest.CountHiddenDone(),
    })
end

--- 隐藏目标判定上下文（复用一张表）
---@type HiddenCtx|nil
local hiddenCtx_ = nil
local function HiddenCtx()
    if not hiddenCtx_ then
        hiddenCtx_ = {
            killCount = function(tag) return tagKills_[tag] or 0 end,
            rescued = function() return rescuedCount_ end,
            followerDeaths = function() return followerDeaths_ end,
            flag = function(name) return flags_[name] end,
            zonesHeld = function() return ZoneControl.HeldCount() end,
            inspected = function(objectId) return inspectedIds_[objectId] == true end,
            heroPos = function() return playerUnit_ and playerUnit_.pos or nil end,
            isRevealed = function(id)
                for _, h in ipairs(Quest.GetHidden()) do
                    if h.id == id then return h.revealed == true end
                end
                return false
            end,
            isCompleted = function(id)
                for _, h in ipairs(Quest.GetHidden()) do
                    if h.id == id then return h.done == true end
                end
                return false
            end,
            reveal = function(id) Quest.RevealHidden(id) end,
            complete = function(def)
                if Quest.CompleteHidden(def.id) then
                    Achievements.UnlockHidden(def.id)
                    InteractFx.Apply(def.onComplete, FxCtx())
                    BattleHud.RefreshQuest()
                    Log("隐藏目标达成：" .. tostring(def.name))
                end
            end,
        }
    end
    return hiddenCtx_
end

--- 胜利时把本轮可继承数据写回存档（判定规则见 LevelOutcome.CommitCampaign）
local function CommitCampaignProgress()
    ---@type MapMeta
    local meta = MapDef.Meta
    LevelOutcome.CommitCampaign({
        meta = meta,
        player = playerUnit_,
        followers = followers_,
        flags = flags_,
        tempLevelActive = tempLevelActive_,
        entryLevel = entryLevel_,
        itemLib = Item,
        log = Log,
    })
end

---@param reason string
TriggerVictory = function(reason)
    if BattleState.IsOver() or victoryPending_ then return end
    -- 「没做什么」类隐藏目标在胜利前统一结算（m02 不杀树精）
    HiddenTask.EvaluateVictory(HiddenCtx())

    -- 首通经验补足：保证本章等级上限可达（重打不重复发放）
    if playerUnit_ and not tempLevelActive_ and MapDef.Meta.clearExp
        and not SaveManager.IsMissionCompleted(MapDef.Meta.missionId) then
        local gained = playerUnit_:GainExp(MapDef.Meta.clearExp, MapDef.Meta.levelCap)
        if gained > 0 then
            SkillData.GrantHeroSkills(playerUnit_, heroDef_, playerUnit_.level)
            RebuildSkillBar()
            Sound.LevelUp()
            Log("首通经验 +" .. MapDef.Meta.clearExp .. "，等级 " .. playerUnit_.level)
        end
    end
    -- 胜利连带的主线目标推进（GDD 12.4：数据声明，不再写死 reason 分支）
    local vic = MapDef.Victory
    if vic and vic.questProgress then
        ProgressQuest(vic.questProgress.type, vic.questProgress.count or 1)
    end
    -- 剧情胜利才提交战役进度（GDD 13.4：混战不写战役进度）
    if MapDef.Meta.mode ~= "arena" then
        CommitCampaignProgress()
    end

    local snapshot = Snapshot(reason)
    -- 炉边静场：首通才播。冻结玩法但不冻结对话（Dialogue.Update 在 BattleHud.Update 内），
    -- 跳过按钮仍走 onFinish，结算回调不会被吃掉。
    local lines = {}
    if MapDef.Meta.hearthInterlude
        and not SaveManager.IsMissionCompleted(MapDef.Meta.missionId) then
        lines = CastFate.HearthLines(flags_, MapDef.Meta.missionId)
    end
    if #lines > 0 then
        victoryPending_ = true
        paused_ = true
        Dialogue.Play(lines, function()
            victoryPending_ = false
            paused_ = false
            BattleState.ShowVictory(snapshot)
        end)
    else
        BattleState.ShowVictory(snapshot)
    end
    Log("胜利结算：" .. reason)
end

---@param reason string
TriggerDefeat = function(reason)
    if BattleState.IsOver() then return end
    BattleState.ShowDefeat(Snapshot(reason))
    Log("失败：" .. reason)
end

--- 临时战力演练：本局提升到指定等级，不写存档、不获得经验、结算用进入等级
---@param level integer|nil 目标等级（缺省 10）
---@param heal boolean|nil 是否补满生命/法力（缺省 true）
local function ApplyTempLevel(level, heal)
    if not playerUnit_ or not playerUnit_.alive then return end
    local target = math.max(1, math.floor(level or 10))

    if not tempLevelActive_ and playerUnit_.level >= target then
        BattleHud.SetInfo(string.format("你已能驾驭 Lv.%d 的力量。", target), 2.5)
        return
    end
    if tempLevelActive_ and playerUnit_.level >= target then
        BattleHud.SetInfo(string.format("临时战力 Lv.%d 已生效", playerUnit_.level), 2.0)
        return
    end

    if not tempLevelActive_ then entryLevel_ = playerUnit_.level end
    tempLevelActive_ = true

    playerUnit_:SetLevel(target)
    if heal ~= false then
        playerUnit_.hp = playerUnit_:GetStat("maxHp")
        playerUnit_.mp = playerUnit_.maxMp
    end

    -- 补授按等级解锁的技能（含 Lv.10 奥义）
    SkillData.GrantHeroSkills(playerUnit_, heroDef_, playerUnit_.level)
    RebuildSkillBar()
    BattleHud.SetInfo(string.format(
        "临时战力 Lv.%d（本局有效，不计入存档）", playerUnit_.level), 3.0)
    Log("临时战力启用：Lv." .. playerUnit_.level
        .. "（进入等级 " .. tostring(entryLevel_) .. "）")
end

--- 触发器上下文（复用同一张表，避免每帧建闭包）
---@type TriggerContext|nil
local triggerCtx_ = nil
TriggerCtx = function()
    if not triggerCtx_ then
        triggerCtx_ = {
            hero = nil, enemies = {}, killCount = 0,
            subtitle = function(text, duration) BattleHud.SetInfo(text, duration or 2.5) end,
            envHint = function(text, tint, duration)
                BattleHud.PushEnv(text, tint, duration)
            end,
            dialogue = function(lines) Dialogue.Play(lines) end,
            victory = function(reason) TriggerVictory(reason) end,
            -- 取烬旁白还在播时，等这句说完再结算，避免同帧被结算屏盖掉
            victoryAfterNarration = function(reason)
                if Dialogue.IsActive() then
                    collapseHold_ = true
                    Dialogue.ChainOnFinish(function()
                        pendingAfterDialog_ = function()
                            collapseHold_ = false
                            TriggerVictory(reason)
                        end
                    end)
                else
                    TriggerVictory(reason)
                end
            end,
            defeat = function(reason) TriggerDefeat(reason) end,
            applyBuff = function(unit, buffId, duration)
                Buff.Apply(unit, buffId, { duration = duration })
            end,
            isUnitDead = function(name) return deadNames_[name] == true end,
            spawnUnit = function(def, count, atPos)
                for i = 1, count do
                    local d = TableUtil.Copy(def)
                    d.pos = Vector3(atPos.x + (i - 1) * 1.5 - (count - 1) * 0.75, 0, atPos.z)
                    LevelSpawner.SpawnEnemy(d)
                end
                Log("触发器生成 " .. count .. " 个单位：" .. tostring(def.name))
            end,
            flag = function(name)
                -- 完美路线是存档派生状态，不写入本局 carry
                if name == "perfect_route" then return PerfectRoute.IsEligible() end
                return flags_[name]
            end,
            tagKillCount = function(tag) return tagKills_[tag] or 0 end,
            setFlag = function(flag, value) FxCtx().setFlag(flag, value) end,
            giveItem = function(itemId) FxCtx().giveItem(itemId) end,
            joinFollower = function(defId) FxCtx().joinFollower(defId) end,
            removeBuff = function(unit, buffId) Buff.Remove(unit, buffId) end,
            completeHidden = function(hiddenId)
                Quest.CompleteHidden(hiddenId)
                BattleHud.RefreshQuest()
            end,
            questProgress = function(objType, count)
                ProgressQuest(objType, count)
            end,
            unlock = function(ids)
                local ctx = FxCtx()
                for _, id in ipairs(ids) do ctx.unlock(id) end
            end,
            tempLevel = function(level, heal) ApplyTempLevel(level, heal) end,
            hastenCollapse = function(text) HastenCollapse(text) end,
            takeItem = function(itemId, count)
                for _ = 1, count do Item.Remove(playerUnit_, itemId) end
                BattleHud.RefreshInventory(playerUnit_, Item)
                RebuildSkillBar()
            end,
            -- hero 在返回前由调用点填入
        } --[[@as TriggerContext]]
    end
    triggerCtx_.hero = playerUnit_
    triggerCtx_.enemies = enemies_
    triggerCtx_.killCount = killCount_
    return triggerCtx_
end

-- ============================================================================
-- 主循环
-- ============================================================================

--- 击杀统一结算（普攻 / 技能 / Buff 任一来源，按敌人去重）
local function SettleKillRewards()
    for _, e in ipairs(enemies_) do
        if not e.unit.alive and not e.rewarded then
            e.rewarded = true
            killCount_ = killCount_ + 1
            deadNames_[e.unit.name] = true
            if e.tag then
                tagKills_[e.tag] = (tagKills_[e.tag] or 0) + 1
            end
            -- 击杀经验随敌人等级缩放（契约：30 + 20×等级）；临时战力演练不获得经验
            local expReward = 30 + 20 * (e.unit.level or 1)
            if not tempLevelActive_ and playerUnit_:GainExp(expReward, MapDef.Meta.levelCap) > 0 then
                Sound.LevelUp()
                -- 固有技能随等级解锁（GDD 5.6）：新技能进技能栏
                if SkillData.GrantHeroSkills(playerUnit_, heroDef_, playerUnit_.level) > 0 then
                    RebuildSkillBar()
                    BattleHud.SetInfo("新技能解锁！", 2.5)
                end
            end
            playerUnit_:AddGold(e.gold)
            ProgressQuest("kill", 1)
        end
    end
end

--- 单位逻辑与表现更新（对话中冻结 AI 与攻击，只保留暂停前的状态）
---@param dt number
---@param inDialog boolean
---@return boolean victoryTriggered 本帧是否触发胜利（调用方需提前返回）
local function UpdateActors(dt, inDialog)
    if inDialog then return false end

    local aliveUnits = UnitRegistry.Alive()
    local heroFacing = Player.GetFacing()

    ---@type Unit[]
    local followerUnits = {}
    for _, f in ipairs(followers_) do
        if Follower.IsActive(f) then followerUnits[#followerUnits + 1] = f.unit end
        Follower.Update(f, dt, playerUnit_, heroFacing, aliveUnits)
    end

    for _, e in ipairs(enemies_) do
        if e.unit.alive then
            Enemy.Update(e, dt, playerUnit_, followerUnits, aliveUnits)
        end
        Enemy.SyncView(e, Terrain.HeightAt, dt, playerUnit_.pos)
    end

    for _, e in ipairs(enemies_) do
        if e.unit.alive then Buff.Update(e.unit, dt) end
    end

    for _, f in ipairs(followers_) do
        Follower.SyncView(f, Terrain.HeightAt, dt)
        if f.fogIndex and Follower.IsActive(f) then
            Fog.MoveSource(f.fogIndex, f.unit.pos.x, f.unit.pos.z)
            Fog.SetSourceEnabled(f.fogIndex, true)
        elseif f.fogIndex then
            Fog.SetSourceEnabled(f.fogIndex, false)
        end
    end

    if playerUnit_.alive then
        if Skill.TryAutoCast(playerUnit_, { enemies = aliveUnits, allies = aliveUnits }) then
            PlayPlayerAction("cast")
            Sound.Cast()
        end
    end

    if playerUnit_.alive then
        -- 手动锁定优先（GDD 3.3），无锁定或锁定超出攻击距离时自动兜底
        local target = TargetSelect.Current()
        if not target or not playerUnit_:InAttackRange(target) then
            target = Targeting.NearestHostile(playerUnit_.faction, playerUnit_.pos,
                                                aliveUnits, playerUnit_:GetStat("atkRange"))
        end
        if target then
            if playerUnit_:TryAttack(target) then
                PlayPlayerAction("attack")
                Sound.Hit(playerUnit_.atkElement)
            end
        end
    end

    SettleKillRewards()

    -- kill_all 胜利（GDD 13.4）：每帧检查敌对清空（注册表 O(N)，成本可忽略）。
    -- 放在击杀/随从死亡结算之后，保证同帧的死亡先入账再判胜负。
    if MapDef.Victory and MapDef.Victory.type == "kill_all" then
        if UnitRegistry.CountAliveHostileTo("player") == 0 then
            TriggerVictory(MapDef.Victory.reason or "kill_all")
            return true
        end
    end
    return false
end

--- 镜头档位：附近有敌人时拉远（GDD 3.5）
local function UpdateCameraMode()
    local nearestDist = math.huge
    for _, e in ipairs(enemies_) do
        if e.unit.alive then
            local d = (e.unit.pos - playerUnit_.pos):Length()
            if d < nearestDist then nearestDist = d end
        end
    end
    FollowCamera.SetMode(nearestDist <= 12 and "combat" or "explore")
end

local function HandleUpdate(eventType, eventData)
    local dt = eventData["TimeStep"]:GetFloat()
    if dt > 0.1 then dt = 0.1 end

    -- 暂停（S21）：冻结游戏逻辑，UI 继续运转
    if paused_ then
        BattleHud.Update(dt)
        return
    end

    -- 已结算：冻结游戏，只更新 UI 与角色表现（死亡倒地继续播放）
    if BattleState.IsOver() then
        local v = Player.GetView()
        if v then v:Update(dt) end
        BattleState.UpdateDefeatSwitch(dt)
        BattleHud.Update(dt)
        return
    end

    runTime_ = runTime_ + dt

    if not collapseHold_ then
        collapseRemaining_ = collapseRemaining_ - dt
    end
    if collapseRemaining_ <= 0 then
        -- 失败条件仍是倒计时归零。75/50/25 仍按载入后的绝对秒，不在这一帧补播。
        -- 归零句按原始 collapseTime 定义，但在剩余时间真正到 0 时播（取烬收紧后可能早于那个绝对秒）。
        TriggerSystem.Update(dt, TriggerCtx())
        TriggerSystem.PlayZeroCollapse(collapseOrigin_, TriggerCtx())
        Sound.PlayBgm(LegacyArt.Audio.dungeon)
        TriggerDefeat("timeout")
        return
    end

    if pendingAfterDialog_ then
        local fn = pendingAfterDialog_
        pendingAfterDialog_ = nil
        fn()
    end

    frameCount_ = frameCount_ + 1
    if openingDialogPending_ and frameCount_ >= 3 then
        openingDialogPending_ = false
        local opening = MapDef.Meta.openingDialog and MapDef.Dialogs[MapDef.Meta.openingDialog]
        if opening then
            Dialogue.Play(opening, function()
                local quest = Quest.GetActive()
                local first = quest and quest.objectives and quest.objectives[1]
                if BattleHud and BattleHud.SetInfo then
                    local lines = {}
                    if quest and quest.brief and quest.brief ~= "" then
                        lines[#lines + 1] = quest.brief
                    end
                    if first and first.desc then
                        lines[#lines + 1] = "当前目标：" .. first.desc
                    end
                    if #lines > 0 then
                        BattleHud.SetInfo(table.concat(lines, "\n"), 7.0)
                    end
                end
            end)
        end
    end

    local inDialog = Dialogue.IsActive()

    playerUnit_:Update(dt)
    Player.UpdateMove(dt, playerUnit_:GetStat("moveSpeed"), playerUnit_)
    Player.SnapToGround(Terrain.HeightAt)
    playerUnit_.pos = Player.GetPosition()

    if not playerUnit_.alive then
        local v = Player.GetView()
        if v then v:SetDead(true) end
        TriggerDefeat("player_dead")
        return
    end

    if heroFogIndex_ > 0 then
        local p = Player.GetPosition()
        Fog.MoveSource(heroFogIndex_, p.x, p.z)
        -- 火把等被动照明（m03）：视野 = 地图基础 + 物品 vision 之和
        local vision = heroBaseVision_ + Item.TotalVision(playerUnit_)
        if vision ~= lastVision_ then
            Fog.SetSourceRadius(heroFogIndex_, vision)
            lastVision_ = vision
        end
    end

    Skill.Update(playerUnit_, dt)
    Buff.Update(playerUnit_, dt)
    if playerUnit_._relicAuras then
        Relic.Update(playerUnit_, dt, UnitRegistry.Alive())
    end

    if UpdateActors(dt, inDialog) then return end

    -- 多区域防守：敌对在场则失守，友方在场则夺回；失守可触发援军
    if not inDialog and ZoneControl.HasZones() then
        local events = ZoneControl.Update(dt, UnitRegistry.Alive())
        for _, ev in ipairs(events) do
            if ev.type == "lost" then
                BattleHud.SetInfo("区域失守：" .. (ev.zone.name or ev.zone.id), 2.5)
                local sp = ev.zone.onLostSpawn
                if sp and sp.enemyId then
                    local n = sp.count or 1
                    for i = 1, n do
                        local a = (i - 1) * (2 * math.pi / n)
                        LevelSpawner.SpawnEnemy({
                            enemyId = sp.enemyId,
                            pos = Vector3(ev.zone.pos.x + math.cos(a) * 2.0, 0,
                                          ev.zone.pos.z + math.sin(a) * 2.0),
                        })
                    end
                end
            else
                BattleHud.SetInfo("区域已夺回：" .. (ev.zone.name or ev.zone.id), 2.0)
            end
        end
        BattleHud.UpdateZones(ZoneControl.View())

        -- 全部区域失守：宽限时间内未夺回则失败
        if ZoneControl.AllLost() then
            zoneAllLostTimer_ = zoneAllLostTimer_ + dt
            if not zoneAllLostWarned_ then
                zoneAllLostWarned_ = true
                BattleHud.SetInfo("所有区域失守！尽快夺回。", 3.0)
            end
            if zoneAllLostTimer_ >= (MapDef.Meta.zoneAllLostGrace or 5.0) then
                TriggerDefeat("zones_lost")
                return
            end
        else
            zoneAllLostTimer_ = 0.0
            zoneAllLostWarned_ = false
        end
    end

    TriggerSystem.Update(dt, TriggerCtx())
    HiddenTask.Update(HiddenCtx())
    TargetSelect.Update(dt)

    local nearest = Interact.UpdateNearest(playerUnit_.pos)
    if nearest and not inDialog and not BattleHud.IsModalOpen() then
        BattleHud.SetInteractPrompt(nearest.label, nearest.actionLabel, Art.InteractIcon(nearest))
    else
        BattleHud.SetInteractPrompt(nil)
        if not inDialog and not BattleHud.IsModalOpen() and playerUnit_.alive then
            local locked = Interact.NearDisabled(playerUnit_.pos, 2)
            if locked and not disabledInteractHints_[locked.id] then
                disabledInteractHints_[locked.id] = true
                local tip = (locked.id == "forest_heart")
                    and "击败林母后才能取走林心"
                    or (locked.label .. "：尚无法使用")
                BattleHud.SetInfo(tip, 3.0)
            end
        end
    end

    BattleHud.UpdatePlayer(playerUnit_)
    BattleHud.UpdateGold(playerUnit_)
    BattleHud.UpdateSkillBar(playerUnit_, Skill, Item)

    -- 存活敌人数（Perf 采样用；调试常驻面板已移除，不再每帧拼装字符串）
    local alive = 0
    for _, e in ipairs(enemies_) do
        if e.unit.alive then alive = alive + 1 end
    end

    UpdateCameraMode()

    Fog.Apply()
    FollowCamera.Update(dt)
    BattleHud.Update(dt)
    Perf.Frame(dt, 1 + alive + #followers_)
end

local function HandleKeyDown(eventType, eventData)
    local key = eventData["Key"]:GetInt()
    if key == KEY_E or key == KEY_SPACE then
        OnInteractPressed()
    elseif key == KEY_B then
        BattleHud.UIToggleBag()
    elseif key == KEY_1 or key == KEY_2 or key == KEY_3 or key == KEY_4 then
        ---@type integer
        local idx = (key == KEY_1) and 1 or (key == KEY_2) and 2
                 or (key == KEY_3) and 3 or 4
        local sid = playerUnit_ and SkillData.SkillsAt(heroDef_, playerUnit_.level)[idx] or nil
        if sid then
            local units = UnitRegistry.Alive()
            if Skill.CastManual(playerUnit_, sid, { enemies = units, allies = units }) then
                PlayPlayerAction("cast")
            end
        end
    end
end

-- ============================================================================
-- 关卡装配与重置
-- ============================================================================

--- 重置运行时状态（不含场景内容）
local function ResetState()
    runTime_ = 0
    killCount_ = 0
    rescuedCount_ = 0
    rescueHintShown_ = false
    collapseRemaining_ = MapDef.Meta.collapseTime
    collapseOrigin_ = collapseRemaining_
    collapseHastenUsed_ = false
    collapseHold_ = false
    frameCount_ = 0
    openingDialogPending_ = false
    pendingAfterDialog_ = nil
    victoryPending_ = false
    -- 静场中途若被强制重开，暂停标志不能带进下一局
    paused_ = false
    enemies_ = {}
    followers_ = {}
    unlockedIds_ = {}
    deadNames_ = {}
    flags_ = {}
    tagKills_ = {}
    inspectedIds_ = {}
    disabledInteractHints_ = {}
    lastVision_ = -1
    followerDeaths_ = 0
    heroDef_ = nil
    entryLevel_ = 1
    tempLevelActive_ = false
    zoneAllLostTimer_ = 0.0
    zoneAllLostWarned_ = false
    Dialogue.Stop()             -- 清理上一局残留的对话（打字机未推进完会卡住 inDialog）
    BattleHud.ClearEnv()
    if MapDef and MapDef.Meta then
        BattleHud.SetEnvChapter(MapDef.Meta.missionId)
    end
    TargetSelect.Reset()
    ZoneControl.Reset()
    BattleHud.UpdateZones(nil)
    Fog.ClearSources()
    -- 回收技能模块级状态表（按 unit.id 索引，id 跨局递增）：玩家/敌人/随从全量清理
    for _, u in ipairs(UnitRegistry.Units()) do
        Skill.DetachAll(u)
    end
    UnitRegistry.Clear()
    Perf.Reset()
    BattleState.Reset()
end

--- 装配关卡内容并刷新 HUD（HUD 必须已初始化）
local function SetupLevel()
    -- 光照组是 Scene 子节点，RemoveAllChildren 会清掉它，这里按需重建
    EnsureLightGroup()

    -- 单机剧情每局换种子；混战沿用生成时的 arenaSeed（回放/分享可复现）
    if MapDef.Meta.arenaSeed then
        RNG.Seed(MapDef.Meta.arenaSeed + 7919)
    else
        RNG.Seed(os.time())
    end

    -- 地图尺寸与地形参数化（GDD 13.2）：尺寸缺省 48×48/2m，剧情图零回归
    LevelTerrain.Prepare(MapDef.Meta)
    -- 大地图探索格与地形 cell 对齐；通行性在这里拍一份，UI 不再查 NavGrid
    do
        local cols, rows = Terrain.WIDTH, Terrain.HEIGHT
        ---@type boolean[][]
        local passable = {}
        for z = 1, rows do
            local row = {}
            passable[z] = row
            for x = 1, cols do
                row[x] = NavGrid.IsPassable(x, z)
            end
        end
        BattleView.ConfigureMap(cols, rows, Terrain.CELL, passable)
    end

    -- 跨图继承：读取进入本图时应携带的快照（重试时即为本局进入时的同一份）
    entryCarry_ = CampaignRun.Load(MapDef.Meta.missionId)
    if entryCarry_ then
        Log("继承战役快照：Lv" .. tostring(entryCarry_.heroLevel)
            .. " 金币" .. tostring(entryCarry_.gold)
            .. " 物品" .. #(entryCarry_.inventory or {}))
    end

    LevelTerrain.Build(scene_)

    ---@type MapMeta
    local meta = MapDef.Meta
    local spawn = meta.spawn --[[@as Vector3]]
    local spawnY = Terrain.HeightAt(spawn.x, spawn.z)
    local spawnHeroId = SaveManager.GetCurrentHero() or HeroesData.DEFAULT_HERO
    Player.Create(scene_, Vector3(spawn.x, spawnY, spawn.z), spawnHeroId)
    Player.SetClampFunc(Terrain.ClampToBounds)
    FollowCamera.SetTarget(Player.GetNode())
    local cam = FollowCamera.Create(scene_)
    renderer:SetViewport(0, Viewport:new(scene_, cam))

    -- 出战英雄（局外选择；主角缺省灰烬骑士）
    heroId_ = SaveManager.GetCurrentHero() or HeroesData.DEFAULT_HERO
    local heroDef = HeroesData.Get(heroId_)
    heroDef_ = heroDef

    -- 起始等级必须在创建前注入（Unit.new 内按等级计算成长）
    local baseStats = TableUtil.Copy(heroDef.baseStats)
    baseStats.name = heroDef.name
    baseStats.faction = "player"
    baseStats.level = 1
    baseStats.isPlayer = true
    baseStats.ownerPlayer = "player_1"
    baseStats.pos = Player.GetPosition()
    -- 混战起始等级 = 局外英雄等级（GDD 13.1：长期玩家不从 1 级重爬）
    if not entryCarry_ and meta.mode == "arena" then
        baseStats.level = SaveManager.GetHeroState(heroId_).level or 1
        Log("混战起始等级：" .. baseStats.level)
    end
    -- 地图可指定起始等级（高等级章节 / Lv.10 奥义验证）
    if not entryCarry_ and meta.startLevel and meta.startLevel > baseStats.level then
        baseStats.level = math.floor(meta.startLevel)
        Log("关卡起始等级：" .. baseStats.level)
    end
    playerUnit_ = Unit.new(CampaignRun.StartDef(entryCarry_, baseStats))
    entryLevel_ = playerUnit_.level
    UnitRegistry.Add(playerUnit_, "player")
    TargetSelect.Init(scene_, cam, playerUnit_)

    Skill.Attach(playerUnit_, SkillData.SkillsAt(heroDef, playerUnit_.level))
    for id, mode in pairs(SkillData.DefaultModes) do
        if Skill.GetDef(id) and playerUnit_._skills then
            for _, sid in ipairs(playerUnit_._skills) do
                if sid == id then Skill.SetMode(playerUnit_, id, mode) end
            end
        end
    end

    Item.Init(playerUnit_, ItemData.BagCapacity)
    Shop.Reset()

    -- 恢复经验 / 金币 / 背包 / 充能 / 剧情 flag（等级已在创建时注入）
    if entryCarry_ then
        CampaignRun.Apply(entryCarry_, playerUnit_, Item)
        flags_ = CampaignRun.GetFlags(entryCarry_)
    end

    -- 局外构筑：遗物（超出门槛的不带上）+ 天赋
    local maxTier = meta.maxRelicTier or 99
    local equipped = {}
    for _, id in ipairs(RelicCollection.GetEquippedIds(heroId_)) do
        local rdef = RelicData.Get(id)
        if rdef and rdef.tier <= maxTier then
            equipped[#equipped + 1] = id
        else
            Log("遗物超出本图门槛，未携带：" .. tostring(id))
        end
    end
    Relic.ApplyToUnit(playerUnit_, equipped)
    TalentTree.ApplyToUnit(playerUnit_, heroId_)

    Fog.Init(Terrain.GetMaterial())
    heroBaseVision_ = MapDef.Meta.fogRadius or 12
    local p = Player.GetPosition()
    heroFogIndex_ = Fog.AddSource(p.x, p.z, heroBaseVision_)
    Fog.Apply()

    LevelSpawner.SpawnEnemies()
    LevelSpawner.SpawnFollowers()

    -- 关卡自带商店（混战生成器产出；剧情图商店走 Data/Shops.lua 静态注册）
    -- 先清理上一局生成的混战商店，避免定义表随局数增长
    Shop.RemoveByPrefix("shop_arena_")
    for _, s in ipairs(MapDef.Shops or {}) do Shop.Register(s) end

    LevelSpawner.SpawnInteractables()

    Quest.Reset()
    Quest.Start(MapDef.Quest)
    for _, h in ipairs(MapDef.Hidden) do Quest.AddHidden(h) end
    HiddenTask.Load(MapDef.Hidden)

    TriggerSystem.Load(MapDef.Triggers)
    ZoneControl.Load(MapDef.Zones)

    -- 开场对话延迟到第 3 帧（UI 首次布局完成后显示）；
    -- 在 SetupLevel 内统一置位，Start / LoadMission / Restart 三条路径行为一致
    openingDialogPending_ = MapDef.Meta.openingDialog ~= nil

    BattleHud.RefreshQuest()
    BattleHud.RefreshCastFate(flags_, MapDef.Meta.missionId)
    BattleHud.RefreshInventory(playerUnit_, Item)
    RebuildSkillBar()
end

-- ============================================================================
-- 公开入口
-- ============================================================================

function LevelRunner.Start(missionId)
    MapDef = Maps.Get(missionId) or Maps.Default()
    Log("关卡启动：" .. MapDef.Meta.missionId)

    SaveManager.Load()
    ResetState()
    CreateScene()

    -- 生成模块的运行时访问器：ResetState 会换新表，必须用 getter 而非缓存引用
    LevelSpawner.Bind({
        scene = function() return scene_ end,
        mapDef = function() return MapDef end,
        enemies = function() return enemies_ end,
        followers = function() return followers_ end,
        entryCarry = function() return entryCarry_ end,
        playerPos = function() return Player.GetPosition() end,
        addFogSource = function(x, z, radius) return Fog.AddSource(x, z, radius) end,
        onFollowerDeath = function() followerDeaths_ = followerDeaths_ + 1 end,
        log = Log,
    })

    -- UI 命令的运行时访问器（命令实现不持有游戏状态）
    LevelCommands.Bind({
        player = function() return playerUnit_ end,
        mapDef = function() return MapDef end,
        currentShop = function() return currentShopId_ end,
        onSkillPressed = function(skillId) OnSkillPressed(skillId) end,
        rebuildSkillBar = function() RebuildSkillBar() end,
        setPaused = function(paused) paused_ = paused == true end,
    })

    SetupLevel()

    BattleHud.Bind({
        player = function() return playerUnit_ end,
        enemies = function() return enemies_ end,
        followers = function() return followers_ end,
        mapDef = function() return MapDef end,
        heroDef = function() return heroDef_ end,
        clock = function() return runTime_, math.max(0, collapseRemaining_) end,
        vision = function() return heroBaseVision_ + Item.TotalVision(playerUnit_) end,
        facing = function() return Player.GetFacing() end,
        getEnemyList = function() return enemies_ end,
    })
    BattleHud.RefreshQuest()
    BattleHud.RefreshInventory(playerUnit_, Item)
    RebuildSkillBar()

    Sound.Init(scene_, Player.GetNode())

    joystick_ = VirtualControls.CreateJoystick({
        keyBinding = "WASD",
        deadZone = 0.15,
        on_move = function(x, y)
            if BattleHud.IsModalOpen() then
                Player.SetMoveInput(0, 0)
                return
            end
            Player.SetMoveInput(x, y)
        end,
        on_move_end = function() Player.SetMoveInput(0, 0) end,
    })

    LevelRunnerDebug.Bind({
        player = function() return playerUnit_ end,
        enemies = function() return enemies_ end,
        followers = function() return followers_ end,
        flags = function() return flags_ end,
        unlockedIds = function() return unlockedIds_ end,
        counters = function()
            return {
                rescued = rescuedCount_, kills = killCount_,
                timeLeft = collapseRemaining_, followerDeaths = followerDeaths_,
            }
        end,
        entryCarry = function() return entryCarry_ end,
        heroId = function() return heroId_ end,
        mapDef = function() return MapDef end,
        triggerVictory = TriggerVictory,
        triggerDefeat = TriggerDefeat,
        interact = function() OnInteractPressed() end,
        castSkill = OnSkillPressed,
        rebuildSkillBar = RebuildSkillBar,
        playAction = PlayPlayerAction,
        fxCtx = FxCtx,
        executeAction = ExecuteAction,
        loadMission = LevelRunner.LoadMission,
        restart = function() LevelRunner.Restart() end,
    })

    Log("关卡初始化完成")
end

function LevelRunner.Restart()
    Log("重开关卡：" .. MapDef.Meta.missionId)
    paused_ = false

    -- 只清子节点（地形/角色/敌人/交互物/光照组）；
    -- Octree / PhysicsWorld / DebugRenderer 是场景组件，随场景保留，不能重复创建。
    if scene_ then
        scene_:RemoveAllChildren()
    end

    ResetState()
    SetupLevel()
end

--- 切换并加载关卡（回廊重新出击 / 调试用）
---@param missionId string
---@return boolean ok
function LevelRunner.LoadMission(missionId)
    local def = Maps.Get(missionId)
    if not def then
        Log("未知关卡：" .. tostring(missionId))
        return false
    end
    if not scene_ then
        -- 尚未启动：走完整启动流程
        LevelRunner.Start(missionId)
        return true
    end
    MapDef = def
    Log("切换关卡：" .. missionId)
    if scene_ then scene_:RemoveAllChildren() end
    ResetState()
    SetupLevel()
    return true
end

---@param eventType string
---@param eventData table
function LevelRunner.OnUpdate(eventType, eventData)
    HandleUpdate(eventType, eventData)
end

---@param eventType string
---@param eventData table
function LevelRunner.OnKeyDown(eventType, eventData)
    HandleKeyDown(eventType, eventData)
end

-- ============================================================================
-- UI 命令实现（UIApp 的 UICommands 转发到这里，UI 层不直接触达战斗模块 —— H14）
-- ============================================================================

---@param paused boolean
function LevelRunner.UISetPaused(paused)
    paused_ = paused == true
end

---@return boolean
function LevelRunner.UIIsPaused()
    return paused_
end

--- 当前玩家单位（调试与验收脚本用；正式 UI 走 ViewData）
---@return Unit|nil
function LevelRunner.DebugPlayer()
    return playerUnit_
end

-- 交互
function LevelRunner.UIInteract()
    OnInteractPressed()
end

---@param cmdId string
function LevelRunner.UIFollowerCommand(cmdId)
    OnFollowerCommand(cmdId)
end

-- 技能
---@param skillId string
function LevelRunner.UICastSkill(skillId)
    OnSkillPressed(skillId)
end

--- 长按循环切换三态（GDD 5.5；实现见 LevelCommands）
---@param skillId string
function LevelRunner.UICycleSkillMode(skillId)
    LevelCommands.CycleSkillMode(skillId)
end

---@param skillId string
---@return string
function LevelRunner.UISkillMode(skillId)
    return LevelCommands.SkillMode(skillId)
end

-- 背包
function LevelRunner.UIOpenBag()
    LevelCommands.OpenBag()
end

---@param defId string
function LevelRunner.UIUseItem(defId)
    LevelCommands.UseItem(defId)
end

---@param defId string
function LevelRunner.UIDropItem(defId)
    LevelCommands.DropItem(defId)
end

-- 商店
---@param index integer
function LevelRunner.UIBuyItem(index)
    LevelCommands.BuyItem(index)
end

--- 卖回（GDD 6.6：50% 买入价，无买入价保底 10 金；任务物品不可卖）
---@param defId string
function LevelRunner.UISellItem(defId)
    LevelCommands.SellItem(defId)
end

-- 对话
function LevelRunner.UIDialogueAdvance()
    LevelCommands.DialogueAdvance()
end

function LevelRunner.UIDialogueSkip()
    LevelCommands.DialogueSkip()
end

-- 结算 / 复活
function LevelRunner.UINextOrReplay()
    LevelCommands.NextOrReplay()
end

--- 看广告复活：恢复 50% 血，地图不重开（GDD 12.5）
function LevelRunner.UIRevive()
    LevelCommands.Revive()
end

--- 重试本图（保留局外遗物与等级，重置局内进度）
function LevelRunner.UIRetryMission()
    LevelCommands.RetryMission()
end

-- 自由混战生成（AppState.EnterArenaSeeded 调用）
---@param seed integer
---@param heroLevel integer
---@param followerIds string[]|nil
---@return table mapDef
function LevelRunner.GenerateArena(seed, heroLevel, followerIds)
    local ArenaGenerator = require("Game.Battle.ArenaGenerator")
    local mapDef = ArenaGenerator.Generate({
        seed = seed,
        heroLevel = heroLevel,
        followerIds = followerIds or {},
    })
    -- 混战地图每局生成：替换掉上一张，避免 Maps 注册表随局数增长
    Maps.RemoveByPrefix("arena_")
    Maps.Register(mapDef.Meta.missionId, mapDef)
    Log("生成混战地图 " .. mapDef.Meta.missionId
        .. "（seed " .. tostring(mapDef.Meta.seed or seed)
        .. "，敌人 " .. #mapDef.Enemies .. "）")
    return mapDef
end

--- 点击屏幕：落在 UI 上交给 UI，否则尝试点选目标（GDD 3.2 选目标）
---@param eventType string
---@param eventData table
function LevelRunner.OnMouseDown(eventType, eventData)
    if BattleState.IsOver() or Dialogue.IsActive() then return end
    if BattleHud.IsModalOpen() then return end

    local x, y = eventData["X"]:GetInt(), eventData["Y"]:GetInt()
    local s = UILib.GetScale()
    if s and s > 0 and UILib.FindWidgetAt(x / s, y / s) then return end

    local hit = TargetSelect.TapPick(x, y)
    if hit then
        Log("锁定目标：" .. hit.name)
        Sound.UiClick()
    end
end

return LevelRunner
