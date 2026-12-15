-- ============================================================================
-- m05 · 沙海商队（MapDef）
--
-- 对应 docs/campaign/CAMPAIGN_01.md 6.6。沙暴视野限制 + 高护甲沙虫（减甲流教学）。
-- 首领胸口余烬有全取 / 半取 / 分走三个分支，各自写 flag 与结算。
-- ============================================================================

local TerrainCampaign = require("Game.Battle.TerrainCampaign")

local M05 = {}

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

---@type MapMeta
M05.Meta = {
    missionId = "m05_dune_caravan",
    name = "沙海商队",
    spawn = Vector3(0, 0, 28),
    collapseTime = 960,
    levelCap = 11,
    clearExp = 300,
    rescueTotal = 4,
    followers = {},
    openingDialog = "d_m05_open",
    nextMission = "m06_forge_heart",
    fogRadius = 6,
    maxRelicTier = 3,
    rewards = { stardust = 120, fragments = { [2] = 7 }, relicUnlock = { "sand_cloak" } },
    rewardScaleFlag = "m05_choice",
    rewardScales = { all = 1.0, half = 0.5, share = 0.0 },
    zeroRewardCompensation = "m05_share_all_comp",
    terrainSize = { width = 64, height = 64, cell = 2.0 },
    terrainParams = TerrainCampaign.Merge("m05_dune_caravan", 64, {
        seed = 501,
        amplitude = 13.0,
        flatten = {
            { x = 0, z = 28, radius = 4.0 },   -- spawn
            { x = 0, z = 20, radius = 4.0 },   -- 沙海行商
            { x = 0, z = 8, radius = 3.5 },    -- 绿洲链
            { x = 0, z = -8, radius = 3.5 },
            { x = 0, z = -28, radius = 4.5 },  -- 女王抉择坑
        },
    }),
}

M05.Victory = {
    type = "custom",
    reason = "take_caravan_ember",
    questProgress = nil,
}

M05.Dialogs = {
    d_m05_open = {
        { speaker = "", text = "沙暴里只剩路标。风一停，路标就换了方向。" },
        { speaker = "", text = "商队首领胸口嵌着一簇火，还没断气。火光随呼吸一起一伏。" },
        { speaker = "", text = "那只手停在他胸口上方。取多少，留多少，只在一握之间。" },
        { speaker = "", text = "回廊那头有个女孩，在等商队回家。" },
    },
    d_m05_shop = {
        { speaker = "商人", text = "没见过的脸。沙海行商，货埋在沙里，人埋在风里。" },
        { speaker = "骑士", text = "女王还在翻身。你还有心思摆摊？" },
        { speaker = "商人", text = "摊不开，人就散了。散了，更没人护首领。" },
        { speaker = "商人", text = "护目镜、药——要就拿，价照旧。" },
    },
    d_m05_storm = {
        { speaker = "", text = "风里有人在喊。" },
        { speaker = "", text = "也可能是沙虫。" },
    },
    d_m05_survivor = {
        { speaker = "商队幸存者", text = "……你是哪边的？" },
        { speaker = "骑士", text = "过路。" },
        { speaker = "商队幸存者", text = "别管货了。" },
        { speaker = "商队幸存者", text = "人还在就行。" },
        { speaker = "骑士", text = "站起来。沙暴一时停不了。" },
    },
    d_m05_survivor_confirm = {
        { speaker = "商队幸存者", text = "……好。我跟在你影子后面。" },
        { speaker = "骑士", text = "起来，走。别停。" },
    },
    d_m05_guard = {
        { speaker = "商队护卫", text = "你是谁？" },
        { speaker = "骑士", text = "过路。" },
        { speaker = "商队护卫", text = "我还能走。" },
        { speaker = "商队护卫", text = "你带路，我断后。" },
        { speaker = "骑士", text = "你认得沙纹。我走前，你守住后队。" },
    },
    d_m05_guard_confirm = {
        { speaker = "商队护卫", text = "断后就断后。别把首领一个人丢下。" },
        { speaker = "骑士", text = "走。风暴又要起来了。" },
    },
    d_m05_leader_prep = {
        { speaker = "商队首领", text = "……哪来的？" },
        { speaker = "骑士", text = "回廊。取火。" },
        { speaker = "商队首领", text = "胸口里的火……守炉人要的是这个。挑一样。我认。" },
    },
    d_m05_worm = {
        { speaker = "", text = "沙子底下有东西在动。" },
        { speaker = "", text = "它的甲壳上全是沙。" },
        { speaker = "", text = "硬得像一堵墙。" },
    },
    d_m05_queen = {
        { speaker = "沙虫女王", text = "……余烬。" },
        { speaker = "沙虫女王", text = "还回来。" },
    },
    d_m05_ember = {
        { speaker = "", text = "商队首领的胸口在发光。" },
        { speaker = "", text = "他看着我，没有说话。" },
        { speaker = "", text = "我伸出手。" },
    },
    d_m05_extract = {
        { speaker = "", text = "余烬很烫。" },
        { speaker = "", text = "身后有人在哭。" },
    },
    d_m05_take_all = {
        { speaker = "", text = "我取走了全部余烬。" },
        { speaker = "商队首领", text = "……我女儿，在回廊。" },
        { speaker = "商队首领", text = "……帮我……" },
        { speaker = "骑士", text = "回廊里若有她，我会让她听见你还记得。" },
        { speaker = "", text = "他的手垂了下去。" },
    },
    d_m05_take_half = {
        { speaker = "", text = "我只取走了一半。" },
        { speaker = "商队首领", text = "……够了。" },
        { speaker = "商队首领", text = "剩下的，给他们。" },
        { speaker = "骑士", text = "一半留下。其余的，不进我的包。" },
        { speaker = "", text = "他还想说什么，但没有说出来。" },
    },
    d_m05_share_all = {
        { speaker = "", text = "我把余烬分给了商队。" },
        { speaker = "商队首领", text = "……你知道你在做什么吗？" },
        { speaker = "", text = "我知道。" },
        { speaker = "商队首领", text = "那你比我强。" },
        { speaker = "", text = "他活了下来。商队里有人在笑。" },
    },
}

