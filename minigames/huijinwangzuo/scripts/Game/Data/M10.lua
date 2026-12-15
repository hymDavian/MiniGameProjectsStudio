-- ============================================================================
-- m10 · 灰烬王座（MapDef）
--
-- 对应 docs/campaign/CAMPAIGN_01.md 6.11。终局：灰烬王座暴走。
-- 表面叙事接 m09：验证已过，前厅让路，王座在火上。坐 / 砸始终可交互；
-- 重燃仍由 perfect_route 门闩，玩家可见文案不写门闩。
-- ============================================================================

local TerrainCampaign = require("Game.Battle.TerrainCampaign")

local M10 = {}

---@type MapMeta
M10.Meta = {
    missionId = "m10_ashen_throne",
    name = "灰烬王座",
    spawn = Vector3(0, 0, 12),
    collapseTime = 1200,
    levelCap = 21,
    clearExp = 7000,
    rescueTotal = 0,
    followers = {},
    openingDialog = "d_m10_open",
    nextMission = nil,
    fogRadius = 12,
    maxRelicTier = 4,
    rewards = { stardust = 180, fragments = { [4] = 10 }, relicUnlock = { "ashen_throne_final" } },
    terrainSize = { width = 32, height = 32, cell = 2.0 },
    terrainParams = TerrainCampaign.Merge("m10_ashen_throne", 32, {
        seed = 1001,
        amplitude = 15.0,
        flatten = {
            { x = 0, z = 12, radius = 4.0 },   -- spawn 入口甬道
            { x = 0, z = 4, radius = 3.5 },    -- 观火台
            { x = 0, z = -4, radius = 3.5 },   -- 阶梯中段
            { x = 0, z = -10, radius = 4.5 },  -- 王座平台
        },
    }),
}

M10.Victory = {
    type = "custom",
    reason = "ashen_throne",
    questProgress = { type = "collect", count = 1 },
}

