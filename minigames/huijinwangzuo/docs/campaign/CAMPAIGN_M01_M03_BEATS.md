# 战役正式内容 · m01–m03 空间段细纲

> 版本：**v1.0**（2026-11-26）  
> 上级文档：[`CAMPAIGN_SPATIAL_NARRATIVE.md`](CAMPAIGN_SPATIAL_NARRATIVE.md)  
> 台词源：[`CAMPAIGN_01_SCRIPT_M01_M03.md`](CAMPAIGN_01_SCRIPT_M01_M03.md)（NODE 编号对齐，不全文转载）  
> 现行数据：[`scripts/Game/Data/M01.lua`](../scripts/Game/Data/M01.lua) 等  

---

## m01 · 燃尽的村庄

### 情感功能

第一幕开篇：**教操作 + 立「取烬 vs 救人」基调**。玩家第一次看见崩塌，第一次听见缄默式否定。

### 目标鸟瞰（设计坐标，米；cell 2m 时 ÷2 进 MapDef）

```
        z高 (+Z 北)
              [磨坊·小欧]     ▲山脊（陡坡软墙）
                    \
        [谷仓·莉亚]   [村卫营地·匪徒]
              |            /
    spawn ────┼── 存火石·玛拉路线
    (6,24)    |      \
              [村口·提姆]   [科尔·屋内深处]
                    \
                 escape (34,34)  ← 取石后解锁
```

**主路径 flatten 链**（意图）：`(6,24)→(14,18)→存火石 (16,14)→(20,28)→escape`  
**道德绕路**：西侧小路 `(6,24)→(4,32)→磨坊`；东侧 `(14,18)→谷仓 (22,26)`

### Spatial Beat 表

| 段ID | 地名 | 玩家目标 | 空间约束 | 叙事节拍 | 机制 | 时长 |
|---|---|---|---|---|---|---|
| `beat_m01_ashen_road` | 灰涂村口 | 沿走廊前进，可选对话提姆 | spawn 南侧 flatten 宽 6m；北侧陡坡 | 「天在往里塌」 | 移动；`onTimer` 教学字幕 | 1.5 |
| `beat_m01_first_fight` | 村口废墟 | 击杀 2–3 灰兽 | 走廊尽头口袋战；勿放开阔平原 | 「村里的守势松动」 | 普攻/锁定 | 2 |
| `beat_m01_ember_home` | 村长家外 | 取存火石；解锁撤离 | 单地标 pickup；匪徒守南侧口 | 「拿到它，撤离点才会出现」 | 交互/拾取 | 3 |
| `beat_m01_moral_fork` | 村巷岔口 | 可选：莉亚(谷仓)/玛拉/科尔/小欧 | 岔路各一条 flatten 支路 | 「多留一人，记忆就多撑一刻」 | rescue 对话 | 3–6 |
| `beat_m01_collapse_rush` | 撤离廊 | 携带石到 escape；可选最后捞人 | 取石后 `subtitle` 加速张力 | 「就在这一瞬间，天塌得更快」 | 撤离胜利 | 2–4 |
| `beat_m01_corridor_echo` | （局外） | 结算 | — | 缄默比速度、贬低救人 | 章节 pitch | 0.5 |

### NODE 映射（落地用）

| NODE / 现行 id | 触发 | 动作要点 |
|---|---|---|
| `M01_OPEN` / `d_opening` + `t_open` | `onTimer` 1.5s | 四层 openingDialog（已有） |
| `M01_TUTORIAL_MOVE` / `t_intro_tip` | delay 2s | 字幕：摇杆（已有；**TBD-演出**：手势） |
| `beat_m01_first_fight` / `t_kill_three` | `onKillCount` 3 | 字幕「村里的守势…」（已有） |
| `M01_EMBERSTONE` / `emberstone_chest` | pickup | unlock escape（已有） |
| `beat_m01_moral_fork` | **建议** `onEnterRegion` 村巷 | 字幕提示哭声方向（**缺失**） |
| `M01_ESCAPE` / `escape_point` | interact | Victory escape（已有） |

### terrainParams 意图（待落地）

```lua
-- 设计意图示例；数值落地时按鸟瞰工具微调
terrainParams = {
    seed = 101,
    amplitude = 8.0,
    flatten = {
        { x = 10, z = 22, radius = 5.0 },  -- spawn 廊
        { x = 14, z = 16, radius = 4.0 },  -- 存火石
        { x = 22, z = 28, radius = 4.5 },  -- 撤离廊
        { x = 8,  z = 30, radius = 3.5 },  -- 磨坊支路
        { x = 20, z = 24, radius = 3.5 },  -- 谷仓支路
    },
}
```

### 可救 NPC（策划定稿）

| 角色 | tag | 地标 | 救援难度 | 现行 MapDef |
|---|---|---|---|---|
| 提姆 | child | 村口顺路 | 低 | 有 `npc_villager_tim` |
| 莉亚 | child | 谷仓 | 中（绕路） | 有 `npc_villager_lyia` |
| 小欧 | child | 磨坊远点 | 高 | **缺失** |
| 玛拉 | elder | 村长家 | 中 | 有 `npc_elder`（叙事为老妇，非「孩子隐藏」所依赖的孙子线） |
| 科尔 | hunter | 屋内深处 | 高（15s 交互） | **缺失** |

