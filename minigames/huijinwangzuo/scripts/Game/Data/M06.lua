-- ============================================================================
-- m06 · 熔炉之心（MapDef）
--
-- 对应 docs/campaign/CAMPAIGN_01.md 6.7。火山内部，三阵营混战（玩家 / 缄默余影 / 焰灵）。
-- 祭司救援需要 m03 的「无主吊坠」信物（跨图隐藏依赖）。
-- ============================================================================

local TerrainCampaign = require("Game.Battle.TerrainCampaign")

local M06 = {}

---@type MapMeta
M06.Meta = {
    missionId = "m06_forge_heart",
    name = "熔炉之心",
    spawn = Vector3(0, 0, 22),
    collapseTime = 1080,
    levelCap = 13,
    clearExp = 1300,
    rescueTotal = 3,
    followers = {},
    openingDialog = "d_m06_open",
    hearthInterlude = true,
    nextMission = "m07_corridor_rift",
    fogRadius = 9,
    maxRelicTier = 3,
    rewards = { stardust = 130, fragments = { [2] = 8 }, relicUnlock = { "molten_heart" } },
    terrainSize = { width = 48, height = 48, cell = 2.0 },
    terrainParams = TerrainCampaign.Merge("m06_forge_heart", 48.0, {
        seed = 601,
        amplitude = 22.0,
        flatten = {
            { x = 0, z = 22, radius = 4.0 },    -- spawn 炉口
            { x = 10, z = 16, radius = 3.5 },   -- 熔炉铁匠
            { x = -14, z = 6, radius = 3.5 },   -- 祭司甲
            { x = 14, z = 6, radius = 3.5 },    -- 祭司乙
            { x = -14, z = -8, radius = 3.5 },  -- 祭司丙
            { x = 0, z = -24, radius = 5.0 },   -- 炉心
        },
    }),
}

M06.Victory = {
    type = "custom",
    reason = "take_core_ember",
    questProgress = nil,
}

M06.Dialogs = {
    d_m06_open = {
        { speaker = "", text = "焰灵占住外环。缄默的余影聚在炉口。" },
        { speaker = "", text = "炉心台上那簇核心余烬，已经没什么温度。" },
        { speaker = "", text = "三个祭司围着炉口不肯走。他们只认矿脉里带出来的吊坠。" },
    },
    d_m06_shop = {
        { speaker = "铁匠", text = "没见过的面孔。熔炉边的铁匠，火不灭，锤就不停。" },
        { speaker = "骑士", text = "焰灵在咬人。你不躲？" },
        { speaker = "铁匠", text = "焰灵咬外乡人。我在这片炉子旁住了二十年。" },
        { speaker = "铁匠", text = "防火符、药——要就拿。炉心的事，我不掺和。" },
    },
    d_m06_priest = {
        { speaker = "祭司", text = "站住。你从哪来？" },
        { speaker = "骑士", text = "矿道。带一枚东西给你们。" },
        { speaker = "祭司", text = "这里是神的居所。我们不能走。" },
        { speaker = "骑士", text = "矿里的人让我把这个，带给不肯走的人。" },
        { speaker = "", text = "我把那枚无主吊坠递过去。" },
        { speaker = "祭司", text = "……你见过他们。" },
        { speaker = "祭司", text = "那我们跟你走。" },
    },
    d_m06_priest_lost = {
        { speaker = "祭司", text = "站住。哪来的？" },
        { speaker = "骑士", text = "回廊。没带东西。" },
        { speaker = "祭司", text = "那就别靠近。矿脉里若还有吊坠，带一枚回来。" },
        { speaker = "骑士", text = "我没有能说服你们的东西。" },
        { speaker = "祭司", text = "那就别碰我们。神在看。" },
    },
    d_m06_priest_confirm = {
        { speaker = "祭司", text = "……你们见了幽灵。那我们信你一次。" },
        { speaker = "骑士", text = "跟我走。炉心能过去，就跟。" },
        { speaker = "祭司", text = "走。" },
    },
    d_m06_before_core = {
        { speaker = "", text = "缄默的余影走了。炉心中央只剩一团没温度的火。" },
        { speaker = "骑士", text = "守炉人要的是这个。伸手之前，我想再记一眼家。" },
    },
    d_m06_echo = {
        { speaker = "缄默的余影", text = "你也找到了这里。" },
        { speaker = "缄默的余影", text = "核心归我。" },
    },
    d_m06_echo_low = {
        { speaker = "缄默的余影", text = "……你比我想的快。" },
        { speaker = "缄默的余影", text = "但你会明白的。" },
    },
    d_m06_echo_leave = {
        { speaker = "", text = "他没有倒。" },
        { speaker = "", text = "他只是走了。" },
    },
    d_m06_core = {
        { speaker = "", text = "核心余烬在炉心中央。" },
        { speaker = "", text = "它没有温度。" },
        { speaker = "", text = "但靠近它的时候，我想起了家。" },
    },
}

---@type EnemyDef[]
M06.Enemies = {
    { enemyId = "flame_spirit", pos = Vector3(-12, 0, 2) },
    { enemyId = "flame_spirit", pos = Vector3(12, 0, 2) },
    { enemyId = "flame_spirit", pos = Vector3(-8, 0, -8) },
    { enemyId = "flame_spirit", pos = Vector3(8, 0, -8) },
    { enemyId = "flame_spirit_elite", pos = Vector3(-14, 0, -14) },
    { enemyId = "flame_spirit_elite", pos = Vector3(14, 0, -14) },
    { enemyId = "silent_echo", pos = Vector3(0, 0, -18) },
}

