# 26. Phase 8（B）：城主储备线 + 暂停城主自动花费（局内版）

- 状态：**已实现**；回归见 `tests/self-test-reserve-8.mjs`；仅局内生效，不新增存档字段。
- 玩家反馈来源：Phase 4 残余 1——“强制存钱”不是“保留资源/暂停城主花费/预算锁定”；Phase 7 之后确认本轮选择 **B：城主储备线，局内版**，不做 RTS 微操/手动发展、不做跨局金库。
- 范围：经济/城主 AI 花费入口 + 金库弹窗 UI；不改兵种/建筑/工事数值、不改金库规则、不改 3A-3C 共享内核语义、不改 FOG_INTERVAL、不新增存档字段。
- 非目标：木/粮/石独立金库、跨局金库、玩家手动排项目/手动动工、RTS 操作；C 的真机性能测试也不在本轮。

## 1. 已拍板规则

### 1.1 城主储备线
- **四项公共库存**（金/木/粮/石）各一条**绝对储备线**，范围 0..999；0 = 不设。储备线是公共库存的底部水位，不是新账户。
- **所有收入**（工人运回、击杀/遗迹/奖励、卖装备等）都进公共库存；非工人金不再成为“AI 想花就花”的例外。
- **英雄金库仍独立**：`world.vault` 仍只收工人金、玩家优先花、AI 不看；储备线不把金库算进公共库存，也不把公共金划入金库。
- **只约束城主（AI）**：`aiAffordable` / `aiPayResources` 按“库存 - 储备线”判断/扣费；城主只能动线以上的部分。玩家主动花费仍走 `playerAffordable` / `payPlayerResources`，可动用金库与公共库存，不受储备线强制拦截。
- 储线挡住时，所有“缺资源”相关读数必须与真实原因一致：`aiShortageText` 在库存够但被线挡住时追加“（城主储备线锁定）”；分点工事/分基地/发展/科技格不写“资源够了，马上动工”。
- **默认 0 = 不设**；每局开局重置；不写存档；旧夹具没有 `world.reserve` 时按 0/未暂停处理，行为与旧版一致。

### 1.2 暂停城主自动花费（独立开关）
- 与储备线是两只不同控制：储备线只保护底部水位；暂停开关让城主**停止所有新的付费行为**（即使线以上还有资源）。
- 停的：战役自动训练、自动招工、自动发展（含分点工事/分基地/主城升级/科技）；随机自动发展。
- 不停的：已付款的训练订单/在建工程继续推进；玩家主动购买/招募/加速/修塔/分点操作照常；随机免费自动补工不视为花费，继续。
- 默认关闭；局内重置；不写存档；旧夹具默认未暂停。
- 读数：城主台账写“城主暂停花费”；发展/分点/分基地提示“暂停花费中”；科技格写“城主暂停花费”。

### 1.3 UI（金库弹窗）
- 顶部仍用 `#campaign-vault`（“金库”chip）打开弹窗；标题改“金库与储备”，两个页签：
  - **英雄金库**：保留 Phase 4 全部旧 ID/滑条/预设/比例语义不变。
  - **城主储备**：四项公共库存行（图标 + 名称 + 当前公共库存 + −/+ 步进 10）；`#campaign-reserve-pause` 暂停开关；脚注显示城主当前正常/暂停花费与“0 = 不设”。
- 默认页签英雄金库；切换/逐步调整/暂停都通过 `store.mutate` 即时写入当前局 `world.reserve`，`renderVault` 每帧回填；不新增持久化。
- 修复既有隐患：`.cc-layer` 自身带 `data-vault-ratio` 调试读数；弹窗点击匹配改用 `button[data-vault-ratio]`，避免点击弹窗空白处被误当成“0% 预设”重置比例。
- 844×390 下弹窗 430×272 完整可见、无滚动；1536 桌面 430×314 无滚动。

## 2. 规则/接口

