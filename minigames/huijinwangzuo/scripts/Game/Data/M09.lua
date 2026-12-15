-- ============================================================================
-- m09 · 王座前厅（MapDef）
--
-- 对应 docs/campaign/CAMPAIGN_01.md 6.10。守炉残卫精英连战 + 守炉主脑。
-- 表面叙事接 m08：从记忆之海出来，残骸拦路验证，穿过他们才走向王座。
-- 主脑濒死时可选择停手（「停手」交互）。判定与数值不在文案里改。
-- ============================================================================

local TerrainCampaign = require("Game.Battle.TerrainCampaign")

local M09 = {}

---@type MapMeta
M09.Meta = {
    missionId = "m09_throne_antec",
    name = "王座前厅",
    spawn = Vector3(0, 0, 16),
    collapseTime = 900,
    levelCap = 19,
    clearExp = 2600,
    rescueTotal = 0,
    followers = {},
    openingDialog = "d_m09_open",
    nextMission = "m10_ashen_throne",
    fogRadius = 10,
    maxRelicTier = 4,
    rewards = { stardust = 160, fragments = { [3] = 10 }, relicUnlock = { "warden_sigil" } },
    terrainSize = { width = 40, height = 40, cell = 2.0 },
    terrainParams = TerrainCampaign.Merge("m09_throne_antec", 40, {
        seed = 901,
        amplitude = 19.0,
        flatten = {
            { x = 0, z = 16, radius = 4.0 },   -- spawn
            { x = 8, z = 12, radius = 3.5 },   -- 守炉补给
            { x = 0, z = 4, radius = 3.5 },    -- 卫阵廊
            { x = 0, z = -10, radius = 4.5 },  -- 审判庭 / 主脑
        },
    }),
}

M09.Victory = {
    type = "custom",
    reason = "pass_wardens",
    questProgress = nil,
}

M09.Dialogs = {
    d_m09_open = {
        { speaker = "", text = "记忆之海在身后合上。掌心那点余温还在，前厅的风已经把它吹薄。" },
        { speaker = "", text = "门槛前停着一个人。那头的人没有跟进来。" },
        { speaker = "", text = "灰落在石砖上，厚得像一场不肯化的雪。" },
        { speaker = "", text = "守炉人留下的残骸拦在路上。甲还扣着，站成一排。" },
        { speaker = "骑士", text = "他们的眼睛不看我。像在对一把剑说话。" },
        { speaker = "", text = "残卫要做验证。穿过他们，路才通向王座。" },
        { speaker = "", text = "厅心有东西等了很久。脚步声像从很远的冬天传过来。" },
        { speaker = "", text = "回廊深处没有一点声音。只有这道还没让开的门。" },
    },
    d_m09_shop = {
        { speaker = "商人", text = "生面孔。守炉补给，验证开始前最后一摊。" },
        { speaker = "骑士", text = "残卫就要站起来。你还卖？" },
        { speaker = "商人", text = "他们验证的是你，不是我。药卖完我就走。" },
        { speaker = "商人", text = "符、药——要就拿。" },
    },
    d_m09_spare_prep = {
        { speaker = "守炉主脑", text = "……够了吧。" },
        { speaker = "骑士", text = "雪里那个年轻人背着一个女孩走过。我记得他的脚步。" },
        { speaker = "骑士", text = "他数过人头。三十七。还有一个女孩没走到火边。他把这叫正确答案。" },
        { speaker = "骑士", text = "我还能再打。可你们在等我收剑。" },
        { speaker = "守炉主脑", text = "你收剑，这一下就和那个冬天不一样。" },
        { speaker = "守炉主脑", text = "我会记住。你自己也要记住。" },
    },
    d_m09_warden = {
        { speaker = "守炉残卫", text = "守炉人把我们留在这儿。这是验证。" },
        { speaker = "守炉残卫", text = "甲上有他们的印。我们是留下来的。" },
        { speaker = "骑士", text = "他们出剑。剑上没有恨。" },
        { speaker = "守炉残卫", text = "赢不了我们，就赢不了它。" },
    },
    d_m09_prime = {
        { speaker = "守炉主脑", text = "我们等了很久。" },
        { speaker = "守炉主脑", text = "久到忘了为什么等。" },
        { speaker = "守炉主脑", text = "如果你能停下——" },
        { speaker = "守炉主脑", text = "……那就停下。" },
    },
    d_m09_spare = {
        { speaker = "", text = "我收回了手。" },
        { speaker = "守炉主脑", text = "……好。" },
        { speaker = "守炉主脑", text = "记住这一手。" },
        { speaker = "", text = "残卫们一个接一个跪下。" },
        { speaker = "骑士", text = "他不再停。我这次停了。" },
        { speaker = "", text = "剑入鞘。前厅把路让开。" },
    },
    d_m09_break = {
        { speaker = "", text = "最后一击落下。" },
        { speaker = "守炉主脑", text = "……谢谢。" },
        { speaker = "", text = "前厅安静下来。" },
    },
}

