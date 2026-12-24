# 27. Phase 9（D）：首局情境提示 + 分点工事施工/建成态

- 状态：**已实现**；回归见 `tests/self-test-context-tips-9.mjs`；只做首局非阻断提示与工事表现，不新增存档字段。
- 目标：回应 Phase 4 残余 2（6 步教程未覆盖建造/雇佣兵/市场/分点）与 Phase 7 残余（施工中/已建成只有静态断言、未等真实计时）；在不动 6 步教程、不增加操作负担的前提下，把“第一次遇到时该看哪”和“施工还多久/是否建成”说清楚。
- 范围：`src/systems/contextTips.js`（新）、`campaign.js`（首局标记/pointBuildInfo）、`CampaignUi.js`/`campaignLayout.js`/`campaign.css`；不改玩法数值/节奏/胜负、不改 6 步教程、不新增存档字段。
- 非目标：RTS 微操/手动发展、玩家手动动工、跨局提示已读、C 真机性能测试。

## 1. 已拍板规则

### 1.1 首局情境提示（`contextTips.js`）
- **只服务第一次游玩首局**：`world.onboarding = level.id === 1 && !tutorialSeen`（沿用现有 `progress.tutorialDone`）；首局教程完成或跳过后仍可提示；第二局/其他关卡/已看过教程 → 不再提示。**不新增存档字段**；`world.contextTips.seen` 只存在本局 world。
- 4 类提示，一次只显示一条：
  1. `point`：靠近**已占领**的矿点/林场/关隘（≤220px）且点位操作条未打开：提示点右下「交互」打开操作条，右侧三张工事卡选一座；城主攒够资源开工。配三张工事图。
  2. `market`：靠近已占领的中立市场：提示用金库/公共金购买补给；配市场图。
  3. `mercenary`：靠近已占领的雇佣兵营地：提示用金库/公共金雇佣佣兵；配营地建筑图。
  4. `pointBuild`：存在在建分点工事且前三类无未读提示时：提示“施工中，建成后生效；期间不能改选，进度看工事卡”；配当前工事图。
- 不触发任何玩法效果：不占点、不下令、不扣资源/不改单位/不改数值。
- 隐藏条件：教程未完成、非首局、随机模式、已结算、英雄倒地、点位操作条打开、抽屉/金库/大厅/结算/暂停（`state !== 'playing'`）时收起；`知道了` 或条件失效（离开范围/工程结束/打开点位条）收起；单条最多停留 12 秒，收起后本局不再重复。
- 提示卡非阻断：不套引导遮罩、不拦截其他操作；图片来自项目内既有工事/建筑/图标素材，无新共享美术。
- 原 6 步强制教程（move→camera→quota→order→follow→fight）保持；`GUIDE_VIEW` 不变。

### 1.2 分点工事施工/建成态
- `pointBuildInfo.parts[kind]` 增加 `total`（真实工程总工期）；保留 `remaining`/`done`/`building`/`text`。
- 非随机三张工事卡：施工中选中卡显示“施工中 N秒” + 进度条；进度条/秒数逐帧由 `pointLive` 局部更新，**不把每秒剩余塞进 `pointKey`**（避免整块重建/丢点击）。
- 随机单塔卡：保留原有用秒数缓存键，同时补进度条；状态仍为 未修/施工中 N秒/已建成。
- 建成：选中卡保留 `is-selected`，加 `is-done`，文字“已建成”，绿色选中框/✓，进度条移除，加一次 `cc-build-done` 动效；其他两卡锁定（`已锁定`）；世界反馈由既有 `completeDevelop` 给出。
- 不新增“玩家手动动工”：工事仍由城主按储备/资源/主城等级自动开工；暂停城主花费或储备线锁定时，读数明确写“暂停花费中”/“储备线锁定”，不会误报“马上动工”。
- 数值/工期/成本/效果不变（箭塔 15s、兵营 20s、拒马 12s）。

## 2. 接口/文件

- 新增 `src/systems/contextTips.js`：`CONTEXT_TIP_IDS`、`CONTEXT_TIP_NEAR`、`contextTipsOf`、`hasSeenContextTip`、`markContextTipSeen`、`onboardingActive`、`pickContextTip`、`contextTipStillValid`、`CONTEXT_TIP_POINT_ART`。
- `campaign.js`：开局 `world.onboarding`/`world.contextTips={seen:[]}`；`pointBuildInfo.parts[].total`；既有 `pointBuilds`/工事值不动。
- `CampaignUi.js`：提示卡状态/渲染/关闭（`showContextTip`/`renderContextTip`/`hideContextTip`）；`renderContextTip` 挂在 `renderHud` 后段，打开抽屉/金库/结算主动收起；`pointLive` 增加施工秒数/进度条；`renderPointMenu` 加进度条 DOM（保留原有卡片/选中/锁定结构）；`pointKey` 不含秒。
- `campaignLayout.js`：HUD 增加 `#campaign-context-tip`（art/title/text/close）。
- `campaign.css`：提示卡、进度条、建成动效、短屏适配；`prefers-reduced-motion` 关闭动效。
- `projectSelfTestContract.js`：新增 `campaign.context_tip` / `campaign.context_tip_close` / `campaign.point_build_bar`。
- 测试/文档：新增 `tests/self-test-context-tips-9.mjs`、本文件。

## 3. 兼容/边界
- 3B/3C 快照按白名单取字段；新增 `onboarding`/`contextTips`/`pointBuildInfo.total` 不改变固定种子基线。
- 6 步教程、GUIDE_VIEW、试炼/随机行为保持；分点操作条既有行为不变。
- 提示只在首次游玩首局出现；不写 `progress`/`localStorage`/云。已看过教程的老玩家不会补发（如需人人补发，需另决策/新增字段）。
- 844×390：提示卡 440×48、点位操作条 600×150 无滚动；施工条/完成态按当前实现呈现。（**2026-12-23 后续**：点位操作条已收窄为 480×150，见 `25` 与当前 CSS；提示卡尺寸未变。）

## 4. 残余/风险
1. 提示只覆盖靠近已占点位时的点/市场/雇佣兵/施工，不单独做“首次打开军务 hub/设施页”的页内提示；教程 6 步仍不强制建造/市场/雇佣兵。
2. 提示仅首局生效（用现有 tutorialDone，不新增字段）；老玩家/重开不会补发；单条 12 秒自动收起，未做设置项。
3. 施工进度条为 DOM 局部更新；真实点击/秒数/完成依赖真实 update 与 DOM 交互；真机字体/缩放/触控仍需打包后自测。
4. 施工开始仍由城主自动排程；玩家不能指定“立即动工”（按拍板不做手动发展）。