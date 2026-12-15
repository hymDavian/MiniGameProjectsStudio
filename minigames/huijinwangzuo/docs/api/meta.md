# Meta API 速览

## Achievements

| API | 说明 |
|---|---|
| `Init` / `Shutdown` | 生命周期（main） |
| `IsAvailable` | TapTap 服务是否可用 |
| `Unlock(id)` / `Increment(id, steps)` / `UnlockHidden(hiddenId)` | 上报 |
| `Catalog` / `Get` / `HiddenId` | 查询 |
| `Show` | 平台 UI |
| `Debug` | 调试 |

## TalentTree

| API | 说明 |
|---|---|
| `GetTree` / `GetNode` | 定义查询 |
| `PointsFromLevel` / `CanLearn` / `Learn` / `Respec` | 点数与洗点 |
| `SyncPoints` / `ApplyToUnit` | 进局施加 |

## RelicCollection

| API | 说明 |
|---|---|
| `MaxRelicTier(missionId)` | 章节 tier 上限 |
| `CanEquip` / `Equip` / `Unequip` / `FirstFreeSlot` | 装配 |
| `GetEquippedIds` / `Synthesize` | 查询与合成 |

## DailyTasks

| API | 说明 |
|---|---|
| `State` / `Progress` / `IsClaimed` | 进度 |
| `Record(metric, amount)` | 局外/局内挂钩 |
| `CanClaim` / `Claim` / `HasClaimable` | 领取 |
| `SetTimeSource` / `DayKey` | 测试用时间源 |

## 其它

| 模块 | API |
|---|---|
| `Settlement` | `CommitVictory(data, perfect)` |
| `PerfectRoute` | `IsEligible`, `Missing`, `Progress` |
| `CastFate` | `Line(flags, chapterId)`, `HearthLines` |