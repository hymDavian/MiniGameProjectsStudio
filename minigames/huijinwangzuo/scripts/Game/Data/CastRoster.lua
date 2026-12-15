-- ============================================================================
-- 人物名册（命运追踪 / 炉边静场共用的数据源）
--
-- 只存事实：哪个 flag 代表谁回来了、没回来时眼前是什么、
-- 回到炉边后会说什么。不读存档、不碰 UI、不做判定。
--
-- 文案纪律：场景内不用第二人称"你"；NPC 说自己的话，
-- 旁白讲眼前发生了什么。跨季预告一律不写。
-- ============================================================================

local CastRoster = {}

---@class CastEntry
---@field id string             名册 key
---@field flag string           被救援时写入的剧情 flag
---@field chapter string        首次登场的章节 id（按 MissionOrder 过滤）
---@field name string           追踪行里显示的名字
---@field pending string        还没回来时的现状（旁白，第三人称）
---@field saved table           回到炉边后的一句现状（叙事者第三人称，与 open/close 连续合并）

--- 章节推进顺序；命运追踪只显示已经登场过的人
---@type string[]
CastRoster.ORDER = {
    "m01_awakening", "m02_silent_wood", "m03_deep_mine", "m04_castle",
    "m05_dune_caravan", "m06_forge_heart", "m07_corridor_rift",
    "m08_memory_sea", "m09_throne_antec", "m10_ashen_throne",
}

---@type CastEntry[]
CastRoster.ENTRIES = {
    {
        id = "tim", flag = "fate_tim", chapter = "m01_awakening", name = "提姆",
        pending = "提姆还没走到灯塔。",
        saved = { speaker = "", text = "提姆的石子还在兜里，手指不抖了。" },
    },
    {
        id = "lyia", flag = "fate_lyia", chapter = "m01_awakening", name = "莉亚",
        pending = "莉亚还在村口那头。",
        saved = { speaker = "", text = "莉亚在炉边睡着了，谷仓那边不再烧。" },
    },
    {
        id = "mara", flag = "fate_mara", chapter = "m01_awakening", name = "玛拉",
        pending = "玛拉被人背着的消息还没传回来。",
        saved = { speaker = "", text = "玛拉的腿还疼，总算没撂在火里。" },
    },
    {
        id = "ying", flag = "ying_rescued", chapter = "m02_silent_wood", name = "萤",
        pending = "萤还留在猎人的营火边。",
        saved = { speaker = "", text = "萤的嗓子好些了，这儿没人绑她。" },
    },
    {
        id = "captives", flag = "captives_saved", chapter = "m02_silent_wood", name = "营火边的俘虏",
        pending = "营火边的俘虏还没松绑。",
        saved = { speaker = "", text = "俘虏的绳子解开了，手还在抖。" },
    },
    {
        id = "miners", flag = "miners_saved", chapter = "m03_deep_mine", name = "巷道里的矿工",
        pending = "巷道里的矿工还压在碎石下。",
        saved = { speaker = "", text = "矿道的碎石清开了，底下还能通气。" },
    },
    {
        id = "refugees", flag = "fate_refugees", chapter = "m04_castle", name = "白塔的难民",
        pending = "白塔那一层的人还没下楼。",
        saved = { speaker = "", text = "白塔的孩子睡着了，火没熄。" },
    },
    {
        id = "caravan", flag = "fate_caravan", chapter = "m05_dune_caravan", name = "商队幸存者",
        pending = "商队的人还困在风暴里。",
        saved = { speaker = "", text = "商队的风小了，车轴还能修。" },
    },
    {
        id = "priests", flag = "fate_priests", chapter = "m06_forge_heart", name = "祭司",
        pending = "祭司还守在炉口。",
        saved = { speaker = "", text = "祭司让开了炉口，该记的都记下了。" },
    },
    {
        id = "corridor", flag = "fate_corridor", chapter = "m07_corridor_rift", name = "回廊的难民",
        pending = "街口的难民还没进安全区。",
        saved = { speaker = "", text = "回廊的街口安静了，门关得上。" },
    },
}

---@class HearthInterlude
---@field open table[]    开场旁白
---@field close table[]   收束旁白

---@type table<string, HearthInterlude>
CastRoster.INTERLUDES = {
    m02_silent_wood = {
        open = {
            { speaker = "", text = "炉口的火压低了。有人往这边走，脚步比来时稳。" },
        },
        close = {
            { speaker = "", text = "火没灭。位置还留着。" },
        },
    },
    m06_forge_heart = {
        open = {
            { speaker = "", text = "炉边添了柴。这一夜没有谁被点名。" },
        },
        close = {
            { speaker = "", text = "灰落下来。坐着的人不多，火还够分。" },
        },
    },
}

return CastRoster
