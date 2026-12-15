# Battle 层实现说明

> 路径：`scripts/Game/Battle/`  
> 职责：局内**逻辑实体**、战斗循环、地形与导航、触发器与任务、局内经济。

## 子系统分组

### 单位与战斗循环

| 文件 | 说明 |
|---|---|
| `Unit.lua` | 逻辑单位（HP/属性/Buff/技能槽）；`Unit.new` |
| `Player.lua` / `Enemy.lua` / `Follower.lua` | 玩家、敌人 AI、随从 |
| `UnitBehavior.lua` | 移动与普攻节奏 |
| `Targeting.lua` / `TargetSelect.lua` | 目标选择与玩家手动指向 |
| `Skill.lua` / `Buff.lua` / `Item.lua` | 技能、Buff、消耗品 |
| `Effect.lua` | 位移、击退、硬控等效果语义 |
| `Relic.lua` | 局内遗物被动与光环 tick |
| `Combat`（`Game.Core.Combat`） | 伤害结算公式 |

### 关卡系统

| 文件 | 说明 |
|---|---|
| `TriggerSystem.lua` | 触发器加载、`Update`/`Fire`、崩塌计时、actions |
| `Quest.lua` | 章节任务卡数据源 |
| `Dialogue.lua` | 电影条与打字机 |
| `Interact.lua` / `InteractFx.lua` | 可交互物与表现 |
| `HiddenTask.lua` | 隐藏目标结算 |
| `Shop.lua` | 局内商店逻辑与 `BuildView` |
| `Result.lua` | 单局结算统计 |
| `ZoneControl.lua` | 区域占领/进度条 |
| `Faction.lua` | 阵营关系 |
| `Perf.lua` | 性能采样（调试用） |

### 世界与寻路

| 文件 | 说明 |
|---|---|
| `Terrain.lua` | 高度场生成与网格构建 |
| `TerrainModifiers.lua` | ridge / valley / path_corridor 等 |
| `TerrainCampaign.lua` | 战役章固定 modifiers |
| `TerrainProcedural.lua` | 混战 archetype 模板 |
| `ArenaGenerator.lua` | 种子图 + 连通性重试 |
| `NavGrid.lua` | 坡限通行 + 流场寻路 |
| `Fog.lua` | 战争迷雾材质与光源 |

### 表现（仍属 Battle 包）

| 文件 | 说明 |
|---|---|
| `CharacterView.lua` / `BeastView.lua` / `UnitViewCommon.lua` | 模型与动画挂接 |
| `AnimProfiles.lua` | 职业动画 profile（ENG-006）：`Default` / `Warrior` 姿态实现，按 `Heroes.role` 分派 |
| `WeaponFactory.lua` | 程序化剑构建缓存、材质 tint 克隆与 Attach；优先 `PropBuilder`，运行时缺几何装配 API 时降级内置 Box/Cylinder/Sphere |
| `FollowCamera.lua` | 跟随相机 |

### 职业化动画 profile（ENG-006）

