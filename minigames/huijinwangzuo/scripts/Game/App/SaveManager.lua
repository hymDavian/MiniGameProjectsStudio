-- ============================================================================
-- 存档（GDD 15.1 局外 MetaSave）
--
-- 本地文件：项目 + 用户双重隔离，直接用相对文件名，引擎自动落到专属目录。
-- 读档失败（文件损坏/解析失败）时不覆盖原档，避免按新玩家清空进度。
-- 云变量同步留到局外系统成型后接入，调用方接口保持一致。
--
-- v2 新增 campaign.carry / campaign.current：剧情战役的跨图继承快照
-- （结构由 Game/App/CampaignRun.lua 定义与解释，本模块只负责存取）。
-- v3 新增局外 Meta：heroes / relicsOwned / loadouts / fragments / currency
-- （业务规则在 Game/Meta/* 模块，本模块只提供存取与迁移）。
-- ============================================================================

local TableUtil = require("Game.Core.TableUtil")

local SaveManager = {}

SaveManager.VERSION = 4
local FILE_NAME = "meta.json"

---@type table|nil
local data_ = nil
local loaded_ = false
local readOk_ = false

local function Log(m) print("[Save] " .. m) end

---@return table
local function Default()
    return {
        version = SaveManager.VERSION,
        stats = { totalKills = 0, totalRuns = 0, wins = 0, bestRating = "" },
        campaign = {
            completed = {}, perfectFlags = {}, current = nil, carry = nil,
            mapSelection = nil, hiddenProgress = {},
            -- seasonEnding：本季句点 "sit" / "smash" / "rebirth"；未写下则无此键
        },
        flags = {},
        heroes = {},
        relicsOwned = {},
        loadouts = {},
        fragments = { t1 = 0, t2 = 0, t3 = 0, t4 = 0 },
        currency = { stardust = 0, embers = 0 },
        currentHero = nil,
        metaFlags = {},
    }
end

--- 补齐缺失字段（版本迁移入口）
---@param d table
---@return table
local function Migrate(d)
    local from = d.version or 1
    d.stats = d.stats or { totalKills = 0, totalRuns = 0, wins = 0, bestRating = "" }
    d.campaign = d.campaign or { completed = {}, perfectFlags = {} }
    d.campaign.completed = d.campaign.completed or {}
    d.campaign.perfectFlags = d.campaign.perfectFlags or {}
    d.campaign.hiddenProgress = d.campaign.hiddenProgress or {}
    d.flags = d.flags or {}

    -- v1 → v2：补跨图继承槽（老存档无进行中战役，两字段保持 nil）
    if from < 2 then
        Log("存档迁移 v" .. from .. " → v2")
    end

    -- v2 → v3：补局外 Meta 字段（默认值不覆盖已有数据）
    if from < 3 then
        d.heroes = d.heroes or {}
        d.relicsOwned = d.relicsOwned or {}
        d.loadouts = d.loadouts or {}
        d.fragments = d.fragments or { t1 = 0, t2 = 0, t3 = 0, t4 = 0 }
        d.currency = d.currency or { stardust = 0, embers = 0 }
        Log("存档迁移 v" .. from .. " → v3")
    end

    -- v3 → v4：局外一次性标记（分支补偿、成就占位）
    if from < 4 then
        d.metaFlags = d.metaFlags or {}
        Log("存档迁移 v" .. from .. " → v4")
    end
    d.metaFlags = d.metaFlags or {}

    d.version = SaveManager.VERSION
    return d
end

--- 读取存档；失败时不覆盖原文件
---@return table
function SaveManager.Load()
    if loaded_ then return data_ --[[@as table]] end
    loaded_ = true

    if not fileSystem:FileExists(FILE_NAME) then
        data_ = Default()
        readOk_ = true
        Log("无存档，使用默认")
        return data_ --[[@as table]]
    end

    local f = File(FILE_NAME, FILE_READ)
    if not f or not f:IsOpen() then
        data_ = Default()
        readOk_ = false
        Log("存档打开失败，使用默认（不覆盖原档）")
        return data_ --[[@as table]]
    end
    local text = f:ReadString()
    f:Close()

    local ok, decoded = pcall(cjson.decode, text)
    if not ok or type(decoded) ~= "table" then
        data_ = Default()
        readOk_ = false
        Log("存档解析失败，使用默认（不覆盖原档）")
        return data_ --[[@as table]]
    end

    data_ = Migrate(decoded)
    readOk_ = true
    Log("存档已加载")
    return data_ --[[@as table]]
end

--- 当前数据（未加载时自动加载）
---@return table
function SaveManager.Get()
    if not loaded_ then SaveManager.Load() end
    return data_ --[[@as table]]
end

--- 写盘
---@param force boolean|nil 读档失败时是否强制覆盖
---@return boolean ok
function SaveManager.Save(force)
    if not data_ then return false end
    if not readOk_ and not force then
        Log("上次读档失败，拒绝覆盖（可 ForceSave）")
        return false
    end
    local f = File(FILE_NAME, FILE_WRITE)
    if not f or not f:IsOpen() then
        Log("存档写入失败")
        return false
    end
    f:WriteString(cjson.encode(data_))
    f:Close()
    Log("存档已保存")
    return true
end

--- 结算记录（每局一次）
---@param win boolean
---@param kills integer
function SaveManager.RecordRun(win, kills)
    local d = SaveManager.Get()
    d.stats.totalRuns = (d.stats.totalRuns or 0) + 1
    d.stats.totalKills = (d.stats.totalKills or 0) + (kills or 0)
    if win then d.stats.wins = (d.stats.wins or 0) + 1 end
    SaveManager.Save()
end

--- 标记地图完成
---@param missionId string
function SaveManager.MarkMissionCompleted(missionId)
    local d = SaveManager.Get()
    for _, id in ipairs(d.campaign.completed) do
        if id == missionId then return end
    end
    d.campaign.completed[#d.campaign.completed + 1] = missionId
    SaveManager.Save()
end

--- 是否已通关某图
---@param missionId string
---@return boolean
function SaveManager.IsMissionCompleted(missionId)
    for _, id in ipairs(SaveManager.Get().campaign.completed or {}) do
        if id == missionId then return true end
    end
    return false
end

--- 某张图是否达成全部隐藏目标（完美资格）
---@param missionId string
---@return boolean
function SaveManager.IsMissionPerfect(missionId)
    return SaveManager.Get().campaign.perfectFlags[missionId] == true
end

--- 完美结局资格
---@param missionId string
---@param ok boolean
function SaveManager.SetPerfectFlag(missionId, ok)
    local d = SaveManager.Get()
    d.campaign.perfectFlags[missionId] = ok and true or nil
    SaveManager.Save()
end

--- 章节地图上次选中的节点（Meta UI 持久化）
---@return string|nil
function SaveManager.GetCampaignMapSelection()
    return SaveManager.Get().campaign.mapSelection
end

---@param missionId string|nil
function SaveManager.SetCampaignMapSelection(missionId)
    SaveManager.Get().campaign.mapSelection = missionId
    SaveManager.Save()
end

--- 单图隐藏目标累计达成数（取历史最高）
---@param missionId string
---@return integer
function SaveManager.GetHiddenProgress(missionId)
    return (SaveManager.Get().campaign.hiddenProgress or {})[missionId] or 0
end

---@param missionId string
---@param done integer
function SaveManager.SetHiddenProgress(missionId, done)
    done = math.max(0, math.floor(tonumber(done) or 0))
    local d = SaveManager.Get()
    d.campaign.hiddenProgress = d.campaign.hiddenProgress or {}
    local prev = d.campaign.hiddenProgress[missionId] or 0
    if done <= prev then return end
    d.campaign.hiddenProgress[missionId] = done
    SaveManager.Save()
end

-- ============================================================================
-- 跨图继承（CampaignRun 快照）
-- ============================================================================

--- 写入战役快照（carry 与目标任务同一次落盘，避免半更新状态）
---@param carry table|nil 由 CampaignRun 构造
---@param missionId string|nil carry 所属（即将进入）的任务 id
---@return boolean ok
function SaveManager.SetCarry(carry, missionId)
    local d = SaveManager.Get()
    d.campaign.carry = carry
    d.campaign.current = missionId
    return SaveManager.Save()
end

---@return table|nil carry
function SaveManager.GetCarry()
    return SaveManager.Get().campaign.carry
end

---@return string|nil missionId
function SaveManager.GetCurrentMission()
    return SaveManager.Get().campaign.current
end

--- 清除进行中的战役（分支通关 / 放弃）
---@return boolean ok
function SaveManager.ClearCarry()
    local d = SaveManager.Get()
    d.campaign.carry = nil
    d.campaign.current = nil
    return SaveManager.Save()
end

-- ============================================================================
-- 局外 Meta 存取（v3；业务规则在 Game/Meta/*）
-- ============================================================================

--- 取（或创建）英雄的局外状态
---@param heroId string
---@return table { unlocked, level, exp, talentPoints, talents }
function SaveManager.GetHeroState(heroId)
    local d = SaveManager.Get()
    local h = d.heroes[heroId]
    if not h then
        h = { unlocked = false, level = 1, exp = 0, talentPoints = 0, talents = {} }
        d.heroes[heroId] = h
    end
    if h.talents == nil then h.talents = {} end
    return h
end

---@param heroId string
---@param patch table 字段级更新（level / exp / talentPoints / talents / unlocked）
function SaveManager.PatchHeroState(heroId, patch)
    local h = SaveManager.GetHeroState(heroId)
    TableUtil.Merge(h, patch)
    SaveManager.Save()
end

---@param heroId string|nil 当前出战英雄（nil 表示未选过，默认英雄）
function SaveManager.SetCurrentHero(heroId)
    SaveManager.Get().currentHero = heroId
    SaveManager.Save()
end

---@return string|nil
function SaveManager.GetCurrentHero()
    return SaveManager.Get().currentHero
end

---@param relicId string
function SaveManager.AddRelic(relicId)
    local d = SaveManager.Get()
    for _, id in ipairs(d.relicsOwned) do
        if id == relicId then return end
    end
    d.relicsOwned[#d.relicsOwned + 1] = relicId
    SaveManager.Save()
end

---@param relicId string
---@return boolean
function SaveManager.HasRelic(relicId)
    for _, id in ipairs(SaveManager.Get().relicsOwned) do
        if id == relicId then return true end
    end
    return false
end

--- 已拥有遗物 id 列表（只读访问器，外部不直读存档 schema）
---@return string[]
function SaveManager.GetRelicsOwned()
    return SaveManager.Get().relicsOwned or {}
end

--- 装配槽（每英雄 2 槽）；relicId 为 nil 表示卸下
---@param heroId string
---@param slot integer 1 | 2
---@param relicId string|nil
function SaveManager.SetLoadoutSlot(heroId, slot, relicId)
    local d = SaveManager.Get()
    local lo = d.loadouts[heroId]
    if not lo then
        lo = { relics = {} }
        d.loadouts[heroId] = lo
    end
    lo.relics[slot] = relicId
    SaveManager.Save()
end

---@param heroId string
---@return table relics[1] / relics[2]，可为 nil
function SaveManager.GetLoadout(heroId)
    local lo = SaveManager.Get().loadouts[heroId]
    if not lo then return { relics = {} } end
    if lo.relics == nil then lo.relics = {} end
    return lo
end

---@param tier integer 1~4
---@param n integer
function SaveManager.AddFragments(tier, n)
    local d = SaveManager.Get()
    local key = "t" .. tier
    d.fragments[key] = (d.fragments[key] or 0) + n
    SaveManager.Save()
end

---@param tier integer
---@return integer
function SaveManager.GetFragments(tier)
    return SaveManager.Get().fragments["t" .. tier] or 0
end

---@param n integer 星尘增减（负数消费）
---@return boolean ok 余额不足返回 false
function SaveManager.AddStardust(n)
    local d = SaveManager.Get()
    local v = (d.currency.stardust or 0) + n
    if v < 0 then return false end
    d.currency.stardust = v
    SaveManager.Save()
    return true
end

---@return integer
function SaveManager.GetStardust()
    return SaveManager.Get().currency.stardust or 0
end

-- ============================================================================
-- 本季句点（m10 坐 / 砸 / 重燃）。旧档无此键时视为还没写过句点。
-- ============================================================================

---@return string|nil  sit / smash / rebirth
function SaveManager.GetSeasonEnding()
    local id = (SaveManager.Get().campaign or {}).seasonEnding
    if id == "sit" or id == "smash" or id == "rebirth" then return id end
    return nil
end

---@param id string
function SaveManager.SetSeasonEnding(id)
    if id ~= "sit" and id ~= "smash" and id ~= "rebirth" then return end
    local d = SaveManager.Get()
    d.campaign.seasonEnding = id
    SaveManager.Save()
end

-- ============================================================================
-- 局外一次性标记（分支补偿 / 成就占位）
-- ============================================================================

---@param id string
---@return boolean
function SaveManager.HasMetaFlag(id)
    return SaveManager.Get().metaFlags[id] == true
end

---@param id string
function SaveManager.SetMetaFlag(id)
    local d = SaveManager.Get()
    d.metaFlags[id] = true
    SaveManager.Save()
end

--- 调试：返回存档快照
---@return table
function SaveManager.Snapshot()
    return SaveManager.Get()
end

return SaveManager
