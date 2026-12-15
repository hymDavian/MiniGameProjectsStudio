-- ============================================================================
-- m04 · 白塔的最后一夜（MapDef）
--
-- 对应 docs/campaign/CAMPAIGN_01.md 6.5。雪原城堡防守：多层难民、霜狼波次、塔顶余烬。
-- 本章首次可把英雄临时拉到 Lv.10 体验奥义（余烬试炼碑，不计存档）。
-- ============================================================================

local TerrainCampaign = require("Game.Battle.TerrainCampaign")

local M04 = {}

---@type MapMeta
M04.Meta = {
    missionId = "m04_castle",
    name = "白塔的最后一夜",
    spawn = Vector3(0, 0, 24),
    collapseTime = 900,
    levelCap = 10,
    clearExp = 300,
    rescueTotal = 7,
    followers = { "ash_militia" },
    openingDialog = "d_m04_open",
    nextMission = "m05_dune_caravan",
    fogRadius = 10,
    maxRelicTier = 2,
    rewards = { stardust = 110, fragments = { [2] = 6 }, relicUnlock = { "silent_cloak" } },
    terrainSize = { width = 48, height = 48, cell = 2.0 },
    terrainParams = TerrainCampaign.Merge("m04_castle", 48, {
        seed = 401,
        amplitude = 18.0,
        flatten = {
            { x = 0, z = 24, radius = 4.0 },   -- spawn 塔门
            { x = 8, z = 18, radius = 3.5 },   -- 塔内补给
            { x = 0, z = 14, radius = 4.0 },   -- 聚居洼地
            { x = 0, z = 4, radius = 3.5 },    -- 中层
            { x = 0, z = -18, radius = 4.5 },  -- 塔顶取烬
        },
    }),
}

M04.Victory = {
    type = "custom",
    reason = "extract_tower_ember",
    questProgress = nil,
}

-- ---------------------------------------------------------------------------
-- 对话
-- ---------------------------------------------------------------------------

M04.Dialogs = {
    d_m04_open = {
        { speaker = "", text = "塔顶的容器在渗霜。霜底下压着一簇没冷透的火。" },
        { speaker = "", text = "霜狼在门外堆成潮。塔里三层都还有人。" },
        { speaker = "", text = "抽烬要时间。塔里的人也要。" },
    },
    d_m04_shop = {
        { speaker = "商人", text = "生面孔。塔里只剩我这摊，灯油、火石。" },
        { speaker = "骑士", text = "门都快破了，你还摆？" },
        { speaker = "商人", text = "逃过一次。回来的人没几个。" },
        { speaker = "商人", text = "货在这。拿走，别回头看我。" },
    },
    d_m04_gate = {
        { speaker = "塔卫", text = "站住。哪边的？" },
        { speaker = "骑士", text = "回廊。" },
        { speaker = "塔卫", text = "门快守不住了。里面还有人，三层都有。" },
        { speaker = "骑士", text = "人我一层层带。塔顶那簇火，不能再让雪吃掉。" },
        { speaker = "", text = "容器在塔顶慢慢凉。狼还在门外喘。" },
    },
    d_m04_refugee1 = {
        { speaker = "难民", text = "谁？……塔要塌了，别管我，先带孩子走。" },
        { speaker = "骑士", text = "孩子给我。一起走。" },
    },
    d_m04_refugee1_confirm = {
        { speaker = "难民", text = "……谢谢。孩子交给你，我断后。" },
        { speaker = "骑士", text = "抱着孩子。跟住我。" },
    },
    d_m04_refugee2 = {
        { speaker = "老人", text = "哪来的年轻人……我走不动了。" },
        { speaker = "老人", text = "……扶我一把就行。" },
        { speaker = "骑士", text = "扶稳。我带你往下走。" },
    },
    d_m04_refugee2_confirm = {
        { speaker = "老人", text = "老了，还能有人伸手……" },
        { speaker = "骑士", text = "慢点。塔还在晃。" },
    },
    d_m04_captain = {
        { speaker = "民兵队长", text = "生面孔。哪边的？" },
        { speaker = "骑士", text = "回廊。" },
        { speaker = "民兵队长", text = "还有活人。我带一队，你带一队。" },
        { speaker = "骑士", text = "你是这层的头。我信你认得路。" },
    },
    d_m04_captain_confirm = {
        { speaker = "民兵队长", text = "好。民兵跟我。" },
        { speaker = "骑士", text = "三层往下，边打边退。" },
    },
    d_m04_tower_guard = {
        { speaker = "塔卫", text = "你是谁？门是我守的。" },
        { speaker = "骑士", text = "回廊来的。" },
        { speaker = "塔卫", text = "现在，我跟你走。" },
        { speaker = "骑士", text = "门交给别人。你跟我去塔顶。" },
    },
    d_m04_tower_guard_confirm = {
        { speaker = "塔卫", text = "最后一眼门缝……好，走。" },
        { speaker = "骑士", text = "抽烬要我动手，你替我挡后。" },
    },
    d_m04_before_extract = {
        { speaker = "", text = "狼退了。容器在塔顶沁出寒霜。" },
        { speaker = "骑士", text = "再拖，余烬会被雪吃掉。" },
    },
    d_m04_alpha = {
        { speaker = "", text = "霜狼王站在雪里。" },
        { speaker = "", text = "它没有叫。" },
        { speaker = "", text = "它只是看着塔顶。" },
    },
    d_m04_extract = {
        { speaker = "", text = "容器里只剩四成。剩下的六成，埋进雪里了。" },
    },
    d_m04_train = {
        { speaker = "", text = "碑面烫得像活人的心。" },
        { speaker = "", text = "碑上刻着：借一夜，天亮还。" },
        { speaker = "骑士", text = "就这一夜。我碰一下。" },
    },
}