### 隐藏目标（策划 vs 现行）

| 项 | 策划 (`CAMPAIGN_01`) | 现行 `M01.Hidden` |
|---|---|---|
| 名称 | 一个都不能少（3 孩子） | 同名 |
| 条件 | rescuedCount child≥3 | `rescuedMin` count=3（不区分 child） |
| 完美全救 | 5 人全救才是完美路线一部分 | 仅 3 rescue 位 |
| flag | `perfect_m01` | 一致 |

### m01 字段级差异表（Drift · 供改 Lua 时用）

| 字段 | 策划/本文 | `M01.lua` 现状 |
|---|---|---|
| `Meta.spawn` | (6, 0, 24) | (-20, 0, -20) |
| `Meta.rescueTotal` | 5 | 3 |
| `Meta.terrainParams` | 见上 | nil |
| `Interactables` | +小欧、科尔；存火石位置对齐主路 | 坐标分散 |
| `Hidden.condition` | child tag 或 5/5 rescue | `rescuedMin` 3 |
| 区域叙事 | 6× `onEnterRegion` | 无区域 enter（除击杀/机关） |
| 闸门 `lever_gate` | 可选：堵主路强迫绕村巷 | 存在但未绑 Beat 叙事 |

### 回廊钩子

→ m02 pitch：「林心会杀死整片林子」——玩家已习惯「取走核心物」的任务形态。

---

## m02 · 无声的林地

### 情感功能

**道德从「救人」扩展到「不伤害中立」**；萤作为首个情感随从；与林母对决即主线高潮。

### 目标鸟瞰

```
    z (+)
    树精林地 (-X)          猎人营 (+X)
    treant grove          npc_ying / captives
         |                      |
         |    spawn (0,22)      |
         +----------主走廊----------+
                         |
                    林心祭坛 (30,-18)
                    BOSS 林母
```

**主路径**：`(0,22) flatten 向东 → 营地边缘 region → 击杀/清场 → 林心区`。

### Spatial Beat 表

| 段ID | 地名 | 目标 | 空间约束 | 叙事节拍 | 机制 | 时长 |
|---|---|---|---|---|---|---|
| `beat_m02_dead_quiet` | 林缘 | 向东推进 | 林区北侧高差挡路 | 「连脚步声都听不见」 | 隐式感官 | 1 |
| `beat_m02_treant_grove` | 树精注视区 | 经过而不杀 | region (-24,14) 已有 | 「它们没有动」 | wild/defensive | 2 |
| `beat_m02_hunter_fire` | 猎人营地 | 可选救萤/俘虏 | 营地 pocket；救萤 spawn 4 猎人 | 「火上烤的不是动物」 | 技能/物品；随从 | 4 |
| `beat_m02_heart_path` | 根脉走廊 | 到达林心 region | 林心前窄走廊 | 「整片林子的根」 | Boss 触发 | 2 |
| `beat_m02_mother` | 林心祭坛 | 击败林母→取林心 | Boss 区 flatten | 怜悯/愤怒双台词 | 触发器三阶段 | 4 |
| `beat_m02_extract` | 撤离感收束 | 交互林心胜利 | — | 「暖得让人想哭」 | custom victory | 1 |

### NODE 映射

| NODE | 现行 Trigger / Interact | 状态 |
|---|---|---|
| 开场 | `t_open` | 有 |
| 寂静 | `t_silence` 10s | 有 |
| 树精区 | `t_treants_watch` | 有 |
| 营地 | `t_camp` | 有 |
| 救萤 | `t_ying_rescue` → `npc_ying` | 有 |
| 俘虏 | `t_rescue_captives` | 有（无 rescue 统计） |
| 林母 | `t_heart_found` + HP 阶段 trigger | 有 |

### terrainParams 意图

```lua
terrainParams = {
    seed = 202,
    amplitude = 9.0,
    flatten = {
        { x = 0, z = 18, radius = 6.0 },
        { x = 22, z = 16, radius = 5.0 },   -- 营火平原
        { x = 26, z = -8, radius = 4.0 }, -- 通向林心
        { x = 30, z = -16, radius = 5.0 },
    },
}
```

### 空间遭遇顺序（设计重点）

1. **先见树精、后见猎人** — 玩家建立「不先手」规则。  
2. **营地远景 region 先于战斗** — `d_m02_camp` 道德映衬。  
3. **救萤必引敌** — 空间代价：营地中心开战。  
4. **林心 locked** — 击杀林母后 `unlock forest_heart`（现行：击败后交互，需在 Beat 文案标明）。

### 隐藏与随从

- 隐藏：`h_m02_spare_treants`（胜利时 0 树精击杀）→ `perfect_m02`。  
- 随从：`ying_rescued` → `joinFollower ying`。

### m02 差异摘要

