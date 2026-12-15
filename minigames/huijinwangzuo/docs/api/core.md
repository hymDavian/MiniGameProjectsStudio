# Core API 速览

## Combat

伤害与属性结算入口（`Unit` 战斗时调用）。主要函数见 `scripts/Game/Core/Combat.lua` 导出表，常见：

- 物理/法术伤害管道
- 护甲、魔抗减伤
- 暴击判定

## RNG

| API | 说明 |
|---|---|
| 种子构造与 `random` 系列 | 混战、概率掉落 |

见 `RNG.lua` 导出。

## Pool

| API | 说明 |
|---|---|
| `acquire` / `release` 或等价 | 缓冲复用 |

## TableUtil

浅/深拷贝、合并等表操作 — 见 `TableUtil.lua` 导出。