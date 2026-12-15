-- ============================================================================
-- 敌人 AI（GDD 8.3 / 8.4）
--
-- 简化版：aggressive / defensive / passive / guard 四种行为
-- ============================================================================

local Unit = require("Game.Battle.Unit")
local Skill = require("Game.Battle.Skill")
local Targeting = require("Game.Battle.Targeting")
local UnitBehavior = require("Game.Battle.UnitBehavior")
local NavGrid = require("Game.Battle.NavGrid")

local Enemy = {}

---@class EnemyUnit
---@field unit Unit
---@field behavior string
---@field aggroRange number
---@field leashRange number
---@field spawnPos Vector3
---@field gold integer          击杀掉落金币
---@field rewarded boolean      击杀奖励是否已结算（跨普攻/技能/Buff 去重）
---@field tag string|nil        分类标签（treant / ghost / boss，隐藏目标与触发器用）
---@field art string|nil        图鉴／Boss HUD 立绘路径
---@field provoked boolean      defensive 行为：是否已被攻击激怒
---@field provokedTarget Unit|nil
---@field view CharacterView|nil 骨骼角色表现（人形敌人）
---@field beast BeastView|nil   四足野兽表现（无骨骼）
---@field moving boolean        本帧是否在移动
---@field faceDir Vector3|nil   朝向
---@field pendingAction string|nil 待播放的一次性动作
---@field viewSkip number       表现层降频累计时间（秒）
---@field node Node|nil

--- 创建一个敌人
---@param def table
---@return EnemyUnit
function Enemy.Create(def)
    local unit = Unit.new({
        name = def.name or "敌人",
        faction = def.faction or "hostile_a",
        level = def.level or 1,
        maxHp = def.maxHp or 260,
        atk = def.atk or 25,
        atkElement = def.atkElement,
        armor = def.armor or 15,
        mr = def.mr or 10,
        atkSpeed = def.atkSpeed or 1.0,
        atkRange = def.atkRange or 2.2,
        moveSpeed = def.moveSpeed or 4.5,
        pos = def.pos or Vector3.ZERO,
        flatStats = not def.scaleWithLevel,
    })

    local self = {
        unit = unit,
        behavior = def.behavior or "aggressive",
        aggroRange = def.aggroRange or 8.0,
        leashRange = def.leashRange or 14.0,
        spawnPos = def.pos or Vector3.ZERO,
        gold = def.gold or 10,
        rewarded = false,
        tag = def.tag,
        art = def.art,
        provoked = false,
        provokedTarget = nil,
        view = nil,
        beast = nil,
        moving = false,
        faceDir = nil,
        pendingAction = nil,
        viewSkip = 0.0,
        node = nil,
    }
    -- 被攻击时激怒（defensive 行为的触发条件，GDD 8.4 中立野怪）
    unit.OnDamaged = function(source)
        if source and source.alive then
            self.provoked = true
            self.provokedTarget = source
        end
    end
    -- 敌人主动技能（内容侧在 def.skills 里配置技能 id；未配置则不装配）
    if def.skills and #def.skills > 0 then
        Skill.Attach(unit, def.skills)
    end
    return self
end

--- 导航移动：朝目标格的流场下一步走；不可达时回退直线
---@param e table
---@param target Unit
---@param dt number
local function NavMove(e, target, dt)
    local wp = NavGrid.StepTarget(e.unit.pos, target.pos)
    UnitBehavior.MoveStep(e, wp, dt)
end

