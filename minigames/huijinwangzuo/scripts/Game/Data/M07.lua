-- ============================================================================
-- m07 · 回廊裂隙（MapDef）
--
-- 对应 docs/campaign/CAMPAIGN_01.md 6.8。回廊防守：虚空裂隙、难民护送、虚空之核。
-- 三条街区按区域防守，击碎虚空之核为胜利条件。
-- ============================================================================

local TerrainCampaign = require("Game.Battle.TerrainCampaign")

local M07 = {}

---@type MapMeta
M07.Meta = {
    missionId = "m07_corridor_rift",
    name = "回廊裂隙",
    spawn = Vector3(0, 0, 16),
    collapseTime = 900,
    levelCap = 15,
    clearExp = 300,
    rescueTotal = 6,
    followers = {},
    openingDialog = "d_m07_open",
    nextMission = "m08_memory_sea",
    fogRadius = 10,
    zoneAllLostGrace = 5.0,
    maxRelicTier = 3,
    rewards = { stardust = 140, fragments = { [3] = 8 }, relicUnlock = { "rift_shard" } },
    terrainSize = { width = 40, height = 40, cell = 2.0 },
    terrainParams = TerrainCampaign.Merge("m07_corridor_rift", 40, {
        seed = 701,
        amplitude = 17.0,
        flatten = {
            { x = 0, z = 16, radius = 4.0 },   -- spawn 广场
            { x = 8, z = 12, radius = 3.5 },   -- 回廊补给
            { x = 0, z = 8, radius = 3.5 },    -- 北街口袋
            { x = 14, z = 0, radius = 3.5 },   -- 东街
            { x = -14, z = 0, radius = 3.5 },  -- 西街
            { x = 0, z = -18, radius = 4.5 },  -- 虚空之核
        },
    }),
}

M07.Victory = {
    type = "custom",
    reason = "seal_rift",
    questProgress = nil,
}

--- 见面段在三条沙海回响之前。无沙海取舍时，默认见面也先走这一段。
local DAUGHTER_MEET = {
    { speaker = "女孩", text = "我是商队首领的女儿。货队把我留在回廊，说沙海走完就回来接。" },
    { speaker = "女孩", text = "货没有回来。裂缝开在自家门口，我出不去，只能站在风里看进来的人。" },
    { speaker = "", text = "她的眼睛在找，像在沙暴里认一张脸。" },
    { speaker = "骑士", text = "你在等从沙海回来的人。" },
}

