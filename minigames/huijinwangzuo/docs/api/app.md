# App API 速览

## AppState

| API | 用途 |
|---|---|
| `Start()` | 启动：UI 初始化、进 Title |
| `OnUpdate` / `OnKeyDown` / `OnMouseDown` | 主循环事件（由 main 转发） |
| `EnterTitle` / `EnterMeta` / `EnterBattle(missionId)` | 状态切换 |
| `PushMetaScreen` / `PopMetaScreen` / `RefreshMetaView` | 回廊子页 |
| `EnterArena` / `EnterArenaSeeded(seed)` | 混战 |
| `ShowResult(view)` / `ShowRevive(view)` | 结算/复活屏 |
| `WatchResultAdReward` / `WatchReviveAd` | 广告占位 |
| `OpenSettings` | 设置模态 |

## LevelRunner

| API | 用途 |
|---|---|
| `Start(missionId)` / `Restart` / `LoadMission` | 开局与重开 |
| `OnUpdate` / `OnKeyDown` / `OnMouseDown` | 局内输入与模拟 |
| `GenerateArena(seed, heroLevel, followerIds)` | 生成混战图 |
| `UISetPaused` / `UIIsPaused` | 暂停 |
| `UIInteract` / `UIFollowerCommand` | 交互与随从指令 |
| `UICastSkill` / `UICycleSkillMode` / `UISkillMode` | 技能栏 |
| `UIOpenBag` / `UIUseItem` / `UIDropItem` | 背包 |
| `UIBuyItem` / `UISellItem` | 商店 |
| `UIDialogueAdvance` / `UIDialogueSkip` | 对话 |
| `UIRevive` / `UIRetryMission` / `UINextOrReplay` | 流程 |
| `DebugPlayer()` | 调试 |

## CampaignRun

| API | 用途 |
|---|---|
| `StartDef(carry, baseDef)` | 合并 carry 与地图 def |
| `GetFlags` / `FollowerIds` | 读 carry |
| `Apply(carry, unit, itemLib)` | 进图施加 carry |
| `Capture(unit, itemLib, followers, flags, levelOverride?)` | 出图快照 |
| `Load(missionId)` / `Persist` / `Clear` | 章节加载与清空 |

## SaveManager

| API | 用途 |
|---|---|
| `Load` / `Get` / `Save(force?)` | 存档 IO |
| `GetCarry` / `SetCarry` / `ClearCarry` | 战役 carry |
| `GetCurrentMission` / `MarkMissionCompleted` / `IsMissionCompleted` | 进度 |
| `IsMissionPerfect` / `SetPerfectFlag` | 完美通关 |
| `GetHeroState` / `PatchHeroState` / `GetCurrentHero` | 英雄 |
| `GetLoadout` / `SetLoadoutSlot` | 遗物装配 |
| `Get().loadouts[heroId].weapon` | 武器槽底层存储（由 `WeaponLoadout` 读写，非遗物槽） |
| `AddFragments` / `GetFragments` / `AddStardust` / `GetStardust` | Meta 货币 |
| `AddRelic` / `HasRelic` / `GetRelicsOwned` | 遗物收藏 |
| `GetSeasonEnding` / `SetSeasonEnding` | 结局 id |
| `HasMetaFlag` / `SetMetaFlag` | 回廊一次性 flag |
| `Snapshot` | 调试 |

## WeaponLoadout（武器装备槽）

| API | 用途 |
|---|---|
| `Get(heroId, slot?)` | 读主手武器 id（缺省 `mainHand`） |
| `Set(heroId, slot?, weaponId?)` | 装备 / 卸下；校验 `Game.Data.Weapons`，写存档并触发刷新回调 |
| `Clear(heroId, slot?)` | 卸下 |
| `SetApplyHandler(fn?)` | 注册装备变更后刷新表现的回调（`Player.Create` 设置） |

新存档未设置武器槽时 `Get` 返回 `DEFAULT_WEAPON`（`ash_sword`）；显式卸下写 `false`，读回 `nil`。

## BattleView / BattleHud（视图桥）

| 模块 | 关键 API |
|---|---|
| `BattleView` | `Reset`, `ConfigureMap`, `Data`, `SetHero`, `SetQuest`, `SetFogGrid`, … |
| `BattleHud` | `Bind`, `Update`, `Toast`, `RefreshQuest`, `ShowShop`, `ShowDialogueLine`, `ShowActionSheet`, … |
| `MetaView` / `ResultView` | 各 `Build*` / 刷新函数（见源码） |