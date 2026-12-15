-- ============================================================================
-- 随从（GDD 9）
--
-- 玩家不操作随从。随从只做三件事：跟随、自动战斗、自动站位。
-- 三种来源：story（剧情，跨图保留，倒地复活）/ shop（商店，本局，死亡移除）/ relic。
-- 结构对齐 EnemyUnit：unit 逻辑 + node/view 表现，逻辑与表现分离。
-- ============================================================================

local Unit = require("Game.Battle.Unit")
local Skill = require("Game.Battle.Skill")
local Buff = require("Game.Battle.Buff")
local Targeting = require("Game.Battle.Targeting")
local Faction = require("Game.Battle.Faction")
local CharacterViewLib = require("Game.Battle.CharacterView")
local UnitBehavior = require("Game.Battle.UnitBehavior")

local Follower = {}

Follower.SLOT_SPACING = 1.2     -- 编队前后间距（米）
Follower.SLOT_LATERAL = 0.9     -- 编队左右间距
Follower.CATCHUP_DIST = 6.0     -- 超过则加速追赶（GDD 9.3）
Follower.TELEPORT_DIST = 20.0   -- 超过则直接传送
Follower.ENGAGE_RANGE = 12.0    -- 主动接敌距离（GDD 9.4）
Follower.LEASH = 14.0           -- 超出回位
Follower.DOWN_TIME = 30.0       -- 剧情随从倒地复活时间（GDD 9.6）

Follower.CMD_REGROUP = "regroup"
Follower.CMD_GUARD = "guard"
Follower.CMD_HOLD = "hold"

---@class FollowerUnit
---@field unit Unit
---@field def table
---@field node Node
---@field view CharacterView|nil
---@field source string
---@field persistent boolean
---@field slotIndex integer
---@field command string
---@field state string follow/combat/return/downed
---@field downTimer number
---@field moving boolean
---@field faceDir Vector3|nil
---@field pendingAction string|nil
---@field fogIndex integer|nil
---@field onDeath fun()|nil   死亡回调（关卡层统计评级数据用）

--- 创建随从
---@param scene Scene
---@param def table FollowerDef
---@param opts { source: string|nil, persistent: boolean|nil, slotIndex: integer|nil, pos: Vector3|nil, onDeath: fun()|nil }
---@return FollowerUnit
function Follower.Create(scene, def, opts)
    opts = opts or {}
    local slotIndex = opts.slotIndex or 0

    local unit = Unit.new({
        name = def.name or "随从",
        faction = "player",
        isPlayer = false,
        ownerPlayer = "player_1",
        level = def.level or 1,
        maxHp = def.maxHp or 420,
        atk = def.atk or 32,
        armor = def.armor or 40,
        mr = def.mr or 20,
        atkSpeed = def.atkSpeed or 1.0,
        atkRange = def.atkRange or 2.4,
        moveSpeed = def.moveSpeed or 5.0,
        pos = opts.pos or Vector3.ZERO,
    })
    if def.skills then Skill.Attach(unit, def.skills) end

    local n = scene:CreateChild("Follower" .. slotIndex)
    n.position = unit.pos
    local view = CharacterViewLib.Create(n, def.tint)

    return {
        unit = unit,
        def = def,
        node = n,
        view = view,
        source = opts.source or "story",
        persistent = opts.persistent ~= false,
        slotIndex = slotIndex,
        onDeath = opts.onDeath,
        command = Follower.CMD_REGROUP,
        state = "follow",
        downTimer = 0,
        moving = false,
        faceDir = nil,
        pendingAction = nil,
    }
end

--- V 字编队槽位偏移（以英雄朝向为轴，GDD 9.3）
---@param slotIndex integer 0 起
---@param facing Vector3 英雄朝向（单位向量）
---@return Vector3 offset
local function SlotOffset(slotIndex, facing)
    local side = (slotIndex % 2 == 0) and -1 or 1
    local row = math.floor(slotIndex / 2) + 1
    local f = facing
    if f:Length() < 0.001 then f = Vector3(0, 0, 1) end
    -- 左手系：右向量 = (fz, 0, -fx)
    local right = Vector3(f.z, 0, -f.x)
    return -f * (row * Follower.SLOT_SPACING) + right * (side * row * Follower.SLOT_LATERAL)
end

--- 设置指令（GDD 9.5：集合 / 散开 / 停手）
---@param self FollowerUnit
---@param cmd string
function Follower.SetCommand(self, cmd)
    self.command = cmd
    if cmd == Follower.CMD_REGROUP and self.state ~= "downed" then
        self.state = "follow"
    end
