-- ============================================================================
-- 模型来源分表（R1 边界见下方说明）
--
-- 【R1 精确定义】玩家主角禁止使用《暗黑回响》迁入的存量模型。
--   例外：本项目经 Maker MCP create_3d_asset、按本项目立绘重新生成的模型
--   属于"主角按立绘重生成"的合规产物，允许用于主角（见 HeroModels）。
--
-- LegacyModels（本表）：仅《暗黑回响》迁入存量 → 敌人 / NPC 专用，主角禁用。
-- HeroModels（下表）  ：本项目自生成主角模型 → 主角专用，与存量物理隔离。
-- CharacterView.ForHero 只解析 HeroModels，永不触碰 LegacyModels。
--
-- mdl 落地方式见 docs/assets/legacy/LEGACY_DARK_ECHO_IMPORT.md 与 generated-assets.json。
-- enabled=false 时不改变现有 CharacterView 默认 uuid 模型。
-- ============================================================================

local LegacyModels = {}

---@class LegacyModelDef
---@field enabled boolean
---@field mdl string|nil           引擎 Model 资源路径（导入后）
---@field material string|nil      缺省 Materials/M0/ToonSimple.xml
---@field scale number|nil
---@field modelOffsetY number|nil  视觉模型子节点的世界 Y 偏移（米）；只影响渲染，不碰物理胶囊
---@field yaw number|nil           度数，绕 Y
---@field height number|nil        目标身高米（仅文档/后续自动缩放）
---@field fbx string             导入前 FBX（import/dark_echo/fbx/…）
---@field bone_profile string|nil  tripo_biped | bip001 | beast_quadruped
---@field notes string|nil
---@field asset_id string|nil

LegacyModels.enabled = false

---@type table<string, LegacyModelDef>
--- 仅敌人 / NPC。mdl 留空表示尚未导入；Get() 会跳过无 mdl 的条目。
--- 导入顺序：先 enemy_skeleton 单件验证，通过后再批量（见 ART_EXECUTION_SPEC A2）。
LegacyModels.ById = {
    enemy_skeleton = {
        enabled = false, mdl = nil,
        material = "Materials/M0/ToonSimple.xml",
        fbx = "import/dark_echo/fbx/monster-skeleton-c1.fbx",
        notes = "22 骨骼；attack/idle/walk",
    },
    enemy_ash_brute = {
        enabled = false, mdl = nil,
        material = "Materials/M0/ToonSimple.xml",
        fbx = "import/dark_echo/fbx/unit-gargoyle-brute.fbx",
        notes = "22 骨骼；attack/idle/walk",
    },
    enemy_void_crawler = {
        enabled = false, mdl = nil,
        material = "Materials/M0/ToonSimple.xml",
        fbx = "import/dark_echo/fbx/unit-giant-spider.fbx",
        notes = "23 骨骼；attack/idle/walk",
    },
    enemy_flame_spirit = {
        enabled = false, mdl = nil,
        material = "Materials/M0/ToonSimple.xml",
        fbx = "import/dark_echo/fbx/unit-goat-demon.fbx",
        notes = "22 骨骼；attack/idle/walk",
    },
    enemy_ash_hound = {
        enabled = false, mdl = nil,
        material = "Materials/M0/ToonSimple.xml",
        fbx = "import/dark_echo/fbx/unit-hellhound.fbx",
        notes = "23 骨骼；attack/idle/walk",
    },
    enemy_hunter = {
        enabled = false, mdl = nil,
        material = "Materials/M0/ToonSimple.xml",
        fbx = "import/dark_echo/fbx/unit-hooded-archer.fbx",
        notes = "22 骨骼；attack/idle/walk",
    },
    enemy_treant = {
        enabled = false, mdl = nil,
        material = "Materials/M0/ToonSimple.xml",
        fbx = "import/dark_echo/fbx/unit-treant-elder.fbx",
        notes = "22 骨骼；attack/idle/walk",
    },
    enemy_ash_beast = {
        enabled = false, mdl = nil,
        material = "Materials/M0/ToonSimple.xml",
        fbx = "import/dark_echo/fbx/unit-zombie-ogre.fbx",
        notes = "22 骨骼；attack/idle/walk",
    },
    enemy_frost_wolf = {
        enabled = false, mdl = nil,
        material = "Materials/M0/ToonSimple.xml",
        fbx = "import/dark_echo/fbx/灰狼3D模型-b170b16e.fbx",
        notes = "32 骨骼；Attack/Gallop/Idle（骨骼命名与 bip001 不同，需单独校）",
    },
    npc_knight = {
        enabled = false,
        mdl = "model/d45ebc9fceeb4e419d44e08fd940796b/Meshes/rig-1-7becc17b-24bf-4adf-9bdb-960bc2910d56.mdl",
        material = "Materials/M0/ToonSimple.xml",
        scale = 1.8, yaw = -90, height = 1.8,
        fbx = "import/dark_echo/fbx/金甲持盾骑士模型-c76c79eb.fbx",
        asset_id = "d45ebc9fceeb4e419d44e08fd940796b",
        bone_profile = "tripo_biped",
        notes = "原题材 hero_knight；按 R1 改作 NPC 候选，禁止接玩家主角",
    },
}

