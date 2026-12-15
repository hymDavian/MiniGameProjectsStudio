# 战役正式内容 · m04–m10 空间段纲要

> 版本：**v1.0**（2026-11-26）  
> 上级文档：[`CAMPAIGN_SPATIAL_NARRATIVE.md`](CAMPAIGN_SPATIAL_NARRATIVE.md)  
> 细纲竖切：[`CAMPAIGN_M01_M03_BEATS.md`](CAMPAIGN_M01_M03_BEATS.md)  

本文每章提供：**情感功能 · 简版 Spatial Beat · 现行 MapDef 锚点（spawn / 关键 interact）· 漂移/TBD**。

坐标均为世界米制，与 `Vector3(x, 0, z)` 一致。

---

## m04 · 白塔的最后一夜

**情感功能**：随从与波次防守；**缄默**作为「更好的你」登场（策划演出，MapDef 以霜狼波为主）。

| 段ID | 地名 | 目标 | 叙事节拍 |
|---|---|---|---|
| `beat_m04_gate` | 塔门前庭 | 进入塔区 | 最后一夜 |
| `beat_m04_floor1` | 一层难民厅 | 救 3 人 optional | 霜狼撞门 |
| `beat_m04_floor2` | 二层回廊 | 救 2 人 | 时间换人命 |
| `beat_m04_floor3` | 三层指挥台 | 队长/塔卫随从 | 你还相信谁 |
| `beat_m04_spire` | 塔顶抽烬 | 杀霜狼王后抽余烬 | 缄默式质问（TBD 台词） |

**锚点**：spawn `(0,24)` · shop `(8,18)` · 难民 `(-6,14)…(10,-6)` · `tower_ember (0,-18)` · flatten `(0,24) r=9`

**隐藏**：`h_m04_no_follower_death` — 随从零倒地。

**漂移/TBD**：缄默 NPC 援护战未在触发器列出 → **TBD-演出**；三层竖向应用 region 字幕标层号。

---

## m05 · 沙海商队

**情感功能**：减甲流教师关；**三分支余烬**跨章追责。

| 段ID | 地名 | 目标 | 叙事节拍 |
|---|---|---|---|
| `beat_m05_dunes` | 商队入口 | 沿 flatten 前进 | 风里喊人还是虫 |
| `beat_m05_survivors` | 沙暴散点 | 救 4 人 optional | 暴露坐标引虫 |
| `beat_m05_worm_wall` | 高甲沙虫带 | 破甲击杀 | 硬墙感 |
| `beat_m05_queen` | 女王坑 | Boss 战 | 余烬在人体内 |
| `beat_m05_ember_choice` | 首领身侧 | 全取/半取/平分 | 女儿在回廊 |

**锚点**：spawn `(0,28)` · survivors `±24,±14` · `caravan_ember (0,-30)` · fogRadius 6 · `m05_choice` flags

**隐藏**：`h_m05_all_survivors` + `h_m05_share_all`（须同时完成才图完美）。

**机制**：`rewardScales` 与 `zeroRewardCompensation` 已接 — 文档与实现一致。

---

## m06 · 熔炉之心

**情感功能**：三阵营混战；与缄默余影争核心；祭司线依赖 m03 `miner_pendant_keepsake`。

| 段ID | 地名 | 目标 | 叙事节拍 |
|---|---|---|---|
| `beat_m06_rim` | 炉外缘 | 清焰灵 | 神的居所 |
| `beat_m06_priests` | 祭司三角 | 持信物说服 3 祭司 | 他们信的也是真的 |
| `beat_m06_echo` | 炉心通道 | 对决缄默余影 | 核心归谁 |
| `beat_m06_core` | 核心台 | 取 `core_ember` | 没有温度却像家 |

**锚点**：spawn `(0,22)` · priests `(-14,6)(14,6)(-14,-8)` · `core_ember (0,-24)` · `silent_echo (0,-18)`

**隐藏**：`h_m06_save_all_priests` — rescuedMin 3。

**空间建议**：祭司三点呈三角 flatten，炉心单点瓶颈；amplitude 20 已有，可再加第二条 flatten 至 `(0,-12)`。

---

## m07 · 回廊裂隙

**情感功能**：回廊本体被侵蚀；**三区域防守**；女孩台词绑定 `m05_choice`。

| 段ID | 地名 | 目标 | 叙事节拍 |
|---|---|---|---|
| `beat_m07_rally` | 补给广场 | 备战 | 这里是家 |
| `beat_m07_zones` | 三条街 | 守 3 zone | 寸土不让 |
| `beat_m07_refugees` | 难民散点 | 救 6 人 | 跑不动的人 |
| `beat_m07_daughter` | 女孩驻足点 | 对话（flag 变体） | 沙海追问 |
| `beat_m07_core` | 裂隙核 | 击碎虚空之核 | 守得住吗 |

