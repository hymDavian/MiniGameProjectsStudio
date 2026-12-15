# Battle API 速览

## Terrain / 导航

| 模块 | API |
|---|---|
| `Terrain` | `Configure`, `GenerateHeightmap(params)`, `HeightGrid`, `HeightAt`, `Build`, `BuildCollision`, `ClampToBounds`, `HalfExtent` |
| `TerrainCampaign` | `Merge`, `ModifiersFor(missionId)`（见源码） |
| `TerrainModifiers` | 各 `type` 处理函数（内部） |
| `ArenaGenerator` | 生成 `mapDef`（见 `LevelRunner.GenerateArena`） |
| `NavGrid` | `Build`, `IsPassable`, `WorldToGrid`, `GridToWorld`, `GetField`, `StepTarget`, `NearestPassable` |
| `Fog` | `Init`, `AddSource`, `MoveSource`, `SetSourceRadius`, `Apply` |

## 触发器与任务

| 模块 | API |
|---|---|
| `TriggerSystem` | `Load`, `Reset`, `Update(dt, ctx)`, `Fire`, `FireByInteract`, `GetFired`, `WasFired`, `GetTimer` |
| `Quest` | 任务状态（`LevelRunner` 驱动） |
| `Dialogue` | 行推进（`LevelRunner` + `BattleHud`） |
| `HiddenTask` | `Load`, `Update`, `EvaluateVictory` |
| `Interact` | 距离检测与 `interactId` 触发 |

## 单位与战斗

| 模块 | API |
|---|---|
| `Unit` | `Unit.new(def)`；实例方法 `:TakeDamage`, `:GainExp`, `:SetLevel`, `HasState`, … |
| `Player` / `Enemy` / `Follower` | `Create` / `Update` 模式（见各文件） |
| `Skill` | `Attach`, `Cast`, `Update` |
| `Buff` | `Apply`, `Update`, `Remove` |
| `Item` | 背包与使用 |
| `Shop` | `BuildView` |
| `Relic` | 被动注册与 `Update` 光环 |
| `Targeting` / `TargetSelect` | 自动与手动目标 |
| `Player.SetWeapon(id?)` | 设置当前英雄主手武器（`nil` 卸下），经 `WeaponLoadout.Set` 持久化并刷新表现 |
| `Player.GetLocomotionDebug()` | 调试：`input` / `speed` / `turn` / `loco`，用于低速移动与原地转向步态取证 |
| `CharacterView:EquipWeapon(id?)` / `:ClearWeapon()` | 挂/卸武器；`source=="procedural"` 与 `"model"` 两条完整路径 |
| `CharacterView:ResolveBoneNode(name)` | 按骨骼真名现取节点（不缓存 Bone 跨模型替换） |
| `CharacterView:RefreshSkeleton(weaponId?)` | 模型/骨架替换后重建索引与挂点 |
| `CharacterView:SetUseFinalSocket(bool)` / `:SyncSocketFinal()` | 路径 B 开关与逐帧最终姿态刷新（场景级订阅） |
| `CharacterView:GetSocketDebugInfo()` | 调试：骨/socket/武器世界位置 |
| `CharacterView:GetAnimationDebugInfo()` | 调试（ENG-012）：返回纯 Lua 表，含 `heroId/action/actionTime/actionK/clock/phase/loco/dead/role/boneCount/bones`；每骨含 `index/name/parentIndex/localPos/localRot/initialPos/initialRot/worldPos/worldRot/finalTransform`，按 `bone.node` 去重别名 |
| `WeaponFactory.GetProp(key)` / `.GetMaterials(def)` / `.TintClone(base,tint)` / `.AttachProp(node,def)` | 程序化剑构建结果缓存、材质复用与挂载 |
| `AnimProfiles.Default` / `.Warrior` | 职业姿态实现；`profile.pose(ctx)` 单参数，ctx = `{add, offset, dt, clock, phase, sinp, breathe, loco, dead, dieK, action, actionK}` |
| `AnimProfiles.ForHero(heroId)` / `.ForRole(role)` | 按 `Heroes.role` 解析 profile（tank→Warrior，其余→Default） |
| `profile.attackTime`（可选） | 攻击动作时长覆盖；ENG-012 已回退 ENG-008 临时值：Warrior=0.58s、Default 未设（走 `CharacterView.ACTION_ATTACK_TIME=0.45`）；由 `CharacterView` 读取 |
| `profile.attackBladeDir(k, facing)`（可选，ENG-010） | 攻击期剑身世界朝向**浅修正**，返回 `{dir=Vector3, blend=0..1}`；由 `CharacterView:SyncSocketForAction` 每帧反算 socket 局部旋转。Warrior 的 `blend≤0.32`、首帧与收势渐出到 0（精确回退 ENG-005 idle 常量）；主运动由 Warrior 双臂 `UpperArm X 160→90` 完成，不再让 socket 独转。不设该接口则 socket 保持 idle 旋转（Default/敌人不受影响） |
| `AnimProfiles.RegisterRole(role, profile)` | 注册/覆盖职业 profile；新增职业入口 |

