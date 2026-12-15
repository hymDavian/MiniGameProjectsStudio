-- ============================================================================
-- 每日任务（GDD 14.7 / UI_DESIGN S17）
--
-- 3 条任务，次日凌晨刷新。进度按指标累计：
--   battle — 完成对局数（不论胜负）
--   kill   — 累计击杀
--   win    — 累计胜利
-- 刷新时间来源走「可替换的时间源」接口（SetTimeSource），默认本地 os.time；
-- 接入服务器时间时只需替换一次（UI_DESIGN 决议 #4 的方向）。
-- ============================================================================

local SaveManager = require("Game.App.SaveManager")

local DailyTasks = {}

-- ---------------------------------------------------------------------------
-- 任务定义（奖励表接入前为固定值）
-- ---------------------------------------------------------------------------

---@class DailyTaskDef
---@field id string
---@field name string
---@field metric string   battle / kill / win
---@field target integer
---@field stardust integer
---@field fragments table|nil   { [tier] = n }

---@type DailyTaskDef[]
DailyTasks.DEFS = {
    { id = "daily_battle", name = "完成 1 场对局", metric = "battle", target = 1,
      stardust = 30, fragments = { [1] = 2 } },
    { id = "daily_kill", name = "累计击杀 20 个敌人", metric = "kill", target = 20,
      stardust = 40, fragments = { [1] = 2 } },
    { id = "daily_win", name = "取得 1 场胜利", metric = "win", target = 1,
      stardust = 60, fragments = { [2] = 1 } },
}

-- ---------------------------------------------------------------------------
-- 时间源（可替换）
-- ---------------------------------------------------------------------------

---@type fun(): integer
local timeSource_ = os.time

--- 替换时间源（服务器时间接入点）
---@param fn fun(): integer 返回 Unix 秒
function DailyTasks.SetTimeSource(fn)
    if type(fn) == "function" then timeSource_ = fn end
end

---@return integer
local function Now()
    local ok, t = pcall(timeSource_)
    return math.floor(ok and t or os.time())
end

--- 本地日期键（YYYYMMDD 整数，按本地时区自然日切换）
---@param t integer
---@return integer
function DailyTasks.DayKey(t)
    local d = os.date("*t", t)
    return math.floor(d.year * 10000 + d.month * 100 + d.day)
end

--- 距离次日 00:00 的剩余秒数
---@param t integer
---@return integer
function DailyTasks.SecondsToNextDay(t)
    local d = os.date("*t", t)
    local midnight = os.time({
        year = d.year, month = d.month, day = d.day,
        hour = 0, min = 0, sec = 0,
    })
    return math.max(0, midnight + 86400 - t)
end

-- ---------------------------------------------------------------------------
-- 存档状态（懒创建 + 跨日重置）
-- ---------------------------------------------------------------------------

--- 取得当日状态（跨日自动重置）
---@return { day: integer, progress: table<string, integer>, claimed: table<string, boolean> }
function DailyTasks.State()
    local d = SaveManager.Get()
    local today = DailyTasks.DayKey(Now())
    local st = d.daily
    if not st or st.day ~= today then
        st = { day = today, progress = {}, claimed = {} }
        d.daily = st
    end
    st.progress = st.progress or {}
    st.claimed = st.claimed or {}
    return st
end

--- 当前进度（未开始为 0）
---@param taskId string
---@return integer
function DailyTasks.Progress(taskId)
    return DailyTasks.State().progress[taskId] or 0
end

---@param taskId string
---@return boolean
function DailyTasks.IsClaimed(taskId)
    return DailyTasks.State().claimed[taskId] == true
end

--- 记录一次进度（由 Settlement 在每局结束时调用）
---@param metric string battle / kill / win
---@param amount integer|nil
function DailyTasks.Record(metric, amount)
    local st = DailyTasks.State()
    local changed = false
    for _, def in ipairs(DailyTasks.DEFS) do
        if def.metric == metric and not st.claimed[def.id] then
            local cur = st.progress[def.id] or 0
            if cur < def.target then
                st.progress[def.id] = math.min(def.target, cur + (amount or 1))
                changed = true
            end
        end
    end
    if changed then SaveManager.Save() end
end

--- 能否领取
---@param taskId string
---@return boolean canClaim
---@return string reason   ok / unknown / not_done / claimed
function DailyTasks.CanClaim(taskId)
    local def
    for _, d in ipairs(DailyTasks.DEFS) do
        if d.id == taskId then def = d break end
    end
    if not def then return false, "unknown" end
    if DailyTasks.IsClaimed(taskId) then return false, "claimed" end
    if DailyTasks.Progress(taskId) < def.target then return false, "not_done" end
    return true, "ok"
end

--- 领取奖励
---@param taskId string
---@return boolean ok
---@return string|nil reason
---@return table|nil reward  { stardust, fragments }
function DailyTasks.Claim(taskId)
    local can, reason = DailyTasks.CanClaim(taskId)
    if not can then return false, reason end

    local def
    for _, d in ipairs(DailyTasks.DEFS) do
        if d.id == taskId then def = d break end
    end

    DailyTasks.State().claimed[taskId] = true
    if def.stardust and def.stardust > 0 then SaveManager.AddStardust(def.stardust) end
    for tier, n in pairs(def.fragments or {}) do SaveManager.AddFragments(tier, n) end
    SaveManager.Save()

    return true, nil, { stardust = def.stardust, fragments = def.fragments }
end

--- 是否有可领取（Hearth 角标用）
---@return boolean
function DailyTasks.HasClaimable()
    for _, def in ipairs(DailyTasks.DEFS) do
        if DailyTasks.CanClaim(def.id) then return true end
    end
    return false
end

--- 次日刷新倒计时文案
---@return string
function DailyTasks.RefreshText()
    local left = DailyTasks.SecondsToNextDay(Now())
    local h = math.floor(left / 3600)
    local m = math.floor((left % 3600) / 60)
    return string.format("%02d:%02d 后刷新", h, m)
end

return DailyTasks