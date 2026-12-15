-- ============================================================================
-- 姿态模板库（AnimStudio 提速工具）
--
-- 模板与关键帧 bones 同构：{ [boneName] = { rot = {w,x,y,z}, pos = {x,y,z}? } }，
-- 存的是骨骼局部绝对变换（与 CaptureKey 快照一致）。套用只写当前定格帧的 node，
-- 不自动存关键帧；满意后仍由「存帧」固化，再经「导出固定资产」进 preset。
--
-- 第一版模板直接从已验收的 hero_knight.attack 三帧派生（单一数据源，不手抄
-- 四元数）；新姿态模板在本地预览验收后再补进本文件。
-- ============================================================================

local Preset = require("Game.Data.AnimKeyframesPreset")

local AnimPosePresets = {}

---@type table<string, {label: string, bones: table}>
local presets = {}

local function DeepCopy(value)
    if type(value) ~= "table" then return value end
    local out = {}
    for k, v in pairs(value) do out[k] = DeepCopy(v) end
    return out
end

--- 从 preset 固化帧里按 k 取一帧的 bones（深拷贝，避免与 ById 共享引用）。
local function BonesFromPreset(heroId, action, kTarget)
    local entry = Preset[heroId] and Preset[heroId][action]
    local keys = entry and entry.keys
    if not keys then return {} end
    local best, bestD = nil, 1
    for _, f in ipairs(keys) do
        local d = math.abs((f.k or 0) - kTarget)
        if d < bestD then best, bestD = f, d end
    end
    return best and DeepCopy(best.bones) or {}
end

-- 已验收的攻击三阶段姿态（k=0 起手戒备 / k=0.34 蓄力 / k=0.83 收势）。
presets.attack_ready = {
    label = "攻击·起手戒备",
    bones = BonesFromPreset("hero_knight", "attack", 0.0),
}
presets.attack_windup = {
    label = "攻击·蓄力后拉",
    bones = BonesFromPreset("hero_knight", "attack", 0.34),
}
presets.attack_follow = {
    label = "攻击·劈砍收势",
    bones = BonesFromPreset("hero_knight", "attack", 0.83),
}
-- 空 bones：套用时走复位语义（回到绑定/程序化定格姿态），不写任何骨骼。
presets.reset_bind = {
    label = "复位·绑定姿态",
    bones = {},
}

local ORDER = { "attack_ready", "attack_windup", "attack_follow", "reset_bind" }

--- 供 UI 下拉：[{ id, label }]
---@return table[]
function AnimPosePresets.List()
    local out = {}
    for _, id in ipairs(ORDER) do
        local p = presets[id]
        if p then out[#out + 1] = { value = id, label = p.label } end
    end
    return out
end

---@param id string
---@return { label: string, bones: table }|nil
function AnimPosePresets.Get(id)
    return presets[id]
end

return AnimPosePresets