- `CharacterView` 只保留骨骼索引、状态机（action/dead）、挂点、姿态写入等基础设施；"怎么摆姿势"全部委派给 `AnimProfiles` 的 `profile.pose(ctx)`。
- `CharacterView.Create` 用 `opts.profile` 或 `AnimProfiles.ForHero(heroId)` 选 profile；`heroId → Heroes.role → ByRole[role]`。只有显式传 `heroId` 的玩家按 role 选，敌人/随从走 `Default`，不因默认英雄 id 被误判为战士。
- `ByRole = { tank=Warrior, mage=Default, dps=Default, support=Default }`。`AnimProfiles.RegisterRole(role, profile)` 注册新职业：新增职业只加 profile + 注册 role，不改 `CharacterView`。
- `Warrior` 跑姿是全身动力链（躯干前倾 + 步频 2 倍垂直起伏 + 肩髋反向扭转 + 大幅摆臂 + 头部反向补偿），幅度全乘 `loco`；ENG-005 的低速下限机制保持不变。
- ENG-007 头部：实测 run 时躯干前倾链世界 pitch 达 23.9°，旧补偿系数 0.55 只补 6.6°、头部世界 pitch 仍 17.3°（相对颈部仰 6.6° → "仰头走"）。系数提到 1.75 后头部 pitch 回到 2.9°（idle 基准 3.0°），视线水平偏下，躯干前倾保留；去掉原 Neck 绕 Z 的不稳定侧仰。
- `Warrior` 攻击三阶段：`holdEnd=0.34 / strikeSpan=0.50 / recoverStart=0.96`（ENG-010 从 0.90 延后，收势最后 4% 才自然分手；ENG-008 曾临时把 `Warrior.attackTime` 放慢到 1.5s，ENG-012 已回退到 0.58s）。ENG-010 把攻击主体改回**双臂真实挥下**：`UpperArm X` 从蓄力 `160°` 挥到末段 `90°`（主轴跨度 70°），`Y`/`Clavicle Z`/`Forearm` 同步内收保持双手贴柄；`k=0→0.12` 为 idle→蓄力 smoothstep 过渡，消除首帧瞬移。`Warrior.attackBladeDir(k,facing)` 降级为**浅方向修正**（`blend≤0.32`，非主运动），`CharacterView:SyncSocketForAction` 只辅助刀尖朝前下；`blend=0` 时精确回退 ENG-005 idle 前翘。ENG-006 的膝微弓/重心下沉/腰马联动保留；ENG-007 `StrikeEase` 保留；ENG-008 慢放调试态已回退。ENG-009 的“手臂不动、socket 独转 117°”已废弃（那正是用户看到“剑自己耷拉”的根因）。
- ENG-007 下劈：过渡缓动 `StrikeEase`（75% 线性 + 25% smoothstep）把中段峰值斜率从 1.5× 均值压到 ≈1.125×，配合 stride 拉长，下劈从约 9 帧/0.153s 延长到约 18 帧/0.29s，角速度峰值由 10.6°/帧降到 4.7°/帧，剑尖连续划过中间位置不再瞬移。
- 调用约定：`profile.pose(ctx)` 单参数，ctx 提供 `add/offset` 与状态字段；姿态实现不持有 `self`。攻击时长可由 `profile.attackTime` 覆盖（`CharacterView` 读取），未设则回退默认常量。
- **ENG-008 临时调试开关（ENG-012 已全量回退，仅保留探针作历史取证）**：
  - 原临时值：血量 `hero_knight.maxHp 720→3000`、M01 六敌 `maxHp` 覆盖 800/700/1200/1200/550/650；主角/M01 物理敌人/`ash_militia` 的 `atkSpeed→0.55`；`Warrior.attackTime 0.58→1.5`、`CharacterView.ACTION_ATTACK_TIME 0.45→1.2`、`BeastView.ACTION_ATTACK_TIME 0.40→1.2`。
  - 回退后现值：`hero_knight.maxHp=720`（无 `atkSpeed` 字段）、M01 六敌只保留 `enemyId + pos`、`ash_militia.atkSpeed=1.0`、`Warrior.attackTime=0.58`、`CharacterView.ACTION_ATTACK_TIME=0.45`、`BeastView.ACTION_ATTACK_TIME=0.40`；所有 `[ENG-008 DEBUG]` 注释已删除。`ACTION_CAST_TIME=0.70` 与 ENG-009/010 的姿态修复（`WINDUP_RAMP`、`attackBladeDir`、`holdEnd/strikeSpan/recoverStart`、头部补偿 1.75）均保留。
  - 历史探针 `procedural/eng008_validate.lua` / `eng008_capture.lua` 断言的是**旧临时值**，现在会失败，仅作历史记录；当前回归用 `procedural/anim_debug_validate.lua`（其中含回退断言）。
  - ENG-009/010 的取证结论仍有效：`eng009_validate.lua`、`eng010_validate.lua`（手腕/剑尖/手距/socket 偏角/起手过渡）记录动作阶段差异；`eng010_capture.lua` 的三张截图姿态几乎一致，不能当视觉阶段证据。

