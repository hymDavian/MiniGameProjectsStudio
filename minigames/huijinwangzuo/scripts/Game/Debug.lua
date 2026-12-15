-- ============================================================================
-- 调试接口（自动化验收脚本调用）
--
-- 全局函数由本模块统一注册，不再散落在入口文件。
-- 依赖通过 Debug.Bind(ctx) 注入，本模块不直接访问 LevelRunner 内部状态。
-- 上线前把 Debug.ENABLED 改为 false 即可不注册任何全局调试函数。
-- ============================================================================

local Combat = require("Game.Core.Combat")
local Shop = require("Game.Battle.Shop")
local ShopData = require("Game.Data.Shops")
local Skill = require("Game.Battle.Skill")
local Item = require("Game.Battle.Item")
local Player = require("Game.Battle.Player")
local Dialogue = require("Game.Battle.Dialogue")
local BattleHud = require("Game.App.BattleHud")
local SaveManager = require("Game.App.SaveManager")
local TriggerSystem = require("Game.Battle.TriggerSystem")

local Debug = {}

-- 上线开关：false 时不注册全局调试函数
Debug.ENABLED = true

---@class DebugContext
---@field getPlayer fun(): Unit
---@field triggerVictory fun(reason: string)
---@field triggerDefeat fun(reason: string)
---@field getState fun(): table
---@field getSkillInfo fun(): table
---@field interact fun()
---@field castSkill fun(skillId: string)
---@field rebuildSkillBar fun()
---@field playAction fun(kind: string)
---@field getCampaign fun(): table
---@field restart fun()
---@field seedCarry fun(carry: table, missionId: string|nil): boolean
---@field clearCarry fun(): boolean
---@field previewCarry fun(): table
---@field giveItem fun(itemId: string)
---@field loadMission fun(missionId: string): boolean
---@field getEnemies fun(): table[]
---@field getHidden fun(): table[]
---@field interactById fun(id: string): boolean
---@field selectTarget fun(name: string): boolean
---@field getTarget fun(): table|nil
---@field pickByName fun(name: string): string|nil
---@field damageEnemy fun(matcher: string, dmg: number|nil): boolean
---@field getBuild fun(): table
---@field patchHero fun(heroId: string, patch: table)
---@field setPlayerLevel fun(level: integer): boolean, integer
---@field learnTalent fun(nodeId: string): boolean, string|nil
---@field grantRelic fun(id: string)
---@field equipRelic fun(heroId: string, slot: integer, id: string)
---@field heroState fun(heroId: string): table
---@field resetHero fun()
---@field applyBuff fun(unitName: string, buffId: string, stacks: integer|nil, duration: number|nil): boolean
---@field killAllEnemies fun(): integer
---@field damageFollower fun(idx: integer, dmg: number|nil): boolean
---@field followerDeaths fun(): integer
---@field getMeta fun(): table
---@field perf fun(): table
---@field navInfo fun(): table
---@field zonesInfo fun(): table
---@field interactOptions fun(id: string): table|nil
---@field perfectRoute fun(): table

---@type DebugContext|nil
local ctx_

--- 绑定关卡上下文并注册全局调试函数
---@param ctx DebugContext
function Debug.Bind(ctx)
    ctx_ = ctx
    if Debug.ENABLED then Debug._register() end
end

---@return Unit|nil
local function Player_()
    return ctx_ and ctx_.getPlayer() or nil
end

