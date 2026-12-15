-- ============================================================================
-- m03 · 深处矿脉（MapDef）
--
-- 对应 docs/campaign/CAMPAIGN_01_SCRIPT_M01_M03.md 第 3 节。
-- 本章重点：短视野（fogRadius 8 + 火把）、被动矿工幽灵（wild passive）、
--          4 枚吊坠与祭坛、矿壁切口（完美结局硬前提）、熔核兽三阶段。
-- ============================================================================

local Art = require("Game.Data.Art")
local TerrainCampaign = require("Game.Battle.TerrainCampaign")

local M03 = {}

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
M03.Meta = {
    missionId = "m03_deep_mine",
    name = "深处矿脉",
    spawn = Vector3(0, 0, 32),
    collapseTime = 900,
    levelCap = 8,
    clearExp = 1500,
    rescueTotal = 0,
    followers = { "ash_militia" },
    openingDialog = "d_m03_open",
    nextMission = "m04_castle",
    fogRadius = 8,              -- 洞内视野极短（缺省 12）
    maxRelicTier = 2,
    rewards = { stardust = 100, fragments = { [1] = 6 }, relicUnlock = { "miner_resonance" } },
    terrainParams = TerrainCampaign.Merge("m03_deep_mine", 48, {
        seed = 303,
        amplitude = 20.0,
        flatten = {
            { x = 0, z = 32, radius = 4.0 },   -- spawn 洞口
            { x = 4, z = 27, radius = 3.5 },   -- 矿口商店
            { x = 2, z = 14, radius = 4.0 },   -- 主巷道
            { x = 12, z = 8, radius = 3.5 },
            { x = -18, z = 6, radius = 3.5 },  -- 塌方左支
            { x = 0, z = -24, radius = 5.0 },  -- Boss 腔
            { x = -18, z = -24, radius = 3.0 }, -- 矿壁切口
            { x = 10, z = -12, radius = 3.5 }, -- 祭坛台阶
        },
    }),
}

M03.Victory = {
    type = "custom",
    reason = "extract_ember",
    questProgress = nil,
}

-- ---------------------------------------------------------------------------
-- 对话
-- ---------------------------------------------------------------------------