---@type InteractableDef[]
M06.Interactables = {
    { id = "forge_shop", kind = "shop", pos = Vector3(10, 0, 16),
      label = "熔炉铁匠", shopId = "shop_forge", dialogBeforeShop = "d_m06_shop" },

    { id = "priest_1", kind = "npc", pos = Vector3(-14, 0, 6), label = "祭司甲",
      dialogId = "d_m06_priest", dialogIdNoItem = "d_m06_priest_lost", rescue = true, carryFlag = "fate_priests",
      rescueChoice = "递上吊坠，请他们跟上", rescueDeclineLabel = "通道还没清完",
      rescueConfirmDialog = "d_m06_priest_confirm",
      requiresItem = { itemId = "miner_pendant_keepsake", count = 1 } },
    { id = "priest_2", kind = "npc", pos = Vector3(14, 0, 6), label = "祭司乙",
      dialogId = "d_m06_priest", dialogIdNoItem = "d_m06_priest_lost", rescue = true, carryFlag = "fate_priests",
      rescueChoice = "递上吊坠，请他们跟上", rescueDeclineLabel = "缄默余影还没走",
      rescueConfirmDialog = "d_m06_priest_confirm",
      requiresItem = { itemId = "miner_pendant_keepsake", count = 1 } },
    { id = "priest_3", kind = "npc", pos = Vector3(-14, 0, -8), label = "祭司丙",
      dialogId = "d_m06_priest", dialogIdNoItem = "d_m06_priest_lost", rescue = true, carryFlag = "fate_priests",
      rescueChoice = "递上吊坠，请他们跟上", rescueDeclineLabel = "焰灵还在外环",
      rescueConfirmDialog = "d_m06_priest_confirm",
      requiresItem = { itemId = "miner_pendant_keepsake", count = 1 } },

    { id = "core_ember", kind = "lever", pos = Vector3(0, 0, -24),
      label = "核心余烬", triggerId = "t_take_core",
      actionLabel = "取走炉心余烬", dialogBeforeTrigger = "d_m06_before_core", locked = true },
}

M06.Quest = {
    id = "q_m06",
    name = "熔炉之心",
    brief = "炉心台上那簇核心余烬还在跳。焰灵与缄默的余影在通道里争抢。三个祭司不肯走，只认矿脉里带出来的吊坠。缄默的余影会开口，然后自己走开。",
    objectives = {
        { id = "obj_core", type = "collect", desc = "清理炉心通道后取得核心余烬", count = 1 },
    },
}

---@type HiddenObjective[]
M06.Hidden = {
    {
        id = "h_m06_save_all_priests",
        name = "他们信的也是真的",
        desc = "说服并救下 3 名祭司",
        revealOnResult = true,
        hint = "他们不肯走，但他们害怕。",
        setFlag = "perfect_m06",
        condition = { type = "rescuedMin", count = 3 },
    },
}

---@type TriggerDef[]
-- 开场走 Meta.openingDialog，不再用 t_open 重播一遍。
M06.Triggers = {
    -- 崩塌旁白。collapseTime = 1080；剩余约 75% / 50% / 25% → 270 / 540 / 810。归零句 delay = 1080。
    {
        id = "t_collapse_glow", on = "onTimer", params = { delay = 270.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "炉口的火往上拱了一寸。槽里的铁水，比刚才亮。", duration = 3.5 } },
    },
    {
        id = "t_collapse_rib", on = "onTimer", params = { delay = 540.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "热贴着肋骨。汗落在甲上，嘶地一声就没了。", duration = 3.5 } },
    },
    {
        id = "t_collapse_rail", on = "onTimer", params = { delay = 810.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "走道的边在熔化。方才扶过的栏，软成一条红。", duration = 3.5 } },
    },
    {
        id = "t_collapse_swallow", on = "onTimer", params = { delay = 1080.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "炉心翻过来。熔炉把这一层吞回去，光不再留缝。", duration = 3.5 } },
    },

    { id = "t_priest_region", on = "onEnterRegion", params = { x = -14, z = 6, radius = 9 }, once = true,
      actions = { { type = "subtitle", subtitleStyle = "env", text = "祭司们围着炉口，一动不动。", duration = 2.5 } } },

    { id = "t_echo_intro", on = "onEnterRegion", params = { x = 0, z = -12, radius = 8 }, once = true,
      actions = { { type = "dialogue", lines = M06.Dialogs.d_m06_echo } } },
    { id = "t_echo_low", on = "onHpBelow", params = { unit = "缄默的余影", pct = 0.20 }, once = true,
      actions = {
          { type = "dialogue", lines = M06.Dialogs.d_m06_echo_low },
          { type = "applyBuff", unit = "缄默的余影", buffId = "enrage" },
      } },
    { id = "t_echo_leave", on = "onUnitDeath", params = { unit = "缄默的余影" }, once = true,
      actions = {
          { type = "dialogue", lines = M06.Dialogs.d_m06_echo_leave },
          { type = "unlock", ids = { "core_ember" } },
          { type = "subtitle", subtitleStyle = "env", text = "炉心中央那团火露出来了。靠近时，没有温度。", duration = 2.5 },
      } },

    { id = "t_take_core", on = "onInteract", params = { interactId = "core_ember" }, once = true,
      actions = {
          { type = "hastenCollapse" },
          { type = "dialogue", lines = M06.Dialogs.d_m06_core },
          { type = "questProgress", objType = "collect", count = 1 },
          { type = "victory", reason = "take_core_ember" },
      } },
}

return M06
