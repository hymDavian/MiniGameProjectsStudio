# P2 三图迁移与数值基线走查记录（2026-12-19）

- 环境：本地 Vite dev（http://localhost:3000），内置 Chromium，CDP 横屏覆盖；截图产物 690×717（非等比缩放裁切，右侧 x 偏大实体以位图采样为准）。
- 对照真源：`docs/redesign-open-field-battle.md` §4/§7/§11；`docs/diagnostics/balance-regression-p2.json`。
- 本轮范围：forest/library/rift 三图障碍场与后排采集带几何迁移、旧固定槽位/道路骨架清理、Steering 手感旋钮入配置、2000 趟模拟基线记录；文案旧措辞更新。

## 已在真实浏览器观察到

三图均从主入口 → 营地 → 远行地图进入整备并点开战场，控制台无 error，法核 600/600、深度 1、第 0 波正常。

| 图 | 采集区标签（近区/侧翼/深处） | 预置槽 | 帧 |
| --- | --- | --- | --- |
| 腐化森林 | 林缘伐木区（wood）/ 毒瘴草药区（herb）/ 古树林区（wood） | 林缘·采0% | `01-forest-prepare.png` |
| 古代书库 | 前厅调阅区（metal）/ 典藏秘藏区（crystal）/ 禁书秘藏区（crystal） | 前厅·采0% | `02-library-prepare.png` |
| 裂隙 | 裂隙前哨区（crystal）/ 虚空涌口区（metal）/ 深渊涌口区（crystal） | 裂隙·采0% | `03-rift-prepare.png` |

- 三图战场均为连续岩石地面，旧道路条、路线虚线、闸门把手、固定槽位候选骨架已消失；建设区可见两个虚拟「+」落点，右侧未解锁分区封印为「修」。
- 采集槽位与分区按位置顺序配对（近区/侧翼/深处），不再按资源 Kind 互相错配；侧翼/深处槽位开局在锁定分区，布防帧不可点。
- 战场补给栏补齐 herb（草药）图标与数值；采集槽位标签与占位素材覆盖 wood/herb/crystal/metal。

## 规则与适配层改动

- **槽位/分区配对**：`state.js` `buildZonesForPoint` 改为位置配对；`createRun` 预置槽位泛化为近区平台解锁槽（不再只认 metal），槽位携带 `zoneId`；`attachCollector` 优先按 `zoneId` 找分区，回退 Kind 匹配。
- **采集槽位派生**：`worldAssets.js` 预置采集器取近区槽（槽位 0）；删除旧固定槽位候选分支（随机闭合/双塔覆盖校验/coveringPair/closedSlotIds/attempts 死代码），始终派生虚拟落点；`getBattleLayout(pointId)` 去掉无用 seed 形参。
- **场景几何迁移**（脚本 `tools/migrate-p2-open-field.mjs`，幂等）：三图各登记 5 块静态岩体（坐标对齐 ruins）；三采集器迁至后排竖排 x=1330、y=400/560/720，升 `collector-slot`；删除全部 `tower-slot-candidate` 与 `battle-road` 节点。原始三图备份在 `docs/diagnostics/p2-scene-backup/`。
- **Steering 旋钮入配置**：`balance.json` steering 段新增 `obstacleForce 1.6`、`separationForce 1.2`、`stuckProbe 0.8`；默认值与 P1 一致，供数值标定覆盖。
- **造价**：`collectorPlacement` 补 herb（metal25/wood8）。
- **自测夹具**：`uiLayoutFixtures.js` 场景骨架改为开放战场虚拟落点契约，不再读已删除的 default-slot 节点。

## 回归与自检（2026-12-19）

- 规则回归 `node tests/node-run.mjs`：run 62/62（+P2-B 三图配对用例：近区预置、位置配对、侧翼放置链接分区）、home 27/27、expedition 33/33、commerce 21/21、codex 13/13、discovery 5/5，失败 0。
- `pnpm run build` 生产构建通过（118 模块，0 错误）。
- 2000 趟模拟（四段 500，种子 0–1999）：继续率 **72.53%**、平均 **143.31 秒**、失败 566（28.3%）、超时 0；明细 `balance-regression-p2.json`。

## 数值基线与目标差距（未达标，不谎称通过）

- 目标区间：继续率 35–65%、平均世界时长 480–600 秒。
- 当前：继续率偏高 7.5pp，时长偏短约 337 秒。时长偏短主要来自早期失败与提前封存撤离；收敛需要波次预算成长、塔 DPS、法核耐久、经济回收的联合调优，属后续数值专项，本轮未盲调核心战斗数值。
- 模拟策略为固定基础自动机，不代表人类继续率、真实会话时长或全局可解。

## 仍未在浏览器复核 / 挂账问题

1. 侧翼/深处采集槽位点击扣费放置：规则层与命中/控制器接线就绪，但两槽开局在锁定分区，浏览器内未走一次空槽→扣费→生成采集器完整链路（沿用 P1 挂账）。
2. 岩体/metal 采集器正式贴图缺失：岩体沿用地面石片占位、边界辨识度低；metal 采集器沿用 crystal/wood 占位素材。
3. 三图接战承压、逆潮右侧包抄、回流后压、分裂体继承位置：规则用例覆盖，浏览器只抓拍了布防帧，未抓拍接战/承压/推进帧。
4. 裂隙双进场（twoSided）开局在布防帧不可见，右侧包交给 Steering 规则处理，未视觉复核。
5. 数值收敛（继续率/时长目标）、2000 趟以上长局与真机/正式发布验收未做。
6. 历史挂账沿用：专精分叉/继续批次抽卡界面教学首趟锁定未浏览器复核；冰霜/穿透战场帧未抓拍；撤离阶段教学提示未随相位切换；1 条未抓到 URL 的 404；决策/研究面板偏宽稀疏；采集器中文名称与 kind 标签展示错位；`sceneBattleRoutes.js` 解析器与其测试保留待后续评估是否移除。