**锚点**：spawn `(0,16)` · refugees 六处 · `npc_caravan_daughter (8,10)` · `dialogByFlag m05_choice`

**隐藏**：`h_m07_all_refugees` + `h_m07_hold_all`（双隐藏）。

**TBD-机制**：m05 `m05_leader_alive` 在 m10 首领登场 — 内容预留。

---

## m08 · 记忆之海

**情感功能**：低战斗探索；缄默真相；**「如果」**隐藏。

| 段ID | 地名 | 目标 | 叙事节拍 |
|---|---|---|---|
| `beat_m08_shore` | 海边入口 | 进入记忆场 | 几乎无硬战 |
| `beat_m08_snow` | 记忆：雪 | 触碰 scene_1 | 年轻缄默 |
| `beat_m08_fire` | 记忆：火 | 触碰 scene_2 | 取舍瞬间 |
| `beat_m08_wake` | 记忆：醒来 | 触碰 scene_3 | 女孩冻僵 |
| `beat_m08_if` | 雪地余烬 | 可选 `snow_ember` | 本可以活 |
| `beat_m08_close` | 收束点 | `memory_ember` 胜利 | 带走的记忆烬 |

**锚点**：spawn `(0,12)` · scenes `(-8,8)(0,2)(8,-4)` · `snow_ember (-8,-8)` · `memory_ember (0,-12)`

**隐藏**：`h_m08_the_ember` → `saw_the_if`。

**漂移**：策划要求「九图全完美才出现雪地余烬」— 现行无 gating → **TBD-机制** `requiresFlag perfect_route` 或存档统计。

---

## m09 · 王座前厅

**情感功能**：精英连战；**停手**作为道德完美；守炉人真相铺垫。

| 段ID | 地名 | 目标 | 叙事节拍 |
|---|---|---|---|
| `beat_m09_ante` | 前厅入口 | 接战 | 验证 |
| `beat_m09_waves` | 中庭 | 残卫波次 | 杀意之外的东西 |
| `beat_m09_prime` | 主脑坛 | 战至 10% 或击杀 | 等一个选择 |
| `beat_m09_spare` | 停手点 | 交互 `spare_wardens` | 记住这一手 |

**锚点**：spawn `(0,16)` · `spare_wardens (0,-20)` · 6 初始 sentinel

**隐藏**：`h_m09_spare_wardens` — inspect 停手（非击杀线）。

---

## m10 · 灰烬王座

**情感功能**：终局三选（坐/砸/重燃）；季弧线收束。

| 段ID | 地名 | 目标 | 叙事节拍 |
|---|---|---|---|
| `beat_m10_approach` | 王座厅 | 推进 | 椅子在烧 |
| `beat_m10_avatar` | 王座战 | 三阶段 `throne_avatar` | 你也一样 |
| `beat_m10_choice` | 终局台 | sit / break / rebirth | 这一季的句点 |

**锚点**：spawn `(0,12)` · `throne_sit (-3,-18)` · `throne_break (3,-18)` · `throne_rebirth (0,-22)` · `requiresFlag perfect_route` 解锁重燃

**隐藏**：无；全局 `perfect_route` 成就依赖 m01–m09 图完美。

---

## 后七章共性空间建议

| 问题 | 建议 |
|---|---|
| 仅单点 flatten | 每章至少 **2–3 段** flatten 连主路径（spawn → 首 region → 胜利 interact） |
| 标点像散点 | 用 `onEnterRegion` 给每段 **地名** 字幕（m04 层号、m05 路标） |
| 道德不可感知 | 救援点偏离主路 ≥1 条支路 flatten；救萤/塌方类保留 **spawn 敌** 代价 |
| 完美双隐藏 | 结算 UI 明确「隐藏 2/2」；避免玩家只知其一 |

---

## 策划验收 SOP（m04–m10）

与 [`CAMPAIGN_SPATIAL_NARRATIVE.md` §附录 D](CAMPAIGN_SPATIAL_NARRATIVE.md) 相同，补充：

1. **跨章试玩链**：m05 三分支 → m07 女孩三台词 → m08 是否发现雪地余烬 → m10 是否出现重燃。  
2. **信物链**：m03 未完成幽灵祭坛时打 m06，确认祭司 `dialogIdNoItem` 路径可理解。  
3. **防守章**：m04/m07 记录 zone/follower 死亡与隐藏判定一致。  
4. 导出鸟瞰：

```powershell
cd g:\MyProjects\taptap\tapzhizao
python scripts/tools/export_level_layout_preview.py --mission m07_corridor_rift
```

5. 对照章节 [`CampaignBrief.MISSION_PITCH`](../scripts/Game/Data/CampaignBrief.lua) 与局内 `Quest.brief` 是否仍讲通主路径。