--- 【R1】玩家英雄 → 本项目自生成模型映射。
--- 只映射 HeroModels（create_3d_asset 按立绘生成），绝不映射 LegacyModels 存量。
---@type table<string, string>
LegacyModels.HeroMap = {
    hero_knight = "hero_knight",
    -- hero_mage / hero_ranger / hero_warden 尚未按立绘生成，保持缺席 → 用默认占位
}

--- ============================================================================
--- HeroModels：本项目自生成主角模型（R1 合规）
--- 与上方 LegacyModels 存量物理隔离；来源为本项目 create_3d_asset，非《暗黑回响》迁入。
--- 事实依据：.maker/assets/generated-assets.json（2026-11-26 reviewed 流程 + 四视图审批已过）
--- ============================================================================

---@type table<string, LegacyModelDef>
LegacyModels.HeroModels = {
    hero_knight = {
        enabled = true,
        mdl = "model/3472114a2e8d4103bac3e35f9d54d74d/Meshes/rig-1-f90af34e-67d9-46ef-81ec-635762ddf0c3.mdl",
        material = "model/3472114a2e8d4103bac3e35f9d54d74d/Materials/rig-1-f90af34e-67d9-46ef-81ec-635762ddf0c3_00_tripo_material_ffa5c467-db42-4829-82bd-fa0e699827f2.xml",
        -- 新 rig 包围盒实测 size=(0.344, 1.000, 0.667)，height=1.8 → scale=1.8。
        -- ENG-004：KCC 稳定后根节点 = 地面 +0.04，脚趾骨再高 +0.078；
        -- 视觉子节点下移 0.08m 让脚底贴地，物理胶囊保持不动。
        scale = 1.8, modelOffsetY = -0.08, yaw = -90, height = 1.8,
        asset_id = "3472114a2e8d4103bac3e35f9d54d74d",
        bone_profile = "tripo_biped",
        notes = "本项目 2026-11-27 create_3d_asset 按 hero_knight 新立绘（概念图已抹剑）生成 + reviewed rig；无剑；非暗黑回响存量，R1 合规。旧 11-26 模型 d45ebc9f/rig-1-7becc17b 造型报废，已弃用",
    },
}

---@param modelKey string|nil
---@return LegacyModelDef|nil
function LegacyModels.Get(modelKey)
    if not LegacyModels.enabled or not modelKey then return nil end
    local row = LegacyModels.ById[modelKey]
    if not row or not row.enabled or not row.mdl then return nil end
    return row
end

--- 主角模型解析：只查 HeroModels（本项目自生成），永不解析《暗黑回响》存量。
--- 即使 HeroMap 被误填成存量键，也只会在 HeroModels 里查，查不到即返回 nil。
---@param heroId string|nil
---@return LegacyModelDef|nil
function LegacyModels.ForHero(heroId)
    if not heroId then return nil end
    local key = LegacyModels.HeroMap[heroId]
    if not key then return nil end
    return LegacyModels.HeroModels[key]
end

return LegacyModels