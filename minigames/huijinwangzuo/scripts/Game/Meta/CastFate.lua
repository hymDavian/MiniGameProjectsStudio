-- ============================================================================
-- 人物命运的派生呈现
--
-- 把剧情 flag 折成两种玩家看得见的东西：
--   Line()        任务卡下方的一行追踪（还没回来的人 / 已经到炉边的人）
--   HearthLines() 炉边静场的对话行（按已救人物拼台词）
--
-- 纯函数：只吃 flags 与章节 id，不读存档、不碰 UI。
-- 文案纪律：不写第二人称"你"，不预告别的剧本。
-- ============================================================================

local Roster = require("Game.Data.CastRoster")

local CastFate = {}

---@param chapterId string|nil
---@return integer  未知章节返回 0（不显示任何人物）
local function ChapterIndex(chapterId)
    for i, id in ipairs(Roster.ORDER) do
        if id == chapterId then return i end
    end
    return 0
end

--- 截至当前章已登场的人物
---@param chapterId string|nil
---@return CastEntry[]
local function VisibleEntries(chapterId)
    local upto = ChapterIndex(chapterId)
    local out = {}
    if upto == 0 then return out end
    for _, entry in ipairs(Roster.ENTRIES) do
        local idx = 0
        for i, id in ipairs(Roster.ORDER) do
            if id == entry.chapter then idx = i break end
        end
        if idx > 0 and idx <= upto then out[#out + 1] = entry end
    end
    return out
end

--- 名字过多时截断，避免任务卡换行溢出
---@param names string[]
---@param limit integer
---@return string
local function JoinNames(names, limit)
    if #names <= limit then return table.concat(names, "、") end
    local shown = {}
    for i = 1, limit do shown[i] = names[i] end
    return table.concat(shown, "、") .. "等 " .. #names .. " 人"
end

--- 任务卡下方的一行。返回 "" 表示不显示（无章节上下文 / 还没人登场）。
---@param flags table<string, any>|nil
---@param chapterId string|nil
---@return string
function CastFate.Line(flags, chapterId)
    local entries = VisibleEntries(chapterId)
    if #entries == 0 then return "" end

    flags = flags or {}
    local saved, pending = {}, {}
    for _, entry in ipairs(entries) do
        if flags[entry.flag] then
            saved[#saved + 1] = entry.name
        else
            pending[#pending + 1] = entry.name
        end
    end

    -- 前厅的选择也在这里留痕；P1 没有选择面板可挂提示，转由本行呈现
    -- 前厅的选择是当下最相关的命运，插到首位，避免被十个人名截断掉
    if flags.fate_wardens_spared then
        table.insert(saved, 1, "前厅的残卫")
    elseif flags.fate_wardens_felled then
        table.insert(pending, 1, "前厅的残卫")
    end

    local parts = {}
    if #saved > 0 then
        parts[#parts + 1] = "到了炉边：" .. JoinNames(saved, 3)
    end
    if #pending > 0 then
        parts[#parts + 1] = "还在路上：" .. JoinNames(pending, 2)
    end
    return table.concat(parts, "  ")
end

--- 炉边静场。返回可直接喂给 Dialogue.Play 的 lines。
--- 无对应章节 / 没有任何已救人物时返回空表，调用方直接跳过演出。
---@param flags table<string, any>|nil
---@param chapterId string|nil
---@return table[]
function CastFate.HearthLines(flags, chapterId)
    local script = Roster.INTERLUDES[chapterId]
    if not script then return {} end

    flags = flags or {}
    local lines = {}
    for _, line in ipairs(script.open) do
        lines[#lines + 1] = line
    end

    local count = 0
    for _, entry in ipairs(VisibleEntries(chapterId)) do
        if flags[entry.flag] and count < 3 then
            lines[#lines + 1] = entry.saved
            count = count + 1
        end
    end

    -- 没回来的人只提名字，不写"你救的人"
    local missing = {}
    for _, entry in ipairs(VisibleEntries(chapterId)) do
        if not flags[entry.flag] then missing[#missing + 1] = entry.name end
    end
    if #missing > 0 then
        local names = missing
        if #names > 2 then
            names = { missing[1], missing[2] }
        end
        lines[#lines + 1] = {
            speaker = "",
            text = table.concat(names, "、") .. "还没到。位置空着。",
        }
    end

    for _, line in ipairs(script.close) do
        lines[#lines + 1] = line
    end

    -- 静场专用说话人标签，与取烬旁白（speaker=""）及下章 opening 区分
    local tagged = {}
    for _, line in ipairs(lines) do
        tagged[#tagged + 1] = { speaker = "炉边", text = line.text }
    end
    return tagged
end

return CastFate
