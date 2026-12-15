-- ============================================================================
-- 自由混战生成器（GDD 13）
--
-- Generate(config) → 与剧情地图同构的 MapDef，复用同一关卡装载器。
-- 管线：地形参数 → 高度场 → 坡度通行近似 → 出生点 BFS 连通校验 →
--       营地拒绝采样（间距 ≥25m）→ 内容点缀 → MapDef 组装。
--
-- 高度场经由 Terrain 的纯数据函数（GenerateHeightmap 幂等 / HeightGrid 只读），
-- 本模块不创建任何场景节点；通行分析完成后 Terrain 用同一参数重算，结果一致。
-- 随机统一走 RNG（调用方先 RNG.Seed(config.seed)）。
-- ============================================================================

local RNG = require("Game.Core.RNG")
local TableUtil = require("Game.Core.TableUtil")
local Terrain = require("Game.Battle.Terrain")
local TerrainProcedural = require("Game.Battle.TerrainProcedural")
local NavGrid = require("Game.Battle.NavGrid")
local Item = require("Game.Battle.Item")
local EnemiesData = require("Game.Data.Enemies")

local ArenaGenerator = {}

-- ---------------------------------------------------------------------------
-- 生成参数（GDD 13.3 裁剪版）
-- ---------------------------------------------------------------------------

local CAMP_MIN_DIST = 25.0     -- 营地最小间距（米，GDD 13.2）
local SPAWN_CLEAR = 15.0       -- 出生点半径内无敌（米）
local PASSABLE_RATIO = 0.8     -- BFS 可达率下限（GDD 13.2）
local MAX_SEED_RETRY = 5

-- 商店池（设计契约 §2.2）：必有治疗药剂 + 1 件地貌功能品 + 最多 1 件属性装
local SHOP_FUNCTIONAL = { "torch", "antidote" }
local SHOP_ATTRIBUTE = { "iron_charm", "flame_orb" }
local SHOP_FALLBACK_PRICE = 50

-- 宝箱物品池
local CHEST_POOL = { "flame_orb", "healing_potion", "iron_charm", "antidote", "torch" }

--- 商店条目：价格以物品定义的基础价为准（单一来源，避免与 Data/Items 漂移）
---@param itemId string
---@param stock integer
---@return { itemId: string, price: integer, stock: integer }
local function ShopEntry(itemId, stock)
    local def = Item.GetDef(itemId)
    return { itemId = itemId, price = (def and def.price) or SHOP_FALLBACK_PRICE, stock = stock }
end

-- ---------------------------------------------------------------------------
-- 单位模板（统一读取 Data/Enemies 注册表，内容与剧情图共用同一份定义）
-- 只取会主动战斗的族群与变体；wild/passive（树精、矿工幽灵）不进入随机混战。
-- ---------------------------------------------------------------------------

local UNIT_POOL = {
    "ash_beast", "ash_hound", "ash_brute",
    "bandit", "bandit_veteran",
    "cinder_wisp", "cinder_wisp_scout",
    "hunter", "hunter_outrider",
}

local BOSS_ID = "ash_brute"

-- Boss 覆盖值：保持混战强度不随基础变体数值调整而漂移
local BOSS_OVERRIDES = {
    maxHp = 900, atk = 40, armor = 40, mr = 25, gold = 120, scale = 1.6,
}

-- ---------------------------------------------------------------------------
-- 主流程
-- ---------------------------------------------------------------------------