M10.Dialogs = {
    d_m10_open = {
        { speaker = "", text = "前厅把路让开了。剑还在鞘里。" },
        { speaker = "", text = "灰落在石上，厚得像那场不肯化的雪。" },
        { speaker = "", text = "王座在火上。裂缝里涌出来的火，把厅心照白。" },
        { speaker = "骑士", text = "年轻的缄默停过。雪没过膝，肩上还有一个人。" },
        { speaker = "骑士", text = "那一夜他后来不肯再提。前厅里我停了一次，他没有。" },
        { speaker = "", text = "椅子还在烧。这一季没人替它收尾。" },
    },
    d_m10_before_sit = {
        { speaker = "", text = "椅面烫得像心跳。空了很久的位置，就在火里面。" },
        { speaker = "骑士", text = "守炉人把路让开，不是为了让这张椅子一直空着。" },
        { speaker = "骑士", text = "坐下去，就是接过他们的位置，让回廊继续有火。" },
        { speaker = "骑士", text = "坐下去，余烬会从身体里流走。" },
        { speaker = "", text = "缄默用不再停，把这点火留到了今天。" },
        { speaker = "骑士", text = "我若坐下，这一季就有人看着炉。" },
        { speaker = "骑士", text = "……我还是想坐。" },
    },
    d_m10_before_break = {
        { speaker = "", text = "扶手裂着缝。火顺着缝往下爬，像在找下一个坐上去的人。" },
        { speaker = "骑士", text = "我不当守炉人。这个位置，不该再坐进一个人。" },
        { speaker = "骑士", text = "缄默把一生交给那个冬天的正确答案，之后再没站起来。" },
        { speaker = "", text = "椅子张着口。谁把句点交给它，这一季就由它说完。" },
        { speaker = "骑士", text = "句点不交给那张椅子。" },
        { speaker = "骑士", text = "打碎它，至少今晚不用听守炉人点名。" },
    },
    d_m10_before_rebirth = {
        { speaker = "缄默", text = "……你走得很远。我们跟你来了。" },
        { speaker = "骑士", text = "我在前厅收过一次剑。这次也不坐。" },
        { speaker = "", text = "记忆的雪底下还有一簇很小的火。他走过，没有弯腰。" },
        { speaker = "骑士", text = "那簇火没被捡起，却还亮着，像认得出活人的手。" },
        { speaker = "骑士", text = "我不坐上去，也不把椅子砸碎。" },
        { speaker = "骑士", text = "把火交还给还可能活的人。这一回，选错的让我来。" },
        { speaker = "", text = "裂缝张开。它不要新的守炉人，它要那簇被留下的火。" },
    },
    d_m10_avatar = {
        { speaker = "", text = "火里有一张脸。甲不是守炉人的。" },
        { speaker = "骑士", text = "是缄默。雪里那个还会停下来的人，后来把自己坐进了这把椅子。" },
        { speaker = "", text = "王座上烧着的是他。椅子只是还没承认。" },
        { speaker = "灰烬王座", text = "你来了。" },
        { speaker = "灰烬王座", text = "坐，还是砸？" },
        { speaker = "灰烬王座", text = "选吧。" },
    },
    d_m10_p2 = {
        { speaker = "灰烬王座", text = "你们都以为自己不一样。" },
        { speaker = "灰烬王座", text = "你也一样。" },
    },
    d_m10_p3 = {
        { speaker = "灰烬王座", text = "……那就让我看看。" },
        { speaker = "灰烬王座", text = "你能带走多少。" },
    },
    d_m10_dead = {
        { speaker = "", text = "王座的火熄了一半。" },
        { speaker = "", text = "椅子还在。" },
        { speaker = "", text = "它等我坐下去。" },
    },
    d_m10_sit = {
        { speaker = "", text = "我坐了下去。" },
        { speaker = "", text = "余烬从身体里流出来。" },
        { speaker = "", text = "很远的地方，有人在笑。" },
        { speaker = "", text = "椅子认下这个重量。回廊的火还在。" },
        { speaker = "骑士", text = "守炉人的位置，今晚有人坐着。" },
        { speaker = "", text = "这一季的句点，落在烫着的椅面上。" },
    },
    d_m10_break = {
        { speaker = "", text = "我举起了武器。" },
        { speaker = "", text = "第一下，扶手碎了。" },
        { speaker = "", text = "第二下，回廊震了一下。" },
        { speaker = "", text = "循环还在继续。" },
        { speaker = "骑士", text = "我没有坐下。守炉人的位置，还是空的。" },
        { speaker = "", text = "句点不在椅子上。这一季，仍由我自己带着走。" },
    },
    d_m10_rebirth = {
        { speaker = "缄默", text = "我做了一辈子的正确选择。" },
        { speaker = "缄默", text = "今天我想做一次错的。" },
        { speaker = "缄默", text = "……替我看一眼。那个有炉火的世界。" },
        { speaker = "", text = "他替我挡下了第一击，然后消散了。" },
        { speaker = "", text = "我走向王座。" },
        { speaker = "", text = "不是为了坐下。火离开掌心，回到那簇没被捡起的光里。" },
        { speaker = "骑士", text = "火从我手里出去，落到还可能活的人手上。" },
        { speaker = "", text = "余烬从身体里流出来，流进裂缝，流进每一块残世。" },
        { speaker = "", text = "后来，回廊的人说，那一年冬天，炉火第一次没有熄灭。" },
        { speaker = "", text = "灰烬里，长出了第一株草。" },
    },
}

---@type EnemyDef[]
M10.Enemies = {
    { enemyId = "flame_spirit", pos = Vector3(-10, 0, 2) },
    { enemyId = "flame_spirit", pos = Vector3(10, 0, 2) },
    { enemyId = "flame_spirit", pos = Vector3(-8, 0, -10) },
    { enemyId = "flame_spirit", pos = Vector3(8, 0, -10) },
}

---@type InteractableDef[]
M10.Interactables = {
    { id = "throne_sit", kind = "lever", pos = Vector3(-3, 0, -18),
      label = "坐上王座", triggerId = "t_sit", actionLabel = "坐上烫椅",
      dialogBeforeTrigger = "d_m10_before_sit", locked = true },
    { id = "throne_break", kind = "lever", pos = Vector3(3, 0, -18),
      label = "打碎王座", triggerId = "t_break", actionLabel = "砸碎扶手",
      dialogBeforeTrigger = "d_m10_before_break", locked = true },

    { id = "throne_rebirth", kind = "lever", pos = Vector3(0, 0, -22),
      label = "重燃", triggerId = "t_rebirth", actionLabel = "把余烬还进裂缝",
      dialogBeforeTrigger = "d_m10_before_rebirth", locked = true },
}

