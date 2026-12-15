-- ============================================================================
-- 触发器系统（GDD 17.3：Boss 阶段编排 / 地图事件）
--
-- 数据驱动：条件（on + params）满足后执行一串动作。
-- 本模块只做条件判断与动作分发，具体表现通过 ctx 回调注入（HUD / Dialogue / 胜负）。
--
-- 条件：
--   onTimer      params.delay            载入后经过 N 秒
--   onKillCount  params.count            累计击杀达到 N
--   onHpBelow    params.unit / pct       指定单位血量低于百分比（unit = 单位名，或 "hero"）
--   onEnterRegion params.x/z/radius      英雄进入圆形区域
--   onUnitDeath  params.unit             指定单位名死亡（由关卡层结算死亡名单后查询）
--   onInteract   params.interactId       外部调用 Fire() 触发（机关等）
--
-- 动作：
--   subtitle      { type="subtitle", text, duration, subtitleStyle?, kind?, speaker?, tint? }
--                 subtitleStyle="env"，或说话人为空且 kind="env"：环境句，不进电影条
--   dialogue      { type="dialogue", lines }        lines 为对话数组
--   victory       { type="victory", reason }
--   defeat        { type="defeat", reason }
--   applyBuff     { type="applyBuff", unit, buffId, duration }
--   spawnUnit     { type="spawnUnit", def, count, atUnit|x/z|aroundPlayer }
--   setFlag       { type="setFlag", flag, value }
--   giveItem      { type="giveItem", itemId }
--   joinFollower  { type="joinFollower", followerId }
--   removeBuff    { type="removeBuff", unit, buffId }
--   takeItem      { type="takeItem", itemId, count }
--   tempLevel     { type="tempLevel", level=10, heal=true }  本局临时等级（不写存档）
--   hastenCollapse { type="hastenCollapse", text }  取走主线余烬：剩余崩塌收到六成并播旁白
-- ============================================================================

local TriggerSystem = {}

---@class TriggerContext
---@field hero Unit
---@field enemies EnemyUnit[]
---@field killCount integer
---@field subtitle fun(text: string, duration: number|nil)
---@field envHint fun(text: string, tint: string|nil, duration: number|nil)|nil
---@field dialogue fun(lines: table[])
---@field victory fun(reason: string)
---@field defeat fun(reason: string)
---@field applyBuff fun(unit: Unit, buffId: string, duration: number|nil)
---@field isUnitDead fun(name: string): boolean|nil          本局已死亡的单位名查询
---@field spawnUnit fun(def: table, count: integer, pos: Vector3)|nil
---@field flag fun(name: string): any
---@field tagKillCount fun(tag: string): integer|nil
---@field setFlag fun(flag: string, value: any)|nil
---@field giveItem fun(itemId: string)|nil
---@field joinFollower fun(followerId: string)|nil
---@field removeBuff fun(unit: Unit, buffId: string)|nil
---@field completeHidden fun(hiddenId: string)|nil
---@field questProgress fun(objType: string, count: integer)|nil
---@field unlock fun(interactIds: string[])|nil
---@field takeItem fun(itemId: string, count: integer)|nil
---@field tempLevel fun(level: integer|nil, heal: boolean|nil)|nil
---@field hastenCollapse fun(text: string|nil)|nil
---@field victoryAfterNarration fun(reason: string)|nil

---@type TriggerDef[]
local defs_ = {}
---@type table<string, boolean>
local fired_ = {}
local timer_ = 0.0

---@class TriggerDef
---@field id string
---@field on string
---@field params table|nil
---@field actions table[]
---@field once boolean|nil   缺省 true

--- 载入触发器（每次进关卡调用）
---@param defs TriggerDef[]
function TriggerSystem.Load(defs)
    defs_ = defs or {}
    fired_ = {}
    timer_ = 0.0
end

--- 重置（重开关卡）
function TriggerSystem.Reset()
    fired_ = {}
    timer_ = 0.0
end