| 项 | 策划 | 现行 |
|---|---|---|
| `terrainParams` | 需要 | 无 |
| 俘虏计入救援 | 2 人 | `rescueTotal=0` |
| 林母怜悯台词 | `spared_treants` | 触发器需核对 `d_m02_mother_merciful` 条件 |

### 回廊钩子

→ m03：「取走林心」后萤在回廊具象化「离开故乡的人」。

---

## m03 · 深处矿脉

### 情感功能

**视野压迫 + 中立幽灵**；首次 **Boss**；**切口**伏笔推翻「自然崩塌」认知。

### 目标鸟瞰

```
    z (+) 洞口
    [商人 shop (4,27)]──走廊──spawn (0,32)
                |
    幽灵区 (18,10)     [钱袋散点]
                |
         塌方 (-22,8) 分叉
           /         \
    Boss区 (0,-24)    切口/the_cut (-20,-26)
         deep_ember (0,-30)
```

### Spatial Beat 表

| 段ID | 地名 | 目标 | 空间约束 | 叙事节拍 | 机制 | 时长 |
|---|---|---|---|---|---|---|
| `beat_m03_mouth` | 矿道口 | 买火把 optional | flatten 洞口 | 「下面没光」 | 商店/金币 | 2 |
| `beat_m03_ghost_lane` | 幽灵巷道 | 经过或收集吊坠 | fogRadius 8；窄廊 | 「还在挖没有的矿」 | passive ghost | 3 |
| `beat_m03_collapse_fork` | 塌方岔路 | 左：救人；右：下 Boss | **双 flatten 支路** | 「只能选一个」 | 时间-道德 | 2–4 |
| `beat_m03_altar` | 幽灵祭坛 | 4 吊坠交还 | 支路口袋 | 幽灵安息 | inspect hidden | 3 |
| `beat_m03_core_pit` | 地心腔 | 熔核兽战 → 取余烬 | Boss 圆 flatten | 「像在求救」 | Boss 三阶段 | 5 |
| `beat_m03_the_cut` | 矿壁切口 | 交互切口 | 近 Boss、易错过 | 「是切开，不是崩塌」 | hidden + flag | 1 |
| `beat_m03_mage` | 洞口回响 | 法师入队台词 | 返回廊过渡 | 「有人来过这里取走一块」 | 队友 | 0.5 |

### NODE 映射

| Beat | 现行 | 备注 |
|---|---|---|
| 洞口 | `miner_merchant` · `t_open` | 有 |
| 幽暗 | `t_dark` 20s | 有 |
| 幽灵 | `t_ghost_first` (18,10) | 有 |
| 塌方 | `t_collapse` · `collapse` interact | 有 |
| 祭坛 | `t_ghost_rest` requires 4 pendant | 有 |
| Boss | `t_boss_intro` · HP 阶段 | 有 |
| 切口 | `t_the_cut` | 有 |

### terrainParams 意图

```lua
terrainParams = {
    seed = 303,
    amplitude = 7.0,
    flatten = {
        { x = 2, z = 26, radius = 5.0 },
        { x = 12, z = 8, radius = 4.0 },
        { x = -18, z = 6, radius = 3.5 },  -- 塌方左支
        { x = 0, z = -20, radius = 6.0 },  -- Boss
        { x = -18, z = -24, radius = 3.0 }, -- 切口
    },
}
```

### 隐藏（双完美）

须**同时**完成才 `perfect_m03` 图完美：

1. `h_m03_ghost_rest` — 祭坛 inspect（集齐吊坠）  
2. `h_m03_the_cut` — 切口 inspect → `knows_the_cut`

### 吊坠与金币空间

| 标点 id | 设计意图 | 现行 pos |
|---|---|---|
| pendant_1~4 | 偏离主路，促探索 | 已有四处 |
| gold_cache_1~3 | 支撑商店取舍 | 已有 |

### 塌方二选一（空间表达）

- **左支** `collapse (-22,8)`：flatten 短、交互 30s 叙事（字幕），不锁 Boss。  
- **右支** 主矿脉：直达 `t_boss_intro`，救人档 **少一层收益**（TBD-数值：金币/exp debuff flag）。

### m03 差异摘要

| 项 | 策划 | 现行 |
|---|---|---|
| `terrainParams` | 需要 | 无 |
| 矿工救援计数 | 3 人 | flag only |
| 吊坠数量 | 4 枚 | 4 pickup（一致） |

### 回廊钩子

→ m04：玩家带 `knows_the_cut` 与 keepsake；守炉人叙事开始收束「谁切开世界」。

---

## 三章竖切验收标准（策划试玩）

1. **30 秒三层信息**：每章 opening + 第一个 region 字幕 + 主线标点方向可见。  
2. **主路径不穿天涯**：鸟瞰 PNG 上主折线 80% 落在 flatten。  
3. **每章至少 1 次道德停顿**：m01 岔路 / m02 树精+萤 / m03 塌方。  
4. **完美隐藏可复述**：玩家能说出「我为了完美少做了什么/多做了什么」。  
5. **m03 切口**：首次通关玩家中 ≥30% 自然发现（切口在 Boss 腔旁、需一步绕行 flatten）。