# 骨骼挂点武器系统 — 工程方案（ENG-001）

> 角色：程基岩（engineering-lead） · 状态：**方案稿，待用户拍板**  
> 事实源：`AGENTS.md`、`engine-docs/`、`.emmylua/`、`scripts/`、项目内资产二进制只读解析。  
> 本轮**只写本文档**：未修改任何游戏运行代码、未提交 git、未调用任何消耗积分的资产生成工具。

---

## 0. 一句话结论与总判定

**总判定：PASS（技术可行）＋ CONCERNS（资产副作用未决）。**

- 引擎原生支持骨骼挂点；本项目当前用 Lua 直接写 `bone.node.rotation` 的程序化动画，**推荐把剑做成 `R_Hand` 骨骼节点的子节点**，随程序化动画同帧跟随，**不需要** `SceneDrawableUpdateFinished` + `GetFinalWorldTransform()` 那套后处理时序。
- 主理人第 3 点判断**成立**（有条件），第 2、6 点需要收窄适用范围，第 7 点有一条关键纠正。
- **唯一阻断"真正替换武器"的问题**：烘焙在角色网格里的那把剑不会因挂点而消失。GLB/MDL 显示角色是**单一蒙皮网格 / 单材质 / 单 primitive**，运行时无法按子网格关掉旧剑。挂上运行时剑后会出现"两把剑"，除非用户批准资产侧处理。此项列入待拍板，工程不替用户决定。

### 七点逐条复核

| # | 主理人结论 | 复核证据 | 判定 | 纠正 / 限定 |
|---|---|---|---|---|
| 1 | 引擎原生支持骨骼挂点，`Bone:GetFinalWorldTransform()` 注释明确适合武器，且附完整模板 | `engine-docs/recipes/state-machine.md` §后处理骨骼挂点（600–675 行）；`engine-docs/api/graphics.md` 21–29 行；`.emmylua/Skeleton.d.lua:24-25` | **PASS** | 该章节的适用对象是 `AnimationPostProcess` / AimOffset 造成的"蒙皮姿态 ≠ 骨骼 Node 姿态"。API 与模板真实存在，但不是所有挂点的强制前提。 |
| 2 | 标准方案依赖 `SceneDrawableUpdateFinished` + `GetFinalWorldTransform()`，为 FSM/AimOffset 后处理设计 | 同上 602–613、823 行；`engine-docs/recipes/kawaii-physics.md:177` | **CONCERNS** | 作为"后处理最终姿态"方案完全正确；作为**通用前提不成立**。本项目当前无 FSM / AimOffset / 弹性骨骼，读骨骼 Node 即最终姿态（见文档 609 行"没有后处理时结果等同于普通骨骼 Node 的世界变换"）。 |
| 3 | 程序化动画下让剑做 bone node 子节点即可，不必套后处理时序 | `scripts/Game/Battle/CharacterView.lua:284-299`（每帧写 `bone.node.rotation`）；`scripts/Game/Battle/Player.lua:71-80`（只建 AnimatedModel + KCC 四件套，无 FSM/AimOffset）；`engine-docs/recipes/procedural-geometry.md:146-175`（官方示例就是转骨骼节点驱动硬表面零件） | **PASS（有条件）** | **判定成立，作为推荐路径。** 条件：① 不引入只改蒙皮不改 Node 的后处理（AimOffset / Kawaii / 未来 FSM 后处理）；② 模型替换时重建 socket；③ 不缓存跨模型替换的 Bone 裸指针。任一条件破坏则切路径 B。 |
| 4 | 骑士 FBX 有 Root/Hip/L_Hand/R_Hand，R_Hand 可挂剑，attack 抬右臂 | 只读解析 `assets/import/dark_echo/models/金甲持盾骑士模型-c76c79eb.glb`：41 joints，含 `L_Hand`/`R_Hand`（`R_Hand` 为 joints 末位、挂在 `R_Forearm` 下）；MDL 二进制含 `R_Hand`×1、`L_Hand`×1、`Bip001`×0；`CharacterView.lua:265-270` attack 写 `R UpperArm/R Forearm` | **PASS（有条件）** | 骨架事实成立。但 `TRIPO_BONE_ALIAS` **没有手部别名**，必须按真名 `R_Hand` 解析，不能写 `Bip001 R Hand`。另：概念图里剑挂在画面右侧（角色左侧），与"抬右臂"不是同一侧，见待拍板 #4。 |
| 5 | `PropBuilder` 程序化几何可用，项目 scripts/ 尚未用过 | `engine-docs/recipes/procedural-geometry.md:113-142`；`.cache/packages/urhox-libs/current/urhox-libs/Geometry/PropBuilder.lua`（`new/Add/Build/Attach` 注解齐全）；`grep -r 'urhox-libs/Geometry' scripts/` 无结果 | **PASS** | 可用且零积分。`Attach` 要求材质表覆盖所有材质名，否则报错；PropBuilder 输出恒带顶点色，`Techniques/PBR/PBRNoTexture.xml` 不读顶点色——本项目直接沿用已验证的 `Materials/M0/ToonSimple.xml` + `toon_tint` 即可。 |
| 6 | 不能跨帧缓存 Bone 指针，必须每帧按名字重新解析 | `state-machine.md:649,673`；`.emmylua/Skeleton.d.lua:54-58`（`GetBone` 返回内部数组裸指针） | **CONCERNS** | "不要跨模型替换缓存 Bone"是硬规则，正确；"**每帧**重新解析"只针对路径 B（逐帧读 `GetFinalWorldTransform` 的 handler）。推荐路径 A 完全不持有 Bone，只持有**新建的 socket Node**；现有 `CharacterView.self.bones` 是既有缓存，模型替换时必须重建，属既有隐患，本方案补上刷新入口。 |
| 7 | 资产成本背景（造剑 0 积分；独立剑模型约 124；重建主角 135；抹剑约 14，余额 206） | 主理人派单提供的背景；工程侧未核验、未消费 | **PASS（背景采纳）＋ 1 条纠正** | 积分数字不是工程决策依据，保留待用户拍板。**关键纠正：编辑概念图只改 2D 图，不会去掉 3D 网格里的烘焙剑**；只有重生成/重导入无剑模型才会改变运行时网格。 |