--- 每帧更新一个敌人
---@param self EnemyUnit
---@param dt number
---@param playerUnit Unit
---@param allies Unit[]|nil 玩家阵营的其他单位（随从）
---@param allUnits Unit[]|nil 全体存活单位（技能目标池；缺省用当前可见敌对候选）
function Enemy.Update(self, dt, playerUnit, allies, allUnits)
    local u = self.unit
    u:Update(dt)
    Skill.Update(u, dt)
    self.moving = false
    if not u.alive then return end

    --- 技能目标池（关系过滤在 Targeting 内完成）
    local ctxUnits = allUnits
    if not ctxUnits then
        ctxUnits = { playerUnit }
        for _, a in ipairs(allies or {}) do ctxUnits[#ctxUnits + 1] = a end
    end

    -- 主动施法：passive 不主动攻击；defensive 仅在激怒后施法
    local canCast = self.behavior ~= "passive"
    if self.behavior == "defensive" then canCast = self.provoked end
    if canCast and Skill.TryAutoCast(u, { enemies = ctxUnits, allies = ctxUnits }) then
        self.pendingAction = "cast"
    end

    -- 选择目标（GDD 8.3 行为差异）：优先已锁定的，其次视野内最近的敌对（玩家 + 随从）
    -- aggressive 主动追击；defensive 被攻击或 4m 内才反击；passive 从不主动攻击
    local target = u.target
    if not target or not target.alive then
        -- defensive 被激怒：直接锁定攻击者（中立野怪也允许反击，GDD 8.4）
        if self.behavior == "defensive" and self.provoked
            and self.provokedTarget and self.provokedTarget.alive then
            target = self.provokedTarget
            u.target = target
        elseif self.behavior ~= "passive" then
            local range = self.aggroRange
            if self.behavior == "defensive" then range = 4.0 end
            local cands = { playerUnit }
            if allies then
                for _, a in ipairs(allies) do cands[#cands + 1] = a end
            end
            target = Targeting.NearestHostile(u.faction, u.pos, cands, range)
            u.target = target
        end
    end

    -- 脱战检查
    if target then
        local distToTarget = (target.pos - u.pos):Length()
        local distToSpawn = (u.pos - self.spawnPos):Length()
        if distToTarget > self.leashRange or distToSpawn > self.leashRange then
            u.target = nil
            self.provoked = false
            self.provokedTarget = nil
            target = nil
        end
    end

    -- 行为
    if not target then
        -- 回位（同样走导航，避免回程卡在陡坡）
        local distToSpawn = (u.pos - self.spawnPos):Length()
        if distToSpawn > 1.0 then
            UnitBehavior.MoveStep(self, NavGrid.StepTarget(u.pos, self.spawnPos), dt)
        end
        return
    end

    -- 追击 + 攻击（移动使用共享流场）
    UnitBehavior.ChaseAndAttack(self, target, dt, nil, NavMove)
end

local VIEW_OFFSET_Y = 0.8   -- 球体占位半径，单位悬浮在地形上方

-- 表现层降频：数量多时把远处骨骼动画的更新频率降下来（位置仍每帧同步）
local VIEW_NEAR_DIST = 15.0
local VIEW_MID_DIST = 30.0
local VIEW_MID_HZ = 15
local VIEW_FAR_HZ = 10

--- 同步表现层：显示/隐藏 + 贴地 + 朝向 + 骨骼动画
---@param self EnemyUnit
---@param heightAt fun(x: number, z: number): number
---@param dt number
---@param playerPos Vector3|nil 用于距离降频；nil = 不降频
function Enemy.SyncView(self, heightAt, dt, playerPos)
    if not self.node then return end

    local alive = self.unit.alive
    local v = self.view or self.beast
    if not alive then
        self.moving = false
        self.faceDir = nil
        self.pendingAction = nil
    end

    -- 存活且远离玩家时降频；死亡单位保持每帧（倒地动作）
    local interval = 0.0
    if alive and playerPos then
        local d = (self.unit.pos - playerPos):Length()
        if d > VIEW_MID_DIST then
            interval = 1.0 / VIEW_FAR_HZ
        elseif d > VIEW_NEAR_DIST then
            interval = 1.0 / VIEW_MID_HZ
        end
    end

    if interval > 0 then
        self.viewSkip = self.viewSkip + dt
        if self.viewSkip < interval then
            -- 位置每帧同步，避免远处单位看起来瞬移
            local gy = heightAt(self.unit.pos.x, self.unit.pos.z)
            local y = gy + (v and 0.02 or VIEW_OFFSET_Y)
            self.node.position = Vector3(self.unit.pos.x, y, self.unit.pos.z)
            return
        end
        dt = self.viewSkip
        self.viewSkip = 0.0
    else
        self.viewSkip = 0.0
    end

    if v then
        -- 有独立表现的敌人：死亡后保留尸体做倒地动画
        self.node:SetDeepEnabled(true)
        local place = nil
        if alive then
            local gy = heightAt(self.unit.pos.x, self.unit.pos.z)
            place = Vector3(self.unit.pos.x, gy + 0.02, self.unit.pos.z)
        end
        UnitBehavior.SyncViewCommon(self, v, dt, { place = place, dead = not alive })
    else
        self.node:SetDeepEnabled(alive)
        if alive then
            local gy = heightAt(self.unit.pos.x, self.unit.pos.z)
            self.node.position = Vector3(self.unit.pos.x, gy + VIEW_OFFSET_Y, self.unit.pos.z)
        end
    end
end

return Enemy