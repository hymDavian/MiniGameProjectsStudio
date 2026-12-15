-- ============================================================================
-- S20 HUD（战斗主界面，UI_DESIGN S20）
--
-- HUD 根 + 浮层互斥管理（Pause / Bag / Shop / Dialogue 四者同一时刻只允许一个）。
-- 每帧只读 ctx.battle（BattleView 纯数据），不查 Unit / Quest / Skill（H2/H14）。
-- 对话期间自动隐藏底部 HUD（规格化保留）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")

local StatCard = require("Game.UI.Widgets.StatCard")
local QuestCard = require("Game.UI.Widgets.QuestCard")
local SkillBar = require("Game.UI.Widgets.SkillBar")
local MiniMap = require("Game.UI.Widgets.MiniMap")
local BossBar = require("Game.UI.Widgets.BossBar")
local ZoneBar = require("Game.UI.Widgets.ZoneBar")
local BuffBar = require("Game.UI.Widgets.BuffBar")
local FollowerCmds = require("Game.UI.Widgets.FollowerCmds")
local InteractKey = require("Game.UI.Widgets.InteractKey")

local PauseModal = require("Game.UI.Screens.BattleModals.PauseModal")
local BagModal = require("Game.UI.Screens.BattleModals.BagModal")
local ShopModal = require("Game.UI.Screens.BattleModals.ShopModal")
local DialogueBar = require("Game.UI.Screens.BattleModals.DialogueBar")
local EnvHint = require("Game.UI.Overlays.EnvHint")

local STRINGS = {
    BAG = "背包",
    PAUSE = "暂停",
    TIME_LEFT = "剩余",
}

---@class BattleScreenCtrl : ScreenCtrl
---@field ShowPause fun(summary: table)
---@field ShowBag fun(view: table)
---@field ShowShop fun(view: table)
---@field RefreshShop fun(view: table)
---@field ShowActionSheet fun(options: table[], onPick: fun(kind: string, triggerId: string|nil), sheetOpts: table|nil)
---@field HideAllModals fun()
---@field CurrentModal fun(): string|nil
---@field IsModalOpen fun(): boolean
---@field ShowDialogue fun(speaker: string, visible: string, isTyping: boolean)
---@field HideDialogue fun()
---@field FlashInteractDenied fun()
---@field RebuildSkills fun(skills: table[])
---@field HandleBack fun(): boolean

---@type BattleScreenCtrl|nil
local activeCtrl_ = nil

local BattleScreen = {}

--- 当前 BattleScreen 控制器（App 层驱动浮层/对话用）
---@return BattleScreenCtrl|nil
function BattleScreen.Ctrl()
    return activeCtrl_
end

---@param cmd table UICommands
---@return fun(fn: fun()): fun()
local function MakeSafeClick(cmd)
    return function(fn) return UIApp.SafeClick(fn, fn) end
end

