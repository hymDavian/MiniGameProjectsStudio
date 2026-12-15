-- ============================================================================
-- 回廊视图数据（UI_CODE_DESIGN §3.6 MetaView）
--
-- 纯数据：货币 / 英雄 / 装配槽 / 续接关卡 / 每日角标。
-- UI 层只读本表，不 require SaveManager / RelicCollection（H1/R6）。
-- ============================================================================

local SaveManager = require("Game.App.SaveManager")
local HeroesData = require("Game.Data.Heroes")
local RelicData = require("Game.Data.Relics")
local RelicCollection = require("Game.Meta.RelicCollection")
local Maps = require("Game.Data.Maps")
local DailyTasks = require("Game.Meta.DailyTasks")
local Achievements = require("Game.Meta.Achievements")
local Art = require("Game.Data.Art")
local CampaignBrief = require("Game.Data.CampaignBrief")
local SeasonCoda = require("Game.Data.SeasonCoda")

---@class MetaViewData
---@field stardust integer
---@field fragmentTotals table<integer, integer>
---@field embers integer
---@field hasSave boolean
---@field hero { id: string, name: string, level: integer, role: string, title: string, art: string|nil }
---@field loadout { slots: (table|nil)[] }
---@field campaign table
---@field arenaWeekly string
---@field dailyClaimable boolean
---@field saveMigrated boolean
---@field progressText string|nil
---@field seasonCoda string|nil  已写下的本季句点余波；未打过 m10 为 nil

local MetaView = {}

--- 当前续接关卡 id
---@return string
function MetaView.CurrentMissionId()
    local id = SaveManager.GetCurrentMission()
    if id and Maps.Exists(id) then return id end
    return Maps.DEFAULT_ID
end

---@return string
function MetaView.HeroId()
    return SaveManager.GetCurrentHero() or HeroesData.DEFAULT_HERO
end

--- 遗物卡片数据
---@param relicId string|nil
---@return table|nil
function MetaView.RelicCard(relicId)
    if not relicId then return nil end
    local def = RelicData.Get(relicId)
    if not def then return nil end
    return {
        id = def.id, name = def.name, tier = def.tier,
        rarity = RelicData.TierRarity(def.tier),
        description = def.description or "",
        art = Art.RelicIcon(def.id),
    }
end

--- 构建回廊视图
---@return MetaViewData
function MetaView.Build()
    local heroId = MetaView.HeroId()
    local heroDef = HeroesData.Get(heroId)
    local heroState = SaveManager.GetHeroState(heroId)
    local missionId = MetaView.CurrentMissionId()
    local mapDef = Maps.Get(missionId)
    local mapMeta = mapDef and mapDef.Meta or {}

    local slots = {}
    for _, id in ipairs(RelicCollection.GetEquippedIds(heroId)) do
        if #slots < 2 then slots[#slots + 1] = MetaView.RelicCard(id) end
    end

    local maxTier = RelicCollection.MaxRelicTier(missionId)
    local canEnter = true

    local fragmentTotals = {}
    for tier = 1, 4 do fragmentTotals[tier] = SaveManager.GetFragments(tier) or 0 end

    ---@type MetaViewData
    local view = {
        stardust = SaveManager.GetStardust() or 0,
        fragmentTotals = fragmentTotals,
        embers = (SaveManager.Get().currency or {}).embers or 0,
        hasSave = ((SaveManager.Get().stats or {}).totalRuns or 0) > 0,
        hero = {
            id = heroId,
            name = heroDef.name,
            level = heroState.level or 1,
            role = heroDef.role or "",
            title = heroDef.title or "",
            art = Art.Heroes[heroId],
        },
        loadout = { slots = slots },
        campaign = {
            currentMissionId = missionId,
            missionName = mapMeta.name or missionId,
            art = Art.Maps[missionId],
            levelCap = mapMeta.levelCap or 1,
            maxRelicTier = maxTier,
            canEnter = canEnter,
            completed = SaveManager.IsMissionCompleted(missionId),
        },
        arenaWeekly = "余烬回响",
        dailyClaimable = DailyTasks.HasClaimable(),
        saveMigrated = false,
        seasonCoda = SeasonCoda.Text(SaveManager.GetSeasonEnding()),
    }
    return view
end

--- 标题页进度文案（「继续冒险」caption）
---@return string
function MetaView.ProgressText()
    local missionId = MetaView.CurrentMissionId()
    local mapDef = Maps.Get(missionId)
    local name = mapDef and mapDef.Meta and mapDef.Meta.name or missionId
    return string.format("余烬回廊 · %s", name)