---@type EnemyDef[]
M05.Enemies = {
    { enemyId = "sandworm", pos = Vector3(-10, 0, 2) },
    { enemyId = "sandworm", pos = Vector3(10, 0, -4) },
    { enemyId = "sandworm", pos = Vector3(-4, 0, -14) },
    { enemyId = "sandworm", pos = Vector3(8, 0, -18) },
}

---@type InteractableDef[]
M05.Interactables = {
    { id = "caravan_shop", kind = "shop", pos = Vector3(0, 0, 20),
      label = "沙海行商", shopId = "shop_caravan", dialogBeforeShop = "d_m05_shop" },

    { id = "survivor_1", kind = "npc", pos = Vector3(-24, 0, 14), label = "商队幸存者",
      dialogId = "d_m05_survivor", rescue = true, carryFlag = "fate_caravan",
      rescueChoice = "扶他起来", rescueDeclineLabel = "先赶路",
      rescueConfirmDialog = "d_m05_survivor_confirm" },
    { id = "survivor_2", kind = "npc", pos = Vector3(24, 0, 12), label = "商队幸存者",
      dialogId = "d_m05_survivor", rescue = true, carryFlag = "fate_caravan",
      rescueChoice = "扶他起来", rescueDeclineLabel = "沙虫还在拱",
      rescueConfirmDialog = "d_m05_survivor_confirm" },
    { id = "survivor_3", kind = "npc", pos = Vector3(-18, 0, -10), label = "商队幸存者",
      dialogId = "d_m05_guard", rescue = true, carryFlag = "fate_caravan",
      rescueChoice = "请他断后", rescueDeclineLabel = "人还不够齐",
      rescueConfirmDialog = "d_m05_guard_confirm",
      onDialog = { joinFollower = "caravan_guard" } },
    { id = "survivor_4", kind = "npc", pos = Vector3(20, 0, -14), label = "商队幸存者",
      dialogId = "d_m05_survivor", rescue = true, carryFlag = "fate_caravan",
      rescueChoice = "扶他起来", rescueDeclineLabel = "先去见首领",
      rescueConfirmDialog = "d_m05_survivor_confirm" },

    { id = "caravan_ember", kind = "lever", pos = Vector3(0, 0, -30),
      label = "商队首领", dialogId = "d_m05_leader_prep", locked = true,
      consequenceHint = "这一握怎么分，回廊那头会问起。",
      choices = {
          { label = "把手伸进胸口——全取", triggerId = "t_m05_take_all" },
          { label = "只取一半，余火留给他", triggerId = "t_m05_take_half" },
          { label = "分文不取，分给还活着的人", triggerId = "t_m05_share_all" },
      } },
}

M05.Quest = {
    id = "q_m05",
    name = "沙海商队",
    brief = "沙虫女王伏在风暴里。击败她后，首领胸口那簇火摆在面前——全取、半取，或分给商队。回廊那头有个女孩，会想知道结果。",
    objectives = {
        { id = "obj_caravan_ember", type = "collect", desc = "沙虫女王倒下后，在首领胸口决定这簇火给谁", count = 1 },
    },
}

---@type HiddenObjective[]
M05.Hidden = {
    {
        id = "h_m05_all_survivors",
        name = "一个都不留",
        desc = "救下 4 名商队幸存者",
        revealOnResult = true,
        hint = "沙暴里还有人在喊。",
        setFlag = "perfect_m05",
        condition = { type = "rescuedMin", count = 4 },
    },
    {
        id = "h_m05_share_all",
        name = "分走所有",
        desc = "把本图全部余烬分给商队",
        revealOnResult = true,
        hint = "他胸口的火，可以留在原处。",
        setFlag = "perfect_m05_share",
        condition = { type = "flagEquals", flag = "m05_choice", value = "share" },
    },
}

