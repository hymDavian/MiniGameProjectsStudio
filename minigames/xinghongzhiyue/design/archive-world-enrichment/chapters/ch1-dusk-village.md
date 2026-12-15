# 第1章富化 · 暮村血契

## 1. 主题

「被血契侵染的边境村」——人族残存秩序 + 河对岸兽族流浪帮佣。

## 2. 空间（×2 后）

| Region | 加长点 | 地貌 |
|--------|--------|------|
| R0_village | 南田→议厅广场→北门坡道拉长 | 泥路、草垛、井、灯柱 |
| R1_millshore | 门后磨坊河岸加长 | 湿泥、船坞灯、残垣 |
| R1b_cove | 侧湾加深 | 礁石、货箱 |
| R2_ford | 东岸登陆后北上走廊加长 | 卵石、兽族帐篷点缀 |
| R3_northpath | 落石后冲刺带加长 | 碎石、血色先锋高台 |

Barrier 链不变：`gate → river → rockfall`。

## 3. 种族枢纽落点

| 位置 | 建筑 | 服务 |
|------|------|------|
| R0 广场旁 | `hu_hall` + `hu_barracks` + `hu_farm` | Quest / Hire / Shop |
| R0 牧师区 | `hu_sanctum`（可替或并存现 heal NPC） | Bless |
| R0 铁匠 | `hu_forge`（替换纯 panel forge 外观） | Passive + 原锻造 |
| 门南侧路 | `decor_lantern`×N、`decor_well` | 路引 |
| R1 船坞旁 | `nu_tavern` 或 `nu_merc` | Hire/传闻 |
| R2 登陆后 | `or_burrow` + `or_lodge` | Shop / Bless·Passive |
| R3 侧袋 | `or_tower`（可选） | 侦察弱交互 |
| 出生旁 | 保留 `contract_board`；挑战门仍在北径侧袋 | — |

## 4. 插入支线（A 层）

1. **门前失踪**：开门前，议厅任务「找村外田袋孩子的木匣」→ 绕 R0 西侧袋清 1 营取匣（不挡开门）。
2. **渡口渔网**：登陆后兽族窝棚委托「取回被豺狼撕烂的渔网」→ R2 南袋精英营。

## 5. 聚落

- R0：3 营（田、井西、房后）。
- R1：4 营（磨坊南岸为主）。
- R2–R3：各 3–4；北径挑战口袋保留 `pk_north_shelf`。

## 6. 流式注意

- 河西 / 河东分属不同 cell 带；船行中可预热东岸 L1。
- 北径挑战门 pin 在头目死后。
