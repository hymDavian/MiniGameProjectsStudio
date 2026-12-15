-- ============================================================================
-- 任务系统（GDD 7.5 / 7.6）
--
-- 三级目标：主线 / 支线 / 隐藏
-- 隐藏目标 revealOnResult 时在结算面板揭示
-- ============================================================================

local Quest = {}

---@class Objective
---@field id string
---@field type string      kill / collect / reach
---@field desc string
---@field count integer
---@field current integer
---@field done boolean
---@field hidden boolean
---@field revealed boolean
---@field hint string

---@class HiddenObjective
---@field id string
---@field name string
---@field desc string
---@field done boolean|nil       AddHidden 构造时补齐，数据行不填
---@field revealed boolean|nil   AddHidden 构造时补齐，数据行不填
---@field revealOnResult boolean
---@field hint string
---@field setFlag string|nil
---@field revealOn table|nil    主动揭示条件（HiddenTask 解释）
---@field condition table|nil   达成条件（HiddenTask 解释）
---@field onComplete table|nil  达成时的声明式效果（InteractFx 解释）

---@class QuestDef
---@field id string
---@field name string
---@field brief string|nil   情境说明（为何在此、主线与可选项关系）
---@field objectives Objective[]
---@field completed boolean

---@type QuestDef|nil
local active_ = nil
---@type HiddenObjective[]
local hidden_ = {}

--- 启动任务
---@param def table
function Quest.Start(def)
    active_ = {
        id = def.id,
        name = def.name,
        brief = def.brief or "",
        objectives = {},
        completed = false,
    }
    for _, o in ipairs(def.objectives or {}) do
        table.insert(active_.objectives, {
            id = o.id,
            type = o.type,
            target = o.target,
            desc = o.desc,
            count = o.count or 1,
            current = 0,
            done = false,
            hidden = false,
            revealed = true,
            hint = o.hint or "",
        })
    end
end

--- 注册隐藏目标（GDD 7.6）
---@param def HiddenObjective
function Quest.AddHidden(def)
    table.insert(hidden_, {
        id = def.id,
        name = def.name,
        desc = def.desc or "",
        done = false,
        revealed = false,
        revealOnResult = def.revealOnResult ~= false,
        hint = def.hint or "",
        setFlag = def.setFlag,
    })
end

--- 按类型推进（M1 简化版：击杀数）
---@param objType string
---@param amount integer
function Quest.ProgressByType(objType, amount)
    if not active_ then return end
    for _, o in ipairs(active_.objectives) do
        if not o.done and o.type == objType then
            o.current = o.current + amount
            if o.current >= o.count then o.done = true end
        end
    end
end

--- 完成隐藏目标
---@param id string
function Quest.CompleteHidden(id)
    for _, h in ipairs(hidden_) do
        if h.id == id and not h.done then
            h.done = true
            h.revealed = true
            return true
        end
    end
    return false
end

--- 主动揭示隐藏目标
---@param id string
function Quest.RevealHidden(id)
    for _, h in ipairs(hidden_) do
        if h.id == id then h.revealed = true; return true end
    end
    return false
end

---@return QuestDef|nil
function Quest.GetActive()
    return active_
end

---@return HiddenObjective[]
function Quest.GetHidden()
    return hidden_
end

---@return integer
function Quest.CountHiddenDone()
    local n = 0
    for _, h in ipairs(hidden_) do
        if h.done then n = n + 1 end
    end
    return n
end

--- 完美结局资格判定（GDD 7.6）：本图全部隐藏目标达成
--- 结算存档 flag 与结算文本共用此判定，避免两处口径漂移
---@return boolean
function Quest.IsPerfectEligible()
    if #hidden_ == 0 then return false end
    for _, h in ipairs(hidden_) do
        if not h.done then return false end
    end
    return true
end

--- 主线是否全部完成
---@return boolean
function Quest.IsMainComplete()
    if not active_ then return false end
    for _, o in ipairs(active_.objectives) do
        if not o.done then return false end
    end
    return true
end

--- 生成任务卡文本
---@return string
function Quest.GetCardText()
    if not active_ then return "（无任务）" end
    local lines = { active_.name }
    for _, o in ipairs(active_.objectives) do
        local mark = o.done and "✓" or "·"
        if o.count > 1 then
            table.insert(lines, string.format("%s %s (%d/%d)",
                mark, o.desc, o.current, o.count))
        else
            table.insert(lines, string.format("%s %s", mark, o.desc))
        end
    end
    return table.concat(lines, "\n")
end

--- 结算面板用的隐藏目标视图（仅 revealOnResult 的）
---@return { name: string, done: boolean, hint: string }[]
function Quest.GetRevealableHidden()
    local out = {}
    for _, h in ipairs(hidden_) do
        if h.revealOnResult then
            out[#out + 1] = { name = h.name, done = h.done, hint = h.hint }
        end
    end
    return out
end

function Quest.Reset()
    active_ = nil
    hidden_ = {}
end

return Quest