-- ---------------------------------------------------------------------------
-- 敌人
-- ---------------------------------------------------------------------------

---@type EnemyDef[]
M04.Enemies = {
    { enemyId = "frost_wolf", pos = Vector3(-18, 0, 6) },
    { enemyId = "frost_wolf", pos = Vector3(-14, 0, -2) },
    { enemyId = "frost_wolf", pos = Vector3(16, 0, 4) },
    { enemyId = "frost_wolf", pos = Vector3(20, 0, -6) },
    { enemyId = "frost_wolf", pos = Vector3(-4, 0, -18) },
    { enemyId = "frost_wolf", pos = Vector3(6, 0, -20) },
}

-- ---------------------------------------------------------------------------
-- 可交互物
-- ---------------------------------------------------------------------------

---@type InteractableDef[]
M04.Interactables = {
    { id = "tower_shop", kind = "shop", pos = Vector3(8, 0, 18),
      label = "塔内补给", shopId = "shop_tower", dialogBeforeShop = "d_m04_shop" },

    -- 余烬试炼碑：本局临时 Lv.10（契约 D1）
    { id = "training_stele", kind = "lever", pos = Vector3(4, 0, 22),
      label = "余烬试炼碑", triggerId = "t_temp_lv10", actionLabel = "伸手碰碑" },

    -- 一层难民
    { id = "refugee_1", kind = "npc", pos = Vector3(-6, 0, 14), label = "难民甲",
      dialogId = "d_m04_refugee1", rescue = true, carryFlag = "fate_refugees",
      rescueChoice = "答应带走", rescueDeclineLabel = "先顶住这一波",
      rescueConfirmDialog = "d_m04_refugee1_confirm" },
    { id = "refugee_2", kind = "npc", pos = Vector3(-2, 0, 12), label = "难民乙",
      dialogId = "d_m04_refugee2", rescue = true, carryFlag = "fate_refugees",
      rescueChoice = "扶他起身", rescueDeclineLabel = "塔还在晃，先别停",
      rescueConfirmDialog = "d_m04_refugee2_confirm" },
    { id = "refugee_3", kind = "npc", pos = Vector3(2, 0, 14), label = "难民丙",
      dialogId = "d_m04_refugee1", rescue = true, carryFlag = "fate_refugees",
      rescueChoice = "答应带走", rescueDeclineLabel = "先顶住这一波",
      rescueConfirmDialog = "d_m04_refugee1_confirm" },
    -- 二层
    { id = "refugee_4", kind = "npc", pos = Vector3(-10, 0, -2), label = "难民丁",
      dialogId = "d_m04_refugee2", rescue = true, carryFlag = "fate_refugees",
      rescueChoice = "扶他起身", rescueDeclineLabel = "二层还有狼嚎",
      rescueConfirmDialog = "d_m04_refugee2_confirm" },
    { id = "refugee_5", kind = "npc", pos = Vector3(-6, 0, -6), label = "难民戊",
      dialogId = "d_m04_refugee1", rescue = true, carryFlag = "fate_refugees",
      rescueChoice = "答应带走", rescueDeclineLabel = "先去塔顶看看",
      rescueConfirmDialog = "d_m04_refugee1_confirm" },
    -- 三层（含民兵队长 / 塔卫）
    { id = "npc_captain", kind = "npc", pos = Vector3(8, 0, -10), label = "民兵队长",
      dialogId = "d_m04_captain", rescue = true, carryFlag = "fate_refugees",
      rescueChoice = "让他带队", rescueDeclineLabel = "人手不够，先守一层",
      rescueConfirmDialog = "d_m04_captain_confirm",
      onDialog = { joinFollower = "militia_captain" } },
    { id = "npc_tower_guard", kind = "npc", pos = Vector3(10, 0, -6), label = "塔卫",
      dialogId = "d_m04_tower_guard", rescue = true, carryFlag = "fate_refugees",
      rescueChoice = "邀他同行", rescueDeclineLabel = "门还要人守",
      rescueConfirmDialog = "d_m04_tower_guard_confirm",
      onDialog = { joinFollower = "tower_guard" } },

    -- 塔顶余烬容器（霜狼王死后解锁）
    { id = "tower_ember", kind = "lever", pos = Vector3(0, 0, -18),
      label = "塔顶余烬容器", triggerId = "t_extract_tower_ember",
      actionLabel = "将余烬抽出塔顶", dialogBeforeTrigger = "d_m04_before_extract", locked = true },
}