---@type TriggerDef[]
-- 开场走 Meta.openingDialog，不再用 t_open 重播一遍。
M05.Triggers = {
    -- 崩塌旁白。collapseTime = 960；剩余约 75% / 50% / 25% → 240 / 480 / 720。归零句 delay = 960。
    {
        id = "t_collapse_wind", on = "onTimer", params = { delay = 240.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "沙先改了风向。旗角拍在脸上，是干的。", duration = 3.5 } },
    },
    {
        id = "t_collapse_grit", on = "onTimer", params = { delay = 480.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "天色被沙磨黄。张开嘴，牙缝里已经有沙。", duration = 3.5 } },
    },
    {
        id = "t_collapse_track", on = "onTimer", params = { delay = 720.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "车辙在脚边被填上。刚离开的地方，沙丘换了形状。", duration = 3.5 } },
    },
    {
        id = "t_collapse_dune", on = "onTimer", params = { delay = 960.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "沙暴合拢。沙海把商队的影子吞进去，天也不再分开。", duration = 3.5 } },
    },
    { id = "t_storm", on = "onTimer", params = { delay = 18.0 }, once = true,
      actions = { { type = "dialogue", lines = M05.Dialogs.d_m05_storm } } },
    { id = "t_worm", on = "onEnterRegion", params = { x = 0, z = 2, radius = 10 }, once = true,
      actions = { { type = "dialogue", lines = M05.Dialogs.d_m05_worm } } },

    -- 商队首领所在区域 → 沙虫女王登场
    { id = "t_queen_intro", on = "onEnterRegion", params = { x = 0, z = -22, radius = 8 }, once = true,
      actions = {
          { type = "dialogue", lines = M05.Dialogs.d_m05_queen },
          { type = "spawnUnit", def = { enemyId = "sandworm_queen" }, count = 1, x = 0, z = -28 },
          { type = "spawnUnit", def = { enemyId = "sandworm" }, count = 2, x = 0, z = -28 },
      } },
    { id = "t_queen_p2", on = "onHpBelow", params = { unit = "沙虫女王", pct = 0.60 }, once = true,
      actions = {
          { type = "subtitle", text = "沙虫女王钻入沙下，又带出两条沙虫。", duration = 2.5 },
          { type = "spawnUnit", def = { enemyId = "sandworm" }, count = 2, atUnit = "沙虫女王" },
      } },
    { id = "t_queen_p3", on = "onHpBelow", params = { unit = "沙虫女王", pct = 0.30 }, once = true,
      actions = {
          { type = "subtitle", text = "它的甲壳裂开了。", duration = 2.0 },
          { type = "applyBuff", unit = "沙虫女王", buffId = "enrage" },
      } },
    { id = "t_queen_dead", on = "onUnitDeath", params = { unit = "沙虫女王" }, once = true,
      actions = {
          { type = "unlock", ids = { "caravan_ember" } },
          { type = "subtitle", subtitleStyle = "env", text = "沙暴停了。首领胸口的光还在。", duration = 3.0 },
      } },

    { id = "t_m05_take_all", on = "onInteract", once = true,
      actions = {
          { type = "hastenCollapse" },
          { type = "setFlag", flag = "m05_choice", value = "all" },
          { type = "setFlag", flag = "m05_leader_alive", value = false },
          { type = "dialogue", lines = Cat(M05.Dialogs.d_m05_ember, M05.Dialogs.d_m05_take_all) },
          { type = "questProgress", objType = "collect", count = 1 },
          { type = "victory", reason = "take_all" },
      } },
    { id = "t_m05_take_half", on = "onInteract", once = true,
      actions = {
          { type = "hastenCollapse" },
          { type = "setFlag", flag = "m05_choice", value = "half" },
          { type = "setFlag", flag = "m05_leader_alive", value = false },
          { type = "dialogue", lines = Cat(M05.Dialogs.d_m05_ember, M05.Dialogs.d_m05_take_half) },
          { type = "questProgress", objType = "collect", count = 1 },
          { type = "victory", reason = "take_half" },
      } },
    { id = "t_m05_share_all", on = "onInteract", once = true,
      actions = {
          { type = "setFlag", flag = "m05_choice", value = "share" },
          { type = "setFlag", flag = "m05_leader_alive", value = true },
          { type = "dialogue", lines = Cat(M05.Dialogs.d_m05_ember, M05.Dialogs.d_m05_share_all) },
          { type = "questProgress", objType = "collect", count = 1 },
          { type = "victory", reason = "share_all" },
      } },
}

return M05
