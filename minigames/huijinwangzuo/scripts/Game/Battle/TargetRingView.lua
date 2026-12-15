-- ============================================================================
-- 选中环表现（目标选择 TargetSelect 的视图层）
--
-- 跟随锁定目标脚下 + 脉动缩放 + 按阵营关系染色（敌对红 / 中立黄）。
-- 只做表现，不做锁定决策。
-- ============================================================================

local TargetRingView = {}

---@type Node|nil
local ring_
---@type StaticModel|nil
local ringModel_
local tint_ = nil            -- 当前颜色对应的关系（"hostile" / "neutral"）
local pulseT_ = 0.0

--- 创建选中环节点（每局 SetupLevel 调用）
---@param scene Scene
function TargetRingView.Create(scene)
    ring_ = scene:CreateChild("TargetRing")
    ring_:SetDeepEnabled(false)
    ring_.scale = Vector3(1.3, 0.05, 1.3)
    ringModel_ = ring_:CreateComponent("StaticModel")
    ringModel_.model = cache:GetResource("Model", "Models/Cylinder.mdl")
    local mat = cache:GetResource("Material", "Materials/M0/ToonSimple.xml")
    if mat then
        local inst = mat:Clone()
        inst:SetShaderParameter("toon_tint", Variant(Vector4(0.95, 0.35, 0.30, 1)))
        ringModel_:SetMaterial(inst)
    end
    ringModel_.castShadows = false
end

--- 重置（场景节点随 RemoveAllChildren 消失）
function TargetRingView.Reset()
    ring_ = nil
    ringModel_ = nil
    tint_ = nil
    pulseT_ = 0.0
end

--- 每帧同步：跟随目标 + 脉动 + 换色
---@param target Unit|nil 当前锁定目标（nil 或死亡时隐藏）
---@param relation string|nil 目标与玩家的关系（"hostile" = 敌对染色，其余中立黄）
---@param dt number
function TargetRingView.Sync(target, relation, dt)
    if not ring_ then return end
    if not (target and target.alive and target.node) then
        ring_:SetDeepEnabled(false)
        return
    end
    ring_:SetDeepEnabled(true)

    local p = target.node.position
    ring_.position = Vector3(p.x, p.y + 0.05, p.z)

    pulseT_ = pulseT_ + dt
    local pulse = 1.0 + 0.08 * math.sin(pulseT_ * 5.0)
    ring_.scale = Vector3(1.3 * pulse, 0.05, 1.3 * pulse)

    -- 按关系换色：敌对红 / 中立黄
    local want = (relation == "hostile") and "hostile" or "neutral"
    if want ~= tint_ and ringModel_ then
        tint_ = want
        local mat = ringModel_:GetMaterial(0)
        if mat then
            local c = (want == "hostile") and Vector4(0.95, 0.35, 0.30, 1)
                or Vector4(0.95, 0.85, 0.30, 1)
            mat:SetShaderParameter("toon_tint", Variant(c))
        end
    end
end

return TargetRingView