-- ---------------------------------------------------------------------------
-- 任务
-- ---------------------------------------------------------------------------

M04.Quest = {
    id = "q_m04",
    name = "白塔的最后一夜",
    brief = "白塔在陷落：霜狼一波波撞门，塔顶的余烬正在冷。塔内三层散着难民，护送要花时间，抽烬也要。随从倒下一个，这一夜就多一笔债。",
    objectives = {
        { id = "obj_tower_ember", type = "collect", desc = "守住白塔并抽取塔顶余烬", count = 1 },
    },
}

---@type HiddenObjective[]
M04.Hidden = {
    {
        id = "h_m04_no_follower_death",
        name = "一个都不许少",
        desc = "全程没有随从倒地",
        revealOnResult = true,
        hint = "他们跟着走，是因为信得过那身披风。",
        setFlag = "perfect_m04",
        condition = { type = "followerDeathsMax", max = 0, checkAt = "victory" },
    },
}

-- ---------------------------------------------------------------------------
-- 触发器
-- ---------------------------------------------------------------------------

---@type TriggerDef[]
-- 开场走 Meta.openingDialog，不再用 t_open 重播一遍。
M04.Triggers = {
    -- 崩塌旁白。collapseTime = 900；剩余约 75% / 50% / 25% → 225 / 450 / 675。归零句 delay = 900。
    {
        id = "t_collapse_snow", on = "onTimer", params = { delay = 225.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "雪先盖住垛口。塔影在白里矮了一截。", duration = 3.5 } },
    },
    {
        id = "t_collapse_lash", on = "onTimer", params = { delay = 450.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "风把雪拍进甲缝。才一眨眼，睫毛上已经结了一层。", duration = 3.5 } },
    },
    {
        id = "t_collapse_step", on = "onTimer", params = { delay = 675.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "台阶往上少。脚后那一级，被雪填平了。", duration = 3.5 } },
    },
    {
        id = "t_collapse_bury", on = "onTimer", params = { delay = 900.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "塔顶看不见了。白塔埋进这一夜的雪里，灯也不再露头。", duration = 3.5 } },
    },

    { id = "t_gate", on = "onEnterRegion", params = { x = 0, z = 12, radius = 8 }, once = true,
      actions = { { type = "dialogue", lines = M04.Dialogs.d_m04_gate } } },

    -- 霜狼波次
    { id = "t_wave_1", on = "onTimer", params = { delay = 20.0 }, once = true,
      actions = {
          { type = "subtitle", subtitleStyle = "env", text = "塔外传来狼嚎。狼潮贴上来了。", duration = 2.5 },
          { type = "spawnUnit", def = { enemyId = "frost_wolf" }, count = 4, aroundPlayer = true },
      } },
    { id = "t_wave_2", on = "onTimer", params = { delay = 45.0 }, once = true,
      actions = {
          { type = "subtitle", subtitleStyle = "env", text = "雪里全是眼睛。又一波贴门。", duration = 2.5 },
          { type = "spawnUnit", def = { enemyId = "frost_wolf" }, count = 6, aroundPlayer = true },
      } },
    { id = "t_wave_3", on = "onTimer", params = { delay = 70.0 }, once = true,
      actions = {
          { type = "dialogue", lines = M04.Dialogs.d_m04_alpha },
          { type = "spawnUnit", def = { enemyId = "frost_wolf_alpha" }, count = 1, x = 0, z = -14 },
          { type = "spawnUnit", def = { enemyId = "frost_wolf" }, count = 4, x = 0, z = -14 },
      } },

    -- 霜狼王死亡 → 解锁塔顶容器
    { id = "t_alpha_dead", on = "onUnitDeath", params = { unit = "霜狼王" }, once = true,
      actions = {
          { type = "unlock", ids = { "tower_ember" } },
          { type = "subtitle", subtitleStyle = "env", text = "狼群退了。塔顶的容器冷却下来。", duration = 3.0 },
      } },

    -- 临时 Lv.10 试炼
    { id = "t_temp_lv10", on = "onInteract", params = { interactId = "training_stele" }, once = true,
      actions = {
          { type = "dialogue", lines = M04.Dialogs.d_m04_train },
          { type = "tempLevel", level = 10, heal = true },
      } },

    -- 抽取余烬 → 胜利
    { id = "t_extract_tower_ember", on = "onInteract", params = { interactId = "tower_ember" }, once = true,
      actions = {
          { type = "hastenCollapse" },
          { type = "dialogue", lines = M04.Dialogs.d_m04_extract },
          { type = "questProgress", objType = "collect", count = 1 },
          { type = "victory", reason = "extract_tower_ember" },
      } },
}

return M04
