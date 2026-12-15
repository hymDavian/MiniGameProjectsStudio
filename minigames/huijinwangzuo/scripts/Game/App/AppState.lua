-- ============================================================================
-- 顶层状态机（GDD 16.1 AppState：Boot / Title / Meta / Battle）
--
-- 职责（UI_CODE_DESIGN §2.1）：
--   1. 组装 UICtx（MetaView / BattleView 纯数据 + UICommands 命令回调）
--   2. 驱动 UIApp 生命周期（Init / SetCtx / Update / ShowScreen）
--   3. 屏幕导航（boot → title → hearth → battle_hud / result / revive）
-- 只做编排，不写业务：UI 层不 require 业务模块（H1），逻辑层不认识 UI。
-- ============================================================================

---@class LevelRunnerModule
---@field UIInteract fun()
---@field UIFollowerCommand fun(cmdId: string)
---@field UICastSkill fun(skillId: string)
---@field UICycleSkillMode fun(skillId: string)
---@field UISkillMode fun(skillId: string): string
---@field UIOpenBag fun()
---@field UIUseItem fun(defId: string)
---@field UIDropItem fun(defId: string)
---@field UIBuyItem fun(index: integer)
---@field UISellItem fun(defId: string)
---@field UISetPaused fun(paused: boolean)
---@field UIIsPaused fun(): boolean
---@field UIDialogueAdvance fun()
---@field UIDialogueSkip fun()
---@field UINextOrReplay fun()
---@field UIRevive fun()
---@field UIRetryMission fun()
---@field GenerateArena fun(seed: integer, heroLevel: integer, followerIds: string[]|nil): table
---@field OnUpdate fun(eventType: string, eventData: table)
---@field OnKeyDown fun(eventType: string, eventData: table)
---@field OnMouseDown fun(eventType: string, eventData: table)
---@field Start fun(missionId: string)
---@field LoadMission fun(missionId: string): boolean
---@field Restart fun()
local LevelRunner = require("Game.App.LevelRunner") --[[@as LevelRunnerModule]]
local SaveManager = require("Game.App.SaveManager")
local Sound = require("Game.App.Sound")
local LegacyArt = require("Game.Data.LegacyArt")
local Maps = require("Game.Data.Maps")
local HeroesData = require("Game.Data.Heroes")

-- 数据注册（仅副作用）：剧情商店定义在启动时加载，不依赖 Debug 模块
require("Game.Data.Shops")

local UIApp = require("Game.UI.UIApp")
local ScreenManager = require("Game.UI.ScreenManager")
local Ember = require("Game.UI.Theme.EmberTheme")

local BootScreen = require("Game.UI.Screens.BootScreen")
local TitleScreen = require("Game.UI.Screens.TitleScreen")
local HearthScreen = require("Game.UI.Screens.HearthScreen")
local HeroesScreen = require("Game.UI.Screens.HeroesScreen")
local RelicsScreen = require("Game.UI.Screens.RelicsScreen")
local CodexScreen = require("Game.UI.Screens.CodexScreen")
local TalentsScreen = require("Game.UI.Screens.TalentsScreen")
local CampaignMapScreen = require("Game.UI.Screens.CampaignMapScreen")
local ArenaScreen = require("Game.UI.Screens.ArenaScreen")
local DailyScreen = require("Game.UI.Screens.DailyScreen")
local BattleScreen = require("Game.UI.Screens.BattleScreen")
local ResultScreen = require("Game.UI.Screens.ResultScreen")
local ReviveScreen = require("Game.UI.Screens.ReviveScreen")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")

local MetaView = require("Game.App.MetaView")
--- 子视图装配器（B3 子页数据）
local MetaViewData = {
    --- 把英雄/遗物/天赋/图鉴视图挂到 MetaViewData 上
    ---@param view table MetaViewData
    AttachSubViews = function(view)
        view.heroes = MetaView.BuildHeroes()
        view.relics = MetaView.BuildRelics()
        view.talents = MetaView.BuildTalents()
        view.codex = MetaView.BuildCodex()
        view.campaignMap = MetaView.BuildCampaign()
        view.arena = MetaView.BuildArena()
        view.daily = MetaView.BuildDaily()
    end,
}
local RelicCollection = require("Game.Meta.RelicCollection")
local TalentTree = require("Game.Meta.TalentTree")
local DailyTasks = require("Game.Meta.DailyTasks")
local Achievements = require("Game.Meta.Achievements")
local Ads = require("Game.App.Ads")
local BattleState = require("Game.App.BattleState")
local BattleView = require("Game.App.BattleView")

