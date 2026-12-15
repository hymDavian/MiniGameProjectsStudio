-- ============================================================================
-- m01 燃尽的村庄 · 关卡数据（MapDef）
--
-- 对应 docs/campaign/CAMPAIGN_01_SCRIPT_M01_M03.md 的 m01 节点
-- 关卡装载器（LevelRunner）只读取本 schema 的通用字段：
--   Meta          地图元信息（出生点/计时/等级上限/随从/救援）
--   Victory       胜利条件（含胜利时推进的主线目标）
--   Interactables 可交互物（onPickup / onDialog / rescue / locked 声明式效果）
--   Dialogs / Quest / Hidden / Enemies / Triggers
-- ============================================================================

local TerrainCampaign = require("Game.Battle.TerrainCampaign")

local M01 = {}

-- ---------------------------------------------------------------------------
-- 元信息
-- ---------------------------------------------------------------------------

---@class MapMeta
---@field missionId string
---@field name string
---@field spawn Vector3
---@field collapseTime number       崩塌倒计时（秒），0 表示不限时
---@field levelCap integer          本图局内等级上限（GDD 12.3）
---@field startLevel integer|nil     起始等级（高等级章节 / 奥义验证；nil = 按 carry / 局外等级）
---@field clearExp integer|nil       首通结算额外经验（保证本章等级上限可达）
---@field rewardScaleFlag string|nil  分支选择 flag 名（按选择缩放结算奖励）
---@field rewardScales table<string, number>|nil  flag 值 → 奖励倍率（缺省 1.0）
---@field zeroRewardCompensation string|nil      零奖励分支的首次补偿标记 id
---@field zoneAllLostGrace number|nil  多区域地图全部失守的宽限秒数（缺省 5）
---@field rescueTotal integer       可救 NPC 总数
---@field followers string[]        开局剧情随从（FollowerData.Followers 的 id）
---@field openingDialog string|nil  开场对话（Dialogs 的 key）
---@field hearthInterlude boolean|nil 胜利后先播炉边静场，再进结算（首通限定）
---@field nextMission string|nil    胜利后推进到的下一张图（nil = 本分支终点）
---@field fogRadius number|nil      英雄基础视野半径（米，缺省 12；m03 洞内用 8）
---@field maxRelicTier integer|nil  本图允许携带的遗物最高 tier（GDD 14.5，缺省不限制）
---@field rewards { stardust: integer, fragments: table, relicUnlock: string[]|nil }|nil  首通结算产出
---@field mode string|nil           "arena" = 自由混战（结算评级分支判据）
---@field arenaSeed integer|nil     混战种子（存在时战斗 RNG 沿用它）
---@field terrainParams table|nil   地形参数（seed/amplitude/modifiers/flatten；nil = 旧固定地形）
---@field terrainSize { width: integer, height: integer, cell: number|nil }|nil  本图尺寸（缺省 48×48 / 2m）
---@field shops table[]|nil        关卡自带商店（装载时注册；剧情图商店走 Data/Shops.lua 静态注册）

---@type MapMeta
M01.Meta = {
    missionId = "m01_awakening",
    name = "燃尽的村庄",
    spawn = Vector3(6, 0, 24),
    collapseTime = 600,
    levelCap = 5,
    clearExp = 650,
    rescueTotal = 3,
    followers = { "ash_militia" },
    openingDialog = "d_opening",
    nextMission = "m02_silent_wood",
    maxRelicTier = 1,
    rewards = { stardust = 50, fragments = { [1] = 4 }, relicUnlock = { "brittle_focus" } },
    terrainParams = TerrainCampaign.Merge("m01_awakening", 48, {
        seed = 101,
        amplitude = 17.0,
        flatten = {
            { x = 6, z = 24, radius = 4.0 },   -- spawn
            { x = 10, z = 22, radius = 3.5 },  -- 村口链
            { x = 8, z = 14, radius = 3.5 },   -- 行商
            { x = 16, z = 10, radius = 3.5 },  -- 闸门
            { x = 16, z = 14, radius = 4.0 },  -- 存火石
            { x = 22, z = 28, radius = 4.0 },  -- 撤离廊转折
            { x = 34, z = 34, radius = 4.5 },  -- 撤离灯塔
            { x = 8, z = 30, radius = 3.5 },   -- 磨坊支路
            { x = 20, z = 24, radius = 3.5 },  -- 谷仓支路
            { x = -10, z = 14, radius = 3.0 }, -- 莉亚西洼链
        },
    }),
}

