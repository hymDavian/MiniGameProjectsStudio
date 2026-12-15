-- ============================================================================
-- m08 · 记忆之海（MapDef）
--
-- 对应 docs/campaign/CAMPAIGN_01.md 6.9。无强战斗的叙事探索章。
-- 三幕是表面叙事：年轻的缄默、女孩、他为何不再停下来救人。
-- 胜利仍是触碰海心的记忆余烬；雪地余烬只多一段交互前的短对话。
-- ============================================================================

local TerrainCampaign = require("Game.Battle.TerrainCampaign")

local M08 = {}

---@type MapMeta
M08.Meta = {
    missionId = "m08_memory_sea",
    name = "记忆之海",
    spawn = Vector3(0, 0, 12),
    collapseTime = 720,
    levelCap = 17,
    clearExp = 6200,
    rescueTotal = 0,
    followers = {},
    openingDialog = "d_m08_open",
    nextMission = "m09_throne_antec",
    fogRadius = 14,
    maxRelicTier = 4,
    rewards = { stardust = 150, fragments = { [3] = 9 }, relicUnlock = { "memory_anchor" } },
    terrainSize = { width = 32, height = 32, cell = 2.0 },
    terrainParams = TerrainCampaign.Merge("m08_memory_sea", 32, {
        seed = 801,
        amplitude = 11.0,
        flatten = {
            { x = 0, z = 12, radius = 4.0 },   -- spawn 海岸
            { x = -8, z = 8, radius = 3.5 },   -- 记忆：雪
            { x = 8, z = 6, radius = 3.5 },    -- 记忆：火
            { x = 0, z = 0, radius = 3.5 },   -- 记忆：她
            { x = 0, z = -12, radius = 4.0 },  -- 海心余烬
        },
    }),
}

M08.Victory = {
    type = "custom",
    reason = "remember",
    questProgress = nil,
}

M08.Dialogs = {
    d_m08_open = {
        { speaker = "", text = "海把雪、火、和她没醒来的那一瞬摊在脚边。" },
        { speaker = "", text = "海心压着一簇旧火，很久没人碰过。" },
        { speaker = "", text = "剑在这里很少出鞘。走路，看，选。" },
        { speaker = "", text = "雪地在左，火在中间，她没醒来那一瞬在右。" },
        { speaker = "", text = "再往雪里走，还有一簇他没有弯腰捡起的火。" },
    },
    d_m08_scene_1 = {
        { speaker = "", text = "雪没过膝。年轻的缄默把一个女孩背在肩上。" },
        { speaker = "年轻的缄默", text = "还热着。别睡。" },
        { speaker = "女孩", text = "……好冷。" },
        { speaker = "年轻的缄默", text = "我听见你了。所以我停下来。" },
        { speaker = "骑士", text = "他走得很稳。像还相信停下来是对的。" },
        { speaker = "", text = "风里没有第二个人应他。" },
        { speaker = "年轻的缄默", text = "再撑一会儿。火在前面。" },
    },
    d_m08_scene_2 = {
        { speaker = "", text = "他把她放在一堆快灭的火边。" },
        { speaker = "年轻的缄默", text = "这簇余烬，回廊点过名。" },
        { speaker = "女孩", text = "你拿走吧。我……没事。" },
        { speaker = "年轻的缄默", text = "火这么小。你撑不到他们来。" },
        { speaker = "", text = "他把自己的余烬放进火里。火跳了一下。" },
        { speaker = "骑士", text = "他选了眼前这一口呼吸。" },
        { speaker = "年轻的缄默", text = "一个就够了。我这样告诉自己。" },
    },
    d_m08_scene_3 = {
        { speaker = "", text = "火还在跳。女孩没有醒。" },
        { speaker = "", text = "她的手指已经僵了。雪停在睫毛上，不化。" },
        { speaker = "年轻的缄默", text = "我把该带走的火，留在这儿了。" },
        { speaker = "", text = "很远的地方有人喊。喊的不是她的名字。" },
        { speaker = "年轻的缄默", text = "回廊那个冬天，三十七个人。包括我的人。" },
        { speaker = "年轻的缄默", text = "正确答案到了。下一次有人喊，我不再停。" },
        { speaker = "骑士", text = "他往火里添柴。一次也没有回头。" },
    },
    d_m08_snow_before = {
        { speaker = "", text = "离三幕远一点的雪里，有东西在底下亮。" },
        { speaker = "骑士", text = "这么小。雪都没能把它捂灭。" },
        { speaker = "", text = "年轻的缄默从这里走过。他没有弯腰。" },
    },
    d_m08_snow_ember = {
        { speaker = "", text = "雪地里有一团余烬。很小，还在亮。" },
        { speaker = "骑士", text = "……如果当时有人把它递到他掌心。" },
        { speaker = "", text = "女孩睫毛上的雪，也许会化。" },
        { speaker = "", text = "可这只是记忆里的如果。已经发生的事，海不改。" },
    },
    d_m08_ember = {
        { speaker = "", text = "海心那簇火贴着掌心，不烫，只是很旧。" },
        { speaker = "骑士", text = "雪、火、还有她没醒来的那一下。我都看见了。" },
        { speaker = "", text = "有人在很远的地方喊我的名字。不是她。" },
        { speaker = "骑士", text = "我带不走那个冬天。只能把这点余温带走。" },
        { speaker = "", text = "火散开。海安静下来。" },
    },
}