**FAIL 项：无。** 但"烘焙剑共存"是产品完整目标的实际阻断项，不能由工程方案自行消解。

---

## 1. 关键技术判定：为什么当前可以用父子挂点

### 1.1 帧内时序推导

1. `scripts/main.lua:22-24` 全局 `Update` → `AppState.OnUpdate` → `LevelRunner.OnUpdate` → View 更新；`CharacterView:Update()` 在 Lua `Update` 阶段写 `bone.node.rotation`（`CharacterView.lua:284-299`）。
2. 玩家节点上没有 `AnimationStateMachine` / `AimOffset` / 弹性骨骼组件（`Player.Create` 只创建 AnimatedModel 与 KCC 四件套）。因此没有"Pose Provider 在 Lua Update 之后覆盖 Node"的来源。
3. 引擎文档明确：`GetFinalWorldTransform()` 在无后处理时**等于**骨骼 Node 的世界变换（`state-machine.md:609`）。也就是说"权威姿态"此刻就在 Node 上。
4. 骨骼 Node 是场景节点；子节点的世界变换在场景变换更新时由父节点 propagates，因此 `R_Hand → WeaponSocket → WeaponMount → StaticModel` 会在**同一帧**拿到刚写入的手骨旋转。
5. 官方文档 `procedural-geometry.md:165-175` 的关节道具示例正是"每帧改骨骼节点旋转，零件跟着动"，与本项目做法同构。

> 文档里"普通 `Update` 读骨骼会落后一帧"（`state-machine.md:611`）说的是**读**动画系统稍后产出的姿态；本项目是在 `Update` 里**产出**姿态，方向相反，不构成同一风险。

### 1.2 两条路径与切换条件