end

---@return boolean
function MetaView.HasSave()
    return ((SaveManager.Get().stats or {}).totalRuns or 0) > 0
end

-- ---------------------------------------------------------------------------
-- B3：Meta 子页视图（英雄 / 遗物 / 天赋 / 图鉴）
-- ---------------------------------------------------------------------------

local TalentTree = require("Game.Meta.TalentTree")
local SkillData = require("Game.Battle.Skill")

-- ---------------------------------------------------------------------------
-- S11 英雄选择
-- ---------------------------------------------------------------------------

---@class HeroesViewData
---@field current string
---@field cards table[]      { id, name, role, title, art, level, unlocked, lockText, stats, skills }
---@field maxRelicTier integer

--- 解析生效的解锁条件：战役章节尚未注册时退回 fallback（避免内容未接入导致永久锁死）
---@param def HeroDef
---@return table|nil
local function ResolveUnlock(def)
    local unlock = def.unlock
    if not unlock then return nil end
    if unlock.type == "campaign" and not Maps.Exists(unlock.mission) and unlock.fallback then
        return unlock.fallback
    end
    return unlock
end
MetaView.ResolveUnlock = ResolveUnlock

--- 英雄解锁状态判定
--- 注意：stardust 条件返回 false（尚未买断），SetHero 负责扣费并写 unlocked 标记；
--- 这里不能返回 true，否则会绕过扣费。
---@param def HeroDef
---@return boolean unlocked
---@return string|nil lockText
local function HeroUnlockState(def)
    if def.unlocked then return true, nil end
    -- 星尘买断后存档标记 unlocked=true
    local saved = (SaveManager.Get().heroes or {})[def.id]
    if saved and saved.unlocked == true then return true, nil end
    local unlock = def.unlock
    if not unlock then return true, nil end

    if unlock.type == "campaign" then
        if SaveManager.IsMissionCompleted(unlock.mission) then return true, nil end
        -- 章节尚未接入：退到备用解锁条件
        if not Maps.Exists(unlock.mission) then
            local fb = unlock.fallback
            if fb and fb.type == "stardust" then
                local have = SaveManager.GetStardust() or 0
                return false, string.format("章节未开放；星尘 %d 解锁（现有 %d）", fb.cost, have)
            end
            return false, "章节未开放"
        end
        local mapDef = Maps.Get(unlock.mission)
        local name = mapDef and mapDef.Meta and mapDef.Meta.name or unlock.mission
        return false, string.format("通关 %s 解锁", name)
    elseif unlock.type == "stardust" then
        local have = SaveManager.GetStardust() or 0
        return false, string.format("星尘 %d 解锁（现有 %d）", unlock.cost, have)
    end
    return false, "未解锁"
end
MetaView.HeroUnlockState = HeroUnlockState

--- 构建英雄选择视图
---@return HeroesViewData
function MetaView.BuildHeroes()
    local current = MetaView.HeroId()
    local missionId = MetaView.CurrentMissionId()
    local cards = {}

    for _, def in ipairs(HeroesData.List()) do
        local state = SaveManager.GetHeroState(def.id)
        local unlocked, lockText = HeroUnlockState(def)

        local skills = {}
        for _, entry in ipairs(def.skills or {}) do
            ---@type string
            local sid
            ---@type integer|nil
            local unlockLevel
            if type(entry) == "table" then
                sid = tostring(entry.id)
                unlockLevel = entry.unlockLevel
            else
                sid = tostring(entry)
            end
            local sdef = SkillData.GetDef(sid)
            skills[#skills + 1] = {
                id = sid,
                name = sdef and sdef.name or sid,
                unlockLevel = unlockLevel or 1,
                unlocked = (state.level or 1) >= (unlockLevel or 1),
            }
        end

        cards[#cards + 1] = {
            id = def.id,
            name = def.name,
            role = def.role or "",
            title = def.title or "",
            art = Art.Heroes[def.id],
            level = state.level or 1,
            unlocked = unlocked,
            lockText = lockText,
            current = def.id == current,
            stats = {
                maxHp = def.baseStats.maxHp or 0,
                atk = def.baseStats.atk or 0,
                sp = def.baseStats.sp or 0,
                armor = def.baseStats.armor or 0,
                mr = def.baseStats.mr or 0,
            },
            skills = skills,
        }
    end

    ---@type HeroesViewData
    return {
        current = current,
        cards = cards,
        maxRelicTier = RelicCollection.MaxRelicTier(missionId),
    }