### 独立动画调试场景（ENG-012）

| 入口 | 用法 |
|---|---|
| 启动参数 | `taptap-maker preview --target-dir <项目>` 传 `-anim-debug` 直接进入；不改变 `.project/project.json` 的 entry |
| 全局入口 | `DebugOpenAnimStudio(heroId?)` / `DebugAnimStudio(heroId?)`；进程启动即注册，经 `AppState.EnterAnimDebug(heroId)` |
| 场景模块 | `AnimStudio.Open(heroId?)`（幂等）、`:SpawnHero(heroId?)`、`:Seek(k, action?)`、`:Play()`、`:Pause()`、`:Update(dt)`、`:GetState()`、`:Dump()`、`:Snapshot()`、`AnimStudio.BuildUICtx()` |
| 提速工具 | `:ListPosePresets()`、`:ApplyPosePreset(id)`（套用模板，返回命中骨数；-1=复位）、`:MirrorCurrentPose()`（左右镜像当前帧）、`:BakeAction(n)`（程序化曲线均匀采样 N 帧初稿，2..12）、`:CloneAction(srcHero, srcAction)`（跨英雄/动作深拷贝） |
| 相机模块 | `AnimOrbitCamera.Create(scene, opts?)`、`:Drag(dx,dy)`、`:Zoom(delta)`、`:Reset()`、`:Update(dt)`、`:Snapshot()` |
| 全局调试 API | `DebugAnimSeek(k, action?)`（定格并返回 state）、`DebugAnimLoadHero(heroId?)`、`DebugAnimDump()`（全骨骼信息）、`DebugAnimSnapshot()` |
| 关键帧集 API | `AnimKeyframeSet:ApplyPose(view, bones)`（模板写 node，返回命中数）、`AnimKeyframeSet.MirrorBones(bones)`（纯函数，L/R 互换 + 四元数 x/z 反号，深拷贝）、`:CloneAction(srcSet, srcAction, dstAction)`（深拷贝跨动作，返回帧数） |
| AI 验证脚本 | `scripts/procedural/anim_debug_validate.lua`：断言 ENG-008 回退、独立入口、41 骨骼、k 变化与静置定格；截图帧用 `-screenshot-frame=90`。`anim_studio_tools_validate.lua`：模板套用、镜像纯函数、烘焙帧数、克隆深拷贝断言。`anim_pose_dump.lua`：headless 冒烟 + 各动作采样帧四元数导出（tool_mode 独立入口） |

说明：枚举骨骼/姿态读 `CharacterView:GetAnimationDebugInfo()`；时间线时长读运行时 `v.animProfile.attackTime or 0.45`，不要写死。UI 拖拽只走 `onPointer*`，滚轮走 `input.mouseMoveWheel`。

武器静态定义在 `Game.Data.Weapons`（见 [data.md](data.md)）；方案与 offset 标定流程见 [bone-socket-weapon.md](../architecture/bone-socket-weapon.md)。职业动画架构见 [OVERVIEW.md](../implementation/battle/OVERVIEW.md#职业化动画-profileeng-006)。

## 典型 TriggerContext 字段（约定）

由 `LevelRunner` 组装，供 `TriggerSystem.Update` / actions 使用：`player`, `flags`, `collapseTime`, `tempLevel`, `missionId` 等——以 `TriggerSystem.lua` 注释为准。

## 地图数据字段

`terrainParams`：`seed`, `amplitude`, `modifiers[]`, `flatten` — 见 [PROCEDURAL_TERRAIN_SYSTEM.md](../terrain/PROCEDURAL_TERRAIN_SYSTEM.md)