| | 路径 A（推荐，立即采用） | 路径 B（备用，条件触发） |
|---|---|---|
| 结构 | 武器挂在 `R_Hand` 骨骼 Node 下的 socket 子节点 | 武器挂角色节点下，每帧用矩阵写世界变换 |
| 每帧成本 | 0 次 Bone 解析、0 次矩阵运算（引擎自动传播） | 每角色每帧 1 次 `GetBone` + 矩阵乘 + `SetWorldTransform` |
| 事件 | 无新事件订阅 | 需 `SceneDrawableUpdateFinished`；按项目规则全局事件只在 `scripts/main.lua` 订阅，再经 `AppState`/`LevelRunner` 分发（或场景级订阅） |
| 正确前提 | 最终蒙皮姿态 == 骨骼 Node 姿态 | 任意姿态来源都正确 |
| 切换触发 | 当前状态 | 接入 FSM / AimOffset / Kawaii 弹性骨骼；或实测出现武器比手慢一帧、不跟随瞄准旋转 |

路径 A 的数据结构里预留 `useFinalSocket` 开关，未来切 B 不改武器定义与装备接口。

---

## 2. 推荐实现路径

### 2.1 总体分层

```
数据层  scripts/Game/Data/Weapons.lua         武器定义（socket、来源、材质、尺寸）
        scripts/Game/App/WeaponLoadout.lua    装备槽读写（薄封装 SaveManager）
存档层  SaveManager.loadouts[heroId].weapon = { mainHand = "ash_sword" }
工厂层  scripts/Game/Battle/WeaponFactory.lua 程序化剑 Build 结果按类型缓存 + 材质复用
表现层  scripts/Game/Battle/CharacterView.lua EquipWeapon / ClearWeapon / ResolveBoneNode / 可选 SyncSocketFinal
接入层  scripts/Game/Battle/Player.lua         Create 时按当前英雄读装备并 EquipWeapon
```

新增跨模块 API 时，按 `AGENTS.md` 第 242 行要求同步更新 `docs/implementation/battle/OVERVIEW.md`、`docs/implementation/app/OVERVIEW.md`、`docs/api/battle.md`、`docs/api/app.md`——**本轮不执行**。

### 2.2 数据层：`scripts/Game/Data/Weapons.lua`

沿用 `Items.lua` / `Relics.lua` 的 `Register/Get` 风格；**数据模块不写运行时状态**。tint 用数组存，避免模块加载期依赖 `Color` 全局。

```lua
---@class WeaponDef
---@field id string
---@field name string
---@field slot string                 -- "mainHand"
---@field attachBone string           -- 真名，不用 Bip001 别名
---@field source "procedural"|"model"
---@field builder string|nil          -- source=="procedural" 时的工厂键
---@field model string|nil            -- source=="model" 时的 uuid:// 或资源路径
---@field material string|nil
---@field tint number[]|nil           -- {r,g,b,a}，运行时构造 Color
---@field socket table                -- bone-local：pos / rotDeg / rotAxis / scale
---@field note string|nil

local Weapons = {}
Weapons.ById = {}

function Weapons.Register(def) Weapons.ById[def.id] = def end
function Weapons.Get(id) return Weapons.ById[id] end

Weapons.Register({
    id = "ash_sword", name = "灰烬长剑", slot = "mainHand",
    attachBone = "R_Hand", source = "procedural", builder = "ash_sword",
    material = "Materials/M0/ToonSimple.xml", tint = { 0.75, 0.78, 0.86, 1.0 },
    -- 骨-local 米制：先给初值，按 §3 标定流程用预览截图微调
    -- ENG-005 实机标定：剑朝角色前方斜上翘约 22°（见 sword_direction_probe.lua）
    socket = { pos = { 0.02, -0.01, 0.0 }, rotDeg = 100, rotAxis = { 0.406, 0, 0.914 }, scale = 1.0 },
    note = "0 积分程序化剑；与烘焙剑共存问题待用户拍板",
})

-- 未来可替换项：仅有 id/来源不同，挂点与装备接口完全不变
Weapons.Register({
    id = "knight_sword_hd", name = "灰烬长剑（精模）", slot = "mainHand",
    attachBone = "R_Hand", source = "model", model = "uuid://待用户批准生成后填写",
    -- ENG-005 实机标定：剑朝角色前方斜上翘约 22°（见 sword_direction_probe.lua）
    socket = { pos = { 0.02, -0.01, 0.0 }, rotDeg = 100, rotAxis = { 0.406, 0, 0.914 }, scale = 1.0 },
    note = "占位定义；不生成、不消费积分，除非用户明确批准",
})

return Weapons
```

