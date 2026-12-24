# 25. Phase 7：分点操作条——图像工事卡 + 选中框/反馈

- 状态：**已实现**；回归见 `tests/self-test-point-menu-7.mjs`。
- 玩家反馈：分点（林场等）操作条右侧空白多；三个可选工事是普通文字按钮；点“指定”没有反馈、没有选中框。
- 范围：只改分点底部操作条（`campaignLayout.js` POINT_MENU、`CampaignUi.renderPointMenu`、`campaign.css`、素材/manifest）；不改模拟/经济/工事数值、不改暂停/迷雾、不改 FOG_INTERVAL。
- **2026-12-23 后续调整（当前实现）**：按用户反馈与代码审核，操作条由 `600px` 收窄到 `480px`、右列工事 `268px→232px`、驻守步进 36px、回归 80px、驻守文字 44px；`is-plain` 由 560 收到 440；随机战沿用同一版式，旧 `max-width:208/190/186` 覆盖已删除；随机施工秒数不再进 `pointKey`，走 `pointLive` 局部更新。本文下述 `600/268/296` 是 Phase 7 当时记录；当前尺寸以 `tests/self-test-point-menu-7.mjs`、`tests/self-test-audit-ui.mjs` 与当前 `campaign.css` 为准。

## 1. 已落地

### 1.1 布局（`campaignLayout.js`）
- `#cc-point-menu` 从单列改为**左右两列**：
  - 左列 `.cc-point-left`：`#cc-point-head`（点位名/状态）+ `#cc-point-actions`（驻守 +/-、回归、本地招兵、增援、市场/雇佣兵购买）。
  - 右列 `#cc-point-builds`（初始 `hidden`）：分点工事区，只在该点是可建工事的已占领分点（mine/lumberCamp/pass）显示。
- 左列不再放箭塔/兵营/拒马按钮；右列三张图像卡占满。
- 无工事点位（市场/雇佣兵营地）：右列隐藏，菜单加 `.is-plain`，左列动作 2 列铺满（宽 560）；`#cc-point-menu.is-plain`。

### 1.2 工事卡（`CampaignUi.renderPointMenu`）
- 导入 `POINT_BUILD_RULES` / `pointBuildChoice`；新增 `POINT_BUILD_ART = { tower, barracks, barricade }` → `characters/tgx/buildings/point-{tower,barracks,barricade}.webp`；`els.pointBuilds = q('cc-point-builds')`。
- 非随机分点：`POINT_BUILD_RULES.choices` 三张 `cc-point-build-card`（`data-point-action="build"`、`data-point-kind`、`data-point-choice`）：
  - 每卡含 `✓`（`.cc-point-build-check`，仅选中显示）、`<img class="cc-point-build-art">`、名称、状态小字（`点击指定` / `已指定` / `已锁定` / `施工中` / `已建成`）。
  - 标题状态：`未指定 / 已指定 / 施工中 / 已建成`；选中=`buildChoice === choice.id`，加 `is-selected`、`aria-pressed`；施工中/已建成卡同时加 `is-building`/`is-done`。
  - 锁定：`locked = buildDone || buildBuilding`；所有卡 `disabled`（施工/建成期间不能改指定）；**选中卡仍保留 `is-selected`，CSS `.is-selected:disabled { opacity:1; filter:none }` 保持高亮**。
  - 旧文字按钮（箭塔/兵营/拒马/随机箭塔）不再 push 到左列。
- 随机战场：只有一张箭塔卡（`.is-single`，`data-point-action="point-tower"`）：`未修 / 施工中 N秒 / 已建成`；选中=`pointTower !== ''`，有塔/施工时 `disabled`；`POINT_BUILD_ART.tower` 图。
- `pointKey` 纳入 `buildChoice + (buildDone?'d':'') + (buildBuilding?'b':'')`（非随机），随机单塔含 `pointTower`/剩余秒，市场/营地含 `mercSlotsUsed`；选择/施工/建成变化会重建，从而刷新选中框/锁定。
- 世界反馈：点击卡沿用既有 `campaign:build` → `pointBuildChoice` / 指定偏好；点箭塔后顶部状态“已指定”、世界反馈“已指定…”，再点兵营选中切换。
- 工事数值/效果沿用 `POINT_BUILD_RULES`（箭塔 25金/60木/25石 15s、兵营 +2 守备上限/20s、拒马减速/12s）——本阶段只改表现。

### 1.3 素材/样式
- `art/characters/tgx/buildings/point-barricade.webp` 由 `pipeline copy-art` 复制（`characters.tgx.building.point_barricade`，manifest 含 sha256/copiedAt）；point-tower/point-barracks 已有；三图均存在。
- `campaign.css`：菜单 `width:min(600px, 100vw-28px)` 横向；左列 `flex:1`；右列 `flex:0 0 268px`、三列 grid（随机 `.is-single` 1 列）；卡 `min-height:92px`、art 48；选中金框 `#f5d88c` + 双层 glow；选中 ✓；`is-building` 金色边、`is-done` 绿色边/glow；`disabled` 灰化（选中例外）；无 build `.is-plain` 560 宽、动作 2 列；`≤520px` 纵排、卡 78/art 38、右列 100% 宽。

## 2. 残余/风险
1. 选中/禁用/反馈依赖真实 DOM 交互；若 `renderPointMenu` 后续重构类名/结构，需同步更新既有回归。
2. 超窄/超长文案/新阵营工事图未穷举；工事图固定铁冠建筑图，新族扩展时需补 ART。
3. `pointKey` 选择后重建整块右列（会刷新选中/锁定）；没有做局部 class 更新；高频状态变化（施工倒计时）可能重建，但工事倒计时按 key 中 building 布尔与剩余秒仅随机塔有；后续可优化。
4. 工事点击的“世界反馈”依赖真实 `campaign:build` 事件与 `pointBuildInfo` 更新；改动事件链后需真实交互复验。
5. 范围边界：只改分点操作条；暂停/迷雾/FOG_INTERVAL 不在本文件范围。