end

--- 当前是否可被敌人选中（倒地时不可）
---@param self FollowerUnit
---@return boolean
function Follower.IsActive(self)
    return self.state ~= "downed" and self.unit.alive
end

--- 每帧更新一个随从
---@param self FollowerUnit
---@param dt number
---@param heroUnit Unit 英雄
---@param heroFacing Vector3 英雄朝向
---@param enemies Unit[] 敌对候选
function Follower.Update(self, dt, heroUnit, heroFacing, enemies)
    local u = self.unit
    u:Update(dt)
    Skill.Update(u, dt)
    Buff.Update(u, dt)
    self.moving = false

    -- 被打死后进入倒地/移除
    if not u.alive and self.state ~= "downed" and self.state ~= "dead" then
        Follower.OnDeath(self)
    end

    -- 倒地：计时复活（仅剧情随从，GDD 9.6）
    if self.state == "downed" then
        if self.persistent then
            self.downTimer = self.downTimer - dt
            if self.downTimer <= 0 then
                u.alive = true
                u.hp = math.floor(u.maxHp * 0.5)
                self.state = "follow"
                self.pendingAction = nil
            end
        end
        return
    end

    if not u.alive then return end

    -- 随从自动施法（技能来自 def.skills，与英雄/敌人共用 Skill 管线）
    -- 目标池用全体存活单位，关系过滤在 Targeting 内完成（治疗可作用于玩家与同伴）
    if self.command ~= Follower.CMD_HOLD
        and Skill.TryAutoCast(u, { enemies = enemies or {}, allies = enemies or {} }) then
        self.pendingAction = "cast"
    end

    -- 目标选择（GDD 9.4）：玩家锁定的敌对优先，其次 12m 内最近敌对
    local target = nil
    if self.command ~= Follower.CMD_HOLD then
        local heroT = heroUnit and heroUnit.target
        if heroT and heroT.alive and not heroT.isPlayer
            and Faction.CanAutoTarget("player", heroT.faction)
            and (heroT.pos - u.pos):Length() <= Follower.LEASH then
            target = heroT
        elseif self.command ~= Follower.CMD_GUARD then
            local best, dist = Targeting.NearestHostile("player", u.pos, enemies, Follower.ENGAGE_RANGE,
                function(t) return not t.isPlayer end)
            if best then target = best end
            -- 超出 leash 不追
            if target and (target.pos - heroUnit.pos):Length() > Follower.LEASH then
                target = nil
            end
        end
    end

    if target then
        -- 战斗
        self.state = "combat"
        UnitBehavior.ChaseAndAttack(self, target, dt, "attack")
        return
    end

    -- 跟随编队
    self.state = "follow"
    local heroPos = heroUnit and heroUnit.pos or u.pos
    local slot = heroPos + SlotOffset(self.slotIndex, heroFacing)
    local dist = (slot - u.pos):Length()

    if dist > Follower.TELEPORT_DIST then
        u.pos = slot
    elseif dist > 0.9 then
        local speedMul = (dist > Follower.CATCHUP_DIST) and 1.6 or 1.0
        UnitBehavior.MoveStep(self, slot, dt, speedMul)
    end
end

--- 种下倒地（随从死亡）
---@param self FollowerUnit
function Follower.OnDeath(self)
    if self.onDeath then self.onDeath() end
    if self.persistent then
        self.state = "downed"
        self.downTimer = Follower.DOWN_TIME
    else
        self.state = "dead"
    end
end

--- 同步表现层（贴地 + 朝向 + 动作）
---@param self FollowerUnit
---@param heightAt fun(x: number, z: number): number
---@param dt number
function Follower.SyncView(self, heightAt, dt)
    if not self.node then return end
    local downed = self.state == "downed" or self.state == "dead"
    if downed then
        self.moving = false
        self.faceDir = nil
        self.pendingAction = nil
    end
    local gy = heightAt(self.unit.pos.x, self.unit.pos.z)
    local place = Vector3(self.unit.pos.x, gy + 0.02, self.unit.pos.z)
    if self.view then
        UnitBehavior.SyncViewCommon(self, self.view, dt, {
            place = place,
            dead = downed,
        })
    else
        self.node.position = place
        if not downed and self.faceDir then
            local flat = Vector3(self.faceDir.x, 0, self.faceDir.z)
            if flat:Length() > 0.01 then
                self.node:LookAt(self.node.position + flat:Normalized(), Vector3.UP)
            end
        end
    end
end

return Follower