### 2.3 装备状态：`scripts/Game/App/WeaponLoadout.lua`（薄封装）

复用 `SaveManager` 已有 `loadouts[heroId]` 表，**不占用 relics 的 1/2 槽**：

```lua
-- d.loadouts[heroId] = { relics = {[1]=..,[2]=..}, weapon = { mainHand = "ash_sword" } }
function WeaponLoadout.Get(heroId, slot)              --> string|nil
function WeaponLoadout.Set(heroId, slot, weaponId)    --> boolean, string|nil
```

`Set` 流程：校验 `Weapons.Get(id)` → 写 `SaveManager.Get().loadouts[heroId].weapon[slot]` → `SaveManager.Save()` → 若该 hero 正在局内，调用 `Player.GetView():EquipWeapon(id)`。`nil` 表示卸下。`SaveManager.Default()` 已含 `loadouts = {}`，新增字段不影响老存档（按字段缺省读取即可，无需改 `VERSION`）。

### 2.4 工厂层：`scripts/Game/Battle/WeaponFactory.lua`

- `GetProp(builderKey)`：`Build()` 一次，模块级缓存复用；**绝不每帧 Build**。
- `GetMaterials(def)`：`baseMat:Clone()` + `SetShaderParameter("toon_tint", Variant(Color(...)))`，与 `CharacterView.Create:140-148` 已验证写法一致；两个材质名 `steel` / `grip` 指向同一基础材质的不同 tint 克隆。
- 只使用生产环境已安装的 `urhox-libs/Geometry/PropBuilder`（`1.0.109` / `current`）。

### 2.5 表现层：`scripts/Game/Battle/CharacterView.lua` 代码骨架

新增字段：`socket` / `weaponMount` / `weaponId` / `useFinalSocket`。`Update()` 的姿态逻辑**不改**。

```lua
local Weapons = require("Game.Data.Weapons")
local WeaponFactory = require("Game.Battle.WeaponFactory")

--- 按真名取骨骼节点；每次调用现取现用，不跨模型替换缓存 Bone。
---@param name string
---@return Node|nil
function CharacterView:ResolveBoneNode(name)
    local am = self.model
    if not am then return nil end
    local sk = am:GetSkeleton()
    if not sk then return nil end
    local bone = sk:GetBone(name)
    if bone == nil or bone.node == nil then return nil end
    return bone.node
end

--- 换武器：socket 与 WeaponMount 节点复用，只换挂载内容和按武器定义的偏移。
---@param weaponId string|nil
---@return boolean
function CharacterView:EquipWeapon(weaponId)
    if self.weaponMount then
        self.weaponMount:RemoveAllChildren()
        self.weaponMount:RemoveAllComponents()
    end
    self.weaponNode = nil
    self.weaponId = nil
    if not weaponId then return true end          -- 卸下

    local def = Weapons.Get(weaponId)
    if not def then
        print("[CharacterView] 未知武器定义: " .. tostring(weaponId))
        return false
    end

    local boneNode = self:ResolveBoneNode(def.attachBone)
    if not boneNode then
        print("[CharacterView] 骨架缺挂点骨: " .. tostring(def.attachBone))
        return false                              -- 官方占位骨架无 R_Hand 时安全降级
    end

    local socket = boneNode:GetChild("WeaponSocket_MainHand", false)
    if not socket then socket = boneNode:CreateChild("WeaponSocket_MainHand") end
    local s = def.socket
    socket:SetTransform(
        Vector3(s.pos[1], s.pos[2], s.pos[3]),
        Quaternion(s.rotDeg, Vector3(s.rotAxis[1], s.rotAxis[2], s.rotAxis[3])),
        Vector3(s.scale, s.scale, s.scale))

    local mount = socket:GetChild("WeaponMount", false)
    if not mount then mount = socket:CreateChild("WeaponMount") end
    self.socket = socket
    self.weaponMount = mount

    if def.source == "procedural" then
        local prop = WeaponFactory.GetProp(def.builder)
        local mats = WeaponFactory.GetMaterials(def)
        if not prop or not mats then return false end
        PropBuilder.Attach(mount, prop, mats)
    else
        local model = cache:GetResource("Model", def.model or "")
        if not model then
            print("[CharacterView] 武器模型未加载: " .. tostring(def.model))
            return false
        end
        local sm = mount:CreateComponent("StaticModel")
        sm.model = model
        sm.castShadows = true
        local mat = cache:GetResource("Material", def.material or "Materials/M0/ToonSimple.xml")
        if mat then sm.material = WeaponFactory.TintClone(mat, def.tint) end
    end

    self.weaponId = weaponId
    return true
end

--- 模型/骨架替换后必须调用：重建索引并重新挂武器（旧 Bone/socket 引用全部失效）。
function CharacterView:RefreshSkeleton(weaponId)
    self.bones = {}
    local sk = self.model and self.model:GetSkeleton() or nil
    if sk then
        for i = 0, sk.numBones - 1 do
            local b = sk:GetBone(i)
            self.bones[b.name] = b
        end
        -- 这里复制 Create() 中的 TRIPO_BONE_ALIAS 注入逻辑（实现时抽成共用函数）
    end
    self.socket, self.weaponMount = nil, nil
    self:EquipWeapon(weaponId)
end
```