--- 注册
function BattleScreen.Register()
    ScreenManager.Register({
        id = "battle_hud",
        IsRoot = true,
        Build = function(ctx)
            local cmd = ctx.cmd or {}
            -- 视图数据由 ctx 注入（H1：UI 层不 require Game.App）
            local emptyView = {
                hero = { name = "", level = 1, hp = 1, maxHp = 1, mp = 0, maxMp = 1, gold = 0 },
                followers = { alive = 0, total = 0 },
                quest = { name = "", objectives = {} },
                skills = {}, itemSlots = -1, buffs = {},
                boss = nil,
                minimap = { x = 0, z = 0, dirX = 0, dirZ = 1, radius = 12, bounds = 48,
                            enemies = {}, marks = {}, exploredMasks = nil, gridSize = 32 },
                interact = nil,
                bag = { cap = 10, items = {} },
                time = 0, timeLeft = 0,
            }
            local bv = ctx.battle or emptyView
            local safeClick = MakeSafeClick(cmd)

            -- ------------------------------------------------------------------
            -- 浮层互斥：同一时刻只允许一个 Battle 浮层（UI_DESIGN §2.2）
            -- ------------------------------------------------------------------
            local openModal_ = nil    -- "pause"|"bag"|"shop"|nil
            local dialogueActive_ = false
            local modalMounted_ = {}

            ---@type table|nil
            local pauseCtrl
            ---@type table|nil
            local bagCtrl
            ---@type table|nil
            local shopCtrl
            ---@type table|nil
            local dialogueCtrl
            ---@type Panel|nil
            local sheetPanel
            ---@type table|nil
            local minimap

            --- 关闭当前浮层（对话期间不允许开浮层）
            local function CloseModal()
                if not openModal_ then return end
                if openModal_ == "pause" and pauseCtrl then pauseCtrl.Hide()
                elseif openModal_ == "bag" and bagCtrl then bagCtrl.Hide()
                elseif openModal_ == "shop" and shopCtrl then shopCtrl.Hide()
                elseif openModal_ == "sheet" and sheetPanel then sheetPanel:SetVisible(false) end
                openModal_ = nil
                if cmd.onModalClosed then cmd.onModalClosed() end
            end

            --- 打开某浮层（已开则先关旧的）。大地图不是暂停，但会挡住这些浮层，先收起。
            local function OpenModal(kind)
                minimap.CloseNow()
                if dialogueActive_ then return end
                if openModal_ == kind then return end
                CloseModal()
                openModal_ = kind
                if kind == "pause" and pauseCtrl then pauseCtrl.Show()
                elseif kind == "bag" and bagCtrl then bagCtrl.Show()
                elseif kind == "shop" and shopCtrl then shopCtrl.Show() end
                if cmd.onModalOpened then cmd.onModalOpened(kind) end
            end

            -- ------------------------------------------------------------------
            -- 构件
            -- ------------------------------------------------------------------
            local statCard = StatCard.Build()
            local questCard = QuestCard.Build()
            local buffBar = BuffBar.Build()
            local followerCmds = FollowerCmds.Build(function(cmdId)
                if cmd.onFollowerCmd then cmd.onFollowerCmd(cmdId) end
            end, safeClick)

            local skillBar = SkillBar.Build(
                function(skillId)
                    if cmd.onCastSkill then cmd.onCastSkill(skillId) end
                end,
                function(skillId)
                    if cmd.onCycleSkillMode then cmd.onCycleSkillMode(skillId) end
                    local mode = cmd.onQuerySkillMode and cmd.onQuerySkillMode(skillId) or ""
                    UIApp.Toast(string.format("%s → %s", skillId,
                        mode == "auto" and "自动" or mode == "manual" and "手动" or "关闭"), "info")
                end,
                function()
                    if cmd.onFirstLongPress then cmd.onFirstLongPress() end
                end)

            minimap = MiniMap.Build(nil, function()
                if cmd.onPause then cmd.onPause() end
            end)

            local bossBar = BossBar.Build()
            local zoneBar = ZoneBar.Build()

            local interactKey = InteractKey.Build(function()
                if cmd.onInteract then cmd.onInteract() end
            end)

            local bagLabel = UI.Label {
                id = "bagEntryLabel",
                text = STRINGS.BAG .. " 0/10", fontSize = Ember.FONT.sub, fontWeight = "bold",
                fontColor = Ember.Color("ASH_100"),
            }
            local bagEntry = UI.Panel {
                id = "bagEntry",
                position = "absolute", left = Ember.SIZE.PAD, bottom = 96,
                width = 116, height = 38, borderRadius = 9,
                backgroundColor = Ember.Alpha(Ember.C.INK_800, 225),
                borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
                justifyContent = "center", alignItems = "center",
                pointerEvents = "auto",
                onClick = safeClick(function()
                    -- 开关由 App 层命令统一管理（LevelCommands.OpenBag → UIToggleBag），
                    -- 这里不要再自行 Open/Close，否则会开了立刻被命令关掉
                    if cmd.onOpenBag then cmd.onOpenBag() end
                end),
                children = { bagLabel },
            }

            -- 对话黑边（S24 电影条由 DialogueBar 管理，这里提供上下黑边）
            local barTop = UI.Panel {
                position = "absolute", left = 0, right = 0, top = 0, height = 72,
                backgroundColor = Color(0, 0, 0, 1), visible = false,
            }

            local leftCol = UI.Panel {
                position = "absolute", left = Ember.SIZE.PAD, top = Ember.SIZE.PAD,
                width = 212, flexDirection = "column", gap = 6,
                children = { statCard.root, questCard.root, buffBar.root, followerCmds.root },
            }

            local skillArea = UI.Panel {
                position = "absolute", right = Ember.SIZE.PAD, bottom = Ember.SIZE.PAD,
                flexDirection = "column", alignItems = "flex-end", gap = 6,
                children = { skillBar.root },
            }

            local root = UI.Panel {
                id = "hudRoot",
                width = "100%", height = "100%", pointerEvents = "box-none",
                children = {
                    barTop,
                    leftCol,
                    minimap.root,
                    bossBar.root,
                    zoneBar.root,
                    interactKey.root,
                    bagEntry,
                    skillArea,
                },
            }
            -- 大地图盖住地面点击；暂停/背包等后挂上，仍在它上面
            root:AddChild(minimap.overlay)

            -- 环境色条：靠右、让开交互键，底边在技能栏和电影条黑边之上
            EnvHint.Mount(root)

            -- 浮层挂载点（最后加入 = 最上层）
            pauseCtrl = PauseModal.Build(root, {
                onResume = function() CloseModal() end,
                onSettings = function()
                    if cmd.onOpenSettings then cmd.onOpenSettings() end
                end,
                onAbandon = function()
                    -- 放弃本图：危险操作走 O02（H6）
                    UIApp.Confirm({
                        title = "放弃本局",
                        body = "当前地图进度将丢失，确认放弃？",
                        danger = true,
                        okText = "放弃",
                        onOk = function()
                            CloseModal()
                            if cmd.onAbandonRun then cmd.onAbandonRun() end
                        end,
                    })
                end,
            })
            bagCtrl = BagModal.Build(root, {
                onClose = function() CloseModal() end,
                onUseItem = function(itemId)
                    if cmd.onUseItem then cmd.onUseItem(itemId) end
                end,
                onDropItem = function(itemId)
                    if cmd.onDropItem then cmd.onDropItem(itemId) end
                end,
            })
            shopCtrl = ShopModal.Build(root, {
                onClose = function() CloseModal() end,
                onBuyItem = function(itemId)
                    if cmd.onBuyItem then cmd.onBuyItem(itemId) end
                end,
                onSellItem = function(itemId)
                    if cmd.onSellItem then cmd.onSellItem(itemId) end
                end,
            })
            dialogueCtrl = DialogueBar.Build(root, barTop, {
                onAdvance = function()
                    if cmd.onDialogueAdvance then cmd.onDialogueAdvance() end
                end,
                onSkip = function()
                    if cmd.onDialogueSkip then cmd.onDialogueSkip() end
                end,
            })

            modalMounted_ = { pause = true, bag = true, shop = true, dialogue = true }

            -- ------------------------------------------------------------------
            -- Action sheet（自底部滑入，L2；同样纳入浮层互斥）
            -- ------------------------------------------------------------------
            sheetPanel = UI.Panel {
                position = "absolute", left = "25%", right = "25%", bottom = 0,
                backgroundColor = Ember.Alpha(Ember.C.INK_800, 250),
                borderTopLeftRadius = Ember.SIZE.RADIUS_PANEL,
                borderTopRightRadius = Ember.SIZE.RADIUS_PANEL,
                borderWidth = 1, borderColor = Ember.Color("ASH_600"),
                flexDirection = "column", padding = 12, gap = 8,
                visible = false, pointerEvents = "auto",
            }
            root:AddChild(sheetPanel)

            -- ------------------------------------------------------------------
            -- 控制器
            -- ------------------------------------------------------------------
            --- 先以普通表累积方法，返回前再断言为 ScreenCtrl（字段在同一函数内补全）
            local ctrl = {}

            -- 构造完成后收窄为强类型局部引用
            local pauseC = pauseCtrl --[[@as table]]
            local bagC = bagCtrl --[[@as table]]
            local shopC = shopCtrl --[[@as table]]
            local dialogueC = dialogueCtrl --[[@as table]]

            --- 只渲染暂停面板；冻结战斗由 cmd.onPause 负责（App 层编排）
            ---@param summary table|nil
            function ctrl.ShowPause(summary)
                pauseC.SetSummary(summary)
                OpenModal("pause")
            end

            function ctrl.ShowBag(view)
                bagC.SetView(view)
                OpenModal("bag")
            end

            function ctrl.ShowShop(view)
                shopC.SetView(view)
                OpenModal("shop")
            end

            function ctrl.RefreshShop(view)
                shopC.SetView(view)
            end

            --- Action sheet：多行为交互的选项列表（GDD 7.3）
            ---@param options { kind: string, label: string, triggerId: string|nil }[]
            ---@param onPick fun(kind: string, triggerId: string|nil)
            ---@param sheetOpts { showDismiss: boolean|nil, hint: string|nil }|nil
            function ctrl.ShowActionSheet(options, onPick, sheetOpts)
                if dialogueActive_ then return end
                CloseModal()
                openModal_ = "sheet"
                sheetPanel:ClearChildren()
                -- 后果提示只活在 UI 浮层，不进对话/旁白；无文案时不占位
                if sheetOpts and sheetOpts.hint and sheetOpts.hint ~= "" then
                    sheetPanel:AddChild(UI.Label {
                        id = "sheetHint", text = sheetOpts.hint,
                        fontSize = Ember.FONT.caption, fontColor = Ember.Color("ASH_300"),
                        textAlign = "center", whiteSpace = "normal", maxLines = 2,
                    })
                end
                for _, opt in ipairs(options) do
                    local key = opt.triggerId or opt.kind
                    sheetPanel:AddChild(UI.Button {
                        text = opt.label, width = "100%", height = 44,
                        variant = "primary", fontSize = Ember.FONT.body,
                        onClick = UIApp.SafeClick("sheet_" .. key, function()
                            CloseModal()
                            onPick(opt.kind, opt.triggerId)
                        end),
                    })
                end
                local showDismiss = not sheetOpts or sheetOpts.showDismiss ~= false
                if showDismiss then
                    sheetPanel:AddChild(UI.Button {
                        text = "取消", width = "100%", height = 40,
                        variant = "secondary", fontSize = Ember.FONT.sub,
                        onClick = function() CloseModal() end,
                    })
                end
                sheetPanel:SetVisible(true)
                sheetPanel:Animate({
                    keyframes = {
                        [0] = { opacity = 0, translateY = 24 },
                        [1] = { opacity = 1, translateY = 0 },
                    },
                    duration = 0.2,
                    easing = Ember.MOTION.EASE_OUT,
                    fillMode = "both",
                })
            end

            function ctrl.HideAllModals()
                CloseModal()
                minimap.CloseNow()
            end

            function ctrl.IsModalOpen()
                return openModal_ ~= nil or dialogueActive_ or minimap.IsOpen()
            end

            function ctrl.CurrentModal()
                return openModal_
            end

            function ctrl.ShowDialogue(speaker, visible, isTyping)
                -- 对话期间强制关闭其他浮层（UI_DESIGN §2.2 互斥规则）
                minimap.CloseNow()
                if openModal_ ~= nil then CloseModal() end
                dialogueActive_ = true
                dialogueC.Show(speaker, visible, isTyping)
            end

            function ctrl.HideDialogue()
                dialogueActive_ = false
                dialogueC.Hide()
            end

            function ctrl.FlashInteractDenied()
                interactKey.FlashDenied()
            end

            function ctrl.RebuildSkills(skills)
                skillBar.Rebuild(skills, bv.itemSlots or -1)
            end

            function ctrl.Update(dt)
                statCard.Update(dt, bv.hero, bv.followers, bv.target)
                questCard.Update(dt, bv.quest)
                questCard.SetCastFate(bv.castFate)
                buffBar.Update(dt, bv.buffs)
                skillBar.Update(dt, bv.skills)
                minimap.Update(dt, { data = bv.minimap })
                bossBar.Update(dt, bv.boss)
                zoneBar.Update(dt, bv.zones)
                interactKey.Update(dt, bv.interact)

                FollowerCmds.SetVisible(followerCmds, (bv.followers.total or 0) > 0)

                bagLabel:SetText(string.format("%s %d/%d", STRINGS.BAG,
                    #(bv.bag.items or {}), bv.bag.cap or 10))

                -- 对话期间只隐藏底部 HUD（UI_DESIGN S20：状态卡/任务卡/小地图保留）
                skillArea:SetVisible(not dialogueActive_)
                bagEntry:SetVisible(not dialogueActive_)
                if dialogueActive_ then interactKey.root:SetVisible(false) end

                pauseC.Update(dt)
                bagC.Update(dt)
                shopC.Update(dt)
                dialogueC.Update(dt)
                EnvHint.Update(dt)
            end

            function ctrl.OnHide()
                minimap.CloseNow()
                -- H8：CancelAll 自有动效并清引用
                pauseC.OnHide()
                bagC.OnHide()
                shopC.OnHide()
                dialogueC.OnHide()
                EnvHint.Unmount()
                if activeCtrl_ == ctrl then activeCtrl_ = nil end
            end

            -- 物理返回键语义（浮层开着 → 关浮层）
            function ctrl.HandleBack()
                if dialogueActive_ then
                    if cmd.onDialogueSkip then cmd.onDialogueSkip() end
                    return true
                end
                if openModal_ ~= nil then
                    CloseModal()
                    return true
                end
                if minimap.IsOpen() then
                    minimap.CloseNow()
                    return true
                end
                if cmd.onPause then cmd.onPause() end
                return true
            end

            activeCtrl_ = ctrl --[[@as BattleScreenCtrl]]
            return root, ctrl
        end,
    })
end

return BattleScreen