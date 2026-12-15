-- ============================================================================
-- 关卡生成：敌人 / 随从 / 交互物
--
-- 逻辑 + 表现 + 注册表登记集中在这里，LevelRunner 只负责编排与绑定。
-- 运行时状态（敌人/随从表、场景、雾源）通过 getter 注入：ResetState 会换新表，
-- 不能缓存表引用（R6 显式依赖）。
-- 依赖方向：LevelSpawner → Battle / Data / App(CampaignRun)；不反向 require LevelRunner。
-- ============================================================================

local Enemy = require("Game.Battle.Enemy")
local Follower = require("Game.Battle.Follower")
local CharacterView = require("Game.Battle.CharacterView")
local BeastView = require("Game.Battle.BeastView")
local UnitRegistry = require("Game.Battle.UnitRegistry")
local Interact = require("Game.Battle.Interact")
local Terrain = require("Game.Battle.Terrain")
local EnemiesData = require("Game.Data.Enemies")
local Art = require("Game.Data.Art")
local FollowerData = require("Game.Data.Followers")
local CampaignRun = require("Game.App.CampaignRun")
local TableUtil = require("Game.Core.TableUtil")

local LevelSpawner = {}

---@class LevelSpawnerDeps
---@field scene fun(): Scene
---@field mapDef fun(): table
---@field enemies fun(): EnemyUnit[]
---@field followers fun(): FollowerUnit[]
---@field entryCarry fun(): CampaignCarry|nil
---@field playerPos fun(): Vector3
---@field addFogSource fun(x: number, z: number, radius: number): integer
---@field onFollowerDeath fun()
---@field log fun(message: string)

---@type LevelSpawnerDeps|nil
local deps_ = nil

--- 绑定关卡运行时访问器（Start 时调用一次；Restart / LoadMission 复用）
---@param deps LevelSpawnerDeps
function LevelSpawner.Bind(deps)
    deps_ = deps
end

---@return LevelSpawnerDeps
local function Deps()
    if not deps_ then
        error("[LevelSpawner] 未 Bind", 2)
    end
    return deps_
end

-- ============================================================================
-- 表现：材质染色
-- ============================================================================

--- 克隆材质并染 toon_tint 后应用（敌人占位球 / 交互物 / 机关共用）
---@param sm StaticModel
---@param baseMat Material
---@param tint Vector4
function LevelSpawner.TintMaterial(sm, baseMat, tint)
    local inst = baseMat:Clone()
    inst:SetShaderParameter("toon_tint", Variant(tint))
    sm:SetMaterial(inst)
end

-- ============================================================================
-- 敌人
-- ============================================================================

---@type table<string, Vector4>
local FACTION_TINTS = {
    hostile_a = Vector4(0.85, 0.25, 0.22, 1),   -- 红：灰兽 / 匪徒
    hostile_b = Vector4(0.72, 0.75, 0.82, 1),   -- 灰白：烬魂
    wild = Vector4(0.45, 0.72, 0.40, 1),        -- 绿：树精等中立野怪
}

