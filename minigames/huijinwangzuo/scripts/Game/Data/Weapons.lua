-- ============================================================================
-- 武器定义（骨骼挂点武器系统 · ENG-002）
--
-- 数据层只放静态定义，不持有运行时状态。装备槽状态在 Game.App.WeaponLoadout，
-- 挂点在 Game.Battle.CharacterView，程序化几何在 Game.Battle.WeaponFactory。
-- socket 坐标是 R_Hand 骨骼局部米制：原点握把中心，+Y 剑尖，+X 护手横向。
-- 角色节点 legacy.scale=1.8，因此这里的局部尺寸会乘 1.8 渲染。
-- ============================================================================

local Weapons = {}

---@class WeaponDef
---@field id string
---@field name string
---@field slot string                 当前只有 "mainHand"
---@field attachBone string           骨骼真名（R_Hand），不用 Bip001 别名
---@field source "procedural"|"model"
---@field builder string|nil          source=="procedural" 时的工厂键
---@field model string|nil            source=="model" 时的 Model 资源路径 / uuid
---@field animated boolean|nil        精模自带骨架时设 true，用 AnimatedModel 挂载
---@field material string|nil         基础材质路径
---@field tint number[]|nil           {r,g,b,a}，source=="model" 时的整体染色
---@field tints table<string, number[]>|nil  程序化零件按材质名染色
---@field socket table                { pos={x,y,z}, rotDeg=number, rotAxis={x,y,z}, scale=number }
---@field note string|nil

Weapons.ById = {}

---@param def WeaponDef
function Weapons.Register(def)
    Weapons.ById[def.id] = def
end

---@param id string|nil
---@return WeaponDef|nil
function Weapons.Get(id)
    if not id then return nil end
    return Weapons.ById[id]
end

--- 默认主手槽（UI / 存档未显式指定时使用）
Weapons.MAIN_HAND = "mainHand"

-- 程序化兜底：零积分，风格/尺寸已由用户接受。
-- socket 初值按 ENG-001 §3 的反算公式取起稿值；实机按 DebugSocketInfo 微调。
Weapons.Register({
    id = "ash_sword", name = "灰烬长剑", slot = "mainHand",
    attachBone = "R_Hand", source = "procedural", builder = "ash_sword",
    material = "Materials/M0/ToonSimple.xml",
    tints = {
        steel = { 0.72, 0.76, 0.84, 1.0 },
        grip  = { 0.28, 0.16, 0.10, 1.0 },
    },
    -- ENG-005：实机求解 bone-local 旋转，使剑从握把朝角色前方斜上翘约 22°。
    -- 求解依据见 scripts/procedural/sword_direction_probe.lua（q=(0.642,0,0.311,0.701)）。
    socket = { pos = { 0.02, -0.01, 0.0 }, rotDeg = 100, rotAxis = { 0.406, 0, 0.914 }, scale = 1.0 },
    note = "PropBuilder 程序化剑；2026-11-27 新无剑骑士模型已接入，挂点以真名 R_Hand 取节点",
})

-- 精模占位：代码路径完整，但资产未生成（不调用任何资产生成工具）。
-- model 留空时 CharacterView:EquipWeapon 会安全返回 false 并打日志。
Weapons.Register({
    id = "knight_sword_hd", name = "灰烬长剑（精模）", slot = "mainHand",
    attachBone = "R_Hand", source = "model", model = "", animated = false,
    material = "Materials/M0/ToonSimple.xml",
    tint = { 0.82, 0.84, 0.90, 1.0 },
    -- 与程序化剑共用同一前翘角度，避免换精模时姿态突变。
    socket = { pos = { 0.02, -0.01, 0.0 }, rotDeg = 100, rotAxis = { 0.406, 0, 0.914 }, scale = 1.0 },
    note = "占位定义；用户批准并生成模型后填 model，socket 需重新标定",
})

return Weapons