M03.Dialogs = {
    d_m03_open = {
        { speaker = "", text = "林心的暖还贴在掌心，共鸣又推了一把。" },
        { speaker = "", text = "矿洞口一块木牌：「深处有光。别去。」字痕新得发脆。" },
        { speaker = "", text = "底下要的是地心余烬，在熔核兽肚里，主矿脉最烫的那一格。" },
        { speaker = "", text = "商人卖火把。有光招东西，没光先摔死。" },
        { speaker = "", text = "幽灵还在挖。挖的矿早没了。岔路那边有人喊。" },
    },
    d_m03_shop = {
        { speaker = "商人", text = "没见过这张脸。矿口的行商，再烫也得卖火把。" },
        { speaker = "骑士", text = "洞口都是幽灵。火为什么不烧你？" },
        { speaker = "商人", text = "火吞的是还在挖的人。我早就不挖了。" },
        { speaker = "商人", text = "幽灵认错门，从我身边走过去——不伤我。所以你还能跟我买灯。" },
    },
    d_m03_ghost = {
        { speaker = "", text = "他们在挖。" },
        { speaker = "", text = "一直在挖。" },
        { speaker = "", text = "可这里已经没有矿了。" },
    },
    d_m03_pendant = {
        { speaker = "", text = "一枚吊坠。" },
        { speaker = "", text = "上面刻着一个名字。" },
        { speaker = "", text = "「……给我的女儿。」" },
    },
    d_m03_ghost_rest = {
        { speaker = "幽灵", text = "……我的。" },
        { speaker = "幽灵", text = "她应该……长大了。" },
        { speaker = "", text = "剩下的幽灵也停了。他们看着洞口，然后一起走了。" },
    },
    d_m03_ghost_last = {
        { speaker = "幽灵", text = "我的那份……不用了。" },
        { speaker = "幽灵", text = "我没有女儿。这枚，是我自己的。" },
        { speaker = "幽灵", text = "你拿着。……如果你见到不肯走的人，给他们看这个。" },
        { speaker = "幽灵", text = "告诉他们，矿里的人，先走了。" },
        { speaker = "骑士", text = "我带着。若再遇见不肯走的人，给他们看。" },
    },
    d_m03_altar_intro = {
        { speaker = "", text = "石台上磨出四道浅凹。" },
        { speaker = "", text = "幽灵围着它转，像在等谁把东西放回去。" },
        { speaker = "骑士", text = "找齐了就还。找不齐，也不装没看见。" },
    },
    d_m03_altar_need = {
        { speaker = "", text = "凹痕是空的。" },
        { speaker = "骑士", text = "矿道里还有没捡回来的吊坠。" },
        { speaker = "骑士", text = "集齐了再来。别让他们对着空台挖一辈子。" },
    },
    d_m03_altar_offer = {
        { speaker = "骑士", text = "四枚都在这儿。" },
        { speaker = "骑士", text = "这是他们认得的记号。" },
        { speaker = "", text = "我把吊坠摆上石台。" },
    },
    d_m03_dark = {
        { speaker = "", text = "什么都看不见。" },
        { speaker = "", text = "我听见呼吸声。" },
        { speaker = "", text = "不是我的。" },
    },
    d_m03_collapse = {
        { speaker = "", text = "左边巷道塌了。砖缝里有人在喊。" },
        { speaker = "", text = "右边主脉还有光。岔路只容得下一边。" },
    },
    d_m03_collapse_plea = {
        { speaker = "矿工", text = "有人吗！我们被埋了！" },
        { speaker = "矿工", text = "左边只有我们……右边还能通主脉。" },
        { speaker = "骑士", text = "我听见了。先挖。" },
    },
    d_m03_collapse_confirm = {
        { speaker = "矿工", text = "谢谢你……我们以为没人会来。" },
        { speaker = "矿工", text = "别往更深走——那里有东西在喘气。" },
        { speaker = "骑士", text = "爬出来。我没法保证右边还亮多久。" },
    },
    d_m03_boss = {
        { speaker = "", text = "它曾经是矿工。" },
        { speaker = "", text = "现在它只是……热。" },
        { speaker = "", text = "它看着我的眼神，像在求救。" },
    },
    d_m03_cut = {
        { speaker = "", text = "石头上这道口子太直。指腹贴上去，凉得不像崩出来的。" },
    },
    d_m03_extract = {
        { speaker = "", text = "熔核兽倒下之后，那簇火还在岩心里跳。" },
        { speaker = "骑士", text = "炉子等着这簇火。我伸手。" },
        { speaker = "", text = "掌心一烫。矿道里的气立刻紧了一圈。" },
    },
    d_m03_aftermath = {
        { speaker = "法师", text = "哪来的？先别碰。让我看。" },
        { speaker = "法师", text = "是切开的。有人从这里取走了一块。" },
        { speaker = "法师", text = "我要跟你回去。看看回廊的炉子。" },
        { speaker = "骑士", text = "跟我走。炉子在回廊，不在这面墙上。" },
    },
}

-- ---------------------------------------------------------------------------
-- 敌人
-- ---------------------------------------------------------------------------

---@type EnemyDef[]
M03.Enemies = {
    -- 矿工幽灵：wild + passive（不主动攻击，只有被攻击才反击）
    { enemyId = "miner_ghost", pos = Vector3(14, 0, 6) },
    { enemyId = "miner_ghost_foreman", pos = Vector3(18, 0, 10) },
    { enemyId = "miner_ghost", pos = Vector3(22, 0, 4) },
    { enemyId = "miner_ghost", pos = Vector3(16, 0, 14) },
}

local MOLTEN_CORE = {
    name = "熔核兽", faction = "hostile_a", tag = "boss",
    maxHp = 2200, atk = 60, armor = 80, mr = 20,
    atkSpeed = 0.7, moveSpeed = 3.0, atkRange = 3.2,
    gold = 250, level = 5, scale = 2.4, aggroRange = 16, leashRange = 40,
    art = Art.Enemies.miner_ghost_foreman,
}

-- ---------------------------------------------------------------------------
-- 可交互物
-- ---------------------------------------------------------------------------

