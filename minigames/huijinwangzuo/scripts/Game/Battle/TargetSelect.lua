-- ============================================================================
-- 目标选择（GDD 3.3 / 8.2）
--
-- 玩家手动点选目标 + 锁定维持 + 无目标时自动兜底：
--   自动索敌永不选中立（wild）；手动可以选中立（这是 m02「不杀树精」取舍的前提）。
--   锁定后 2 秒内不自动切换；目标死亡或超出 1.5 倍射程才清除。
--
-- 拾取方式：相机射线 + 球体相交（单位没有碰撞体，不走物理拾取）。
-- 选中环的节点/染色/脉动是纯表现，在 TargetRingView。
-- ============================================================================

local UnitRegistry = require("Game.Battle.UnitRegistry")
local Faction = require("Game.Battle.Faction")
local Targeting = require("Game.Battle.Targeting")
local TargetRingView = require("Game.Battle.TargetRingView")

local TargetSelect = {}

local LOCK_HOLD = 2.0        -- 锁定维持秒数（GDD 3.3）
local PICK_RADIUS = 1.4      -- 射线拾取半径（米，覆盖单位胸口）
local RANGE_MULT = 1.5       -- 超出 1.5 倍攻击距离清除锁定

---@type Camera|nil
local camera_
---@type Unit|nil
local playerUnit_
---@type number
local lockTimer_ = 0

--- 初始化（每局 SetupLevel 调用）
---@param scene Scene
---@param camera Camera
---@param playerUnit Unit
function TargetSelect.Init(scene, camera, playerUnit)
    camera_ = camera
    playerUnit_ = playerUnit
    lockTimer_ = 0
    TargetRingView.Create(scene)
end

--- 重置（重开关卡时由 ResetState 调用；场景节点随 RemoveAllChildren 消失）
function TargetSelect.Reset()
    if playerUnit_ then playerUnit_.target = nil end
    camera_ = nil
    playerUnit_ = nil
    lockTimer_ = 0
    TargetRingView.Reset()
end

--- 手动锁定目标
---@param u Unit|nil
function TargetSelect.SetTarget(u)
    if not playerUnit_ then return end
    -- 友军（含同 ownerPlayer 的随从）不可被自己选中，判定统一走 Targeting.IsAlly
    if u and u.alive and u ~= playerUnit_ and not Targeting.IsAlly(playerUnit_, u)
        and Faction.CanManualTarget(playerUnit_.faction, u.faction) then
        playerUnit_.target = u
        lockTimer_ = LOCK_HOLD
    end
end

--- 当前锁定目标（存活校验在这里做，调用方直接用）
---@return Unit|nil
function TargetSelect.Current()
    local t = playerUnit_ and playerUnit_.target
    if t and t.alive then return t end
    return nil
end

--- 屏幕点选拾取：射线与单位包围球相交，取最近
---@param x number 屏幕像素 X
---@param y number 屏幕像素 Y
---@return Unit|nil 命中的单位（未命中或不可选返回 nil）
function TargetSelect.TapPick(x, y)
    if not camera_ or not playerUnit_ then return nil end
    local ray = camera_:GetScreenRay(x, y)
    local origin, dir = ray.origin, ray.direction
    if dir:Length() < 0.001 then return nil end

    local best, bestT = nil, math.huge
    for _, u in ipairs(UnitRegistry.Alive()) do
        if u ~= playerUnit_ and not Targeting.IsAlly(playerUnit_, u)
            and Faction.CanManualTarget(playerUnit_.faction, u.faction) then
            local toU = u.pos + Vector3(0, 0.9, 0) - origin   -- 瞄准胸口
            local t = toU:DotProduct(dir)
            if t > 0 then
                local closest = origin + dir * t
                local d = (closest - (u.pos + Vector3(0, 0.9, 0))):Length()
                if d <= PICK_RADIUS and t < bestT then
                    best, bestT = u, t
                end
            end
        end
    end
    if best then TargetSelect.SetTarget(best) end
    return best
end

--- 每帧：锁定维持 + 选中环同步
---@param dt number
function TargetSelect.Update(dt)
    if not playerUnit_ then return end

    local t = playerUnit_.target
    if t then
        lockTimer_ = math.max(0, lockTimer_ - dt)
        if not t.alive then
            playerUnit_.target = nil
        else
            local range = playerUnit_:GetStat("atkRange") * RANGE_MULT
            if (t.pos - playerUnit_.pos):Length() > range then
                playerUnit_.target = nil
            end
        end
    end
    if not playerUnit_.target then lockTimer_ = 0 end

    local cur = playerUnit_.target
    local relation = cur and Faction.Relation(playerUnit_.faction, cur.faction) or nil
    TargetRingView.Sync(cur, relation == Faction.HOSTILE and "hostile" or "neutral", dt)
end

return TargetSelect