`CharacterView.Create` 的 `opts` 增加 `weaponId` 字段，末尾调用 `self:EquipWeapon(opts.weaponId)`；`Player.Create` 传入 `WeaponLoadout.Get(hid, "mainHand")`。

### 2.6 程序化剑构造骨架

剑的局部坐标：**握把中心为原点，刀刃沿 +Y，护手沿 X，刃面朝 ±Z**。

```lua
local PropBuilder = require("urhox-libs/Geometry/PropBuilder")

local function BuildAshSword()
    local b = PropBuilder.new()
    -- 局部单位：角色节点 legacy.scale=1.8，下面的 0.42 m 会渲染成约 0.76 m 刀身
    b:Add("grip",  CylinderGeometry(0.014, 0.014, 0.12, 10))
    b:Add("steel", ChamferBoxGeometry(0.16, 0.022, 0.035, 0.004):Translate(0, 0.07, 0))
    b:Add("steel", ChamferBoxGeometry(0.035, 0.42, 0.010, 0.004):Translate(0, 0.29, 0))
    b:Add("steel", SphereGeometry(0.022, 10, 8):Translate(0, -0.072, 0))
    return b:Build()
end
```

> 该写法只按 `engine-docs/recipes/procedural-geometry.md` 与已安装 `PropBuilder.lua` 注解里的 API；尺寸是**起稿值**，必须按 §3 视觉标定后写回 `Weapons.lua`。

### 2.7 路径 B 备用骨架（仅在条件触发时启用）

```lua
---@type Matrix3x4
local finalOffset = Matrix3x4.IDENTITY   -- = socket 的 bone-local Transform

--- 场景级订阅；按项目规则不要在各模块里做全局 SubscribeToEvent。
function CharacterView:EnableFinalSocketSync(scene)
    if self.useFinalSocket then return end
    finalOffset = self.socket and self.socket:GetTransform() or Matrix3x4.IDENTITY
    self.useFinalSocket = true
    SubscribeToEvent(scene, "SceneDrawableUpdateFinished", "HandleWeaponFinalSocket")
end

function HandleWeaponFinalSocket(eventType, eventData)
    -- 由 main.lua 订阅、AppState/LevelRunner 在本 handler 内解析出当前战斗的 view 实例后传入；
    -- 不要在模块里新建全局状态或再订阅一次全局事件。
    local view = AppState.GetCurrentWeaponView()
    if not view or not view.useFinalSocket or not view.weaponMount then return end
    local boneNode = view:ResolveBoneNode(Weapons.Get(view.weaponId).attachBone)
    if not boneNode then return end
    local finalTransform = boneNode:GetFinalWorldTransform() * finalOffset
    view.weaponMount:SetWorldTransform(
        finalTransform:Translation(), finalTransform:Rotation(), finalTransform:Scale())
end
```

注意：① 每帧重新解析 Bone；② 模型替换后重算 `finalOffset`；③ 若未来引入 procedural AimOffset，挂点 handler 必须在 AimOffset 之后订阅；④ `finalOffset` 此时作用于 `weaponMount` 而非 `socket`，两者不能同时驱动，否则双重变换；⑤ 上面 `AppState.GetCurrentWeaponView()` 是接口示意——实施时可由 `LevelRunner` 在唯一 handler 内直接调用 `view:SyncSocketFinal()`，避免新增全局状态。