local VirtualControls = require("urhox-libs.UI.VirtualControls")
local AnimStudio = require("Game.Debug.AnimStudio")

local AppState = {}

---@type string
local state_ = "boot"
local battleBooted_ = false
local screensRegistered_ = false

---@type table|nil
local ctx_ = nil

--- 最近一次结算视图（广告 ×2 需要读取可翻倍星尘）
---@type table|nil
local lastResultView_ = nil
--- 本次结算是否已领过翻倍
local resultAdClaimed_ = false
--- 广告请求进行中（防重复点击）
local resultAdInflight_ = false

-- ---------------------------------------------------------------------------
-- 当前关卡 id
-- ---------------------------------------------------------------------------

---@return string
local function CurrentMission()
    local id = SaveManager.GetCurrentMission()
    if id and Maps.Exists(id) then return id end
    return Maps.DEFAULT_ID
end

-- ---------------------------------------------------------------------------
-- UICtx 组装（纯数据 + 命令回调）
-- ---------------------------------------------------------------------------

--- 刷新 ctx 中的视图数据（切屏 / 结算后调用）
---@param kind string
local function RefreshCtx(kind)
    if not ctx_ then return end
    if kind == "meta" then
        ctx_.meta = MetaView.Build()
        MetaViewData.AttachSubViews(ctx_.meta)
        ctx_.battle = nil
    else
        ctx_.meta = nil
        ctx_.battle = BattleView.Data()
    end
    UIApp.SetCtx(ctx_)
end

--- 回廊相关命令（H14：UI 只调 cmd，不做业务校验）
---@return table
local function MetaCommands()
    return {
        onContinue = function()
            AppState.EnterMeta()
        end,
        onNewGame = function(overwrite)
            if overwrite then
                -- 覆盖存档：清空战役进度（保留局外养成，符合「新的旅程」语义）
                SaveManager.ClearCarry()
                SaveManager.Get().stats = { totalKills = 0, totalRuns = 0, wins = 0, bestRating = "" }
                SaveManager.Get().campaign = { completed = {}, perfectFlags = {} }
                SaveManager.Save()
            end
            AppState.EnterMeta()
        end,
        onOpenSettings = function()
            AppState.OpenSettings()
        end,
        onOpenHeroes = function() AppState.PushMetaScreen("heroes") end,
        onOpenRelics = function() AppState.PushMetaScreen("relics") end,
        onOpenTalents = function() AppState.PushMetaScreen("talents") end,
        onOpenCodex = function() AppState.PushMetaScreen("codex") end,
        onOpenDaily = function() AppState.PushMetaScreen("daily") end,
        onOpenCampaignMap = function() AppState.PushMetaScreen("campaign_map") end,
        onOpenArenaParams = function() AppState.PushMetaScreen("arena") end,
        onClaimDaily = function(taskId)
            return DailyTasks.Claim(taskId)
        end,
        onOpenAchievements = function()
            return Achievements.Show()
        end,
        onBack = function() AppState.PopMetaScreen() end,

        -- 视图数据刷新（子页数据变更后重建 ctx.meta）
        onRefreshMetaView = function() AppState.RefreshMetaView() end,

        -- 英雄 / 遗物 / 天赋命令（UI 只发意图，业务规则在这里）
        onSetHero = function(heroId)
            return MetaView.SetHero(heroId)
        end,
        onEquipRelic = function(heroId, slot, relicId)
            return RelicCollection.Equip(heroId, slot, relicId,
                MetaView.CurrentMissionId())
        end,
        onUnequipRelic = function(heroId, slot)
            RelicCollection.Unequip(heroId, slot)
        end,
        onSynthRelic = function(relicId)
            return RelicCollection.Synthesize(relicId)
        end,
        onTalentPick = function(heroId, nodeId)
            return TalentTree.Learn(heroId, nodeId)
        end,
        onTalentReset = function(heroId)
            return TalentTree.Respec(heroId)
        end,
        onStartCampaign = function(missionId)
            AppState.EnterBattle(missionId)
        end,
        onSelectCampaignNode = function(missionId)
            SaveManager.SetCampaignMapSelection(missionId)
        end,
        onStartArena = function()
            AppState.EnterArena()
        end,
        -- 界面互斥通报：任何浮层关闭都解除冻结（暂停面板关闭即恢复战斗）
        onModalOpened = function(_kind) end,
        onModalClosed = function() LevelRunner.UISetPaused(false) end,
    }