### 独立动画调试场景（ENG-012）

- 不进 `LevelRunner` / `Maps` / 关卡流程：自建 `Scene`（Octree / DebugRenderer / PhysicsWorld / 光照组 / 一小块平台 / 预览英雄 / 轨道相机），入口 `AppState.EnterAnimDebug(heroId)`、全局 `DebugOpenAnimStudio(heroId)`（别名 `DebugAnimStudio`）、或启动参数 `-anim-debug`。
- 模块：`scripts/Game/Debug/AnimStudio.lua`（场景 + 动作状态机 + 定格 + 导出）、`scripts/Game/Debug/AnimOrbitCamera.lua`（球面 orbit 相机）、`scripts/Game/UI/Screens/AnimDebugScreen.lua`（纯 Lua UI：英雄/动作下拉、加载、播放/暂停、时间线 Slider、骨骼 Table）、`scripts/procedural/anim_debug_validate.lua`（AI 可跑断言，截图帧 90）。
- 定格：`DebugAnimSeek(k, action)` 写 `v.action` / `v.actionTime = k * dur` 后调 `v:Update(0)`；dt=0 不推进 `clock/phase/actionTime`，但仍重算写骨，避免下一帧被 `CharacterView:Update` 的未参与骨复位冲掉。`dur` 读运行时 `v.animProfile.attackTime or ACTION_ATTACK_TIME`，不写死时长。
- 相机沿用 `examples/33-tarara-character-studio/scripts/Studio.lua` 的球面公式，默认 `yaw=-90` 补偿 `LegacyModels.hero_knight.yaw=-90` 使模型正面朝镜头；拖拽只走 UI `onPointer*`，滚轮走 `input.mouseMoveWheel`，不在 `main.lua` 重复订阅鼠标事件。
- 独立场景复用 ENG-011 过曝修复：`EnsureLightGroup` 里把 `Zone.ToonShadingParams.rimIntensity` 设为 0。
- 四个英雄都在下拉列表里，但 `LegacyModels.HeroMap` 仅 `hero_knight` 有专属模型，其余标注“占位模型”；武器挂点依赖 `R_Hand`，缺骨时只警告不崩。
- UI 时间线播放态回写用 `syncingTimeline` 屏蔽 `Slider:SetValue` 触发的 `onChange`，否则每帧 seek 会把播放态取消。

#### 调试台提速工具（姿态模板 / 镜像 / 烘焙初稿 / 克隆）

- 背景：逐骨拖拽 41 根骨手工摆帧成本高。工具链在不改运行时播放链路（程序化打底 + 关键帧 overlay）的前提下，把创作流程拆成「烘焙初稿 → 模板/镜像/克隆 → 局部微调 → 导出固化」。
- 数据模块 `Game.Data.AnimPosePresets`：姿态模板库，bones 与关键帧帧 bones 同构（绝对 local `rot/pos`）；第一版从已验收 `hero_knight.attack` 三帧派生（起手/蓄力/收势），`reset_bind` 空 bones 走复位。模板只写当前定格 node、不自动存帧。
- `AnimStudio` 方法：`:ListPosePresets()`、`:ApplyPosePreset(id)`（命中骨数；-1=复位）、`:MirrorCurrentPose()`（已存帧镜像写回，未存先快照；L/R 前缀互换，四元数 x/z 反号）、`:BakeAction(n)`（临时关关键帧层，按 2..12 个均匀 k 采样纯程序化姿态重建初稿，结束恢复开关）、`:CloneAction(srcHero, srcAction)`（深拷贝跨英雄/动作，不共享子表引用）。
- 纯逻辑在 `AnimKeyframeSet`：`:ApplyPose(view, bones)`、`MirrorBones(bones)` 静态纯函数、`:CloneAction(srcSet, srcAction, dstAction)`；UI 经 `BuildUICtx().cmd` 调用，新增按钮在关键帧面板「创作工具」区。
- 验证：`procedural/anim_studio_tools_validate.lua`（镜像互换/深拷贝、模板取出、烘焙帧数与升序、克隆不串引用）；`procedural/anim_pose_dump.lua` 为 headless 冒烟 + 各动作采样四元数导出（tool_mode 独立入口，产物在 `.tmp`，不进资产）。
- 边界：未在本地预览验收前，不把 AI 生成的四元数写进 `AnimKeyframesPreset.lua`；初稿先在调试台烘焙/套用，验收后再人工导出固化。