---

## 3. 精确 offset / 朝向对齐方案

### 3.1 坐标与尺度前提

- 引擎左手系：+X 右、+Y 上、+Z 前（`AGENTS.md:294`）。
- 角色节点来自 `LegacyModels.HeroModels.hero_knight`：2026-11-27 新无剑 rig（asset `3472114a2e8d4103bac3e35f9d54d74d`），实测包围盒 `0.344 × 1.000 × 0.667`；沿用 `scale = 1.8, yaw = -90`，使原生 1 单位身高渲染为 1.8 m。**ENG-004 后 `scale` 只作用于 `ModelRoot` 视觉子节点**，Player 物理根节点保持 `scale = 1`，另有 `modelOffsetY = -0.08` 修正脚底贴地。**剑的所有局部尺寸会乘 1.8**；武器局部单位按"模型原始米"写，不要按世界米写。
- `R_Hand` 骨骼原点更接近腕部而非掌心，**不能直接把剑柄放在 bone 原点**；需要标定偏移。

### 3.2 Socket 空间定义

```
原点  = 握把中心（手掌包住的位置）
+Y    = 剑尖方向
+X    = 护手横向
±Z    = 刃面法线
scale = 1.0（继承角色节点的 1.8 缩放，不再额外缩放）
```

### 3.3 标定流程（零积分，运行时可反复调）

1. 在 `Game/Debug.lua` 增加一个只读调试函数（本轮不实现），返回 `R_Hand` 骨骼 Node 的世界位置/旋转、socket 世界变换、当前武器 id；配合 `DebugRenderer` 画 bone 轴与 socket 轴。
2. 本地预览停在待机姿态，取剑柄应处的世界位置 `Pg` 与世界朝向 `Qg`（以概念图/实机画面为准）。
3. 计算 bone-local 偏移（把世界目标反算到骨骼空间，保留 sword 的局部尺度）：

```lua
local bw = boneNode:GetWorldTransform()
local bq = bw:Rotation()
local localPos = (bq:Inverse() * (Pg - bw:Translation())) / bw:Scale()  -- 逐分量除，去掉 1.8
local localRot = bq:Inverse() * Qg
-- 写入 Weapons.ById[id].socket.pos / rotDeg+rotAxis
```

4. 用 `Quaternion(deg, axis)` 转成数据表的角度轴表示；若需要剑柄额外倾斜，写 `polishRot = baseRot * polishQ`，以骨-local 旋转右乘微调。
5. 逐姿态验看：待机、行走、attack（`R UpperArm -75°` + `R Forearm -35°` 包络）、cast、死亡。每次只调 0.01–0.03 m，避免过校正。
6. **不要**用 `Bone.offsetMatrix` 当挂点矩阵——它是蒙皮 inverse bind，会把剑变换到错误空间（`state-machine.md:675`）。

### 3.4 防穿模准则

- 刀身局部长度先取 0.42（世界约 0.76 m），待机时沿腿部下挂，避开左臂盾与躯干。
- 剑柄沿骨骼局部向外（先试 +X 或 +Z 各 0.02 m）微移，避免与铠甲拳头重叠；刀刃与披风/盾牌相交时优先改旋转而非缩短刀身。
- 挥砍中剑是**刚体跟手**，没有独立手腕动画；若观感僵硬，再在 socket 上按 `actionTime` 加一个局部 Z 轴摆动（属打磨项，不进 MVP）。
- 若最终采用独立 3D 剑模型（`source = "model"`），**必须重新标定 socket**：模型原点未必在握把中心。

---

## 4. 装备替换的数据结构与接口

**换武器 = 换三样东西，不换骨架、不换动画：**

| 层级 | 换什么 | 不换什么 |
|---|---|---|
| 存档 | `loadouts[heroId].weapon.mainHand` 的武器 id | relics 槽、英雄、技能 |
| 数据 | 按新 `WeaponDef.socket` 重设 socket 局部变换 | `attachBone = "R_Hand"` 约定 |
| 表现 | 清空 `WeaponMount` 子组件后 Attach 新模型/新几何 | socket Node 本身、骨骼层级、程序化姿态 |