end

--- 构建战斗命令（LevelRunner 提供实现，UI 只转发意图）
local function BattleCommands()
    return {
        -- 交互与随从
        onInteract = function() LevelRunner.UIInteract() end,
        onFollowerCmd = function(cmdId) LevelRunner.UIFollowerCommand(cmdId) end,

        -- 技能
        onCastSkill = function(skillId) LevelRunner.UICastSkill(skillId) end,
        onCycleSkillMode = function(skillId) LevelRunner.UICycleSkillMode(skillId) end,
        onQuerySkillMode = function(skillId) return LevelRunner.UISkillMode(skillId) end,
        onFirstLongPress = function()
            UIApp.Toast("长按切换自动/手动/关闭；点选敌人后再点技能", "info")
        end,

        -- 背包
        onOpenBag = function() LevelRunner.UIOpenBag() end,
        onUseItem = function(defId) LevelRunner.UIUseItem(defId) end,
        onDropItem = function(defId) LevelRunner.UIDropItem(defId) end,

        -- 商店
        onBuyItem = function(index) LevelRunner.UIBuyItem(index) end,
        onSellItem = function(defId) LevelRunner.UISellItem(defId) end,

        -- 暂停与放弃
        onPause = function()
            -- 先冻结（单机语义），再弹面板（面板内容读 ViewData）
            LevelRunner.UISetPaused(true)
            require("Game.App.BattleHud").ShowPause(nil)
        end,
        onResume = function() LevelRunner.UISetPaused(false) end,
        onAbandonRun = function()
            LevelRunner.UISetPaused(false)
            AppState.EnterMeta()
        end,

        -- 对话
        onDialogueAdvance = function() LevelRunner.UIDialogueAdvance() end,
        onDialogueSkip = function() LevelRunner.UIDialogueSkip() end,

        -- 结算
        onResultBack = function() AppState.EnterMeta() end,
        onResultNext = function() LevelRunner.UINextOrReplay() end,
        onResultAdReward = function() AppState.WatchResultAdReward() end,

        -- 失败复活
        onReviveAd = function(onDone) AppState.WatchReviveAd(onDone) end,
        onRetry = function() LevelRunner.UIRetryMission() end,
        onGiveUp = function() AppState.EnterMeta() end,
    }
end

--- 构造完整 UICtx
local function BuildCtx()
    ctx_ = {
        meta = nil,
        battle = nil,
        settingsFlags = (SaveManager.Get().flags or {}),
        cmd = MetaCommands(),
        animDebug = AnimStudio.BuildUICtx(),   -- ENG-012 独立调试场景的纯数据 + 命令
    }
    -- 战斗命令始终存在（进战斗时改用同一张表，避免反复建闭包）
    for k, fn in pairs(BattleCommands()) do ctx_.cmd[k] = fn end
    ctx_.cmd.onBootDone = function() AppState.EnterTitle() end

    -- S02 设置：flag 落盘 + 音量应用（UI 层不触达存档/音频 —— H1）
    ctx_.cmd.onSetSetting = function(key, value)
        local d = SaveManager.Get()
        d.flags = d.flags or {}
        d.flags[key] = value
        SaveManager.Save()
    end
    ctx_.cmd.onApplyAudio = function(bgm, sfx)
        if audio then
            audio:SetMasterGain(SOUND_MUSIC, bgm or 0.8)
            audio:SetMasterGain(SOUND_EFFECT, sfx or 1.0)
        end
    end
    return ctx_