--- 创建一个敌人（逻辑 + 表现 + 注册表登记）；SpawnEnemies 与触发器 spawnUnit 共用
--- 条目支持内联完整 def，或 { enemyId = "注册 id", ...覆盖字段 }（Data/Enemies 展开）
---@param d LevelSpawnerDeps
---@param rawDef table 敌人定义（EnemyDef 同构 或 enemyId 引用条目）
---@return EnemyUnit|nil 解析失败时返回 nil
local function CreateEnemyActor(d, rawDef)
    local def = EnemiesData.ResolveEntry(rawDef)
    if not def then
        d.log("敌人定义解析失败: " .. tostring(rawDef and rawDef.enemyId or "?"))
        return nil
    end

    local y = Terrain.HeightAt(def.pos.x, def.pos.z)
    local pos = Vector3(def.pos.x, y, def.pos.z)
    local faction = def.faction or "hostile_a"

    local e = Enemy.Create({
        name = def.name, faction = faction, level = def.level,
        maxHp = def.maxHp, atk = def.atk, armor = def.armor, mr = def.mr,
        atkElement = def.atkElement, atkRange = def.atkRange,
        atkSpeed = def.atkSpeed, moveSpeed = def.moveSpeed,
        aggroRange = def.aggroRange, leashRange = def.leashRange,
        gold = def.gold, skills = def.skills,
        behavior = def.behavior, tag = def.tag,
        art = def.art or Art.Enemies[def.id],
        pos = pos,
    })
    local enemies = d.enemies()
    enemies[#enemies + 1] = e
    UnitRegistry.Add(e.unit, "enemy")

    local s = def.scale or (def.human and 1.0 or 0.9)
    local n = d.scene():CreateChild("Enemy" .. e.unit.id)
    n.scale = Vector3(s, s, s)
    if def.beast then
        n.scale = Vector3(1, 1, 1)
        n.position = pos
        e.beast = BeastView.Create(n)
    elseif def.human then
        n.position = pos
        e.view = CharacterView.Create(n, def.tint)
    else
        local sphereModel = cache:GetResource("Model", "Models/Sphere.mdl")
        local toonMat = cache:GetResource("Material", "Materials/M0/ToonSimple.xml")
        n.position = pos + Vector3(0, 0.8, 0)
        local sm = n:CreateComponent("StaticModel")
        sm.model = sphereModel
        if toonMat then
            LevelSpawner.TintMaterial(sm, toonMat,
                FACTION_TINTS[faction] or FACTION_TINTS.hostile_a)
        end
        sm.castShadows = true
    end
    e.node = n
    return e
end

--- 生成单个敌人（触发器 spawnUnit 用）
---@param rawDef table
---@return EnemyUnit|nil
function LevelSpawner.SpawnEnemy(rawDef)
    return CreateEnemyActor(Deps(), rawDef)
end

--- 按 MapDef.Enemies 生成全部敌人
function LevelSpawner.SpawnEnemies()
    local d = Deps()
    local mapDef = d.mapDef()
    for _, def in ipairs(mapDef.Enemies) do
        CreateEnemyActor(d, def)
    end
    d.log("已生成 " .. #d.enemies() .. " 个敌人")
end

-- ============================================================================
-- 随从
-- ============================================================================

--- 让一个剧情随从加入队伍（开局随从与触发器 joinFollower 共用）
---@param defId string
---@return boolean
function LevelSpawner.SpawnFollower(defId)
    local d = Deps()
    local def = FollowerData.Followers[defId]
    if not def then
        d.log("未定义随从: " .. tostring(defId))
        return false
    end
    local heroPos = d.playerPos()
    local followers = d.followers()
    local f = Follower.Create(d.scene(), def, {
        source = "story", persistent = true,
        slotIndex = #followers,
        pos = heroPos + Vector3(0, 0, 2.0),
        onDeath = function() d.onFollowerDeath() end,
    })
    f.fogIndex = d.addFogSource(f.unit.pos.x, f.unit.pos.z, 8)
    followers[#followers + 1] = f
    UnitRegistry.Add(f.unit, "follower")
    d.log("随从加入：" .. def.name)
    return true
end

--- 按 carry 继承 / 地图默认生成随从
function LevelSpawner.SpawnFollowers()
    local d = Deps()
    local ids = CampaignRun.FollowerIds(d.entryCarry(), d.mapDef().Meta.followers)
    for _, id in ipairs(ids) do
        LevelSpawner.SpawnFollower(id)
    end
end

-- ============================================================================
-- 交互物
-- ============================================================================

--- 按 MapDef.Interactables 生成交互物逻辑与占位模型
function LevelSpawner.SpawnInteractables()
    local d = Deps()
    Interact.Clear()

    local toonMat = cache:GetResource("Material", "Materials/M0/ToonSimple.xml")
    local mapDef = d.mapDef()

    for _, def in ipairs(mapDef.Interactables) do
        local y = Terrain.HeightAt(def.pos.x, def.pos.z)
        local pos = Vector3(def.pos.x, y, def.pos.z)

        -- 整表透传：onPickup/onDialog/rescue/locked/actionLabel/requiresItem 等声明式字段
        local itDef = TableUtil.Copy(def)
        itDef.pos = pos
        local it = Interact.Add(itDef)

        local n = d.scene():CreateChild("Int_" .. def.id)
        n.position = pos + Vector3(0, 0.6, 0)
        if def.kind == "escape" then
            n.scale = Vector3(1.2, 2.0, 1.2)
        else
            n.scale = Vector3(0.5, 0.5, 0.5)
        end
        local sm = n:CreateComponent("StaticModel")
        sm.model = cache:GetResource("Model", "Models/Box.mdl")
        if toonMat then
            ---@type Vector4
            local tint
            if def.kind == "pickup" then
                tint = Vector4(0.95, 0.80, 0.25, 1)     -- 金：可拾取
            elseif def.kind == "npc" then
                tint = Vector4(0.35, 0.78, 0.95, 1)     -- 蓝：NPC
            elseif def.kind == "lever" then
                tint = Vector4(0.70, 0.45, 0.90, 1)     -- 紫：机关
            elseif def.kind == "shop" then
                tint = Vector4(0.95, 0.60, 0.25, 1)     -- 橙：商人
            elseif def.kind == "escape" then
                tint = Vector4(0.30, 0.90, 0.45, 1)     -- 绿：撤离点
            else
                tint = Vector4(0.6, 0.6, 0.6, 1)
            end
            LevelSpawner.TintMaterial(sm, toonMat, tint)
        end
        it.node = n
    end
    d.log("已生成 " .. #mapDef.Interactables .. " 个可交互物")
end

return LevelSpawner
