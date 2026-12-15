-- ============================================================================
-- 单位：逻辑实体（GDD 16.2 ③ 逻辑与表现分离）
--
-- Unit 只持有数值与状态，模型/动画挂在 view 上。
-- 这样后续联网时服务端可以只跑逻辑。
-- ============================================================================

local Combat = require("Game.Core.Combat")

---@class Unit
---@field id integer
---@field name string
---@field faction string
---@field node Node|nil      表现层（可为空，逻辑照常运行）
---@field hp number
---@field maxHp number
---@field mp number
---@field maxMp number
---@field atk number
---@field atkElement string   普攻伤害类型 "physical" | "magic"
---@field sp number
---@field armor number
---@field mr number
---@field atkSpeed number
---@field atkRange number
---@field moveSpeed number
---@field critRate number
---@field critDmg number
---@field level integer
---@field exp number
---@field gold integer         局内金币
---@field alive boolean
---@field atkCooldown number
---@field pos Vector3
---@field target Unit|nil
---@field _mods { stat: string, value: number, remaining: number, source: string|nil }[]          属性修饰器栈（new 时初始化）
---@field _base { maxHp: number, atk: number, sp: number, armor: number, mr: number }            1 级基准值（等级成长唯一来源，GDD 4.5）
---@field _skills string[]|nil     已装备技能 id（Skill.Attach 注入）
---@field _buffs { id: string, def: table, remaining: number, stacks: integer, tickTimer: number, source: Unit|nil }[]|nil  Buff 实例（Buff 模块管理）
---@field _bonusHooks { source: string, fn: fun(self: Unit, target: Unit): number }[]|nil  伤害加成钩子（遗物/天赋注册，返回增量倍率如 0.25）
---@field _relicAuras { source: string, radius: number, stat: string, value: number, interval: number, duration: number, targetFilter: string, timer: number }[]|nil  光环运行时状态（Relic.Update 驱动）
---@field OnDamaged (fun(self: Unit, source: Unit|nil, dealt: number)|nil)  受击回调（Enemy 用它实现激怒）
---@field OnAttackHit (fun(self: Unit, target: Unit, dealt: number)|nil)    普攻命中回调（遗物 onAttackHit 用）
---@field OnSkillCast (fun(self: Unit, skillId: string)|nil)                施法成功回调（遗物 onSkillCast 用）
---@field OnKill (fun(self: Unit, target: Unit)|nil)                        击杀回调（遗物 onKillReset / onKill 用）
local Unit = {}
Unit.__index = Unit

local nextId_ = 1

--- 等级成长系数（GDD 4.5）：1 级基准 × (1 + k×(等级-1))，加法叠加
--- new 与升级统一走 ApplyLevelStats，公式唯一来源
local GROWTH = { hp = 0.06, atk = 0.05, sp = 0.05, armor = 0.03, mr = 0.03 }

--- 按当前等级重算基础属性：1 级基准 × 加法成长（GDD 4.5）
--- new 与 GainExp 共用，保证两条路径公式同源（此前升级路径为逐级乘算的复利，已修正）
---@param self Unit
local function ApplyLevelStats(self)
    local lv = self.level - 1
    local b = self._base
    self.maxHp = b.maxHp * (1 + GROWTH.hp * lv)
    self.atk = b.atk * (1 + GROWTH.atk * lv)
    self.sp = b.sp * (1 + GROWTH.sp * lv)
    self.armor = b.armor * (1 + GROWTH.armor * lv)
    self.mr = b.mr * (1 + GROWTH.mr * lv)
end

