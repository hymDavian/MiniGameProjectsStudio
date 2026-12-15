# Core 层实现说明

> 路径：`scripts/Game/Core/`  
> 职责：无场景依赖的**纯 Lua 工具**与战斗公式。

| 文件 | 职责 |
|---|---|
| `Combat.lua` | 攻防、暴击、减甲等伤害管线（`Unit` 调用） |
| `RNG.lua` | 可种子随机（混战、掉落） |
| `Pool.lua` | 轻量对象池（导航缓冲等） |
| `TableUtil.lua` | 表复制、合并辅助 |

## 使用边界

- Core **不得** `require` `App` / `Battle` / `UI`（保持单向依赖）。
- 新公式优先扩展 `Combat.lua` 并同步 GDD §4 说明；数值契约见 DESIGN_CONTRACTS。