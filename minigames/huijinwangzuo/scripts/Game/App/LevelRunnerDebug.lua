-- ============================================================================
-- 关卡调试上下文（Debug.Bind 的全部关卡侧闭包）
--
-- LevelRunner 只提供 deps（其私有运行时状态的访问器），本模块负责把
-- DebugContext 组装出来。上线时 Debug.ENABLED=false 一并关闭。
-- ============================================================================

local Debug = require("Game.Debug")
local BattleState = require("Game.App.BattleState")
local Skill = require("Game.Battle.Skill")
local Item = require("Game.Battle.Item")
local Buff = require("Game.Battle.Buff")
local Quest = require("Game.Battle.Quest")
local Interact = require("Game.Battle.Interact")
local UnitRegistry = require("Game.Battle.UnitRegistry")
local TargetSelect = require("Game.Battle.TargetSelect")
local Player = require("Game.Battle.Player")
local FollowCamera = require("Game.Battle.FollowCamera")
local SaveManager = require("Game.App.SaveManager")
local CampaignRun = require("Game.App.CampaignRun")
local RelicCollection = require("Game.Meta.RelicCollection")
local TalentTree = require("Game.Meta.TalentTree")
local HeroesData = require("Game.Data.Heroes")
local SkillData = require("Game.Data.Skills")
local Perf = require("Game.Battle.Perf")
local NavGrid = require("Game.Battle.NavGrid")
local Terrain = require("Game.Battle.Terrain")
local ZoneControl = require("Game.Battle.ZoneControl")
local PerfectRoute = require("Game.Meta.PerfectRoute")
local LevelLayoutPreview = require("Game.Tools.LevelLayoutPreview")

local LevelRunnerDebug = {}

---@class LevelRunnerDebugDeps
---@field player fun(): Unit|nil
---@field enemies fun(): table
---@field followers fun(): table
---@field flags fun(): table<string, any>
---@field unlockedIds fun(): table<string, boolean>
---@field counters fun(): { rescued: integer, kills: integer, timeLeft: number, followerDeaths: integer }
---@field entryCarry fun(): table|nil
---@field heroId fun(): string|nil
---@field mapDef fun(): table
---@field triggerVictory fun(reason: string)
---@field triggerDefeat fun(reason: string)
---@field interact fun()
---@field castSkill fun(skillId: string)
---@field rebuildSkillBar fun()
---@field playAction fun(kind: string)
---@field fxCtx fun(): table
---@field executeAction fun(it: table, kind: string, triggerId: string|nil)
---@field loadMission fun(id: string): boolean
---@field restart fun()

--- 本图撤离类交互物的就绪状态（取第一个 kind=="escape" 的交互物，不特判 id）
---@param deps LevelRunnerDebugDeps
---@return boolean
local function EscapeReady(deps)
    local mapDef = deps.mapDef()
    for _, it in ipairs((mapDef and mapDef.Interactables) or {}) do
        if it.kind == "escape" then
            local inst = Interact.Get(it.id)
            return inst ~= nil and not inst.disabled
        end
    end
    return false
end

