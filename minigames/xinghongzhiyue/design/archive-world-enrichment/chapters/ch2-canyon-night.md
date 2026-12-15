# 第2章富化 · 断桥夜戍

## 1. 主题

夜雾峡谷前线——人族军需残部 + 暗夜游侠前哨（雾中提灯）。

## 2. 空间

| Region | 加长点 | 地貌 |
|--------|--------|------|
| R0_camp | 营帐纵深、西侧骚扰谷 | 焦土、帐篷 `decor_tent`、烽火视线 |
| R1_ridge | 雾门后山脊蛇形主路 | 雾带、碎岩、月井微光 |
| R2_ravine | 桥东符文散落带拉长 | 深谷风、木板桥面加长观感 |
| R3_portal | 法阵门后守门平台扩大 | 符文圈、传送门框剪影 |

Barrier：`fog → bridge → seal`。

## 3. 种族枢纽

| 位置 | 建筑 | 服务 |
|------|------|------|
| R0 军需旁 | `hu_hall`（前线指挥帐）或保留军需官 + `hu_barracks` | Quest/Hire |
| R0 | `nu_fountain_hp`、`nu_market` | Bless/Shop |
| R0→雾门过渡 | `nu_tavern` | 传闻（雾灯契约） |
| R1 脊南 | `ne_moonwell` + `ne_hall` | Bless / Quest |
| R1 深处 | `ne_tree` 或 `ne_ancient` | Passive / Hire |
| R2 | `nu_lab`（桥工相关机巧） | Passive 弱或材料 |
| R3 | `nu_gate`（回营限次） | 传送 |

挑战：雾渊看守者仍挂 `pk_ridge_south`。

## 4. 插入支线

1. **雾灯**：雾清前可接暗夜「护灯穿雾」（短护送或点 2 灯）；与契约 `fog_lantern` 去重（同章只出其一）。
2. **桥钉**：见桥工后，侧袋取「失落绞盘齿」→ 强化绞盘交互或金币（可选，不卡 `bridgeFixed`）。

## 5. 聚落

- R0：3–4（含西侧骚扰主题营）。
- R1：5–6（雾后密度最高）。
- R2：3；R3：2 守门杂兵营。

## 6. 流式

- 雾墙西/东分 cell；驱雾瞬间预热 R1 L1 枢纽。
- 吊桥 cell 在 `bridgeFixed` 后 pin，防卸载导致落桥。
