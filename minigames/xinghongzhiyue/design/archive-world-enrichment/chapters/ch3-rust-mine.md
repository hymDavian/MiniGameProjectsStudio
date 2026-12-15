# 第3章富化 · 锈蚀矿脉

## 1. 主题

锈水竖井——兽族矿工互助点 + 不死霜骨污染矿道。

## 2. 空间

| Region | 加长点 | 地貌 |
|--------|--------|------|
| R0_minetown | 工棚街拉长 | 矿渣、铁轨虚线、`decor_crates` |
| R1_shaft | 竖井下盘蛇形 | 木支撑、锈灯 |
| R2_underriver | 抽水后河床加长 | 湿反光、鼠洞 |
| R3_overseer | 监工厅前廊 | 骨饰、牢笼对称 |

Barrier：`elevator → flood → cage`。

## 3. 种族枢纽

| 位置 | 建筑 | 服务 |
|------|------|------|
| R0 | `or_hall` + `or_barracks` + `or_burrow` | Quest / Hire / Shop |
| R0 | `nu_fountain_mp`、现工头 NPC | Bless |
| R1 闸后 | `ud_crypt` + `ud_grave` | Hire / Shop |
| R2 | `ud_zig` 或 `ud_temple` | Bless / Passive |
| R2 泵旁 | `nu_lab` | 机巧（泵相关 flavor） |
| R3 侧 | `ud_necro`（远景或可交互 Quest 收尾） | Quest 终章对话 |

挑战：锈蚀狱长 ↔ `pk_shaft_south`。

## 4. 插入支线

1. **锈齿**：修闸前，兽族委托收集 2 个侧袋「锈蚀齿轮」（可与 `gotGear` 主线齿轮区分：支线齿轮不卡主线）。
2. **淹水怨灵**：抽水后，不死神殿任务镇压 1 处寒冢图腾（`destroy_totem` 签名）。

## 5. 聚落

- R0：3；R1：5；R2：4（鼠潮主题）；R3：2。
- 契约 `flood_rats` 与 A2 去重。

## 6. 流式

- 淹水区未抽干：WATER cell 不 hydrate 陆营。
- 牢门开启后预热 R3 L1。