end

-- ---------------------------------------------------------------------------
-- 屏幕注册
-- ---------------------------------------------------------------------------

local function RegisterScreens()
    if screensRegistered_ then return end
    BootScreen.Register()
    TitleScreen.Register()
    HearthScreen.Register()
    HeroesScreen.Register()
    RelicsScreen.Register()
    CodexScreen.Register()
    TalentsScreen.Register()
    CampaignMapScreen.Register()
    ArenaScreen.Register()
    DailyScreen.Register()
    BattleScreen.Register()
    ResultScreen.Register()
    ReviveScreen.Register()
    AnimDebugScreen.Register()
    screensRegistered_ = true
end

-- ---------------------------------------------------------------------------
-- 模式切换（全屏切换必经 Loading —— H10）
-- ---------------------------------------------------------------------------

--- 带遮罩切屏
---@param id string
---@param loadingSpec table|nil
local function GoScreen(id, loadingSpec)
    if loadingSpec then
        UIApp.ShowLoading(loadingSpec)
    end
    UIApp.ShowScreen(id)
    if loadingSpec then
        UIApp.HideLoading()
    end
end

function AppState.EnterTitle()
    state_ = "title"
    RefreshCtx("meta")
    Sound.PlayBgm(LegacyArt.Audio.menu)
    if not ctx_ then return end
    ctx_.meta = MetaView.Build()
    ctx_.meta.progressText = MetaView.ProgressText()
    GoScreen("title")
end

-- ---------------------------------------------------------------------------
-- Meta（回廊）
-- ---------------------------------------------------------------------------

function AppState.EnterMeta()
    if state_ == "battle" then
        VirtualControls.SetVisible(false)
        -- 关掉残留的 Battle 浮层，避免回到战斗时仍是暂停/背包打开态
        local BattleHud = require("Game.App.BattleHud")
        BattleHud.HideAllModals()
    end
    state_ = "meta"
    RefreshCtx("meta")
    Sound.PlayBgm(LegacyArt.Audio.menu)
    GoScreen("hearth")
end

--- 进入 Meta 子页（push 到栈上，栈深上限 2）
---@param id string
function AppState.PushMetaScreen(id)
    if not ctx_ then return end
    AppState.RefreshMetaView()
    UIApp.PushScreen(id)
end

--- 从 Meta 子页返回回廊
function AppState.PopMetaScreen()
    UIApp.PopScreen()
end

--- 重建 Meta 视图数据（子页内数据变更后调用）
function AppState.RefreshMetaView()
    if not ctx_ or not ctx_.meta then return end
    -- 保留子页已有字段，重新计算
    ctx_.meta = MetaView.Build()
    MetaViewData.AttachSubViews(ctx_.meta)
    UIApp.SetCtx(ctx_)
end

-- ---------------------------------------------------------------------------
-- Battle
-- ---------------------------------------------------------------------------

--- 进入战斗（首次完整启动，之后按当前剧情节点加载）
---@param missionId string|nil
function AppState.EnterBattle(missionId)
    local mission = missionId or CurrentMission()
    LevelRunner.UISetPaused(false)   -- 清除回廊/放弃本局留下的冻结
    RefreshCtx("battle")
    BattleView.Reset()

    local mapDef = Maps.Get(mission)
    GoScreen("battle_hud", {
        title = (mapDef and mapDef.Meta and mapDef.Meta.name) or mission,
        quote = "余烬未冷，路还在前面。",
    })

    -- 首次战斗前 Scene 尚未创建，PlayBgm 会静默跳过（冷启动 Title/Meta 无 BGM）。
    Sound.PlayBgm(LegacyArt.Audio.battle)

    if not battleBooted_ then
        LevelRunner.Start(mission)
        battleBooted_ = true
    else
        LevelRunner.LoadMission(mission)
    end
    VirtualControls.SetVisible(true)
    state_ = "battle"
end

--- 复活后返回战斗：不重载关卡，保留当前地图进度（GDD 12.5）
function AppState.ResumeBattle()
    if not ctx_ then return end
    LevelRunner.UISetPaused(false)
    RefreshCtx("battle")
    GoScreen("battle_hud")
    VirtualControls.SetVisible(true)
    state_ = "battle"