---@type InteractableDef[]
M03.Interactables = {
    {
        id = "miner_merchant", kind = "shop",
        pos = Vector3(4, 0, 27), label = "矿工商人",
        shopId = "shop_miner", dialogBeforeShop = "d_m03_shop",
    },
    -- 4 枚吊坠（散落）
    { id = "pendant_1", kind = "pickup", pos = Vector3(-6, 0, 10),
      label = "矿工吊坠", itemId = "miner_pendant" },
    { id = "pendant_2", kind = "pickup", pos = Vector3(-16, 0, 2),
      label = "矿工吊坠", itemId = "miner_pendant" },
    { id = "pendant_3", kind = "pickup", pos = Vector3(20, 0, 14),
      label = "矿工吊坠", itemId = "miner_pendant" },
    { id = "pendant_4", kind = "pickup", pos = Vector3(8, 0, -4),
      label = "矿工吊坠", itemId = "miner_pendant" },

    -- 矿工钱袋：m03 本图金币来源（支撑火把/药剂的取舍）
    { id = "gold_cache_1", kind = "pickup", pos = Vector3(-10, 0, 18),
      label = "矿工钱袋", gold = 25 },
    { id = "gold_cache_2", kind = "pickup", pos = Vector3(16, 0, -8),
      label = "矿工钱袋", gold = 25 },
    { id = "gold_cache_3", kind = "pickup", pos = Vector3(-24, 0, -16),
      label = "矿工钱袋", gold = 25 },

    -- 幽灵祭坛：需集齐 4 枚吊坠
    {
        id = "ghost_altar", kind = "lever",
        pos = Vector3(10, 0, -12), label = "幽灵祭坛",
        triggerId = "t_ghost_rest", actionLabel = "交还吊坠",
        requiresItem = { itemId = "miner_pendant", count = 4 },
        dialogIdNoItem = "d_m03_altar_need",
        dialogBeforeTrigger = "d_m03_altar_offer",
    },

    -- 塌方岔路（救人只记 flag，不计 rescueTotal）
    {
        id = "collapse", kind = "npc",
        pos = Vector3(-22, 0, 8), label = "塌方的巷道",
        dialogId = "d_m03_collapse_plea",
        rescueChoice = "清理碎石",
        rescueDeclineLabel = "先走主路",
        rescueConfirmDialog = "d_m03_collapse_confirm",
        onDialog = {
            setFlag = "miners_saved",
            trigger = "t_collapse_rescued",
        },
    },

    -- 地心余烬（Boss 死后解锁）
    {
        id = "deep_ember", kind = "lever",
        pos = Vector3(0, 0, -30), label = "地心余烬",
        triggerId = "t_extract_ember", actionLabel = "取走余烬",
        locked = true,
    },

    -- 矿壁切口：完美结局硬前提，完全靠玩家发现
    {
        id = "the_cut", kind = "lever",
        pos = Vector3(-20, 0, -26), label = "矿壁切口",
        triggerId = "t_the_cut", actionLabel = "查看切口",
    },
}

-- ---------------------------------------------------------------------------
-- 任务与隐藏目标
-- ---------------------------------------------------------------------------

M03.Quest = {
    id = "q_m03",
    name = "深处矿脉",
    brief = "这一层要的是熔核兽肚里的「地心余烬」。塌方岔路左边呼救，右边通主脉。幽灵还在挖不存在的矿；矿壁上那道整齐的切口，像是谁先来过。",
    objectives = {
        { id = "obj_ember", type = "collect", desc = "击败熔核兽，取走地心余烬", count = 1 },
    },
}

---@type HiddenObjective[]
M03.Hidden = {
    {
        id = "h_m03_ghost_rest",
        name = "不该挖的东西",
        desc = "让矿工幽灵安息",
        revealOnResult = true,
        hint = "石台边的凹痕一直在等吊坠。",
        setFlag = "perfect_m03_ghost",
        revealOn = { type = "onKillCount", tag = "ghost", count = 1 },
        condition = { type = "inspect", objectId = "ghost_altar" },
    },
    {
        id = "h_m03_the_cut",
        name = "有人来过",
        desc = "查看矿壁上的切口",
        revealOnResult = true,
        hint = "矿壁上有光透出来。",
        setFlag = "perfect_m03_cut",
        revealOn = { type = "never" },
        condition = { type = "inspect", objectId = "the_cut" },
    },
}

-- ---------------------------------------------------------------------------
-- 触发器
-- ---------------------------------------------------------------------------