--- 绑定关卡调试上下文并注册全局调试函数
---@param deps LevelRunnerDebugDeps
function LevelRunnerDebug.Bind(deps)
    Debug.Bind({
        getPlayer = deps.player,

        triggerVictory = deps.triggerVictory,
        triggerDefeat = deps.triggerDefeat,

        getState = function()
            local c = deps.counters()
            return {
                gameOver = BattleState.IsOver(),
                rescued = c.rescued,
                kills = c.kills,
                escapeReady = EscapeReady(deps),
                timeLeft = c.timeLeft,
                flags = deps.flags(),
            }
        end,

        getSkillInfo = function()
            local u = deps.player()
            if not u then return nil end
            local skills = Skill.GetSkills(u)
            return {
                skillCount = #skills,
                mp = u.mp, maxMp = u.maxMp,
                hp = u.hp,
                level = u.level, exp = u.exp,
                autoCasts = Skill.stats.autoCasts,
                manualCasts = Skill.stats.manualCasts,
                lastSkill = Skill.stats.lastSkill,
                lastScore = Skill.stats.lastScore,
            }
        end,

        interact = deps.interact,
        castSkill = deps.castSkill,
        rebuildSkillBar = deps.rebuildSkillBar,
        playAction = deps.playAction,

        getCampaign = function()
            local meta = (deps.mapDef() or {}).Meta or {}
            return {
                stored = SaveManager.GetCarry(),
                currentMission = SaveManager.GetCurrentMission(),
                entry = deps.entryCarry(),
                missionId = meta.missionId,
                missionName = meta.name,
                nextMission = meta.nextMission,
                fogRadius = meta.fogRadius,
                levelCap = meta.levelCap,
            }
        end,

        loadMission = deps.loadMission,
        restart = deps.restart,

        getBuild = function()
            local heroId = deps.heroId() or ""
            local u = deps.player()
            return {
                heroId = heroId,
                heroName = u and u.name,
                skills = u and u._skills or {},
                sp = u and u:GetStat("sp"),
                atk = u and u:GetStat("atk"),
                maxHp = u and u:GetStat("maxHp"),
                relics = RelicCollection.GetEquippedIds(heroId),
                talents = SaveManager.GetHeroState(
                    heroId ~= "" and heroId or HeroesData.DEFAULT_HERO).talents,
                stardust = SaveManager.GetStardust(),
                fragmentsT1 = SaveManager.GetFragments(1),
            }
        end,

        patchHero = function(heroId, patch) SaveManager.PatchHeroState(heroId, patch) end,

        --- 直接设置本局英雄等级（Lv.10 奥义可达性 / 高等级内容验证用）
        setPlayerLevel = function(level)
            local u = deps.player()
            if not u then return false, 0 end
            u:SetLevel(level)
            u.hp = u:GetStat("maxHp")
            u.mp = u.maxMp
            local heroId = deps.heroId() or HeroesData.DEFAULT_HERO
            local granted = SkillData.GrantHeroSkills(u, HeroesData.Get(heroId), u.level)
            if deps.rebuildSkillBar then deps.rebuildSkillBar() end
            return true, granted
        end,

        learnTalent = function(nodeId)
            return TalentTree.Learn(
                SaveManager.GetCurrentHero() or HeroesData.DEFAULT_HERO, nodeId)
        end,

        grantRelic = function(id) SaveManager.AddRelic(id) end,

        equipRelic = function(heroId, slot, id)
            SaveManager.SetLoadoutSlot(heroId, slot, id)
        end,

        heroState = function(heroId) return SaveManager.GetHeroState(heroId) end,

        resetHero = function()
            SaveManager.PatchHeroState(HeroesData.DEFAULT_HERO,
                { level = 1, exp = 0, talentPoints = 0, talents = {} })
            SaveManager.SetLoadoutSlot(HeroesData.DEFAULT_HERO, 1, nil)
            SaveManager.SetLoadoutSlot(HeroesData.DEFAULT_HERO, 2, nil)
            SaveManager.SetCurrentHero(nil)
        end,

        applyBuff = function(unitName, buffId, stacks, duration)
            for _, e in ipairs(deps.enemies()) do
                if e.unit.alive and e.unit.name == unitName then
                    Buff.Apply(e.unit, buffId, { stacks = stacks or 1, duration = duration })
                    return true
                end
            end
            return false
        end,

        killAllEnemies = function()
            local player = deps.player()
            local n = 0
            for _, e in ipairs(deps.enemies()) do
                if e.unit.alive then
                    e.unit:TakeDamage(99999, "physical", player)
                    n = n + 1
                end
            end
            return n
        end,

        damageFollower = function(idx, dmg)
            local f = deps.followers()[idx]
            if not f or not f.unit.alive then return false end
            f.unit:TakeDamage(dmg or 9999, "physical", nil)
            return true
        end,

        followerDeaths = function()
            return deps.counters().followerDeaths
        end,

        perf = function() return Perf.Snapshot() end,

        navInfo = function()
            return {
                width = Terrain.WIDTH, height = Terrain.HEIGHT, cell = Terrain.CELL,
                slopeLimit = NavGrid.SLOPE_LIMIT, fieldCache = NavGrid.CacheCount(),
            }
        end,

        zonesInfo = function()
            return {
                zones = ZoneControl.View(),
                held = ZoneControl.HeldCount(),
                total = ZoneControl.Count(),
            }
        end,

        perfectRoute = function()
            local done, total = PerfectRoute.Progress()
            return {
                eligible = PerfectRoute.IsEligible(),
                done = done, total = total,
                missing = PerfectRoute.Missing(),
            }
        end,

        exportLevelLayout = function(absPath)
            local mapDef = deps.mapDef()
            if not mapDef or not mapDef.Meta then
                return { ok = false, err = "no_active_map" }
            end
            local mid = mapDef.Meta.missionId or "unknown"
            local path = absPath or (".tmp/level_layouts/" .. mid .. "_layout.png")
            local ok, err = LevelLayoutPreview.ExportPng(mapDef, path)
            return { ok = ok, path = path, err = err, missionId = mid }
        end,

        getMeta = function()
            local mapDef = deps.mapDef()
            local meta = (mapDef and mapDef.Meta) or {}
            local chestCount = 0
            for _, it in ipairs((mapDef and mapDef.Interactables) or {}) do
                if it.kind == "pickup" then chestCount = chestCount + 1 end
            end
            return {
                missionId = meta.missionId,
                mode = meta.mode,
                arenaSeed = meta.arenaSeed,
                enemyCount = #((mapDef and mapDef.Enemies) or {}),
                chestCount = chestCount,
            }
        end,

        seedCarry = function(carry, missionId)
            return CampaignRun.Persist(carry, missionId)
        end,

        clearCarry = function() return CampaignRun.Clear() end,

        previewCarry = function()
            return CampaignRun.Capture(deps.player(), Item, deps.followers(), deps.flags())
        end,

        giveItem = function(itemId) deps.fxCtx().giveItem(itemId) end,

        selectTarget = function(name)
            for _, u in ipairs(UnitRegistry.Alive()) do
                if u.name == name then
                    TargetSelect.SetTarget(u)
                    return true
                end
            end
            return false
        end,

        getTarget = function()
            local t = TargetSelect.Current()
            return t and { name = t.name, faction = t.faction, alive = t.alive } or nil
        end,

        pickByName = function(name)
            local cam = FollowCamera.GetCamera()
            if not cam then return nil end
            for _, u in ipairs(UnitRegistry.Alive()) do
                if u.name == name then
                    local sp = cam:WorldToScreenPoint(u.pos + Vector3(0, 0.9, 0))
                    local hit = TargetSelect.TapPick(sp.x, sp.y)
                    return hit and hit.name or nil
                end
            end
            return nil
        end,

        damageEnemy = function(matcher, dmg)
            local player = deps.player()
            for _, e in ipairs(deps.enemies()) do
                if e.unit.alive and (e.unit.name == matcher or e.tag == matcher) then
                    e.unit:TakeDamage(dmg or 9999, "physical", player)
                    return true
                end
            end
            return false
        end,

        getEnemies = function()
            local out = {}
            for _, e in ipairs(deps.enemies()) do
                out[#out + 1] = {
                    name = e.unit.name, tag = e.tag, faction = e.unit.faction,
                    alive = e.unit.alive, hp = e.unit.hp,
                }
            end
            return out
        end,

        getHidden = function()
            local out = {}
            for _, h in ipairs(Quest.GetHidden()) do
                out[#out + 1] = {
                    id = h.id, name = h.name, done = h.done, revealed = h.revealed,
                }
            end
            return out
        end,

        interactById = function(id)
            local it = Interact.Get(id)
            if not it or it.used or it.disabled then return false end
            local opts = Interact.BuildOptions(it)
            if #opts == 0 then return false end
            deps.executeAction(it, opts[1].kind, opts[1].triggerId)
            return true
        end,

        interactOptions = function(id)
            local it = Interact.Get(id)
            if not it then return nil end
            local out = {}
            for _, o in ipairs(Interact.BuildOptions(it)) do
                out[#out + 1] = { kind = o.kind, label = o.label, triggerId = o.triggerId }
            end
            return out
        end,
    })
end

return LevelRunnerDebug