### 2.1 新模块 `src/systems/reserveCore.js`
| 导出 | 语义 |
|---|---|
| `RESERVE_KINDS` / `RESERVE_MAX` | 四项资源；储备线上限 999。 |
| `initReserve(world)` | 开局重置 `{gold:0, wood:0, stone:0, food:0, paused:false}`。 |
| `reserveOf(world)` | 读取/懒建；旧夹具没有时按全 0/未暂停。 |
| `setReserve(world, kind, amount)` | 设置绝对储备线（0..999），非法值保持当前。 |
| `setReservePaused(world, paused)` / `citySpendPaused(world)` | 暂停城主自动花费；无 reserve 旧夹具恒 false。 |
| `aiSpendable(world, kind)` | 公共库存 − 储备线（≥0，按 `stockOf` 兼容 supply 别名）。 |
| `aiAffordable(world, cost)` / `aiShortage` / `aiShortageText` | 城主视角是否付得起/缺口；库存够但被线挡住时文案带“（城主储备线锁定）”。 |
| `reserveBlocks(world, cost)` | 实际库存够但城主线以上不够。 |
| `aiPayResources(world, cost)` | 只有 `aiAffordable` 才调用 `payResources`；失败不扣库存/不记台账。 |

### 2.2 城主 AI 接入
- 战役：`train` 改 `aiAffordable/aiPayResources`；`updateAI` 的自动招工判断改 `aiAffordable`；`scheduleDevelop` 选候选/缺口语义改 `aiShortage`、扣费改 `aiPayResources`；`updateAI` 在岗位转编之后、招工/发展/训练之前插入暂停闸门（仍可转编，不花费）。
- 随机：`randomBattleDevelop.fillProjects` 改 `aiAffordable/aiPayResources`；`updateBattleDevelop` 在推进已付款工程后插入暂停闸门（已付款工程继续，不再新开工）。
- 读数：`pointBuildInfo`/`subBaseInfo`/`pointBuildTargets`/`subBaseTargets`/`estimateEta`/训练卡点/科技树格均使用城主可用余额/暂停状态；分点工事读数新增 `total` 供进度条使用。
- 不改变 `economyCore.affordable/payResources` 旧语义；旧玩家入口仍走 vaultCore 玩家 helper。3B/3C 共享内核固定种子基线保持（默认 0/未暂停）。

## 3. 影响文件

- 新增：`src/systems/reserveCore.js`。
- 修改：`src/systems/campaign.js`、`src/systems/randomBattleDevelop.js`、`src/systems/randomBattle.js`、`src/ui/game/CampaignUi.js`、`src/ui/game/campaignLayout.js`、`src/ui/game/campaign.css`、`src/self-test/projectSelfTestContract.js`。
- 测试/文档：新增 `tests/self-test-reserve-8.mjs`、本文件；更新 `tests/self-test-battle-core-3b.mjs` 的静态扣费矩阵（AI 扣费改为 reserveCore→economyCore）。
- 未改：`economyCore.js` 旧语义、`vaultCore.js`、`ordersCore.js`/`developCore.js`、战斗/技能/占点/迷雾、存档结构、共享美术。

## 4. 兼容/边界
- 3B/3C 旧 ratio0/ratio20 固定种子哈希均不变（默认 `reserve=0`、`paused=false`；新增 world 字段不在 3B/3C 快照白名单内，不改变模拟分支）。
- 3A 成员/治疗、装备、debuff、云存档（无新键）保持。
- 旧金库比例滑条/预设/`setVaultRatio` 不受影响；本次仅修“点击弹窗非按钮区域误触比例预设”的选择器隐患。
- 暂停/储备都是 run-local；重开/换局/切模式重新初始化；不写 `progress`/`localStorage`/云。

## 5. 残余/风险
1. 玩家主动花费可下穿储备线（已拍板“城主线只约束城主”）；若未来要“玩家也不能动”，需另做总储备并改 UI 语义。
2. 随机免费自动补工不受暂停影响（不花钱）；若产品希望“暂停所有城主行为”，需另开决策。
3. 储备线是绝对数量、步进 10，未做百分比/预设；500 等大额储备需多按几次。
4. 未做真机触控/性能；页签/步进按钮/弹窗滚动与暂停开关手感需真机复验。
5. 跨局金库未做（按拍板不做）；若未来做需新增存档字段/迁移/云存档设计。