-- ---------------------------------------------------------------------------
-- 胜利条件
-- ---------------------------------------------------------------------------

---@type { type: string, reason: string, questProgress: { type: string, count: integer }|nil }
M01.Victory = {
    type = "escape",                          -- 走到撤离点交互即胜利
    reason = "escape",
    questProgress = { type = "reach", count = 1 },   -- 主线「撤离村庄」随胜利推进
}

-- ---------------------------------------------------------------------------
-- 可交互物
-- ---------------------------------------------------------------------------

---@class InteractableDef
---@field id string
---@field kind string          pickup / npc / lever / escape / shop
---@field pos Vector3
---@field label string
---@field itemId string|nil
---@field dialogId string|nil
---@field triggerId string|nil
---@field shopId string|nil
---@field rescue boolean|nil   计入救援。无 rescueChoice 时对话结束 +1；有则只在点选该选项后 +1
---@field carryFlag string|nil 救援成功时写入剧情 flag（CastRoster 命运追踪的数据源）
---@field rescueChoice string|nil  对话播完后的选项文案；点它才救援，拒绝不加
---@field rescueDeclineLabel string|nil  拒绝承诺的叙事按钮文案；缺省「暂且不理」
---@field rescueConfirmDialog string|nil  点选 rescueChoice 后先播此对话，播完才 +1 并移除 NPC
---@field dialogBeforeShop string|nil  商店首次交互先播此对话，播完再打开商店
---@field locked boolean|nil   初始禁用，由效果表 unlock 解锁
---@field onPickup table|nil   拾取后的声明式效果（见 InteractFx）
---@field onDialog table|nil   对话结束后的声明式效果（见 InteractFx）
---@field consequenceHint string|nil  选择 UI 顶部的延期后果提示（只进 UI 浮层，不写进旁白）

---@type InteractableDef[]
M01.Interactables = {
    {
        id = "emberstone_chest", kind = "pickup",
        pos = Vector3(16, 0, 14), label = "存火石",
        itemId = "emberstone",
        onPickup = {
            questProgress = { type = "collect", count = 1 },
            unlock = { "escape_point" },
            dialog = "d_emberstone_taken",
            toast = "拿到存火石。撤离点已开启。",
        },
    },
    {
        -- 匪徒营地后的奖励：带主动技能的第一件物品（M1 竖切）
        id = "flame_orb_chest", kind = "pickup",
        pos = Vector3(22, 0, 10), label = "烈焰宝珠",
        itemId = "flame_orb",
    },
    {
        id = "npc_villager_tim", kind = "npc",
        pos = Vector3(4, 0, 6), label = "提姆",
        dialogId = "d_tim",
        rescue = true, carryFlag = "fate_tim",
        rescueChoice = "答应带走",
        rescueDeclineLabel = "改日再说",
        rescueConfirmDialog = "d_tim_rescue",
    },
    {
        id = "npc_villager_lyia", kind = "npc",
        pos = Vector3(-14, 0, 14), label = "莉亚",
        dialogId = "d_lyia",
        rescue = true, carryFlag = "fate_lyia",
        rescueChoice = "答应带走",
        rescueDeclineLabel = "先去拿存火石",
        rescueConfirmDialog = "d_lyia_rescue",
    },
    {
        id = "npc_elder", kind = "npc",
        pos = Vector3(10, 0, -4), label = "玛拉",
        dialogId = "d_mara",
        rescue = true, carryFlag = "fate_mara",
        rescueChoice = "答应带走",
        rescueDeclineLabel = "先走主路",
        rescueConfirmDialog = "d_mara_rescue",
    },
    {
        id = "lever_gate", kind = "lever",
        pos = Vector3(16, 0, 10), label = "村口闸门",
        triggerId = "t_gate_open",
        actionLabel = "拉开闸门",
    },
    {
        id = "merchant", kind = "shop",
        pos = Vector3(8, 0, 14), label = "行商",
        shopId = "shop_m01",
        dialogBeforeShop = "d_merchant",
    },
    {
        -- 撤离点：拿到存火石后解锁（onPickup.unlock）
        id = "escape_point", kind = "escape",
        pos = Vector3(34, 0, 34), label = "撤离",
        triggerId = "escape",
        locked = true,
    },
}