---@param head {speaker: string, text: string}[]
---@param tail {speaker: string, text: string}[]
---@return {speaker: string, text: string}[]
local function Cat(head, tail)
    local out = {}
    for _, line in ipairs(head) do
        out[#out + 1] = line
    end
    for _, line in ipairs(tail) do
        out[#out + 1] = line
    end
    return out
end

M07.Dialogs = {
    d_m07_open = {
        { speaker = "", text = "回廊自己在裂。这一次不用下潜。" },
        { speaker = "", text = "三条街口都要有人站住。裂缝里的东西不让路。" },
        { speaker = "", text = "深处那颗虚空之核在胀。它碎了，裂缝才合。" },
    },
    d_m07_shop = {
        { speaker = "商人", text = "新面孔。裂缝开得太大，摊子都挪到这边了。" },
        { speaker = "骑士", text = "你家门口在漏虚空。你还卖？" },
        { speaker = "商人", text = "不卖，人就散了。散了，更难守住街。" },
        { speaker = "商人", text = "灯、药。价照旧。" },
    },
    d_m07_refugee = {
        { speaker = "难民", text = "哪边的？……我们跑不动了。" },
        { speaker = "骑士", text = "过路。" },
        { speaker = "难民", text = "但你要是走，我们还能再跑一段。" },
        { speaker = "骑士", text = "别急。裂隙风一停，我就带你们穿过去。" },
    },
    d_m07_refugee_confirm = {
        { speaker = "难民", text = "……好。我们跟你。" },
        { speaker = "骑士", text = "贴墙走。别看裂缝里太久。" },
    },
    d_m07_rift = {
        { speaker = "", text = "裂缝在变大。" },
        { speaker = "", text = "有东西从里面往外爬。" },
    },
    d_m07_core = {
        { speaker = "", text = "虚空之核没有形状。" },
        { speaker = "", text = "看久了，会想起自己忘了什么。" },
    },
    d_m07_seal = {
        { speaker = "", text = "裂缝合上了。" },
        { speaker = "", text = "回廊还在。" },
        { speaker = "", text = "但墙上的痕迹留下了。" },
    },
    d_m07_daughter_default = Cat(DAUGHTER_MEET, {
        { speaker = "女孩", text = "你是从沙海回来的拾烬者吗？" },
        { speaker = "女孩", text = "我爸爸胸口有一簇火。我不知道它还在不在他身上。" },
        { speaker = "", text = "她看着我，像在等一个名字。沙海的事，我没有说完。" },
    }),
    d_m07_daughter_all = Cat(DAUGHTER_MEET, {
        { speaker = "女孩", text = "我爸爸在沙海。" },
        { speaker = "女孩", text = "他胸口有光。" },
        { speaker = "女孩", text = "你把它拿走了。" },
        { speaker = "", text = "她没有哭。她只是记住了我。" },
    }),
    d_m07_daughter_half = Cat(DAUGHTER_MEET, {
        { speaker = "女孩", text = "爸爸说，剩下的留给别人。" },
        { speaker = "", text = "她低下头，没有再问。" },
    }),
    d_m07_daughter_share = Cat(DAUGHTER_MEET, {
        { speaker = "女孩", text = "我爸爸说，有个拾烬者救了他。" },
        { speaker = "女孩", text = "那个人是你吗？" },
        { speaker = "", text = "她笑了。我不知道该怎么回答。" },
    }),
}

---@type ZoneDef[]
M07.Zones = {
    { id = "zone_north", name = "北侧回廊", pos = Vector3(0, 0, 8), radius = 6.0,
      captureTime = 5.0, restoreTime = 3.0,
      onLostSpawn = { enemyId = "void_crawler", count = 2 } },
    { id = "zone_east", name = "东侧裂隙", pos = Vector3(16, 0, -4), radius = 6.0,
      captureTime = 5.0, restoreTime = 3.0,
      onLostSpawn = { enemyId = "void_crawler", count = 2 } },
    { id = "zone_west", name = "西侧门廊", pos = Vector3(-16, 0, -4), radius = 6.0,
      captureTime = 5.0, restoreTime = 3.0,
      onLostSpawn = { enemyId = "void_crawler", count = 2 } },
}

---@type EnemyDef[]
M07.Enemies = {
    { enemyId = "void_crawler", pos = Vector3(-16, 0, 3) },
    { enemyId = "void_crawler", pos = Vector3(16, 0, 3) },
    { enemyId = "void_crawler", pos = Vector3(0, 0, 15) },
    { enemyId = "void_crawler", pos = Vector3(-10, 0, -8) },
    { enemyId = "void_crawler", pos = Vector3(10, 0, -8) },
    { enemyId = "void_seer", pos = Vector3(-20, 0, -14) },
    { enemyId = "void_seer", pos = Vector3(20, 0, -14) },
    { enemyId = "void_seer", pos = Vector3(0, 0, -22) },
}

---@type InteractableDef[]
M07.Interactables = {
    { id = "corridor_shop", kind = "shop", pos = Vector3(8, 0, 12),
      label = "回廊补给", shopId = "shop_corridor", dialogBeforeShop = "d_m07_shop" },

    { id = "refugee_1", kind = "npc", pos = Vector3(-12, 0, 10), label = "难民",
      dialogId = "d_m07_refugee", rescue = true, carryFlag = "fate_corridor",
      rescueChoice = "带他穿过去", rescueDeclineLabel = "先守住这条街",
      rescueConfirmDialog = "d_m07_refugee_confirm" },
    { id = "refugee_2", kind = "npc", pos = Vector3(12, 0, 10), label = "难民",
      dialogId = "d_m07_refugee", rescue = true, carryFlag = "fate_corridor",
      rescueChoice = "带他穿过去", rescueDeclineLabel = "东侧裂隙还在胀",
      rescueConfirmDialog = "d_m07_refugee_confirm" },
    { id = "refugee_3", kind = "npc", pos = Vector3(-20, 0, 0), label = "难民",
      dialogId = "d_m07_refugee", rescue = true, carryFlag = "fate_corridor",
      rescueChoice = "带他穿过去", rescueDeclineLabel = "稍后再来",
      rescueConfirmDialog = "d_m07_refugee_confirm" },
    { id = "refugee_4", kind = "npc", pos = Vector3(20, 0, 0), label = "难民",
      dialogId = "d_m07_refugee", rescue = true, carryFlag = "fate_corridor",
      rescueChoice = "带他穿过去", rescueDeclineLabel = "先护住北门",
      rescueConfirmDialog = "d_m07_refugee_confirm" },
    { id = "refugee_5", kind = "npc", pos = Vector3(-14, 0, -18), label = "难民",
      dialogId = "d_m07_refugee", rescue = true, carryFlag = "fate_corridor",
      rescueChoice = "带他穿过去", rescueDeclineLabel = "核心还没碎",
      rescueConfirmDialog = "d_m07_refugee_confirm" },
    { id = "refugee_6", kind = "npc", pos = Vector3(14, 0, -18), label = "难民",
      dialogId = "d_m07_refugee", rescue = true, carryFlag = "fate_corridor",
      rescueChoice = "带他穿过去", rescueDeclineLabel = "裂隙风太猛",
      rescueConfirmDialog = "d_m07_refugee_confirm" },

    -- m05 商队首领的女儿：台词由 m05_choice 决定
    { id = "npc_caravan_daughter", kind = "npc", pos = Vector3(8, 0, 10),
      label = "商队首领的女儿",
      dialogId = "d_m07_daughter_default",
      dialogByFlag = {
          flag = "m05_choice",
          values = {
              all = "d_m07_daughter_all",
              half = "d_m07_daughter_half",
              share = "d_m07_daughter_share",
          },
          default = "d_m07_daughter_default",
      } },
}

M07.Quest = {
    id = "q_m07",
    name = "回廊裂隙",
    brief = "裂隙开在回廊自家门口。守住三条街区、搀扶跑不动的难民，击碎虚空之核；沙海商队首领的女儿若还活着，会出现在这夜的队列里。",
    objectives = {
        { id = "obj_seal", type = "collect", desc = "守住回廊并击碎虚空之核", count = 1 },
    },
}

---@type HiddenObjective[]
M07.Hidden = {
    {
        id = "h_m07_all_refugees",
        name = "这里是家",
        desc = "救下 6 名回廊难民",
        revealOnResult = true,
        hint = "他们跑不动了。",
        setFlag = "perfect_m07",
        condition = { type = "rescuedMin", count = 6 },
    },
    {
        id = "h_m07_hold_all",
        name = "寸土不让",
        desc = "在胜利时守住全部 3 个区域",
        revealOnResult = true,
        hint = "每一条街都得守住。",
        setFlag = "perfect_m07_hold",
        condition = { type = "zonesHeldMin", min = 3, checkAt = "victory" },
    },
}

---@type TriggerDef[]
-- 开场走 Meta.openingDialog，不再用 t_open 重播一遍。
M07.Triggers = {
    -- 崩塌旁白。collapseTime = 900；剩余约 75% / 50% / 25% → 225 / 450 / 675。归零句 delay = 900。
    {
        id = "t_collapse_seam", on = "onTimer", params = { delay = 225.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "墙缝又宽了一指。黑从缝里渗出来，不落地。", duration = 3.5 } },
    },
    {
        id = "t_collapse_echo", on = "onTimer", params = { delay = 450.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "回廊的回声短了。脚步还没落地，声音已经掉进缝里。", duration = 3.5 } },
    },
    {
        id = "t_collapse_ledge", on = "onTimer", params = { delay = 675.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "门廊往两边裂。脚下这块石，边缘已经悬空。", duration = 3.5 } },
    },
    {
        id = "t_collapse_tear", on = "onTimer", params = { delay = 900.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "裂隙把回廊撕开。北、东、西，不再连在同一条街上。", duration = 3.5 } },
    },
    { id = "t_rift", on = "onEnterRegion", params = { x = 0, z = -8, radius = 10 }, once = true,
      actions = { { type = "dialogue", lines = M07.Dialogs.d_m07_rift } } },
    { id = "t_daughter_seen", on = "onEnterRegion", params = { x = 8, z = 10, radius = 6 }, once = true,
      actions = { { type = "subtitle", text = "有个女孩一直盯着这边。", duration = 2.5 } } },

    { id = "t_wave_1", on = "onTimer", params = { delay = 18.0 }, once = true,
      actions = {
          { type = "subtitle", subtitleStyle = "env", text = "裂缝里爬出更多东西。北、东、西街口都不能空。", duration = 2.5 },
          { type = "spawnUnit", def = { enemyId = "void_crawler" }, count = 2, x = 0, z = 8 },
          { type = "spawnUnit", def = { enemyId = "void_crawler" }, count = 2, x = 16, z = -4 },
          { type = "spawnUnit", def = { enemyId = "void_crawler" }, count = 2, x = -16, z = -4 },
      } },
    { id = "t_wave_2", on = "onTimer", params = { delay = 36.0 }, once = true,
      actions = {
          { type = "subtitle", subtitleStyle = "env", text = "裂缝又挤出一截。后面跟着窥者。", duration = 2.5 },
          { type = "spawnUnit", def = { enemyId = "void_crawler" }, count = 3, x = 0, z = 8 },
          { type = "spawnUnit", def = { enemyId = "void_crawler" }, count = 3, x = 16, z = -4 },
          { type = "spawnUnit", def = { enemyId = "void_seer" }, count = 2, x = -16, z = -4 },
      } },

    { id = "t_boss_intro", on = "onTimer", params = { delay = 55.0 }, once = true,
      actions = {
          { type = "dialogue", lines = M07.Dialogs.d_m07_core },
          { type = "spawnUnit", def = { enemyId = "void_core" }, count = 1, x = 0, z = -18 },
      } },
    { id = "t_core_p2", on = "onHpBelow", params = { unit = "虚空之核", pct = 0.60 }, once = true,
      actions = {
          { type = "subtitle", text = "虚空之核分裂出更多爬兽。", duration = 2.5 },
          { type = "spawnUnit", def = { enemyId = "void_crawler" }, count = 4, atUnit = "虚空之核" },
      } },
    { id = "t_core_p3", on = "onHpBelow", params = { unit = "虚空之核", pct = 0.30 }, once = true,
      actions = {
          { type = "subtitle", text = "它的轮廓开始不稳定。", duration = 2.0 },
          { type = "applyBuff", unit = "虚空之核", buffId = "enrage" },
      } },
    { id = "t_core_dead", on = "onUnitDeath", params = { unit = "虚空之核" }, once = true,
      actions = {
          { type = "dialogue", lines = M07.Dialogs.d_m07_seal },
          { type = "questProgress", objType = "collect", count = 1 },
          { type = "victory", reason = "seal_rift" },
      } },
}

return M07