--- 已触发的触发器 id 列表（调试/验收用）
---@return string[]
function TriggerSystem.GetFired()
    local out = {}
    for id, v in pairs(fired_) do
        if v then out[#out + 1] = id end
    end
    return out
end

--- 当前累计时间（调试用）
---@return number
function TriggerSystem.GetTimer()
    return timer_
end

--- 该触发器是否已执行过（含 once 单次机关）
---@param id string
---@return boolean
function TriggerSystem.WasFired(id)
    return fired_[id] == true
end

---@param enemies EnemyUnit[]
---@param hero Unit
---@param name string
---@return Unit|nil
local function FindUnit(enemies, hero, name)
    if name == "hero" then return hero end
    for _, e in ipairs(enemies) do
        if e.unit.alive and e.unit.name == name then return e.unit end
    end
    return nil
end

--- 统一前置条件（flag / 分类击杀数；所有触发器类型共用）
---@param d TriggerDef
---@param ctx TriggerContext
---@return boolean
local function FlagGateMet(d, ctx)
    local p = d.params or {}
    local req = p.requiresFlag
    if req then
        if not ctx.flag then return false end
        if ctx.flag(req.flag) ~= req.value then return false end
    end
    local maxReq = p.requiresTagKillMax
    if maxReq then
        if not ctx.tagKillCount then return false end
        if ctx.tagKillCount(maxReq.tag or "") > (maxReq.max or 0) then return false end
    end
    local minReq = p.requiresTagKillMin
    if minReq then
        if not ctx.tagKillCount then return false end
        if ctx.tagKillCount(minReq.tag or "") < (minReq.min or 1) then return false end
    end
    return true
end

--- 判断条件是否满足
---@param d TriggerDef
---@param ctx TriggerContext
---@return boolean
local function Check(d, ctx)
    if not FlagGateMet(d, ctx) then return false end
    local p = d.params or {}
    if d.on == "onTimer" then
        return timer_ >= (p.delay or 0)
    elseif d.on == "onKillCount" then
        return ctx.killCount >= (p.count or 0)
    elseif d.on == "onHpBelow" then
        local u = FindUnit(ctx.enemies, ctx.hero, p.unit or "hero")
        if not u or u.maxHp <= 0 then return false end
        return (u.hp / u.maxHp) <= (p.pct or 0.5)
    elseif d.on == "onEnterRegion" then
        if not ctx.hero then return false end
        local dx = ctx.hero.pos.x - (p.x or 0)
        local dz = ctx.hero.pos.z - (p.z or 0)
        return (dx * dx + dz * dz) <= (p.radius or 3) ^ 2
    elseif d.on == "onUnitDeath" then
        if ctx.isUnitDead then return ctx.isUnitDead(p.unit or "") == true end
        return false
    end
    return false   -- onInteract 由 Fire 触发
end

--- 崩塌旁白（75/50/25 与归零）才绑在 t_collapse_ 的 onTimer 上
---@param d TriggerDef
---@return boolean
local function IsCollapseNarration(d)
    return d.on == "onTimer" and type(d.id) == "string" and d.id:sub(1, 11) == "t_collapse_"
end

--- 句首「名字：」是角色喝声（林母、熔核兽、老练匪徒），不进环境条。
---@param text string
---@return boolean
local function IsNamedBark(text)
    local colon = string.find(text, "：", 1, true)
    if not colon or colon <= 1 or colon > 25 then return false end
    local head = text:sub(1, colon - 1)
    if string.find(head, "。", 1, true) then return false end
    return true
end

--- 环境句：subtitleStyle="env"，或说话人为空且 kind="env"。
---@param a table
---@return boolean
local function IsEnvSubtitle(a)
    if type(a.text) ~= "string" or a.text == "" then return false end
    if IsNamedBark(a.text) then return false end
    if a.subtitleStyle == "env" then return true end
    local speaker = a.speaker
    local unnamed = speaker == nil or speaker == ""
    if a.kind == "env" and unnamed then return true end
    return false
end

---@param d TriggerDef
---@param ctx TriggerContext
local function Run(d, ctx)
    local deferVictory = false
    for _, a in ipairs(d.actions or {}) do
        if a.type == "subtitle" then
            if IsEnvSubtitle(a) and ctx.envHint then
                ctx.envHint(a.text, a.tint, a.duration)
            else
                ctx.subtitle(a.text, a.duration)
            end
        elseif a.type == "dialogue" then
            ctx.dialogue(a.lines)
        elseif a.type == "victory" then
            if deferVictory and ctx.victoryAfterNarration then
                ctx.victoryAfterNarration(a.reason or "trigger")
            else
                ctx.victory(a.reason or "trigger")
            end
        elseif a.type == "defeat" then
            ctx.defeat(a.reason or "trigger")
        elseif a.type == "applyBuff" then
            local u = FindUnit(ctx.enemies, ctx.hero, a.unit or "hero")
            if u then ctx.applyBuff(u, a.buffId, a.duration) end
        elseif a.type == "spawnUnit" then
            if ctx.spawnUnit then
                local pos = nil
                if a.atUnit then
                    local at = FindUnit(ctx.enemies, ctx.hero, a.atUnit)
                    if at then pos = at.pos end
                elseif a.aroundPlayer then
                    if ctx.hero then pos = ctx.hero.pos end
                elseif a.x and a.z then
                    pos = Vector3(a.x, 0, a.z)
                end
                if pos then ctx.spawnUnit(a.def, a.count or 1, pos) end
            end
        elseif a.type == "setFlag" then
            if ctx.setFlag then
                ctx.setFlag(a.flag, a.value == nil and true or a.value)
            end
        elseif a.type == "giveItem" then
            if ctx.giveItem then ctx.giveItem(a.itemId) end
        elseif a.type == "joinFollower" then
            if ctx.joinFollower then ctx.joinFollower(a.followerId) end
        elseif a.type == "removeBuff" then
            local u = FindUnit(ctx.enemies, ctx.hero, a.unit or "hero")
            if u and ctx.removeBuff then ctx.removeBuff(u, a.buffId) end
        elseif a.type == "completeHidden" then
            if ctx.completeHidden then ctx.completeHidden(a.id) end
        elseif a.type == "questProgress" then
            if ctx.questProgress then
                ctx.questProgress(a.objType or "collect", a.count or 1)
            end
        elseif a.type == "unlock" then
            if ctx.unlock and a.ids then ctx.unlock(a.ids) end
        elseif a.type == "takeItem" then
            if ctx.takeItem then ctx.takeItem(a.itemId, a.count or 1) end
        elseif a.type == "tempLevel" then
            if ctx.tempLevel then ctx.tempLevel(a.level or 10, a.heal) end
        elseif a.type == "hastenCollapse" then
            deferVictory = true
            if ctx.hastenCollapse then ctx.hastenCollapse(a.text) end
        end
    end
end

--- 取烬把剩余时间缩短后，绝对秒已经过去的 75/50/25 旁白标记为已触发，不补播。
--- 归零句（delay 等于原始 collapseTime）不在这里吞掉。
---@param consumed number 原始秒数减去当前剩余
---@param origin number 原始 collapseTime
function TriggerSystem.SuppressPassedCollapse(consumed, origin)
    if origin <= 0 then return end
    for _, d in ipairs(defs_) do
        if not fired_[d.id] and IsCollapseNarration(d) then
            local delay = (d.params and d.params.delay) or 0
            if delay < origin - 0.05 and delay <= consumed + 0.001 then
                fired_[d.id] = true
            end
        end
    end
end

--- 剩余时间真正归零时播归零句（取烬收紧后，载入秒数可能还没走到原始 collapseTime）
---@param origin number
---@param ctx TriggerContext
function TriggerSystem.PlayZeroCollapse(origin, ctx)
    if origin <= 0 then return end
    for _, d in ipairs(defs_) do
        if not fired_[d.id] and IsCollapseNarration(d) then
            local delay = (d.params and d.params.delay) or 0
            local diff = delay - origin
            if diff < 0 then diff = -diff end
            if diff < 0.05 then
                fired_[d.id] = true
                Run(d, ctx)
            end
        end
    end
end

---@param d TriggerDef
---@return boolean
local function IsOnce(d)
    return d.once ~= false
end

--- 预判 Fire 是否会失败（不修改状态）
---@param id string
---@param ctx TriggerContext
---@return 'already'|'gate'|'missing'|nil
function TriggerSystem.PreviewFire(id, ctx)
    for _, d in ipairs(defs_) do
        if d.id == id then
            if not FlagGateMet(d, ctx) then return "gate" end
            if fired_[id] and IsOnce(d) then return "already" end
            return nil
        end
    end
    return "missing"
end

--- 每帧更新：检查所有自动条件
---@param dt number
---@param ctx TriggerContext
function TriggerSystem.Update(dt, ctx)
    timer_ = timer_ + dt
    for _, d in ipairs(defs_) do
        if not fired_[d.id] and Check(d, ctx) then
            fired_[d.id] = true
            Run(d, ctx)
        end
    end
end

--- 外部触发（机关、交互等 onInteract 类型）
---@param id string
---@param ctx TriggerContext
---@return boolean fired
function TriggerSystem.Fire(id, ctx)
    for _, d in ipairs(defs_) do
        if d.id == id then
            if not FlagGateMet(d, ctx) then return false end
            if fired_[id] and IsOnce(d) then return false end
            fired_[id] = true
            Run(d, ctx)
            return true
        end
    end
    return false
end

--- 按 interactId 触发（机关用）
---@param interactId string
---@param ctx TriggerContext
---@return boolean
function TriggerSystem.FireByInteract(interactId, ctx)
    for _, d in ipairs(defs_) do
        if d.on == "onInteract" and d.params and d.params.interactId == interactId then
            return TriggerSystem.Fire(d.id, ctx)
        end
    end
    return false
end

return TriggerSystem