-- ---------------------------------------------------------------------------
-- 对话
-- ---------------------------------------------------------------------------

M01.Dialogs = {
    d_opening = {
        { speaker = "", text = "耳骨里一阵共鸣，像有人从背后推了一把。" },
        { speaker = "", text = "黄昏压着炼钢村，钢水还红着。" },
        { speaker = "", text = "村长家有块存火石。拿到它，撤离灯塔才亮。" },
        { speaker = "", text = "巷子里有人哭。声音闷在火里，一阵接一阵。" },
        { speaker = "", text = "火已经卷到屋檐。再慢，路就断了。" },
    },
    d_merchant = {
        { speaker = "商人", text = "生面孔。哪边的？" },
        { speaker = "骑士", text = "回廊。取火。" },
        { speaker = "商人", text = "摊子就搁这儿。火卷到那边，我收摊。" },
        { speaker = "骑士", text = "你不跑？" },
        { speaker = "商人", text = "跑过一回。回来的人没几个，我还认得路。" },
        { speaker = "商人", text = "灯油、药。拿走，别讲价。" },
    },
    d_tim = {
        { speaker = "提姆", text = "你是谁？" },
        { speaker = "骑士", text = "路过。你一个人？" },
        { speaker = "提姆", text = "我娘去搬石头了。门让火封死。" },
        { speaker = "骑士", text = "我带你走。抓住披风。" },
    },
    d_lyia = {
        { speaker = "莉亚", text = "谁在那儿？" },
        { speaker = "骑士", text = "过路的。别喊了。" },
        { speaker = "莉亚", text = "谷仓在烧。……我喊不动了。" },
        { speaker = "骑士", text = "听见了。过来。" },
    },
    d_mara = {
        { speaker = "玛拉", text = "哪来的？披风不像村里的。" },
        { speaker = "骑士", text = "过路。" },
        { speaker = "玛拉", text = "腿断了。存火石本该我送出去。" },
        { speaker = "骑士", text = "石头我来拿。你跟我走。" },
    },
    d_tim_rescue = {
        { speaker = "提姆", text = "……你真答应了。" },
        { speaker = "骑士", text = "抓紧，别松手。" },
    },
    d_lyia_rescue = {
        { speaker = "莉亚", text = "我以为谷仓里只剩我一个。" },
        { speaker = "骑士", text = "走。灯塔那边见。" },
    },
    d_mara_rescue = {
        { speaker = "玛拉", text = "拿走石头也好。别让人白等。" },
        { speaker = "骑士", text = "我背你。扶稳。" },
    },
    d_emberstone_taken = {
        { speaker = "", text = "石头离开原处。村里的热一下涌上来。" },
    },
    d_gate = {
        { speaker = "", text = "闸门还闩着。火在门那边卷。" },
        { speaker = "骑士", text = "闩烫手。再晚就扳不开。" },
        { speaker = "", text = "门让开一条缝。通往村长家的路露出来。" },
    },
}

-- ---------------------------------------------------------------------------
-- 任务
-- ---------------------------------------------------------------------------

M01.Quest = {
    id = "q_m01",
    name = "燃尽的村庄",
    brief = "炼钢村在烧。火海卷没屋檐之前，取走村长的存火石，撤向亮起灯塔的撤离处。巷里还有哭声，没人提过该不该管。",
    objectives = {
        { id = "obj_emberstone", type = "collect", desc = "到村长家取走存火石", count = 1 },
        { id = "obj_escape",     type = "reach",   desc = "带着火石走向亮起的撤离灯塔", count = 1 },
    },
}

-- 隐藏目标结构复用 Quest 的 HiddenObjective 类
---@type HiddenObjective[]
M01.Hidden = {
    {
        id = "h_m01_all_children",
        name = "一个都不能少",
        desc = "救下 3 人",
        revealOnResult = true,
        hint = "提姆、莉亚、玛拉还没出村。答应带他们走，再领到灯塔。",
        setFlag = "perfect_m01",
        condition = { type = "rescuedMin", count = 3 },
        onComplete = { setFlag = "saved_all_children" },
    },
}