---@param def table 单位定义
---@return Unit
function Unit.new(def)
    local self = setmetatable({}, Unit)

    self.id = nextId_
    nextId_ = nextId_ + 1

    self.name = def.name or "unit"
    self.faction = def.faction or "hostile_a"
    self.isPlayer = def.isPlayer or false          -- 玩家本人（GDD 8.2 玩家间中立规则的判据）
    self.ownerPlayer = def.ownerPlayer or nil      -- 所属玩家（随从用于过滤）
    self.level = def.level or 1

    -- 1 级基准值（GDD 4.3）；等级成长按 GDD 4.5 加法叠加
    self._base = {
        maxHp = def.maxHp or 600,
        atk = def.atk or 45,
        sp = def.sp or 40,
        armor = def.armor or 30,
        mr = def.mr or 25,
    }
    self.maxMp = def.maxMp or 200
    self.atkElement = def.atkElement or "physical"
    self.atkSpeed = def.atkSpeed or 1.1
    self.atkRange = def.atkRange or 2.2
    self.moveSpeed = def.moveSpeed or 5.5
    self.critRate = def.critRate or 0.05
    self.critDmg = def.critDmg or 1.5

    -- 剧情敌人：定义值即该等级终值，不再叠加等级成长
    -- 混战敌人：scaleWithLevel=true，沿用等级成长
    if def.flatStats then
        self.maxHp = self._base.maxHp
        self.atk = self._base.atk
        self.sp = self._base.sp
        self.armor = self._base.armor
        self.mr = self._base.mr
    else
        ApplyLevelStats(self)
    end

    self.hp = self.maxHp
    self.mp = self.maxMp
    self.exp = 0
    self.gold = 0
    self.alive = true
    self.atkCooldown = 0
    self.pos = def.pos or Vector3(0, 0, 0)
    self.target = nil

    -- 修饰器栈（Buff 加减属性时用）
    self._mods = {}

    return self
end

--- 当前有效属性（基准 + 修饰器）
---@param stat string
---@return number
function Unit:GetStat(stat)
    local base = self[stat] or 0
    local bonus = 0
    for _, m in ipairs(self._mods) do
        if m.stat == stat then bonus = bonus + m.value end
    end
    return base + bonus
end

--- 添加属性修饰器
---@param stat string
---@param value number
---@param duration number 秒
---@param source string|nil
function Unit:AddModifier(stat, value, duration, source)
    table.insert(self._mods, {
        stat = stat, value = value,
        remaining = duration, source = source,
    })
end

--- 批量应用永久词条（物品/遗物/天赋 modifiers 共用入口，统一按 source 归属）
---@param modifiers table<string, number>|nil
---@param source string
function Unit:AddPermanentModifiers(modifiers, source)
    for stat, value in pairs(modifiers or {}) do
        self:AddModifier(stat, value, math.huge, source)
    end
end

--- 是否处于某状态（读取 Buff.stateFlags，供移动/施法闸使用）
---@param flag string STUNNED / ROOTED ...
---@return boolean
function Unit:HasState(flag)
    if not self._buffs then return false end
    for _, b in ipairs(self._buffs) do
        if b.def and b.def.stateFlags and b.def.stateFlags[flag] then return true end
    end
    return false
end

--- 位移（击退 / 拉拽 / 冲锋）：只改逻辑坐标；玩家由调用方同步表现层
---@param offset Vector3
function Unit:Displace(offset)
    if not self.alive or not offset then return end
    self.pos = self.pos + offset
end

--- 移除某个来源添加的全部修饰器（物品移除时回收词条）
---@param source string
function Unit:RemoveModifiersBySource(source)
    for i = #self._mods, 1, -1 do
        if self._mods[i].source == source then
            table.remove(self._mods, i)
        end
    end
end

