-- ============================================================================
-- m02 · 无声的林地（MapDef）
--
-- 对应 docs/campaign/CAMPAIGN_01_SCRIPT_M01_M03.md 第 2 节。
-- 本章重点：野生树精（wild，不主动攻击；杀任一只则隐藏目标失败）、
--          救萤引来猎人、林母三阶段 Boss（触发器编排）。
-- ============================================================================

local Art = require("Game.Data.Art")
local TerrainCampaign = require("Game.Battle.TerrainCampaign")

local M02 = {}

---@param ... {speaker: string, text: string}[]
---@return {speaker: string, text: string}[]
local function Cat(...)
    local out = {}
    for i = 1, select("#", ...) do
        for _, line in ipairs(select(i, ...)) do
            out[#out + 1] = line
        end
    end
    return out
end

-- ---------------------------------------------------------------------------
-- 元信息
-- ---------------------------------------------------------------------------

---@type MapMeta
M02.Meta = {
    missionId = "m02_silent_wood",
    name = "无声的林地",
    spawn = Vector3(0, 0, 22),
    collapseTime = 720,
    levelCap = 6,
    clearExp = 200,
    rescueTotal = 0,
    followers = { "ash_militia" },
    openingDialog = "d_m02_open",
    hearthInterlude = true,
    nextMission = "m03_deep_mine",
    maxRelicTier = 1,
    rewards = { stardust = 80, fragments = { [1] = 5 }, relicUnlock = { "forest_whisper" } },
    terrainParams = TerrainCampaign.Merge("m02_silent_wood", 48, {
        seed = 202,
        amplitude = 16.0,
        flatten = {
            { x = 0, z = 22, radius = 4.0 },    -- spawn
            { x = 0, z = 18, radius = 4.0 },    -- 林缘廊
            { x = 22, z = 16, radius = 4.5 },   -- 营火平原
            { x = 26, z = -8, radius = 4.0 },  -- 根脉廊
            { x = 30, z = -16, radius = 4.5 }, -- 林心祭坛
        },
    }),
}

-- ---------------------------------------------------------------------------
-- 胜利条件（取走林心）
-- ---------------------------------------------------------------------------

M02.Victory = {
    type = "custom",
    reason = "extract_heart",
    questProgress = nil,
}

-- ---------------------------------------------------------------------------
-- 对话
-- ---------------------------------------------------------------------------

M02.Dialogs = {
    d_m02_open = {
        { speaker = "", text = "炼钢村的火石交进炉子。炉火跳了一下，又暗下去。" },
        { speaker = "", text = "共鸣没给他歇脚的余地。下一层是林子，鸟不叫，虫不鸣。" },
        { speaker = "", text = "祭坛里长着「林心」，跳得像第二颗太阳。整片树海的根连在它上面。" },
        { speaker = "", text = "林边猎人架着火。火上烤的不是野兽。" },
        { speaker = "", text = "树精睁着眼看他，手没动。他也没动。" },
    },
    d_m02_treants = {
        { speaker = "", text = "那些树……在看我。" },
        { speaker = "", text = "它们没有动。" },
    },
    d_m02_camp = {
        { speaker = "骑士", text = "……人。" },
        { speaker = "", text = "他们在烤火。" },
        { speaker = "", text = "火上烤的东西，不是动物。" },
    },
    d_m02_ying = {
        { speaker = "萤", text = "……谁在那边？" },
        { speaker = "骑士", text = "过路的。别出声。" },
        { speaker = "萤", text = "绳子勒着喉。嗓子像塞了灰。" },
        { speaker = "骑士", text = "刀在。别怕。" },
    },
    d_m02_ying_confirm = {
        { speaker = "萤", text = "嗓子还是哑的。" },
        { speaker = "骑士", text = "走。营地里的猎人会追。" },
    },
    d_m02_captives = {
        { speaker = "俘虏", text = "……谁在那里？" },
        { speaker = "骑士", text = "过路的。别喊。" },
        { speaker = "俘虏", text = "别走……他们会听见。" },
        { speaker = "骑士", text = "忍住。我砍绳。" },
    },
    d_m02_captives_confirm = {
        { speaker = "俘虏", text = "走——快走！" },
        { speaker = "", text = "营地方向，脚步乱了。" },
    },
    d_m02_heart = {
        { speaker = "", text = "那是……心脏？" },
        { speaker = "", text = "它在跳。" },
        { speaker = "", text = "整片林子的根，都连在它身上。" },
    },
    d_m02_mother = {
        { speaker = "林母", text = "……你也要拿。" },
        { speaker = "林母", text = "每一个来的人都这么说。拿完就走。" },
        { speaker = "林母", text = "树不认人以后，你也别想再回来。" },
    },
    d_m02_mother_merciful = {
        { speaker = "林母", text = "你身上没有我孩子的血。" },
        { speaker = "林母", text = "拿走吧。反正也活不长了。" },
    },
    d_m02_mother_wrath = {
        { speaker = "林母", text = "你也一样！" },
        { speaker = "林母", text = "你也会被拿走！" },
    },
    d_m02_extract = {
        { speaker = "", text = "很暖。" },
        { speaker = "", text = "暖得让人想哭。" },
    },
}

-- ---------------------------------------------------------------------------
-- 敌人
-- ---------------------------------------------------------------------------

---@type EnemyDef[]
M02.Enemies = {
    -- 树精林地：wild 阵营 + defensive（不主动攻击，被攻击才反击）
    { enemyId = "treant", pos = Vector3(-26, 0, 18) },
    { enemyId = "treant", pos = Vector3(-30, 0, 10) },
    { enemyId = "treant", pos = Vector3(-22, 0, 8) },

    -- 猎人营地
    { enemyId = "hunter", pos = Vector3(20, 0, 16) },
    { enemyId = "hunter_outrider", pos = Vector3(24, 0, 20) },
    { enemyId = "hunter", pos = Vector3(18, 0, 22) },
    { enemyId = "hunter", pos = Vector3(26, 0, 12) },
}

-- 敌人模板（触发器生成用）
local SPROUT = {
    name = "林母幼芽", faction = "hostile_a", tag = "sprout",
    maxHp = 140, atk = 14, armor = 10, mr = 5, gold = 5, level = 2,
    moveSpeed = 4.2, atkRange = 2.2, scale = 1.0,
}

local FOREST_MOTHER = {
    name = "林母", faction = "hostile_a", tag = "boss",
    maxHp = 1600, atk = 55, armor = 45, mr = 30,
    atkSpeed = 0.8, moveSpeed = 3.2, atkRange = 3.2,
    gold = 200, level = 4, scale = 2.2, aggroRange = 16, leashRange = 40,
    art = Art.Enemies.treant,
}

-- ---------------------------------------------------------------------------
-- 可交互物
-- ---------------------------------------------------------------------------

---@type InteractableDef[]
M02.Interactables = {
    {
        id = "npc_ying", kind = "npc",
        pos = Vector3(22, 0, 10), label = "萤",
        dialogId = "d_m02_ying",
        rescueChoice = "救下她",
        rescueDeclineLabel = "先别节外生枝",
        rescueConfirmDialog = "d_m02_ying_confirm",
        onDialog = {
            joinFollower = "ying",
            setFlag = "ying_rescued",
            trigger = "t_ying_after",
        },
    },
    {
        id = "npc_captives", kind = "npc",
        pos = Vector3(29, 0, 25), label = "被吊的俘虏",
        dialogId = "d_m02_captives",
        rescueChoice = "放下他们",
        rescueDeclineLabel = "撒手",
        rescueConfirmDialog = "d_m02_captives_confirm",
        onDialog = {
            setFlag = "captives_saved",
            trigger = "t_captives_after",
        },
    },
    {
        id = "forest_heart", kind = "lever",
        pos = Vector3(30, 0, -18), label = "林心",
        triggerId = "t_extract_heart", actionLabel = "取走林心",
        locked = true,
    },
}

-- ---------------------------------------------------------------------------
-- 任务与隐藏目标
-- ---------------------------------------------------------------------------

M02.Quest = {
    id = "q_m02",
    name = "无声的林地",
    brief = "祭坛上的「林心」是此行的目标：击败林母，取走它，整片林子会随之死去。营火边吊着萤；树精睁着眼，没动手。",
    objectives = {
        { id = "obj_heart", type = "collect", desc = "在祭坛击败林母，取走林心", count = 1 },
    },
}

---@type HiddenObjective[]
M02.Hidden = {
    {
        id = "h_m02_spare_treants",
        name = "林子的沉默",
        desc = "一只树精都没有伤害",
        revealOnResult = true,
        hint = "树精盯着来人，始终没有动。",
        setFlag = "perfect_m02",
        -- 「没做什么」类条件：胜利结算时统一判定
        condition = { type = "killCountMax", tag = "treant", max = 0, checkAt = "victory" },
        onComplete = { setFlag = "spared_treants" },
    },
}

-- ---------------------------------------------------------------------------
-- 触发器
-- ---------------------------------------------------------------------------

---@type TriggerDef[]
-- 开场走 Meta.openingDialog，不再用 t_open 重播一遍。
M02.Triggers = {
    -- 崩塌旁白。collapseTime = 720；onTimer.delay 是载入后的秒数。
    -- 剩余约 75% / 50% / 25% → 180 / 360 / 540。归零句 delay = 720，由失败帧补一次计时才播得到。
    {
        id = "t_collapse_leaf", on = "onTimer", params = { delay = 180.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "叶先干在枝上。风过的时候，没有一声响。", duration = 3.5 } },
    },
    {
        id = "t_collapse_bark", on = "onTimer", params = { delay = 360.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "树皮裂开，里面发白。踩下去，苔像一层灰。", duration = 3.5 } },
    },
    {
        id = "t_collapse_edge", on = "onTimer", params = { delay = 540.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "林缘往回收。雾后面的树，已经站不成林。", duration = 3.5 } },
    },
    {
        id = "t_collapse_close", on = "onTimer", params = { delay = 720.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "林子枯透了。鸟落下来，找不到枝。", duration = 3.5 } },
    },
    {
        id = "t_silence", on = "onTimer", params = { delay = 10.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "连自己的脚步声都听不见。", duration = 2.5 } },
    },
    {
        id = "t_treants_watch", on = "onEnterRegion",
        params = { x = -24, z = 14, radius = 9 }, once = true,
        actions = {
            { type = "dialogue", lines = M02.Dialogs.d_m02_treants },
            { type = "setFlag", flag = "treants_aware", value = true },
        },
    },
    {
        id = "t_camp", on = "onEnterRegion",
        params = { x = 22, z = 18, radius = 8 }, once = true,
        actions = { { type = "dialogue", lines = M02.Dialogs.d_m02_camp } },
    },

    -- 救萤 / 救俘虏同意后刷猎人（代价由 onDialog.trigger 拉起）
    {
        id = "t_ying_after", on = "onInteract", params = { interactId = "npc_ying" }, once = true,
        actions = {
            { type = "spawnUnit", def = { enemyId = "hunter" }, count = 4, aroundPlayer = true },
            { type = "subtitle", text = "绳子一松，林子里就有人拔刀。", duration = 3.0 },
        },
    },
    {
        id = "t_captives_after", on = "onInteract", params = { interactId = "npc_captives" }, once = true,
        actions = {
            { type = "spawnUnit", def = { enemyId = "hunter" }, count = 2, aroundPlayer = true },
            { type = "subtitle", text = "两个猎人从雾里钻出来。", duration = 2.5 },
        },
    },

    -- 林心：进入区域 → 林母登场
    {
        id = "t_heart_found", on = "onEnterRegion",
        params = { x = 30, z = -18, radius = 7 }, once = true,
        actions = {
            { type = "dialogue", lines = Cat(M02.Dialogs.d_m02_heart, M02.Dialogs.d_m02_mother) },
            { type = "spawnUnit", def = FOREST_MOTHER, count = 1, x = 30, z = -12 },
            { type = "subtitle", text = "林母还在。林心不会让人碰。", duration = 3.0 },
        },
    },

    -- 林母三阶段（数据编排，Boss 无内置阶段机）
    {
        id = "t_fm_p2", on = "onHpBelow",
        params = { unit = "林母", pct = 0.75 }, once = true,
        actions = {
            { type = "subtitle", text = "林母：孩子们，起来。", duration = 2.5 },
            { type = "spawnUnit", def = SPROUT, count = 3, atUnit = "林母" },
        },
    },
    {
        id = "t_fm_p3", on = "onHpBelow",
        params = { unit = "林母", pct = 0.50 }, once = true,
        actions = {
            { type = "subtitle", text = "林母：你们拿走的，是我们的根。", duration = 2.5 },
            { type = "applyBuff", unit = "林母", buffId = "root_aura" },
            { type = "spawnUnit", def = SPROUT, count = 3, atUnit = "林母" },
        },
    },
    {
        id = "t_fm_p4", on = "onHpBelow",
        params = { unit = "林母", pct = 0.25 }, once = true,
        actions = {
            { type = "subtitle", text = "林母：……你们迟早也会被拿走。", duration = 2.5 },
            { type = "applyBuff", unit = "林母", buffId = "enrage" },
        },
    },
    {
        -- 林母死亡·怜悯：本局未伤害树精（与胜利时 spared_treants 口径一致）
        id = "t_fm_death_merciful", on = "onUnitDeath",
        params = { unit = "林母", requiresTagKillMax = { tag = "treant", max = 0 } },
        once = true,
        actions = {
            { type = "dialogue", lines = M02.Dialogs.d_m02_mother_merciful },
            { type = "unlock", ids = { "forest_heart" } },
            { type = "subtitle", text = "林母倒下了。祭坛上的林心还在跳。", duration = 3.0 },
        },
    },
    {
        -- 林母死亡·愤怒：本局伤害过任一只树精
        id = "t_fm_death_wrath", on = "onUnitDeath",
        params = { unit = "林母", requiresTagKillMin = { tag = "treant", min = 1 } },
        once = true,
        actions = {
            { type = "dialogue", lines = M02.Dialogs.d_m02_mother_wrath },
            { type = "spawnUnit", def = { enemyId = "treant" }, count = 5, aroundPlayer = true },
            { type = "unlock", ids = { "forest_heart" } },
            { type = "subtitle", text = "林子里又有东西站起来了。", duration = 3.0 },
        },
    },

    -- 取走林心 → 任务推进 + 胜利
    {
        id = "t_extract_heart", on = "onInteract", params = { interactId = "forest_heart" }, once = true,
        actions = {
            { type = "hastenCollapse" },
            { type = "dialogue", lines = M02.Dialogs.d_m02_extract },
            { type = "questProgress", objType = "collect", count = 1 },
            { type = "victory", reason = "extract_heart" },
        },
    },
}

return M02