---@type TriggerDef[]
-- 开场走 Meta.openingDialog，不再用 t_open 重播一遍。
M03.Triggers = {
    -- 崩塌旁白。collapseTime = 900；onTimer.delay 是载入后的秒数。
    -- 剩余约 75% / 50% / 25% → 225 / 450 / 675。归零句 delay = 900，由失败帧补一次计时才播得到。
    {
        id = "t_collapse_sweat", on = "onTimer", params = { delay = 225.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "巷壁开始出汗。水珠落在石上，马上就干。", duration = 3.5 } },
    },
    {
        id = "t_collapse_breath", on = "onTimer", params = { delay = 450.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "热从脚底板往上爬。灯前的气，白一下，又红一下。", duration = 3.5 } },
    },
    {
        id = "t_collapse_shaft", on = "onTimer", params = { delay = 675.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "矿道在身后收口。刚走过的岔，糊成一块烫石。", duration = 3.5 } },
    },
    {
        id = "t_collapse_seal", on = "onTimer", params = { delay = 900.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "灯灭了。深处矿脉合进岩里，热还从缝里往外挤。", duration = 3.5 } },
    },
    {
        id = "t_dark", on = "onTimer", params = { delay = 20.0 }, once = true,
        actions = { { type = "dialogue", lines = M03.Dialogs.d_m03_dark } },
    },
    {
        id = "t_ghost_first", on = "onEnterRegion",
        params = { x = 18, z = 10, radius = 8 }, once = true,
        actions = {
            { type = "dialogue", lines = M03.Dialogs.d_m03_ghost },
            { type = "setFlag", flag = "ghosts_seen", value = true },
        },
    },
    {
        id = "t_ghost_altar", on = "onEnterRegion",
        params = { x = 10, z = -12, radius = 7 }, once = true,
        actions = {
            { type = "dialogue", lines = M03.Dialogs.d_m03_altar_intro },
            { type = "setFlag", flag = "altar_seen", value = true },
        },
    },
    {
        id = "t_collapse", on = "onEnterRegion",
        params = { x = -20, z = 10, radius = 7 }, once = true,
        actions = { { type = "dialogue", lines = M03.Dialogs.d_m03_collapse } },
    },
    {
        id = "t_collapse_rescued", on = "onInteract", params = { interactId = "collapse" }, once = true,
        actions = {
            { type = "subtitle", text = "塌方的缝里探出手。他们跌跌撞撞往亮处摸。", duration = 3.5 },
        },
    },

    -- 幽灵安息：交还 4 枚吊坠
    {
        id = "t_ghost_rest", on = "onInteract", params = { interactId = "ghost_altar" }, once = true,
        actions = {
            { type = "takeItem", itemId = "miner_pendant", count = 4 },
            { type = "dialogue", lines = Cat(M03.Dialogs.d_m03_ghost_rest, M03.Dialogs.d_m03_ghost_last) },
            { type = "completeHidden", id = "h_m03_ghost_rest" },
            { type = "giveItem", itemId = "miner_pendant_keepsake" },
            { type = "setFlag", flag = "has_pendant_keepsake", value = true },
        },
    },

    -- 熔核兽登场
    {
        id = "t_boss_intro", on = "onEnterRegion",
        params = { x = 0, z = -24, radius = 9 }, once = true,
        actions = {
            { type = "dialogue", lines = M03.Dialogs.d_m03_boss },
            { type = "spawnUnit", def = MOLTEN_CORE, count = 1, x = 0, z = -24 },
        },
    },
    {
        id = "t_mc_p2", on = "onHpBelow",
        params = { unit = "熔核兽", pct = 0.50 }, once = true,
        actions = {
            { type = "subtitle", text = "熔核兽：……热。", duration = 2.5 },
            { type = "applyBuff", unit = "熔核兽", buffId = "flame_absorb" },
        },
    },
    {
        id = "t_mc_p3", on = "onHpBelow",
        params = { unit = "熔核兽", pct = 0.25 }, once = true,
        actions = {
            { type = "subtitle", text = "熔核兽：……让……我……走……", duration = 2.5 },
            { type = "removeBuff", unit = "熔核兽", buffId = "flame_absorb" },
            { type = "applyBuff", unit = "熔核兽", buffId = "molten_rage" },
        },
    },
    {
        id = "t_mc_death", on = "onUnitDeath", params = { unit = "熔核兽" }, once = true,
        actions = {
            { type = "unlock", ids = { "deep_ember" } },
            { type = "subtitle", text = "它倒下了。没有嘶吼，只有一声叹息。", duration = 3.0 },
        },
    },

    -- 矿壁切口（隐藏目标 + 剧情真相）
    {
        id = "t_the_cut", on = "onInteract", params = { interactId = "the_cut" }, once = true,
        actions = {
            { type = "dialogue", lines = Cat(M03.Dialogs.d_m03_cut, M03.Dialogs.d_m03_aftermath) },
            { type = "completeHidden", id = "h_m03_the_cut" },
            { type = "setFlag", flag = "knows_the_cut", value = true },
        },
    },

    -- 取走地心余烬 → 胜利
    {
        id = "t_extract_ember", on = "onInteract", params = { interactId = "deep_ember" }, once = true,
        actions = {
            { type = "hastenCollapse" },
            { type = "dialogue", lines = M03.Dialogs.d_m03_extract },
            { type = "questProgress", objType = "collect", count = 1 },
            { type = "victory", reason = "extract_ember" },
        },
    },
}

return M03