-- ---------------------------------------------------------------------------
-- 敌人
-- ---------------------------------------------------------------------------

---@class EnemyDef
---@field enemyId string|nil    引用 Data/Enemies 注册 id（展开后其余字段可省略）
---@field name string|nil
---@field faction string|nil     阵营，缺省 hostile_a
---@field pos Vector3
---@field maxHp number|nil
---@field atk number|nil
---@field atkElement string|nil 普攻伤害类型，缺省 physical
---@field level integer|nil
---@field armor number|nil
---@field mr number|nil
---@field gold integer|nil      击杀掉落金币（缺省 10）
---@field atkRange number|nil
---@field atkSpeed number|nil
---@field moveSpeed number|nil
---@field aggroRange number|nil
---@field scale number|nil       体型（人形为角色缩放，球体为占位缩放）
---@field human boolean|nil      true 使用骨骼角色模型
---@field beast boolean|nil      true 使用四足野兽模型
---@field behavior string|nil    aggressive / defensive / passive（缺省 aggressive）
---@field tag string|nil         分类标签（treant / ghost / boss / sprout）
---@field tint Color|nil        角色材质染色

---@type EnemyDef[]
M01.Enemies = {
    -- 前两个靠近出生点 (-20,-20)，让玩家一开局就能进入战斗
    { enemyId = "ash_beast", pos = Vector3(-24, 0, -26) },
    { enemyId = "ash_hound", pos = Vector3(-15, 0, -26) },
    { enemyId = "ash_brute", pos = Vector3(14, 0, -14) },
    { enemyId = "bandit_veteran", pos = Vector3(20, 0, 5) },
    -- 烬魂（hostile_b）：撤离走廊的远程魔法残魂，脆皮、打 mr 线
    { enemyId = "cinder_wisp_scout", pos = Vector3(-18, 0, 0) },
    { enemyId = "cinder_wisp", pos = Vector3(-24, 0, -8) },
}

-- ---------------------------------------------------------------------------
-- 触发器（GDD 17.3）
-- ---------------------------------------------------------------------------

---@type TriggerDef[]
M01.Triggers = {
    {
        id = "t_intro_tip", on = "onTimer", params = { delay = 2.0 }, once = true,
        actions = { { type = "subtitle", text = "村口那边有东西动了。灰兽不认生人。", duration = 3.0 } },
    },
    -- 崩塌旁白。collapseTime = 600；onTimer.delay 是载入后的秒数。
    -- 剩余约 75% / 50% / 25% → 150 / 300 / 450。归零句 delay = 600，由失败帧补一次计时才播得到。
    {
        id = "t_collapse_sky", on = "onTimer", params = { delay = 150.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "天又往里卷了一圈。烟先弯，屋脊跟着矮下去。", duration = 3.5 } },
    },
    {
        id = "t_collapse_heat", on = "onTimer", params = { delay = 300.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "热浪贴上脸。吸进去的，是烫过的铁。", duration = 3.5 } },
    },
    {
        id = "t_collapse_road", on = "onTimer", params = { delay = 450.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "路在脚下缩短。脚后跟外，地已经不在了。", duration = 3.5 } },
    },
    {
        id = "t_collapse_close", on = "onTimer", params = { delay = 600.0 }, once = true,
        actions = { { type = "subtitle", subtitleStyle = "env", text = "天合上了。炼钢村折进火里，不再有边。", duration = 3.5 } },
    },
    {
        id = "t_kill_three", on = "onKillCount", params = { count = 3 }, once = true,
        actions = { { type = "subtitle", text = "村里的守势松动了。", duration = 2.5 } },
    },
    {
        id = "t_bandit_low", on = "onHpBelow", params = { unit = "老练匪徒", pct = 0.5 }, once = true,
        actions = { { type = "subtitle", text = "老练匪徒：找错人了！", duration = 2.5 } },
    },
    {
        id = "t_gate_open", on = "onInteract", params = { interactId = "lever_gate" }, once = true,
        actions = { { type = "dialogue", lines = M01.Dialogs.d_gate } },
    },
}

return M01