M10.Quest = {
    id = "q_m10",
    name = "灰烬王座",
    brief = "验证已经过去。王座在火上，没人再发号施令。这一季的句点，得由走进来的人亲手落下。",
    objectives = {
        { id = "obj_end", type = "collect", desc = "王座的火平息后，亲手写下这一季的句点", count = 1 },
    },
}

---@type HiddenObjective[]
M10.Hidden = {}

---@type TriggerDef[]
-- 开场走 Meta.openingDialog，不再用 t_open 重播一遍。
M10.Triggers = {
    -- 崩塌旁白。collapseTime = 1200；剩余约 75% / 50% / 25% → 300 / 600 / 900。归零句 delay = 1200。
    {
        id = "t_collapse_spill", on = "onTimer", params = { delay = 300.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "王座上的火往外溢了一圈。灰落在石上，比刚才厚。", duration = 3.5 } },
    },
    {
        id = "t_collapse_crack", on = "onTimer", params = { delay = 600.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "热从裂缝里顶上来。脚下那道石缝，亮得发白。", duration = 3.5 } },
    },
    {
        id = "t_collapse_heart", on = "onTimer", params = { delay = 900.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "厅心在缩小。椅子还在烧，烧到脚边只剩一步。", duration = 3.5 } },
    },
    {
        id = "t_collapse_season", on = "onTimer", params = { delay = 1200.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "火把王座合进去。这一季的边，烧没了。", duration = 3.5 } },
    },

    { id = "t_avatar_intro", on = "onEnterRegion", params = { x = 0, z = -8, radius = 9 }, once = true,
      actions = {
          { type = "dialogue", lines = M10.Dialogs.d_m10_avatar },
          { type = "spawnUnit", def = { enemyId = "throne_avatar" }, count = 1, x = 0, z = -20 },
          { type = "spawnUnit", def = { enemyId = "flame_spirit" }, count = 3, x = 0, z = -20 },
      } },
    { id = "t_avatar_p2", on = "onHpBelow", params = { unit = "灰烬王座", pct = 0.50 }, once = true,
      actions = {
          { type = "dialogue", lines = M10.Dialogs.d_m10_p2 },
          { type = "spawnUnit", def = { enemyId = "flame_spirit" }, count = 3, atUnit = "灰烬王座" },
      } },
    { id = "t_avatar_p3", on = "onHpBelow", params = { unit = "灰烬王座", pct = 0.25 }, once = true,
      actions = {
          { type = "dialogue", lines = M10.Dialogs.d_m10_p3 },
          { type = "applyBuff", unit = "灰烬王座", buffId = "enrage" },
      } },
    { id = "t_avatar_dead", on = "onUnitDeath", params = { unit = "灰烬王座" }, once = true,
      actions = {
          { type = "dialogue", lines = M10.Dialogs.d_m10_dead },
          { type = "unlock", ids = { "throne_sit", "throne_break" } },
          { type = "subtitle", subtitleStyle = "env", text = "王座还在烧。", duration = 3.0 },
      } },
    { id = "t_avatar_dead_perfect", on = "onUnitDeath",
      params = { unit = "灰烬王座", requiresFlag = { flag = "perfect_route", value = true } },
      once = true,
      actions = {
          { type = "unlock", ids = { "throne_rebirth" } },
          { type = "subtitle", text = "前厅里站着几个被救下的人。裂缝中那簇火，在等一只肯把它递出去的手。", duration = 3.5 },
      } },

    { id = "t_sit", on = "onInteract", params = { interactId = "throne_sit" }, once = true,
      actions = {
          { type = "dialogue", lines = M10.Dialogs.d_m10_sit },
          { type = "victory", reason = "sit_throne" },
      } },
    { id = "t_break", on = "onInteract", params = { interactId = "throne_break" }, once = true,
      actions = {
          { type = "dialogue", lines = M10.Dialogs.d_m10_break },
          { type = "victory", reason = "break_throne" },
      } },
    { id = "t_rebirth", on = "onInteract", once = true,
      actions = {
          { type = "dialogue", lines = M10.Dialogs.d_m10_rebirth },
          { type = "victory", reason = "rebirth" },
      } },
}

return M10