end

--- 进入自由混战（GDD 13）：生成竞技场地图并加载；不写战役进度
function AppState.EnterArena()
    AppState.EnterArenaSeeded(os.time() % 2147483647)
end

--- 固定种子进入自由混战（验收复现 / 未来「种子分享」入口）
---@param seed integer
function AppState.EnterArenaSeeded(seed)
    local heroId = SaveManager.GetCurrentHero() or HeroesData.DEFAULT_HERO
    local heroLevel = SaveManager.GetHeroState(heroId).level or 1
    local carry = SaveManager.GetCarry()
    local mapDef = LevelRunner.GenerateArena(seed, heroLevel, carry and carry.followers or nil)

    LevelRunner.UISetPaused(false)   -- 清除回廊/放弃本局留下的冻结
    RefreshCtx("battle")
    BattleView.Reset()
    GoScreen("battle_hud", {
        title = "自由混战",
        quote = "没有目标的战斗，也要活着结束。",
    })

    if not battleBooted_ then
        LevelRunner.Start(mapDef.Meta.missionId)
        battleBooted_ = true
    else
        LevelRunner.LoadMission(mapDef.Meta.missionId)
    end
    VirtualControls.SetVisible(true)
    state_ = "battle"
end

-- ---------------------------------------------------------------------------
-- 独立动画调试场景（ENG-012）：不进关卡流程、不推 LevelRunner
-- ---------------------------------------------------------------------------

--- 进入动画调试场景；全局 DebugOpenAnimStudio() 与 -anim-debug 都走这里。
---@param heroId string|nil
---@return table 调试场景实例
function AppState.EnterAnimDebug(heroId)
    if not ctx_ then
        AppState.Start({ animDebug = true })
    end
    state_ = "anim_debug"
    local studio = AnimStudio.Open(heroId)
    ctx_.animDebug = AnimStudio.BuildUICtx()
    UIApp.SetCtx(ctx_)
    UIApp.ShowScreen("anim_debug")
    return studio
end

-- ---------------------------------------------------------------------------
-- 结算 / 失败（LevelRunner 调用）
-- ---------------------------------------------------------------------------

--- 进入结算屏
---@param view table ResultView
function AppState.ShowResult(view)
    if not ctx_ then return end
    lastResultView_ = view
    resultAdClaimed_ = false
    -- 结算屏也读 MetaView（返回回廊后再刷新）
    ctx_.battle = BattleView.Data()
    UIApp.SetCtx(ctx_)
    ResultScreen.Show(ctx_, view)
    state_ = "result"
end

--- 进入失败复活屏
---@param view table ReviveView
function AppState.ShowRevive(view)
    if not ctx_ then return end
    ctx_.battle = BattleView.Data()
    UIApp.SetCtx(ctx_)
    ReviveScreen.Show(ctx_, view)
    state_ = "revive"
end

-- ---------------------------------------------------------------------------
-- 广告位（框架已接入；无 SDK 环境自动降级为提示）
-- ---------------------------------------------------------------------------

--- 结算「星尘 ×2」激励视频（每局结算限一次）
function AppState.WatchResultAdReward()
    if resultAdClaimed_ then
        UIApp.Toast("本局已领取翻倍奖励", "info")
        return
    end
    if resultAdInflight_ then return end
    local view = lastResultView_
    local amount = view and view.adDoubleStardust or 0
    if amount <= 0 then
        UIApp.Toast("本次没有可翻倍的星尘", "info")
        return
    end

    resultAdInflight_ = true
    Ads.ShowRewarded(function(result)
        resultAdInflight_ = false
        if not result.success then
            UIApp.Toast(result.msg or "广告未就绪，稍后再试", "warn")
            return
        end
        resultAdClaimed_ = true
        SaveManager.AddStardust(math.floor(amount))
        SaveManager.Save()
        UIApp.Toast(string.format("星尘 +%d（翻倍已到账）", math.floor(amount)), "success")
        -- 结算屏数据变化：重建一次让界面数目刷新
        local v = lastResultView_
        if v and ctx_ then
            local MetaViewL = MetaView
            ctx_.meta = MetaViewL.Build()
            UIApp.SetCtx(ctx_)
            UIApp.RefreshCurrentScreen(ctx_)
        end
    end)