--- 注册全局调试函数
function Debug._register()
    _G.DebugTriggerVictory = function()
        if ctx_ then ctx_.triggerVictory("debug") end
    end

    _G.DebugTriggerDefeat = function()
        if ctx_ then ctx_.triggerDefeat("debug") end
    end

    _G.DebugState = function()
        return ctx_ and ctx_.getState() or nil
    end

    --- 减甲公式验证
    _G.DebugArmorTest = function()
        local out = {}
        for _, v in ipairs({ -100, -50, -25, 0, 25, 50, 100, 200 }) do
            out[tostring(v)] = Combat.DefenseMultiplier(v)
        end
        return out
    end

    _G.DebugTeleport = function(x, z)
        Player.SetPosition(Vector3(x, 0, z))
    end

    _G.DebugSetMove = function(x, y)
        Player.SetMoveInput(x, y)
    end

    _G.DebugInteract = function()
        if ctx_ then ctx_.interact() end
    end

    _G.DebugCastSkill = function(skillId)
        if ctx_ then ctx_.castSkill(skillId) end
    end

    _G.DebugItemInfo = function()
        local u = Player_()
        if not u then return nil end
        local out = {
            unit = u, count = Item.Count(u),
            sp = u:GetStat("sp"), armor = u:GetStat("armor"),
            hp = u.hp, gold = u.gold, skills = {}, items = {},
        }
        -- 调试观测：直接读背包内部槽位（观测工具例外，业务代码应走 Item 查询命令）
        for _, s in ipairs(Item.List(u)) do
            out.items[#out.items + 1] = { defId = s.defId, charges = s.charges, skillSlots = s.skillSlots }
        end
        for _, id in ipairs(Skill.GetSkills(u)) do
            out.skills[#out.skills + 1] = id
        end
        return out
    end

    _G.DebugGiveGold = function(n)
        local u = Player_()
        if u then u:AddGold(math.floor(n)) end
    end

    _G.DebugShopInfo = function(shopId)
        shopId = shopId or ShopData.ShopM01
        local u = Player_()
        local out = { shopId = shopId, gold = u and u.gold or 0, stock = {} }
        for _, e in ipairs(Shop.GetStock(shopId)) do
            out.stock[#out.stock + 1] = { itemId = e.itemId, price = e.price, stock = e.stock }
        end
        return out
    end

    _G.DebugBuy = function(shopId, index)
        local u = Player_()
        if not u then return false, "no_player" end
        local ok, reason = Shop.Buy(u, shopId, index)
        if ok then
            BattleHud.RefreshInventory(u, Item)
            if ctx_ then ctx_.rebuildSkillBar() end
        end
        return ok, reason
    end

    _G.DebugPlayAction = function(kind)
        if ctx_ then ctx_.playAction(kind) end
    end

    _G.DebugOpenBag = function()
        BattleHud.UIToggleBag()
    end

    _G.DebugSkipDialogue = function()
        if Dialogue.IsActive() then
            Dialogue.Stop()
            Dialogue.RunFinish()
        end
    end

    _G.DebugAnimInfo = function()
        local v = Player.GetView()
        if not v then return nil end
        local function dot(bone)
            if not bone then return 1 end
            local r = bone.node.rotation
            local i = bone.initialRotation
            return r.w * i.w + r.x * i.x + r.y * i.y + r.z * i.z
        end
        return {
            action = v.action or "", actionTime = v.actionTime,
            loco = v.loco, dead = v.dead,
            thighDot = dot(v.bones["Bip001 R Thigh"]),
            armDot = dot(v.bones["Bip001 R UpperArm"]),
            bodyDot = dot(v.bones["Bip001"]),
        }
    end

    --- 骨骼挂点调试（ENG-002）：读当前武器挂点的世界位置，用于标定 socket offset。
    _G.DebugSocketInfo = function()
        local v = Player.GetView()
        return v and v.GetSocketDebugInfo and v:GetSocketDebugInfo() or nil
    end

    --- 换武器调试入口；正式局外 UI 走 Player.SetWeapon / WeaponLoadout.Set。
    _G.DebugEquipWeapon = function(weaponId)
        return Player.SetWeapon(weaponId)
    end

    _G.DebugSkillInfo = function()
        return ctx_ and ctx_.getSkillInfo() or nil
    end

    _G.DebugMetaSave = function()
        return SaveManager.Snapshot()
    end

    _G.DebugTriggerInfo = function()
        return TriggerSystem.GetFired(), TriggerSystem.GetTimer()
    end

    --- 跨图继承快照：存档中的 carry / 当前目标任务 / 本局进入时继承的快照
    _G.DebugCampaignInfo = function()
        return ctx_ and ctx_.getCampaign() or nil
    end

    --- 重开当前关卡（会重新读取继承快照）
    _G.DebugRestart = function()
        if ctx_ then ctx_.restart() end
    end

    --- 写入一份继承快照（验收/联调跨图继承用）
    _G.DebugSeedCarry = function(carry, missionId)
        return ctx_ and ctx_.seedCarry(carry, missionId) or false
    end

    --- 清除继承快照
    _G.DebugClearCarry = function()
        return ctx_ and ctx_.clearCarry() or false
    end

    --- 预览本局此刻会继承出去的快照（Capture，不落盘）
    _G.DebugCarryPreview = function()
        return ctx_ and ctx_.previewCarry() or nil
    end

    --- 直接把物品放进背包（验收/联调用）
    _G.DebugGiveItem = function(itemId)
        if ctx_ then ctx_.giveItem(itemId) end
    end

    --- 切换到指定关卡（验收/联调用）
    _G.DebugLoadMission = function(missionId)
        return ctx_ and ctx_.loadMission(missionId) or false
    end

    --- 当前关卡敌人列表（含 tag / faction / 存活）
    _G.DebugEnemyInfo = function()
        return ctx_ and ctx_.getEnemies() or nil
    end

    --- 当前关卡隐藏目标状态
    _G.DebugHiddenInfo = function()
        return ctx_ and ctx_.getHidden() or nil
    end

    --- 按交互物 id 直接执行（跳过距离判定，验收用）
    _G.DebugInteractById = function(id)
        return ctx_ and ctx_.interactById(id) or false
    end

    --- 按名字锁定目标（绕过屏幕拾取，验收锁定/攻击链路用）
    _G.DebugSelectTarget = function(name)
        return ctx_ and ctx_.selectTarget(name) or false
    end

    --- 当前锁定目标
    _G.DebugGetTarget = function()
        return ctx_ and ctx_.getTarget() or nil
    end

    --- 屏幕拾取回路验证：按名字取单位 → 投影到屏幕 → TapPick → 返回命中名
    _G.DebugPickByName = function(name)
        return ctx_ and ctx_.pickByName(name) or nil
    end

    --- 按名字或 tag 对敌人直接造成伤害（验收击杀结算 / 激怒链路用）
    _G.DebugDamageEnemy = function(matcher, dmg)
        return ctx_ and ctx_.damageEnemy(matcher, dmg) or false
    end

    --- 当前构筑：出战英雄 / 技能 / 遗物 / 天赋 / 货币
    _G.DebugBuildInfo = function()
        return ctx_ and ctx_.getBuild() or nil
    end

    --- 局外调试：补丁英雄状态 / 学天赋 / 发遗物 / 装配 / 读状态 / 给敌方加 Buff
    _G.DebugPatchHero = function(heroId, patch)
        if ctx_ then ctx_.patchHero(heroId, patch) end
    end

    --- 本局直接把英雄拉到指定等级（验证 Lv.10 奥义解锁与装配）
    _G.DebugSetPlayerLevel = function(level)
        if ctx_ and ctx_.setPlayerLevel then
            return ctx_.setPlayerLevel(level)
        end
        return false, 0
    end

    _G.DebugLearnTalent = function(nodeId)
        if ctx_ then return ctx_.learnTalent(nodeId) end
        return false, "no_ctx"
    end

    _G.DebugGrantRelic = function(id)
        if ctx_ then ctx_.grantRelic(id) end
    end

    _G.DebugEquipRelic = function(heroId, slot, id)
        if ctx_ then ctx_.equipRelic(heroId, slot, id) end
    end

    _G.DebugHeroState = function(heroId)
        return ctx_ and ctx_.heroState(heroId) or nil
    end

    --- 重置默认英雄的局外状态（验收用）
    _G.DebugResetHero = function()
        if ctx_ then ctx_.resetHero() end
    end

    _G.DebugApplyBuff = function(unitName, buffId, stacks, duration)
        return ctx_ and ctx_.applyBuff(unitName, buffId, stacks, duration) or false
    end

    --- 混战验收：按名字或 tag 全杀
    _G.DebugKillAllEnemies = function()
        return ctx_ and ctx_.killAllEnemies() or 0
    end

    --- 混战验收：伤一名随从（触发倒地计数）
    _G.DebugDamageFollower = function(idx, dmg)
        return ctx_ and ctx_.damageFollower(idx, dmg) or false
    end

    _G.DebugFollowerDeaths = function()
        return ctx_ and ctx_.followerDeaths() or -1
    end

    --- 当前关卡 Meta 摘要
    _G.DebugMapMeta = function()
        return ctx_ and ctx_.getMeta() or nil
    end

    --- 性能快照：平均/最差帧、超预算比例、单位数
    _G.DebugPerfSnapshot = function()
        return ctx_ and ctx_.perf() or nil
    end

    --- 导航网格摘要：地图尺寸、坡度阈值、流场缓存数
    _G.DebugNavInfo = function()
        return ctx_ and ctx_.navInfo() or nil
    end

    --- 多区域防守状态：各区域控制度/争夺情况
    _G.DebugZonesInfo = function()
        return ctx_ and ctx_.zonesInfo() or nil
    end

    --- 某个交互物的当前可用选项（验证分支/多行为）
    _G.DebugInteractOptions = function(id)
        return ctx_ and ctx_.interactOptions(id) or nil
    end

    --- 完美路线进度：资格、已完成/总数、缺失章节
    _G.DebugPerfectRoute = function()
        return ctx_ and ctx_.perfectRoute() or nil
    end

    --- 成就状态快照：服务可用性、目录数量、已上报数、最近一次回调
    _G.DebugAchievements = function()
        return require("Game.Meta.Achievements").Debug()
    end

    --- 手动触发一次成就上报（验收 Saga 用；不传即解锁单个）
    _G.DebugUnlockAchievement = function(id)
        return require("Game.Meta.Achievements").Unlock(id)
    end

    --- 固定种子进入自由混战（验收复现）
    _G.DebugGenArena = function(seed)
        local AppState = require("Game.App.AppState")
        AppState.EnterArenaSeeded(seed)
    end

    --- 导出当前关卡鸟瞰 PNG（绝对路径；缺省仅返回可写字面路径提示）
    _G.DebugExportLevelLayout = function(absPath)
        return ctx_ and ctx_.exportLevelLayout(absPath) or nil
    end
end

-- ---------------------------------------------------------------------------
-- 独立动画调试场景（ENG-012）
--
-- 与上面的 Debug.Bind(ctx) 不同：调试场景不经过 LevelRunner，因此单独提供
-- RegisterAnimStudioEntry（进程启动即可用）与 BindAnimStudio（场景创建后注册）。
-- ---------------------------------------------------------------------------

---@type AnimStudio|nil
local animStudio_
---@type fun(heroId: string|nil): table|nil
local animOpenFn_

--- 注册全局入口（main.lua Start 调用；不依赖关卡上下文）
---@param openFn fun(heroId: string|nil): table|nil
function Debug.RegisterAnimStudioEntry(openFn)
    animOpenFn_ = openFn
    if not Debug.ENABLED then return end
    _G.DebugOpenAnimStudio = function(heroId)
        if animOpenFn_ then return animOpenFn_(heroId) end
        return require("Game.Debug.AnimStudio").Open(heroId)
    end
    _G.DebugAnimStudio = _G.DebugOpenAnimStudio
end

--- 场景创建后绑定动画调试 API（AnimStudio.Open 调用）
---@param studio AnimStudio
function Debug.BindAnimStudio(studio)
    animStudio_ = studio
    if not Debug.ENABLED then return end

    _G.DebugAnimSeek = function(k, action)
        if not animStudio_ then return nil end
        animStudio_:Seek(k, action)
        return animStudio_:GetState()
    end

    _G.DebugAnimLoadHero = function(heroId)
        if not animStudio_ then return nil end
        animStudio_:SpawnHero(heroId)
        return animStudio_:GetState()
    end

    _G.DebugAnimDump = function()
        return animStudio_ and animStudio_:Dump() or nil
    end

    _G.DebugAnimSnapshot = function()
        return animStudio_ and animStudio_:Snapshot() or nil
    end
end

return Debug
