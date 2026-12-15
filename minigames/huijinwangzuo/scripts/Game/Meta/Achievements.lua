-- ============================================================================
-- 成就（游戏侧接入层）
--
-- 目录与上报走 TapTap 原生成就；本模块只负责：
--   - 目录（id / 标题 / 说明 / 隐藏 / 累计步数）
--   - SDK listener 注册与 toast 开关
--   - Unlock / Increment / Show 的安全封装（无 SDK 环境自动降级）
--
-- 远端成就定义需要先在 TapTap 开发者中心开通成就服务；未开通时
-- Unlock/Increment 只打印日志，不影响游戏流程。
-- ============================================================================

local Achievements = {}

---@class AchievementDef
---@field id string
---@field title string
---@field desc string
---@field hidden boolean
---@field totalSteps integer
---@field blocksPlatinum boolean

---@type AchievementDef[]
local CATALOG = {
    { id = "first_victory", title = "初次胜利", desc = "完成任意一局战斗。", hidden = false, totalSteps = 1, blocksPlatinum = true },
    { id = "m01_clear", title = "离开村庄", desc = "首次通关 m01 燃尽的村庄。", hidden = false, totalSteps = 1, blocksPlatinum = true },
    { id = "all_clear", title = "走到最后", desc = "通关 m10 灰烬王座。", hidden = false, totalSteps = 1, blocksPlatinum = true },
    { id = "perfect_route", title = "有炉火的世界", desc = "m01–m09 每一章的未明之债都已还清。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "ending_rebirth", title = "重燃", desc = "在灰烬王座前写下结局「重燃」。", hidden = true, totalSteps = 1, blocksPlatinum = true },

    { id = "hidden_m01_children", title = "一个都不能少", desc = "救下 m01 的 3 名村民。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m02_treants", title = "林子的沉默", desc = "在 m02 不伤害任何树精。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m03_ghost_rest", title = "不该挖的东西", desc = "让 m03 的矿工幽灵安息。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m03_the_cut", title = "有人来过", desc = "查看 m03 矿壁上的切口。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m04_no_death", title = "一个都不许少", desc = "m04 全程没有随从倒地。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m05_all_survivors", title = "一个都不留", desc = "救下 m05 全部 4 名幸存者。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m05_share_all", title = "分走所有", desc = "把 m05 全部余烬分给商队。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m06_all_priests", title = "他们信的也是真的", desc = "说服救下 m06 全部 3 名祭司。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m07_all_refugees", title = "这里是家", desc = "救下 m07 全部 6 名难民。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m07_hold_all", title = "寸土不让", desc = "m07 胜利时守住全部 3 个区域。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m08_the_ember", title = "如果", desc = "找到 m08 雪地里的余烬。", hidden = true, totalSteps = 1, blocksPlatinum = true },
    { id = "hidden_m09_spare_wardens", title = "他们等了很久", desc = "在 m09 战斗中停手放过守炉人。", hidden = true, totalSteps = 1, blocksPlatinum = true },

    { id = "first_relic", title = "第一件遗物", desc = "获得任意一件遗物。", hidden = false, totalSteps = 1, blocksPlatinum = false },
    { id = "relic_ten", title = "拾烬收藏家", desc = "累计获得 10 件不同遗物。", hidden = false, totalSteps = 10, blocksPlatinum = false },
    { id = "level_21", title = "走到极限", desc = "英雄达到 Lv.21。", hidden = false, totalSteps = 1, blocksPlatinum = false },
    { id = "arena_s", title = "混战大师", desc = "在自由混战中获得 S 评级。", hidden = false, totalSteps = 1, blocksPlatinum = false },
    { id = "kills_100", title = "一百次熄灭", desc = "累计击杀 100 个敌人。", hidden = false, totalSteps = 100, blocksPlatinum = false },
}

-- 隐藏目标 id → 成就 id
local HIDDEN_MAP = {
    h_m01_all_children = "hidden_m01_children",
    h_m02_spare_treants = "hidden_m02_treants",
    h_m03_ghost_rest = "hidden_m03_ghost_rest",
    h_m03_the_cut = "hidden_m03_the_cut",
    h_m04_no_follower_death = "hidden_m04_no_death",
    h_m05_all_survivors = "hidden_m05_all_survivors",
    h_m05_share_all = "hidden_m05_share_all",
    h_m06_save_all_priests = "hidden_m06_all_priests",
    h_m07_all_refugees = "hidden_m07_all_refugees",
    h_m07_hold_all = "hidden_m07_hold_all",
    h_m08_the_ember = "hidden_m08_the_ember",
    h_m09_spare_wardens = "hidden_m09_spare_wardens",
}

local byId_ = {}
for _, def in ipairs(CATALOG) do byId_[def.id] = def end

local registered_ = false
local sent_ = {}
---@type table|nil
local last_ = nil

local function Sdk()
    return rawget(_G, "sdk")
end

---@return boolean
function Achievements.IsAvailable()
    local s = Sdk()
    return s ~= nil and type(s.UnlockAchievement) == "function"
end

---@return AchievementDef[]
function Achievements.Catalog()
    local out = {}
    for _, def in ipairs(CATALOG) do out[#out + 1] = def end
    return out
end

---@param id string
---@return AchievementDef|nil
function Achievements.Get(id)
    return byId_[id]
end

--- 隐藏目标 id → 成就 id（调试 / 校验用）
---@param hiddenId string
---@return string|nil
function Achievements.HiddenId(hiddenId)
    return HIDDEN_MAP[hiddenId]
end

---@return table|nil
function Achievements.LastResult()
    return last_
end

local listener_ = {
    onSuccess = function(result)
        last_ = {
            ok = true,
            operation = result.operation,
            id = result.achievementId,
            step = result.currentStep,
            name = result.achievementName,
        }
        print("[Achievement] ok " .. tostring(result.operation) .. " "
            .. tostring(result.achievementId) .. " step=" .. tostring(result.currentStep))
    end,
    onFailure = function(code, err)
        local id = err and err.achievementId or ""
        if id ~= "" then sent_[id] = nil end
        last_ = {
            ok = false, code = code, id = id,
            message = err and err.message or "",
        }
        print("[Achievement] fail id=" .. tostring(id) .. " code=" .. tostring(code)
            .. " " .. tostring(err and err.message or ""))
    end,
}

--- 注册 listener（整个游戏生命周期一次）
function Achievements.Init()
    if registered_ or not Achievements.IsAvailable() then return end
    local s = Sdk()
    pcall(function()
        if s.SetAchievementToastEnabled then s:SetAchievementToastEnabled(true) end
        s:RegisterAchievementListener(listener_)
    end)
    registered_ = true
end

function Achievements.Shutdown()
    if not registered_ then return end
    local s = Sdk()
    if s and s.UnregisterAchievementListener then
        pcall(function() s:UnregisterAchievementListener() end)
    end
    registered_ = false
end

--- 单次成就解锁（同局去重；失败时允许重试）
---@param id string
---@return boolean requested
function Achievements.Unlock(id)
    if not byId_[id] or sent_[id] then return false end
    local s = Sdk()
    if not s or not s.UnlockAchievement then
        print("[Achievement] (offline) unlock " .. tostring(id))
        return false
    end
    sent_[id] = true
    local ok, err = pcall(function() s:UnlockAchievement(id) end)
    if not ok then
        sent_[id] = nil
        print("[Achievement] unlock call failed " .. tostring(id) .. ": " .. tostring(err))
        return false
    end
    return true
end

--- 进度成就累加（只传正整数增量）
---@param id string
---@param steps integer
---@return boolean requested
function Achievements.Increment(id, steps)
    steps = math.floor(tonumber(steps) or 0)
    if not byId_[id] or steps <= 0 then return false end
    local s = Sdk()
    if not s or not s.IncrementAchievement then
        print("[Achievement] (offline) increment " .. tostring(id) .. " +" .. steps)
        return false
    end
    local ok, err = pcall(function() s:IncrementAchievement(id, steps) end)
    if not ok then
        print("[Achievement] increment call failed " .. tostring(id) .. ": " .. tostring(err))
        return false
    end
    return true
end

--- 隐藏目标完成时解锁对应成就
---@param hiddenId string
---@return boolean requested
function Achievements.UnlockHidden(hiddenId)
    local id = HIDDEN_MAP[hiddenId]
    if not id then return false end
    return Achievements.Unlock(id)
end

--- 打开平台成就列表
---@return boolean requested
function Achievements.Show()
    local s = Sdk()
    if not s or not s.ShowAchievements then
        print("[Achievement] (offline) show achievements")
        return false
    end
    local ok, err = pcall(function() s:ShowAchievements() end)
    if not ok then
        print("[Achievement] show failed: " .. tostring(err))
        return false
    end
    return true
end

--- 调试快照
---@return table
function Achievements.Debug()
    local sentCount = 0
    for _ in pairs(sent_) do sentCount = sentCount + 1 end
    return {
        available = Achievements.IsAvailable(),
        catalog = #CATALOG,
        sent = sentCount,
        last = last_,
    }
end

return Achievements