接口：

```lua
WeaponLoadout.Get(heroId, slot)             --> weaponId|nil
WeaponLoadout.Set(heroId, slot, weaponId)   --> ok, reason   -- nil 卸下
view:EquipWeapon(weaponId)                  --> boolean
view:ClearWeapon()                          -- = EquipWeapon(nil)
view:RefreshSkeleton(weaponId)              -- 模型替换后的重建入口
```

调用链：`UI/调试接口 → WeaponLoadout.Set → SaveManager.Save → Player.GetView():EquipWeapon → ResolveBoneNode("R_Hand") → socket:SetTransform(新 offset) → WeaponMount 清理 + Attach`。

多角色/敌人复用：`CharacterView.Create` 的 `opts.weaponId` 不依赖玩家单例，敌人若配 `R_Hand` 骨架同样可挂；官方占位骨架没有 `R_Hand` 时安全跳过并打日志，不影响现有单位。

---

## 5. ADR

### ADR-001：程序化几何造剑 vs 独立生成 3D 剑模型

- **状态**：Proposed — **待用户拍板**（涉及积分消耗，工程不替用户决定）
- **上下文**：角色剑烘焙进单一蒙皮网格，需拆成可替换运行时道具；主理人给的成本背景为程序化 0 积分、独立剑模型约 124 积分、重建主角约 135 积分、编辑概念图约 14 积分，余额 206（工程侧未核验）。项目已安装 `urhox-libs/Geometry/PropBuilder` 且引擎文档有完整用法，项目 `scripts/` 尚未使用过。
- **备选方案**：
  - **A. 程序化几何造剑**：PropBuilder 拼装 + 复用 `ToonSimple.xml` tint 克隆；零积分；握把原点、尺寸、材质完全可控；`Build()` 结果按类型缓存，多角色共享 Model。代价是低模/卡通感，与精模骑士可能有风格差；顶点色材质需要额外 Surface Shader（本方案不用顶点色）。
  - **B. 独立生成 3D 剑模型**：`create_3d_asset` 产出，保真度更高；代价约 124 积分，需审阅流程；生成模型原点未必在握把，必须重新标定 socket；且**不解决烘焙剑共存问题**。
  - **C. 只编辑概念图**：约 14 积分；只改 2D 参考图，**对运行时 3D 网格无任何影响**；仅在随后重生成模型时有间接价值。不能作为单独方案。
- **决定（推荐）**：**MVP 采用 A**；`WeaponDef.source` / `builder` / `model` 已抽象，未来把 `ash_sword` 换成 `"model"` 即可切到 B，**socket 与装备接口不变**。是否真的生成模型、何时生成，由用户拍板。
- **后果**：
  - 正面：零积分验证挂点与换装链路；可在一次本地预览内完成 offset 标定；回退成本极低。
  - 负面：视觉精度低于精模；若用户要求高保真，需二次标定并等待资产生成与审阅。
  - 两者共存的烘焙剑问题**均不解决**，需用户决定资产侧路径。

### ADR-002：当前采用骨骼 Node 父子挂点，而非后处理最终变换

- **状态**：Accepted（可逆）
- **上下文**：项目动画由 Lua 每帧写 `bone.node.rotation`，无 FSM/AimOffset/弹性骨骼；引擎文档指出后处理姿态与 Node 姿态可能不同。
- **备选方案**：A 父子挂点（零每帧成本、无需事件）；B `SceneDrawableUpdateFinished` + `GetFinalWorldTransform()`（通吃所有姿态来源，但每帧矩阵与 Bone 解析、事件分发复杂）。
- **决定**：**A 为默认**，数据层保留 `useFinalSocket` 开关；一旦接入 FSM/AimOffset/Kawaii 或实测慢一帧，切 B。
- **后果**：实现最小、与项目"全局事件仅在 main.lua"规则无冲突；代价是必须在未来引入后处理时同步切换，否则武器不跟随最终姿态。

---

## 6. 风险与缓解

