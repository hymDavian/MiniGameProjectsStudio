-- ============================================================================
-- 对话系统（GDD 11.1 电影条）
--
-- 上下黑边 + 底部对话条 + 打字机效果 + 点击推进
-- ============================================================================

local Dialogue = {}

--- 按字符数截取 UTF-8 字符串（不切断多字节）
---@param s string
---@param n integer
---@return string
local function utf8Sub(s, n)
    if n <= 0 then return "" end
    local count = 0
    local i = 1
    while i <= #s do
        local b = s:byte(i)
        local len = 1
        if b >= 0xF0 then len = 4
        elseif b >= 0xE0 then len = 3
        elseif b >= 0xC0 then len = 2 end
        count = count + 1
        if count > n then
            return s:sub(1, i - 1)
        end
        i = i + len
    end
    return s
end

---@class DialogueLine
---@field speaker string    说话人（空字符串 = 旁白）
---@field text string

-- 连续同一说话人（含旁白）满 3 句时，不再一句一打字机：
-- 合并成一段大文本；过长时最多拆成 3 段，避免同一人反复点屏。
local MIN_MERGE_LINES = 3
local MAX_MERGE_CHUNKS = 3
local MERGE_SEPARATOR = "\n"

---@param line table
---@param text string
---@return table
local function CloneLineWithText(line, text)
    local copy = {}
    for k, v in pairs(line) do copy[k] = v end
    copy.text = text
    return copy
end

--- 把连续同说话人的句子合并成不超过 3 段的大文本（不改动原始数据）
---@param lines DialogueLine[]
---@return DialogueLine[]
local function CoalesceSameSpeaker(lines)
    if not lines or #lines < MIN_MERGE_LINES then return lines or {} end

    local result = {}
    local i = 1
    while i <= #lines do
        local first = lines[i]
        if not first then break end

        local speaker = first.speaker or ""
        local last = i
        while last + 1 <= #lines
            and lines[last + 1]
            and (lines[last + 1].speaker or "") == speaker do
            last = last + 1
        end

        local count = last - i + 1
        if count >= MIN_MERGE_LINES then
            local chunkCount = math.min(MAX_MERGE_CHUNKS, math.ceil(count / MIN_MERGE_LINES))
            local base = math.floor(count / chunkCount)
            local extra = count % chunkCount
            local cursor = i
            for c = 1, chunkCount do
                local take = base + (c <= extra and 1 or 0)
                local parts = {}
                for k = 0, take - 1 do
                    parts[#parts + 1] = lines[cursor + k].text
                end
                result[#result + 1] = CloneLineWithText(lines[cursor], table.concat(parts, MERGE_SEPARATOR))
                cursor = cursor + take
            end
        else
            for k = i, last do result[#result + 1] = lines[k] end
        end
        i = last + 1
    end
    return result
end

---@type DialogueLine[]
local queue_ = {}
local index_ = 0
local charProgress_ = 0
local CHARS_PER_SEC = 40      -- GDD 11.1
local active_ = false
local onFinish_ = nil

-- 回调（由 UI 层注册）
Dialogue.onShowLine = nil     -- function(speaker, visibleText, fullText, isTyping)
Dialogue.onShowBar = nil      -- function(show)

--- 开始一段对话
---@param lines DialogueLine[]
---@param onFinish fun()|nil
function Dialogue.Play(lines, onFinish)
    queue_ = CoalesceSameSpeaker(lines)
    index_ = 1                  -- Lua 数组从 1 开始，不能是 0
    charProgress_ = 0
    active_ = #queue_ > 0
    onFinish_ = onFinish

    if Dialogue.onShowBar then Dialogue.onShowBar(active_) end
    if active_ then
        Dialogue._ShowCurrent()
    elseif onFinish_ then
        onFinish_()
    end
end

function Dialogue._ShowCurrent()
    local line = queue_[index_]
    if not line then return end
    charProgress_ = 0
    if Dialogue.onShowLine then
        Dialogue.onShowLine(line.speaker, "", line.text, true)
    end
end

--- 每帧更新打字机
---@param dt number
function Dialogue.Update(dt)
    if not active_ then return end
    local line = queue_[index_]
    if not line then return end

    local total = #line.text
    if charProgress_ < total then
        charProgress_ = math.min(total, charProgress_ + CHARS_PER_SEC * dt)
        -- 按字符数截断（中文按字节算，用 utf8 处理）
        local n = math.floor(charProgress_)
        local visible = utf8Sub(line.text, n)
        if Dialogue.onShowLine then
            Dialogue.onShowLine(line.speaker, visible, line.text, true)
        end
    end
end

--- 点击推进：未打完则立即显示全文，否则下一句
---@return boolean 是否消耗了这次点击
function Dialogue.Advance()
    if not active_ then return false end
    local line = queue_[index_]
    if not line then return false end

    local total = #line.text
    if charProgress_ < total then
        -- 立即显示全文
        charProgress_ = total
        if Dialogue.onShowLine then
            Dialogue.onShowLine(line.speaker, line.text, line.text, false)
        end
        return true
    end

    -- 下一句
    index_ = index_ + 1
    if index_ > #queue_ then
        Dialogue.Stop()
        Dialogue.RunFinish()
        return true
    end
    Dialogue._ShowCurrent()
    return true
end

--- 立即结束（不跑结束回调；跳过对话要另外 RunFinish，避免取烬后的胜利被跳过吃掉）
function Dialogue.Stop()
    active_ = false
    queue_ = {}
    index_ = 1
    if Dialogue.onShowBar then Dialogue.onShowBar(false) end
end

--- 跑一次结束回调并清掉，避免跳过和点完各跑一遍
function Dialogue.RunFinish()
    local fn = onFinish_
    onFinish_ = nil
    if fn then fn() end
end

--- 在已有结束回调之后再接一段（取烬旁白播完再结算）
---@param fn fun()
function Dialogue.ChainOnFinish(fn)
    if not fn then return end
    local prev = onFinish_
    onFinish_ = function()
        if prev then prev() end
        fn()
    end
end

---@return boolean
function Dialogue.IsActive()
    return active_
end

--- 当前句的已经过字符数（打字机进度，调试/验收用）
---@return number
function Dialogue.GetTypedChars()
    return charProgress_
end

return Dialogue