---@type EnemyDef[]
M08.Enemies = {
    { enemyId = "memory_wisp", pos = Vector3(-10, 0, 4) },
    { enemyId = "memory_wisp", pos = Vector3(10, 0, 2) },
    { enemyId = "memory_wisp", pos = Vector3(-6, 0, -8) },
    { enemyId = "memory_wisp", pos = Vector3(6, 0, -10) },
}

---@type InteractableDef[]
M08.Interactables = {
    { id = "memory_scene_1", kind = "lever", pos = Vector3(-8, 0, 8),
      label = "记忆：雪", triggerId = "t_scene_1", actionLabel = "伸手进雪里" },
    { id = "memory_scene_2", kind = "lever", pos = Vector3(0, 0, 2),
      label = "记忆：火", triggerId = "t_scene_2", actionLabel = "伸手进火边" },
    { id = "memory_scene_3", kind = "lever", pos = Vector3(8, 0, -4),
      label = "记忆：醒来", triggerId = "t_scene_3", actionLabel = "伸手碰那一瞬" },

    { id = "snow_ember", kind = "lever", pos = Vector3(-8, 0, -8),
      label = "雪地里的余烬", triggerId = "t_snow_ember", actionLabel = "拾起那簇小火",
      dialogBeforeTrigger = "d_m08_snow_before" },

    { id = "memory_ember", kind = "lever", pos = Vector3(0, 0, -12),
      label = "海心的余烬", triggerId = "t_memory_ember", actionLabel = "把手伸进海心" },
}

M08.Quest = {
    id = "q_m08",
    name = "记忆之海",
    brief = "海把雪、火、和她没醒来的一瞬摊在眼前。看完，再去海心取那簇旧火。雪地深处另有一团小火，没人提过。",
    objectives = {
        { id = "obj_remember", type = "collect", desc = "读完记忆后触碰记忆余烬", count = 1 },
    },
}

---@type HiddenObjective[]
M08.Hidden = {
    {
        id = "h_m08_the_ember",
        name = "如果",
        desc = "找到雪地里的那团余烬",
        revealOnResult = true,
        hint = "雪地再往里，有一簇他没有弯腰捡起的火。",
        setFlag = "perfect_m08",
        condition = { type = "inspect", objectId = "snow_ember" },
    },
}

---@type TriggerDef[]
-- 开场走 Meta.openingDialog，不再用 t_open 重播一遍。
M08.Triggers = {
    -- 崩塌旁白。collapseTime = 720；剩余约 75% / 50% / 25% → 180 / 360 / 540。归零句 delay = 720。
    {
        id = "t_collapse_print", on = "onTimer", params = { delay = 180.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "雪地上的脚印先淡。回头看时，只剩半只鞋印。", duration = 3.5 } },
    },
    {
        id = "t_collapse_name", on = "onTimer", params = { delay = 360.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "火还在跳，火边的脸开始模糊。叫过的名字，在嘴里发空。", duration = 3.5 } },
    },
    {
        id = "t_collapse_acts", on = "onTimer", params = { delay = 540.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "雪、火、她，三幕的边往一起收，叠成同一块白。", duration = 3.5 } },
    },
    {
        id = "t_collapse_sea", on = "onTimer", params = { delay = 720.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "海合上了。记忆不再分开，只剩一层压住的雪。", duration = 3.5 } },
    },

    { id = "t_scene_1", on = "onInteract", params = { interactId = "memory_scene_1" }, once = true,
      actions = { { type = "dialogue", lines = M08.Dialogs.d_m08_scene_1 } } },
    { id = "t_scene_2", on = "onInteract", params = { interactId = "memory_scene_2" }, once = true,
      actions = { { type = "dialogue", lines = M08.Dialogs.d_m08_scene_2 } } },
    { id = "t_scene_3", on = "onInteract", params = { interactId = "memory_scene_3" }, once = true,
      actions = { { type = "dialogue", lines = M08.Dialogs.d_m08_scene_3 } } },

    { id = "t_snow_ember", on = "onInteract", params = { interactId = "snow_ember" }, once = true,
      actions = {
          { type = "dialogue", lines = M08.Dialogs.d_m08_snow_ember },
          { type = "completeHidden", id = "h_m08_the_ember" },
          { type = "setFlag", flag = "saw_the_if", value = true },
      } },

    { id = "t_memory_ember", on = "onInteract", params = { interactId = "memory_ember" }, once = true,
      actions = {
          { type = "hastenCollapse" },
          { type = "dialogue", lines = M08.Dialogs.d_m08_ember },
          { type = "questProgress", objType = "collect", count = 1 },
          { type = "victory", reason = "remember" },
      } },
}

return M08