| 风险 | 等级 | 缓解 |
|---|---|---|
| **烘焙剑与运行时剑并存（两把剑）** | 高 | 单 primitive 单材质无法运行时关闭；必须用户拍板资产路径（重生成/接受双剑/其他）。工程不擅自消费积分。 |
| Bone 悬垂指针 | 中 | 路径 A 不持有 Bone；`ResolveBoneNode` 现取现用；模型替换走 `RefreshSkeleton`；现有 `self.bones` 缓存仅用于同一模型生命周期。 |
| 动画时序 / 慢一帧 | 中 | 当前无后处理，父子挂点同帧；若引入 AimOffset 等，按 ADR-002 切路径 B，并确保 handler 订阅顺序在其之后。 |
| 穿模 / 握把不贴手 | 中 | §3 标定流程 + 逐姿态截图验收；剑尺寸按模型局部单位；必要时加骨-local polish 旋转。 |
| 骨架差异 | 中 | `R_Hand` 在骑士 MDL 中存在；官方占位模型没有 → `EquipWeapon` 安全降级；不要用 `Bip001 R Hand` 别名。 |
| 左右手语义 | 中 | attack 驱动右臂；概念图剑在画面右侧（角色左侧）；挂哪只手由用户确认，数据层改一个字段即可。 |
| 性能 | 低 | 一次 `Build()` 按类型缓存；共享 Model 自动实例化；路径 A 每帧 0 额外矩阵/解析；路径 B 每角色每帧 1 次，规模很小。 |
| 材质/顶点色 | 低 | 沿用项目已验证的 `ToonSimple.xml` + `toon_tint`；不依赖顶点色材质，避免 Surface Shader 额外工作。 |
| LSP / 构建 | 低 | 实施时按 `AGENTS.md` LSP 规则给 `---@type`/`---@param` 标注；本轮未改代码。 |

---

## 7. 待用户拍板清单（均不代决）

1. **烘焙剑怎么办？** 接受挂点 PoC 阶段"两把剑"并存，还是批准重生成无剑主角模型（背景约 135 积分）？其他资产方案？
2. **是否批准独立生成 3D 剑模型**（背景约 124 积分）？若批准，是 MVP 后替换，还是现在就走精模？余额与优先级由用户判断。
3. **是否批准编辑概念图抹剑**（背景约 14 积分）？注意：它只影响 2D 参考图，不直接改 3D 网格。
4. **挂哪只手？** 技术方案默认 `R_Hand`（与 attack 抬右臂一致）；概念图里的剑在画面右侧（角色左侧）。请确认视觉预期。
5. **程序化低模剑的外观/尺寸是否可接受**？若要求与精模骑士完全同风格，则倾向方案 B。
6. **装备 UI 与存档范围**：仅局内调试接口，还是要接入局外英雄界面做正式换装？后者需要额外 UI/API 改动。
7. **是否授权进入实施阶段修改 `scripts/Game/` 代码并跑本地预览取证**？本轮只交付本文档，未改代码、未提交、未生成任何资产。

---

## 8. 验收与证据路径（实施阶段产出，本轮未产生）

| 证据 | 路径 / 方式 | 状态 |
|---|---|---|
| 方案文档 | `docs/architecture/bone-socket-weapon.md` | ✅ 本轮产出 |
| 骨架事实 | GLB JSON 只读解析（41 joints 含 `R_Hand`）、MDL 二进制字符串（`R_Hand`） | ✅ 本轮产出（记录于本文档 §0） |
| 静态检查 | `maker-lua-lsp` / Lua 解析，无 Error | ⏳ 实施阶段 |
| 运行验证 | Maker 本地预览 + 截图：待机 / 行走 / attack / cast / 死亡；剑贴手、无双剑（取决于拍板）、无穿模 | ⏳ 用户执行 |
| 调试接口 | `_G.DebugSocketInfo()` 返回 bone/socket 世界变换与当前武器 id | ⏳ 实施阶段 |
| API/实现文档同步 | `docs/implementation/{battle,app}/OVERVIEW.md`、`docs/api/{battle,app}.md` | ⏳ 实施阶段 |

---

*本方案只使用 `AGENTS.md` / `engine-docs/` / `.emmylua/` / 项目脚本与本地资产二进制作为事实源；未引用 TapTap 开发者中心或其他平台文档。*