end

-- ---------------------------------------------------------------------------
-- S12 遗物装配
-- ---------------------------------------------------------------------------

---@class RelicsViewData
---@field hero { id, name, role }
---@field slots (table|nil)[]        装配槽（2 个）
---@field owned table[]              已拥有（按 tier 分组前的扁平列表）
---@field maxRelicTier integer
---@field missionName string

--- 构建遗物装配视图
---@return RelicsViewData
function MetaView.BuildRelics()
    local heroId = MetaView.HeroId()
    local heroDef = HeroesData.Get(heroId)
    local missionId = MetaView.CurrentMissionId()
    local mapDef = Maps.Get(missionId)
    local maxTier = RelicCollection.MaxRelicTier(missionId)

    local slots = {}
    for i, id in ipairs(RelicCollection.GetEquippedIds(heroId)) do
        if i <= 2 then slots[i] = MetaView.RelicCard(id) end
    end
    slots[1] = slots[1] or nil
    slots[2] = slots[2] or nil

    local owned = {}
    local ownedSet = {}
    for _, id in ipairs(SaveManager.GetRelicsOwned()) do
        local card = MetaView.RelicCard(id)
        if card then
            card.owned = true
            card.exceedsTier = card.tier > maxTier
            owned[#owned + 1] = card
            ownedSet[id] = true
        end
    end
    table.sort(owned, function(a, b)
        if a.tier ~= b.tier then return a.tier < b.tier end
        return a.name < b.name
    end)

    ---@type RelicsViewData
    return {
        hero = { id = heroId, name = heroDef.name, role = heroDef.role or "" },
        slots = slots,
        owned = owned,
        ownedSet = ownedSet,
        maxRelicTier = maxTier,
        missionName = mapDef and mapDef.Meta and mapDef.Meta.name or missionId,
    }
end

-- ---------------------------------------------------------------------------
-- S13 图鉴与合成
-- ---------------------------------------------------------------------------

---@class CodexViewData
---@field ownedCount integer
---@field totalCount integer
---@field tiers table[]        { tier, owned, total, fragments, cost, entries }
---@field totalFragments table<integer, integer>

--- 构建图鉴视图
---@return CodexViewData
function MetaView.BuildCodex()
    local all = RelicData.All()
    local ownedIds = {}
    for _, id in ipairs(SaveManager.GetRelicsOwned()) do ownedIds[id] = true end

    ---@type table<integer, table>
    local byTier = {}
    local ownedCount = 0
    for _, def in ipairs(all) do
        local tier = def.tier or 1
        byTier[tier] = byTier[tier] or { tier = tier, entries = {}, owned = 0, total = 0 }
        local bucket = byTier[tier]
        bucket.total = bucket.total + 1
        local owned = ownedIds[def.id] == true
        if owned then
            bucket.owned = bucket.owned + 1
            ownedCount = ownedCount + 1
        end
        local card = MetaView.RelicCard(def.id) or {}
        card.owned = owned
        bucket.entries[#bucket.entries + 1] = card
    end

    local tiers = {}
    local totalFragments = {}
    for tier = 1, 4 do
        local bucket = byTier[tier] or { tier = tier, entries = {}, owned = 0, total = 0 }
        bucket.fragments = SaveManager.GetFragments(tier) or 0
        bucket.cost = RelicData.FRAGMENT_COST[tier] or 0
        totalFragments[tier] = bucket.fragments
        tiers[#tiers + 1] = bucket
    end

    ---@type CodexViewData
    return {
        ownedCount = ownedCount,
        totalCount = #all,
        tiers = tiers,
        totalFragments = totalFragments,
    }
end

-- ---------------------------------------------------------------------------
-- S14 天赋树
-- ---------------------------------------------------------------------------

---@class TalentsViewData
---@field hero { id, name, role, level }
---@field hasTree boolean
---@field unspent integer
---@field respCost integer
---@field stardust integer
---@field nodes table[]        { id, name, tier, branch, cost, desc, learned, available, excluded, reasons }
---@field branches table       { id, name }[]

--- 构建天赋树视图
---@return TalentsViewData
function MetaView.BuildTalents()
    local heroId = MetaView.HeroId()
    local heroDef = HeroesData.Get(heroId)
    local heroState = SaveManager.GetHeroState(heroId)
    local tree = TalentTree.GetTree(heroId)

    ---@type TalentsViewData
    local view = {
        hero = {
            id = heroId, name = heroDef.name, role = heroDef.role or "",
            level = heroState.level or 1,
        },
        hasTree = tree ~= nil,
        unspent = heroState.talentPoints or 0,
        respCost = TalentTree.RESPEC_COST,
        stardust = SaveManager.GetStardust() or 0,
        nodes = {},
        branches = {
            { id = "A", name = "铁壁" },
            { id = "B", name = "灰烬" },
            { id = "C", name = "誓约" },
        },
    }
    if not tree then return view end

    local learned = {}
    for _, id in ipairs(heroState.talents or {}) do learned[id] = true end

    for _, node in ipairs(tree) do
        local ok, reason = TalentTree.CanLearn(heroId, node.id)
        view.nodes[#view.nodes + 1] = {
            id = node.id,
            name = node.name,
            tier = node.tier or 0,
            branch = node.branch,
            cost = node.cost or 0,
            desc = node.desc or "",
            learned = learned[node.id] == true,
            available = ok,
            reason = reason,
        }
    end
    return view
end

-- ---------------------------------------------------------------------------
-- 英雄切换（含星尘解锁）
-- ---------------------------------------------------------------------------

--- 设为出战英雄（未解锁时尝试星尘解锁）
---@param heroId string
---@return boolean ok
---@return string|nil reason
function MetaView.SetHero(heroId)
    local def = HeroesData.Get(heroId)
    if not def then return false, "unknown" end

    local isUnlocked = HeroUnlockState(def)
    if not isUnlocked then
        local unlock = ResolveUnlock(def)
        if unlock and unlock.type == "stardust" then
            if not SaveManager.AddStardust(-math.floor(unlock.cost)) then
                return false, "stardust"
            end
            SaveManager.PatchHeroState(heroId, {
                level = SaveManager.GetHeroState(heroId).level or 1,
                unlocked = true,
            })
        else
            return false, "locked"
        end
    end

    SaveManager.SetCurrentHero(heroId)
    return true, nil
end

-- ---------------------------------------------------------------------------
-- B4：章节地图 / 混战参数 / 每日任务视图
-- ---------------------------------------------------------------------------

--- 按 nextMission 链展开剧情章节顺序
---@return string[]
local function CampaignChain()
    local out = {}
    local seen = {}
    local id = Maps.DEFAULT_ID
    while id and Maps.Exists(id) and not seen[id] and #out < 20 do
        seen[id] = true
        out[#out + 1] = id
        local def = Maps.Get(id)
        id = def and def.Meta and def.Meta.nextMission
    end
    return out
end
MetaView.CampaignChain = CampaignChain

---@class CampaignNode
---@field id string
---@field name string
---@field art string|nil
---@field status string      cleared / current / unlocked / locked
---@field levelCap integer
---@field maxRelicTier integer
---@field estMinutes integer
---@field hiddenTotal integer
---@field hiddenDone integer
---@field pitch string|nil
---@field questBrief string|nil

---@class CampaignViewData
---@field nodes CampaignNode[]
---@field selectedId string|nil
---@field heroLevel integer
---@field seasonEnding string|nil  sit / smash / rebirth；未写下则为 nil，不参与解锁

--- 构建章节地图视图
---@return CampaignViewData
function MetaView.BuildCampaign()
    local heroId = MetaView.HeroId()
    local heroLevel = SaveManager.GetHeroState(heroId).level or 1
    local completed = {}
    for _, id in ipairs((SaveManager.Get().campaign or {}).completed or {}) do
        completed[id] = true
    end
    local currentMission = SaveManager.GetCurrentMission()

    local nodes = {}
    local prevCleared = true
    for _, id in ipairs(CampaignChain()) do
        local def = Maps.Get(id)
        local meta = def and def.Meta or {}
        local isCleared = completed[id] == true
        local status
        if isCleared then
            status = "cleared"
        elseif id == currentMission then
            status = "current"
        elseif prevCleared then
            status = "unlocked"
        else
            status = "locked"
        end

        -- 隐藏目标：只显示数量（不剧透内容，GDD 12.6）
        local hiddenTotal, hiddenDone = 0, 0
        for _, h in ipairs(def and def.Hidden or {}) do
            hiddenTotal = hiddenTotal + 1
        end
        if isCleared then
            if SaveManager.IsMissionPerfect(id) then
                hiddenDone = hiddenTotal
            else
                hiddenDone = math.min(hiddenTotal, SaveManager.GetHiddenProgress(id))
            end
        end

        local quest = def and def.Quest
        nodes[#nodes + 1] = {
            id = id,
            name = meta.name or id,
            pitch = CampaignBrief.Pitch(id),
            questBrief = (quest and quest.brief) or "",
            art = Art.Maps[id],
            badge = Art.ChapterBadge(id),
            status = status,
            levelCap = meta.levelCap or 1,
            maxRelicTier = meta.maxRelicTier or 99,
            estMinutes = math.max(5, math.floor((meta.collapseTime or 600) / 60)),
            hiddenTotal = hiddenTotal,
            hiddenDone = hiddenDone,
            played = SaveManager.Get().campaign.completed ~= nil and isCleared,
        }
        prevCleared = isCleared
    end

    -- 默认选中：进行中 > 第一个已解锁 > 第一个
    local selected
    for _, n in ipairs(nodes) do
        if n.status == "current" then selected = n.id break end
    end
    if not selected then
        for _, n in ipairs(nodes) do
            if n.status == "unlocked" then selected = n.id break end
        end
    end
    selected = selected or (nodes[1] and nodes[1].id)

    local savedSel = SaveManager.GetCampaignMapSelection()
    if savedSel then
        for _, n in ipairs(nodes) do
            if n.id == savedSel and n.status ~= "locked" then
                selected = savedSel
                break
            end
        end
    end

    ---@type CampaignViewData
    return {
        nodes = nodes,
        selectedId = selected,
        heroLevel = heroLevel,
        seasonEnding = SaveManager.GetSeasonEnding(),
    }
end

-- ---------------------------------------------------------------------------
-- S16 自由混战参数
-- ---------------------------------------------------------------------------

---@class ArenaViewData
---@field heroLevel integer
---@field weekly string
---@field weeklyDesc string
---@field relicSlots (table|nil)[]
---@field campCount integer
---@field ratings { grade: string, cond: string, stardust: string }[]

--- 本周词条（接入前为固定文案；换周逻辑在 App 层）
local WEEKLY_MODS = {
    { name = "余烬回响", desc = "敌人受到的火系伤害提高，击杀后短暂加速" },
}

--- 构建混战参数视图
---@return ArenaViewData
function MetaView.BuildArena()
    local heroId = MetaView.HeroId()
    local heroLevel = SaveManager.GetHeroState(heroId).level or 1

    local slots = {}
    for i, id in ipairs(RelicCollection.GetEquippedIds(heroId)) do
        if i <= 2 then slots[i] = MetaView.RelicCard(id) end
    end

    local weekly = WEEKLY_MODS[1]

    ---@type ArenaViewData
    return {
        heroLevel = heroLevel,
        weekly = weekly.name,
        weeklyDesc = weekly.desc,
        relicSlots = slots,
        campCount = math.min(10, math.max(4, 4 + math.floor(heroLevel / 5))),
        ratings = {
            { grade = "S", cond = "无随从倒地 · 用时 < 15 分钟", stardust = "星尘 ×1.5" },
            { grade = "A", cond = "无随从倒地", stardust = "星尘 ×1.25" },
            { grade = "B", cond = "胜利", stardust = "星尘 ×1.0" },
        },
    }
end

-- ---------------------------------------------------------------------------
-- S17 每日任务与成就
-- ---------------------------------------------------------------------------

---@class DailyViewData
---@field tasks table[]      { id, name, progress, target, claimed, canClaim, stardust, fragmentText }
---@field refreshText string
---@field claimable boolean
---@field achievements table[]
---@field achievementsAvailable boolean

--- 构建每日任务视图
---@return DailyViewData
function MetaView.BuildDaily()
    local tasks = {}
    for _, def in ipairs(DailyTasks.DEFS) do
        local progress = DailyTasks.Progress(def.id)
        local canClaim = DailyTasks.CanClaim(def.id)
        local fragParts = {}
        for tier, n in pairs(def.fragments or {}) do
            fragParts[#fragParts + 1] = string.format("T%d 碎片 ×%d", tier, n)
        end
        tasks[#tasks + 1] = {
            id = def.id,
            name = def.name,
            progress = progress,
            target = def.target,
            claimed = DailyTasks.IsClaimed(def.id),
            canClaim = canClaim,
            stardust = def.stardust or 0,
            fragmentText = table.concat(fragParts, "  "),
        }
    end

    ---@type DailyViewData
    return {
        tasks = tasks,
        refreshText = DailyTasks.RefreshText(),
        claimable = DailyTasks.HasClaimable(),
        achievements = Achievements.Catalog(),
        achievementsAvailable = Achievements.IsAvailable(),
    }
end

return MetaView
