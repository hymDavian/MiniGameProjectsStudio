-- ============================================================================
-- 单位行为公共步（Enemy AI / Follower 共用）
--
-- 只操作 { unit, moving, faceDir, pendingAction } 形状的逻辑实体，
-- 不做索敌与决策（那属于各 AI 自己的职责）。
-- ============================================================================

local UnitBehavior = {}

--- 朝 dst 移动一步（速度 × dt，不超过剩余距离），并写入 moving/faceDir
---@param e table { unit, moving, faceDir }
---@param dst Vector3
---@param dt number
---@param speedMul number|nil 移速倍率（缺省 1）
function UnitBehavior.MoveStep(e, dst, dt, speedMul)
    local u = e.unit
    -- 控制状态：眩晕 / 定身期间不移动（GDD 5.4 状态标志）
    if u:HasState("STUNNED") or u:HasState("ROOTED") then return end
    local toDst = dst - u.pos
    local dist = toDst:Length()
    if dist < 0.001 then return end
    local step = math.min(dist, u:GetStat("moveSpeed") * (speedMul or 1.0) * dt)
    local dir = toDst:Normalized()
    u.pos = u.pos + dir * step
    e.moving = true
    e.faceDir = dir
end

--- 逼近目标至射程内并尝试普攻（射程外移动、射程内面向目标并 TryAttack）
---@param e table { unit, moving, faceDir, pendingAction }
---@param target Unit
---@param dt number
---@param onHitAction string|nil 命中时的动作；nil = 按 atkElement 自动选 cast/attack
---@param moveTo (fun(e: table, target: Unit, dt: number))|nil 自定义移动（如导航）；nil = 直线追击
function UnitBehavior.ChaseAndAttack(e, target, dt, onHitAction, moveTo)
    local u = e.unit
    -- 眩晕时既不移动也不普攻（Unit:TryAttack 也有同样闸，双保险）
    if u:HasState("STUNNED") then return end
    local dist = (target.pos - u.pos):Length()
    if dist > u:GetStat("atkRange") then
        if moveTo then
            moveTo(e, target, dt)
        else
            UnitBehavior.MoveStep(e, target.pos, dt)
        end
        return
    end
    local dir = target.pos - u.pos
    if dir:Length() > 0.01 then e.faceDir = dir:Normalized() end
    if u:TryAttack(target) then
        e.pendingAction = onHitAction or ((u.atkElement == "magic") and "cast" or "attack")
    end
end

--- 表现同步公共段：贴地转向 + 移动/动作/死亡姿态
---@param e table { node, unit, moving, faceDir, pendingAction }
---@param view table CharacterView 或 BeastView
---@param dt number
---@param opts { place: Vector3|nil, dead: boolean } place 提供时贴地并转向 faceDir
function UnitBehavior.SyncViewCommon(e, view, dt, opts)
    if opts.place then
        e.node.position = opts.place
    end
    local dead = opts.dead == true
    if view.bones and view.SetFacing then
        if dead then
            view:SetFacing(nil)
        else
            view:SetFacing(e.faceDir)
        end
    elseif opts.place and not dead and e.faceDir then
        -- 兽形等无骨骼面向：仅水平转节点
        local flat = Vector3(e.faceDir.x, 0, e.faceDir.z)
        if flat:Length() > 0.01 then
            e.node:LookAt(e.node.position + flat:Normalized(), Vector3.UP)
        end
    end
    if dead then
        view:SetLocomotion(0)
    else
        view:SetLocomotion(e.moving and 1 or 0)
        if e.pendingAction then
            view:PlayAction(e.pendingAction)
        end
    end
    e.pendingAction = nil
    view:SetDead(dead)
    view:Update(dt)
end

return UnitBehavior