### 骨骼挂点武器（ENG-002）

- `CharacterView` 把 `AnimatedModel` 挂在 `ModelRoot` 子节点上：`legacy.scale` 只缩放视觉，不缩放 Player 根节点的 KCC 胶囊。ENG-004 证明把 scale 写在根节点会把角色顶高 0.76m。
- ENG-005：玩家低速移动（输入 `len > 0.01`）给 `loco` 下限 0.34；控制 yaw 或节点 yaw 快速变化判为原地转向，给 `loco` 下限 `turn*0.30`。静止且无转向时 `loco` 回落到 0，保留呼吸动画。
- ENG-005：`ash_sword` / `knight_sword_hd` 的 socket 使用 `rotDeg=100, rotAxis=(0.406,0,0.914)`，剑从握把朝角色前方斜上翘约 22°。
- `CharacterView:EquipWeapon(id)` 把武器挂到 `R_Hand` 骨骼节点的 `WeaponSocket_*` → `WeaponMount`；换装只换 `WeaponMount` 下的组件，socket 复用。
- ENG-003 实测 2026-11-27 新骑士 rig 共 41 骨，真名为 `Root/Hip/Pelvis/L_Clavicle/L_Upperarm/L_Forearm/L_Hand/R_Clavicle/R_Upperarm/R_Forearm/R_Hand/Spine01/Spine02/Head`。挂点继续用真名 `R_Hand`；`ResolveBoneNode` 在真名缺失时回退别名表，兼容 Bip001 旧骨架。
- 默认路径 A：程序化姿态每帧写 `bone.node.rotation`，子节点同帧跟随。`SetUseFinalSocket(true)` 切路径 B：场景级 `SceneDrawableUpdateFinished` + `Bone:GetFinalWorldTransform()`，每帧重解析骨骼。
- `WeaponDef.source == "procedural"` 走 `WeaponFactory`；`== "model"` 走 `StaticModel` / `AnimatedModel` 资源加载并挂同一 socket（精模资产由用户批准生成后填入）。
- 模型替换后调 `CharacterView:RefreshSkeleton(weaponId)` 重建骨骼索引与挂点；不要跨模型替换缓存 `Bone`。
- 调试：`DebugSocketInfo()` 导出骨/socket/武器世界位置，`DebugEquipWeapon(id)` 换装。

## 触发器与地图数据

- 触发器定义在 `Game.Data.M01`…`M10` 的 `triggers` 数组。
- 运行时由 `LevelRunner` 构造 `TriggerContext`（玩家、flags、collapse 等）并调用 `TriggerSystem.Update`。
- 已定动作含 `tempLevel`（见 DESIGN_CONTRACTS）；完整 action 列表以 `TriggerSystem.lua` 内分发为准。

## 地形

- 实现规格：[PROCEDURAL_TERRAIN_SYSTEM.md](../../terrain/PROCEDURAL_TERRAIN_SYSTEM.md)
- 战役地貌**设计稿**（未完全按稿实施）：[campaign 地形导读](../../campaign/README.md#地形与关卡布局)

## 设计文档

- GDD §4 属性 · §8 阵营 AI · §9 技能与物品
- [M4 内容接入说明](../../content/M4_CONTENT_INTEGRATION_GAPS.md)（机制已落地部分）