--- 注册伤害加成钩子（遗物/天赋；source 用于整体回收）
---@param source string
---@param fn fun(self: Unit, target: Unit): number 增量倍率，如 0.25
function Unit:AddBonusHook(source, fn)
    self._bonusHooks = self._bonusHooks or {}
    self._bonusHooks[#self._bonusHooks + 1] = { source = source, fn = fn }
end

--- 移除某来源的全部加成钩子
---@param source string
function Unit:RemoveBonusHooksBySource(source)
    if not self._bonusHooks then return end
    for i = #self._bonusHooks, 1, -1 do
        if self._bonusHooks[i].source == source then
            table.remove(self._bonusHooks, i)
        end
    end
end

--- 每帧更新（处理修饰器过期、冷却）
---@param dt number
function Unit:Update(dt)
    -- 修饰器倒计时
    for i = #self._mods, 1, -1 do
        local m = self._mods[i]
        m.remaining = m.remaining - dt
        if m.remaining <= 0 then
            table.remove(self._mods, i)
        end
    end

    if self.atkCooldown > 0 then
        self.atkCooldown = self.atkCooldown - dt
    end

    -- 法力回复（GDD 4.3：3.0/s）
    if self.alive and self.mp < self.maxMp then
        self.mp = math.min(self.maxMp, self.mp + 3.0 * dt)
    end

    -- 生命回复（GDD 4.3：2.0/s，脱战 5 秒后 3 倍简化处理）
    -- 上限走 GetStat：遗物/天赋的 maxHp 词条参与计算
    local effMaxHp = self:GetStat("maxHp")
    if self.alive and self.hp < effMaxHp then
        self.hp = math.min(effMaxHp, self.hp + 2.0 * dt)
    end
end

--- 受到伤害，返回实际扣血与是否致死（GDD 16.2 ⑤ 单一入口）
---@param rawDamage number
---@param element string
---@param source Unit|nil
---@return number dealt
---@return boolean isCrit
---@return boolean killed
function Unit:TakeDamage(rawDamage, element, source)
    if not self.alive then return 0, false, false end

    local armor = self:GetStat("armor")
    local mr = self:GetStat("mr")

    local dealt, isCrit = Combat.ResolveDamage(rawDamage, element, {
        armor = armor, mr = mr,
    }, {
        critRate = source and source.critRate or 0,
        critDmg = source and source.critDmg or 1.5,
    })

    -- 攻击方的加成钩子（遗物 damageAmplify / 天赋蚀骨），加法叠加
    if source and source._bonusHooks then
        for _, hook in ipairs(source._bonusHooks) do
            dealt = dealt * (1 + (hook.fn(source, self) or 0))
        end
    end

    self.hp = self.hp - dealt
    -- 受击回调（表现层 / AI 挂钩，如中立怪被激怒）
    if self.OnDamaged then self:OnDamaged(source, dealt) end
    if self.hp <= 0 then
        self.hp = 0
        self.alive = false
        if source and source.OnKill then source:OnKill(self) end
        return dealt, isCrit, true
    end
    return dealt, isCrit, false
end

--- 治疗
---@param amount number
function Unit:Heal(amount)
    if not self.alive then return end
    self.hp = math.min(self:GetStat("maxHp"), self.hp + amount)
end

--- 是否在攻击范围内
---@param other Unit
---@return boolean
function Unit:InAttackRange(other)
    return (self.pos - other.pos):Length() <= self:GetStat("atkRange")
end

--- 尝试普攻，返回是否成功触发
---@param target Unit
---@return number|nil damage
function Unit:TryAttack(target)
    if not self.alive then return nil end
    if self:HasState("STUNNED") then return nil end
    if self.atkCooldown > 0 then return nil end
    if not target or not target.alive then return nil end
    if not self:InAttackRange(target) then return nil end

    self.atkCooldown = 1.0 / self:GetStat("atkSpeed")
    local dealt = target:TakeDamage(self:GetStat("atk"), self.atkElement, self)
    if self.OnAttackHit then self:OnAttackHit(target, dealt) end
    return dealt
end

--- 获得金币
---@param amount integer
function Unit:AddGold(amount)
    if amount <= 0 then return end
    self.gold = self.gold + amount
end

--- 尝试花费金币，成功返回 true
---@param amount integer
---@return boolean
function Unit:SpendGold(amount)
    if amount <= 0 then return true end
    if self.gold < amount then return false end
    self.gold = self.gold - amount
    return true
end

--- 直接设置等级并按 1 级基准重算属性（高等级章节 / 调试验证用）
---@param level integer
function Unit:SetLevel(level)
    self.level = math.max(1, math.floor(level))
    ApplyLevelStats(self)
    local effMaxHp = self:GetStat("maxHp")
    if self.hp > effMaxHp then self.hp = effMaxHp end
end

--- 获得经验，返回升级次数（大额经验可连续升级）
---@param amount number
---@param levelCap integer|nil 本图等级上限（GDD 12.3 levelCap，缺省全局上限 30）
---@return integer levelsGained
function Unit:GainExp(amount, levelCap)
    local cap = levelCap or 30
    self.exp = self.exp + amount
    local gained = 0
    while self.level < cap and self.exp >= Combat.ExpToNext(self.level) do
        self.exp = self.exp - Combat.ExpToNext(self.level)
        self.level = self.level + 1
        -- 升级成长（GDD 4.5：加法叠加，按 1 级基准重算）
        ApplyLevelStats(self)
        -- 升级回复 30% 最大生命（有效值，含 maxHp 词条）
        local effMaxHp = self:GetStat("maxHp")
        self.hp = math.min(effMaxHp, self.hp + effMaxHp * 0.30)
        gained = gained + 1
    end
    return gained
end

return Unit