---@type EnemyDef[]
M09.Enemies = {
    { enemyId = "warden_sentinel", pos = Vector3(-12, 0, 6) },
    { enemyId = "warden_sentinel", pos = Vector3(12, 0, 6) },
    { enemyId = "warden_sentinel", pos = Vector3(-18, 0, -6) },
    { enemyId = "warden_sentinel", pos = Vector3(18, 0, -6) },
    { enemyId = "warden_sentinel", pos = Vector3(-8, 0, -16) },
    { enemyId = "warden_sentinel", pos = Vector3(8, 0, -16) },
}

---@type InteractableDef[]
M09.Interactables = {
    { id = "warden_shop", kind = "shop", pos = Vector3(8, 0, 12),
      label = "守炉补给", shopId = "shop_warden", dialogBeforeShop = "d_m09_shop" },

    { id = "spare_wardens", kind = "lever", pos = Vector3(0, 0, -20),
      label = "停手", triggerId = "t_spare",
      actionLabel = "收回剑锋", dialogBeforeTrigger = "d_m09_spare_prep", locked = true },
}

M09.Quest = {
    id = "q_m09",
    name = "王座前厅",
    brief = "记忆之海合上之后，残卫还拦在前厅。穿过他们，路才通向王座。",
    objectives = {
        { id = "obj_pass", type = "collect", desc = "通过守炉验证（击溃或停手）", count = 1 },
    },
}

---@type HiddenObjective[]
M09.Hidden = {
    {
        id = "h_m09_spare_wardens",
        name = "他们等了很久",
        desc = "在战斗中停手，放过守炉人",
        revealOnResult = true,
        hint = "他们的攻击里没有杀意。",
        setFlag = "perfect_m09",
        condition = { type = "inspect", objectId = "spare_wardens" },
    },
}

---@type TriggerDef[]
-- 开场走 Meta.openingDialog，不再用 t_open 重播一遍。
M09.Triggers = {
    -- 崩塌旁白。collapseTime = 900；剩余约 75% / 50% / 25% → 225 / 450 / 675。归零句 delay = 900。
    {
        id = "t_collapse_pillar", on = "onTimer", params = { delay = 225.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "厅柱上的灰往下落。甲上的印还在，光暗了一圈。", duration = 3.5 } },
    },
    {
        id = "t_collapse_shadow", on = "onTimer", params = { delay = 450.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "残卫的影子拉长，贴到脚边。石地开始发烫。", duration = 3.5 } },
    },
    {
        id = "t_collapse_door", on = "onTimer", params = { delay = 675.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "前厅的门在背后变窄。验证的光只剩一条缝。", duration = 3.5 } },
    },
    {
        id = "t_collapse_hall", on = "onTimer", params = { delay = 900.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "前厅熄了。通往王座的那截路，也被灰盖住。", duration = 3.5 } },
    },
    { id = "t_warden", on = "onEnterRegion", params = { x = 0, z = 2, radius = 10 }, once = true,
      actions = { { type = "dialogue", lines = M09.Dialogs.d_m09_warden } } },

    { id = "t_wave_1", on = "onTimer", params = { delay = 20.0 }, once = true,
      actions = {
          { type = "subtitle", text = "两侧的残卫站起来。守炉的印还在甲上，验证还没做完。", duration = 3.2 },
          { type = "spawnUnit", def = { enemyId = "warden_sentinel" }, count = 3, aroundPlayer = true },
      } },
    { id = "t_wave_2", on = "onTimer", params = { delay = 40.0 }, once = true,
      actions = {
          { type = "subtitle", text = "最后一排也动了。他们一声不吭，把来人往厅心送。", duration = 3.2 },
          { type = "spawnUnit", def = { enemyId = "warden_sentinel" }, count = 4, aroundPlayer = true },
      } },

    { id = "t_prime_intro", on = "onTimer", params = { delay = 60.0 }, once = true,
      actions = {
          { type = "dialogue", lines = M09.Dialogs.d_m09_prime },
          { type = "spawnUnit", def = { enemyId = "warden_prime" }, count = 1, x = 0, z = -16 },
      } },
    { id = "t_prime_low", on = "onHpBelow", params = { unit = "守炉主脑", pct = 0.10 }, once = true,
      actions = {
          { type = "unlock", ids = { "spare_wardens" } },
          { type = "subtitle", text = "守炉主脑的动作慢了下来。它在等一个选择。", duration = 3.0 },
      } },

    { id = "t_spare", on = "onInteract", params = { interactId = "spare_wardens" }, once = true,
      actions = {
          { type = "dialogue", lines = M09.Dialogs.d_m09_spare },
          { type = "setFlag", flag = "fate_wardens_spared", value = true },
          { type = "completeHidden", id = "h_m09_spare_wardens" },
          { type = "questProgress", objType = "collect", count = 1 },
          { type = "victory", reason = "spare_wardens" },
      } },

    { id = "t_prime_dead", on = "onUnitDeath", params = { unit = "守炉主脑" }, once = true,
      actions = {
          { type = "dialogue", lines = M09.Dialogs.d_m09_break },
          { type = "setFlag", flag = "fate_wardens_felled", value = true },
          { type = "questProgress", objType = "collect", count = 1 },
          { type = "victory", reason = "break_wardens" },
      } },
}

return M09