end

--- 失败复活激励视频（单局次数守门在 BattleState）
---@param onDone fun(success: boolean)|nil   广告结束回调（供界面恢复按钮态）
function AppState.WatchReviveAd(onDone)
    if not BattleState.ConsumeAd() then
        UIApp.Toast("今日广告次数已用完", "warn")
        if onDone then onDone(false) end
        return
    end
    Ads.ShowRewarded(function(result)
        if not result.success then
            UIApp.Toast(result.msg or "广告未就绪，稍后再试", "warn")
            if onDone then onDone(false) end
            return
        end
        if onDone then onDone(true) end
        ReviveScreen.ClearPending()
        LevelRunner.UIRevive()
    end)
end

-- ---------------------------------------------------------------------------
-- 设置（S02 浮层）
-- ---------------------------------------------------------------------------

function AppState.OpenSettings()
    UIApp.OpenSettings()
end

-- ---------------------------------------------------------------------------
-- 生命周期
-- ---------------------------------------------------------------------------

---@param opts table|nil { animDebug: boolean } 为 true 时跳过 Boot/Title，由调用方直接进调试场景
function AppState.Start(opts)
    SaveManager.Load()
    RegisterScreens()
    BuildCtx()
    UIApp.Init(ctx_)

    -- -anim-debug 启动：不做 Boot 自动进 Title，否则 0.6s 后会把调试屏冲掉
    if opts and opts.animDebug then
        state_ = "anim_debug"
        return
    end

    -- 先显示 Boot，读档完成后由 Boot 回调进入 Title
    RefreshCtx("meta")
    UIApp.ShowScreen("boot")
    state_ = "boot"
    BootScreen.RequestFinish(ctx_, { saveFailed = false })
end

---@param eventType string
---@param eventData table
function AppState.OnUpdate(eventType, eventData)
    local dt = eventData["TimeStep"]:GetFloat()
    if dt > 0.1 then dt = 0.1 end

    -- 战斗逻辑只在 battle 状态推进（结算/复活屏冻结游戏）
    if state_ == "battle" then
        LevelRunner.OnUpdate(eventType, eventData)
    elseif state_ == "anim_debug" then
        AnimStudio.Update(dt)
    end

    UIApp.Update(dt)
end

---@param eventType string
---@param eventData table
function AppState.OnKeyDown(eventType, eventData)
    local key = eventData["Key"]:GetInt()

    -- 物理返回键（ESC / 安卓返回）：浮层 → 屏栈 → 屏内语义
    if key == KEY_ESCAPE or key == KEY_BACKSPACE then
        if state_ == "anim_debug" then
            AppState.EnterTitle()
            return
        end
        if UIApp.IsSettingsOpen() then
            UIApp.CloseSettings()
            return
        end
        local screen = UIApp.CurrentScreen()
        if screen == "battle_hud" then
            local ctrl = BattleScreen.Ctrl()
            if ctrl and ctrl.HandleBack then
                ctrl.HandleBack()
                return
            end
        end
        if not UIApp.HandleBack() then
            if screen == "hearth" or screen == "title" then
                UIApp.Confirm({
                    title = "退出游戏",
                    body = "确定要退出吗？",
                    danger = true,
                    okText = "退出",
                    onOk = function() engine:Exit() end,
                })
            end
        end
        return
    end

    -- ENG-013: F9 随时进入独立动画调试场景；已在其中则不重建（保留定格帧）
    if key == KEY_F9 then
        if state_ ~= "anim_debug" then
            AppState.EnterAnimDebug()
        end
        return
    end

    if state_ == "battle" then
        LevelRunner.OnKeyDown(eventType, eventData)
    end
end

---@param eventType string
---@param eventData table
function AppState.OnMouseDown(eventType, eventData)
    if state_ ~= "battle" then return end
    LevelRunner.OnMouseDown(eventType, eventData)
end

---@return string
function AppState.State()
    return state_
end

return AppState