---@param config table|nil { seed, campCount, heroLevel }
---@return table mapDef
function ArenaGenerator.Generate(config)
    config = config or {}
    local seed = config.seed or os.time() % 2147483647
    -- 生成序列独立起步：同 seed 两次生成走同一条随机序列（与战斗随机偏移区分）
    RNG.Seed(seed + 1013904223)
    local heroLevel = math.max(1, config.heroLevel or 1)

    -- 地图尺寸可配置（缺省 48×48 / 2m）；必须在生成高度场前应用
    Terrain.Configure(config.terrainSize)

    -- 营地数量（GDD 13.2：4 + 等级/5，4~10）
    local campCount = config.campCount
        or math.min(10, math.max(4, 4 + math.floor(heroLevel / 5)))

    -- 边缘安全区（按地图尺寸收缩，避免小图出生点在界外）
    local halfH = Terrain.HEIGHT * Terrain.CELL * 0.5
    local spawnW = Vector3(0, 0, math.min(20, halfH - 6))
    ---@type table terrainParams
    local terrainParams
    ---@type string terrainArchetype
    local terrainArchetype = "ring_canyon"

    ---@type { x: integer, z: integer }[]
    local reachable = {}
    for attempt = 0, MAX_SEED_RETRY - 1 do
        local s = seed + attempt
        RNG.Seed(s + 1013904223)
        terrainParams, terrainArchetype = TerrainProcedural.ArenaTerrainParams(s, spawnW)
        Terrain.GenerateHeightmap(terrainParams)
        NavGrid.Build()
        local sgx, sgz = NavGrid.WorldToGrid(spawnW.x, spawnW.z)
        reachable = NavGrid.ReachableCells(sgx, sgz)
        if #reachable >= Terrain.WIDTH * Terrain.HEIGHT * PASSABLE_RATIO then
            seed = s
            break
        end
        if attempt == MAX_SEED_RETRY - 1 then
            print("[Arena] 连通性校验连续失败，使用最后一次结果（可达 "
                .. #reachable .. " 格）")
        end
    end

    -- 营地撒点：可达格中拒绝采样
    ---@type { x: number, z: number, faction: string, units: table[] }[]
    local camps = {}
    local picks = 0
    while #camps < campCount and picks < 400 do
        picks = picks + 1
        local cell = reachable[RNG.Int(1, #reachable)]
        local wx, wz = NavGrid.GridToWorld(cell.x, cell.z)
        if math.sqrt(wx * wx + (wz - spawnW.z) ^ 2) > SPAWN_CLEAR then
            local ok = true
            for _, c in ipairs(camps) do
                if math.sqrt((c.x - wx) ^ 2 + (c.z - wz) ^ 2) < CAMP_MIN_DIST then
                    ok = false
                    break
                end
            end
            if ok then
                local faction = RNG.Chance(0.5) and "hostile_a" or "hostile_b"
                local n = RNG.Int(3, 6)
                local units = {}
                for _ = 1, n do
                    local id = UNIT_POOL[RNG.Int(1, #UNIT_POOL)]
                    local base = EnemiesData.Resolve(id) or {}
                    local u = TableUtil.Copy(base)
                    u.id = nil                      -- 避免注册表 id 被当成内容字段透传
                    u.faction = faction
                    u.scaleWithLevel = true          -- 混战敌人按等级成长
                    u.level = math.max(1, heroLevel + RNG.Int(-1, 1))
                    u.pos = Vector3(wx + RNG.Next() * 4 - 2, 0, wz + RNG.Next() * 4 - 2)
                    units[#units + 1] = u
                end
                camps[#camps + 1] = { x = wx, z = wz, faction = faction, units = units }
            end
        end
    end

    -- Boss 营（最后一个营地追加精英）
    local bossDef = nil
    if #camps > 0 then
        local bossCamp = camps[#camps]
        bossDef = TableUtil.Copy(EnemiesData.Resolve(BOSS_ID) or {})
        TableUtil.Merge(bossDef, BOSS_OVERRIDES)
        bossDef.id = nil
        bossDef.faction = bossCamp.faction
        bossDef.scaleWithLevel = true
        bossDef.level = heroLevel + 1
        bossDef.tag = "boss"
        bossDef.pos = Vector3(bossCamp.x, 0, bossCamp.z)
        bossCamp.units[#bossCamp.units + 1] = bossDef
    end

    -- 敌人展开
    ---@type table[]
    local enemies = {}
    for _, camp in ipairs(camps) do
        for _, u in ipairs(camp.units) do
            enemies[#enemies + 1] = u
        end
    end

    -- 内容点缀：1 商店 + 2~4 宝箱（可达格中靠近连通域中心的点）
    local missionId = "arena_" .. tostring(seed)

    local stock = {
        ShopEntry("healing_potion", 3),                                      -- 必有
        ShopEntry(SHOP_FUNCTIONAL[RNG.Int(1, #SHOP_FUNCTIONAL)], 2),         -- 功能品
        ShopEntry(SHOP_ATTRIBUTE[RNG.Int(1, #SHOP_ATTRIBUTE)], 1),           -- 属性装限 1 件
    }
    -- 商店定义随 MapDef 交给装载器注册（Generate 保持纯函数，无副作用）
    local shops = { { id = "shop_" .. missionId, name = "游商", stock = stock } }

    ---@type table[]
    local interactables = {
        { id = "arena_shop", kind = "shop",
          pos = Vector3(4, 0, 16), label = "游商",
          shopId = "shop_" .. missionId },
    }
    local nChests = RNG.Int(2, 4)
    for i = 1, nChests do
        local cell = reachable[RNG.Int(1, #reachable)]
        local wx, wz = NavGrid.GridToWorld(cell.x, cell.z)
        interactables[#interactables + 1] = {
            id = "arena_chest_" .. i, kind = "pickup",
            pos = Vector3(wx, 0, wz), label = "补给箱",
            itemId = CHEST_POOL[RNG.Int(1, #CHEST_POOL)],
        }
    end

    -- 触发器：Boss 演出（有 Boss 才配）
    local triggers = {}
    if bossDef then
        triggers[#triggers + 1] = {
            id = "t_boss_low", on = "onHpBelow",
            params = { unit = bossDef.name, pct = 0.5 }, once = true,
            actions = { { type = "subtitle", text = "灰岩巨兽发出低吼，地面开始震颤。", duration = 2.5 } },
        }
        triggers[#triggers + 1] = {
            id = "t_boss_dead", on = "onUnitDeath",
            params = { unit = bossDef.name }, once = true,
            actions = { { type = "subtitle", text = "巨兽倒下。剩下的敌人陷入慌乱。", duration = 2.5 } },
        }
    end

    ---@type table
    local mapDef = {
        Meta = {
            missionId = missionId,
            name = "自由混战",
            spawn = spawnW,
            collapseTime = 1200,
            levelCap = 30,
            rescueTotal = 0,
            followers = config.followerIds or {},   -- 剧情随从带入混战（评级用）
            openingDialog = nil,
            nextMission = nil,
            maxRelicTier = 99,
            rewards = { stardust = 100, fragments = {} },
            mode = "arena",
            arenaSeed = seed,
            terrainParams = terrainParams,
            terrainArchetype = terrainArchetype,
            terrainSize = config.terrainSize,
            startLevel = config.startLevel,   -- 可选：高等级演练直接指定起始等级
        },
        Victory = { type = "kill_all", reason = "kill_all" },
        Dialogs = {},
        Quest = {
            id = "q_" .. missionId, name = "自由混战",
            objectives = { { id = "obj_clear", type = "kill", desc = "肃清所有敌对势力", count = #enemies } },
        },
        Hidden = {},
        Enemies = enemies,
        Interactables = interactables,
        Triggers = triggers,
        Shops = shops,
    }
    return mapDef
end

return ArenaGenerator
