# 28 · 战斗 HUD 与背包版式（现行实现）

> 状态：**现行实现设计**。本文记录战斗 HUD 的顶部资源/状态、左上英雄卡与左列、底部与右上入口，以及大厅/战斗背包版式；按当前 `campaign.css`、`campaignLayout.js`、`CampaignUi.js`、`DrillUi.js`、`CampaignExpansionUi.js` 编写。
> 覆盖关系：本文覆盖 `23` 中 HUD 版式相关的细节与 `24` §1 的左上布局；23 的交互/技能/金库/教程、24 的暂停/迷雾、`25` 的点位操作条、26 的城主储备、27 的首局提示仍各自有效。旧版“消耗品 2×2、与左列同宽”“等级条独立占一行”“底栏功能坞单独居中悬浮”在 **战役模式（`html.ic-campaign-mode`）** 下已由 V2 草图版式替代，见 §8。视觉令牌与动效见 `docs/ui-review/redesign-v2/` 与 `ui-v2-tokens.css`。
> 范围：只定义界面布局、元素归属与交互落点，不改玩法数值、经济、装备合成、平台链路或存档结构。

## 1. 设计原则

- 手机横屏优先：左右留安全区（`--pm-ui-*`），HUD 层 `z-index: 7`；暂停面板 `z-index: 70` 盖住 HUD。
- 左上信息按“英雄 → 状态 → 守备/指挥 → 消耗品”分层；非常驻信息用条件显示（减益）或收进抽屉/弹窗。
- 左列宽度统一由 `--cc-left-w` 控制：桌面 184px，`≤900px`（含 844×390 手机横屏）166px。英雄卡、守备面板、减益条共用该宽度。消耗品横向一排，单格 40px。
- 资源块按左列宽定位并按内容收缩，避免压住右上「回英雄/视野/补给/暂停」。
- 不新增存档字段；HUD 只读 `world`/进度数据，操作仍走既有 `campaign:*`、`campaign:extension` 等事件。
- 随机战复用同一套 HUD 与背包组件（`campaignLayout.hudMarkup` / 战役界面渲染）；差异只在模式入口与专属块显隐，不另起一套 HUD。

## 2. 顶部资源与状态区

### 2.1 资源网格（4 列 × 2 行）

`#campaign-res`（`.cc-res`）是一个 4 列 × 2 行的网格，宽 `max-content`，`right:auto`，定位为 `left: calc(var(--cc-left-w, 184px) + 8px); top: 0`，即紧贴左列右侧 8px，不再横跨整条顶部。

| 行 \ 列 | 第 1 列 | 第 2 列 | 第 3 列 | 第 4 列 |
|---|---|---|---|---|
| 第 1 行 | 金币 | 木材 | 编制 | 王城 |
| 第 2 行 | 石料 | 口粮 | 工人 | 金库（`#campaign-vault` 按钮） |

- 金币/木材/石料/口粮占左侧 2×2；编制/工人、王城/金库组成右侧 2×2，金库不再压住右上按钮。
- 金库是网格内的按钮：显示金币图标、数值与 `#campaign-vault-ratio` 百分比（默认 20%）；点击打开 `#campaign-vault-pop`。**V2 无顶栏页签**：`cc-vault-bodies` 内 **英雄金库** 与 **城主储备** 同屏常显（窄屏竖排，弹层宽 ≥560px 双列），规则仍见 `26`。
- 资源块 `.cc-pill` 为紧凑胶囊：内边距 `2px 6px`，圆角 8px，数值 `12px`。
- `≤720px` 隐藏金库名称（`.cc-pill-vault .cc-pill-name`），只留图标/数值/比例。
- `≤900px` 以及矮横屏（含 844×390）资源块改到合并后的英雄卡下方：`.cc-res { left: 0; top: 56px; right: auto; }`；左列同步从 `top: 108px` 开始，不与资源块或英雄卡重叠。

### 2.2 右上与右侧常驻入口

- 顶部工具区 `.ic-camera-tools`（`right: 108px; top: 2px`，横排）：`#campaign-camera-follow`「回英雄」（镜头重新跟随英雄，不是部队跟随）、`#map-zoom`「视野 1.0」（切换地图缩放）。
- 补给：`#campaign-more`（`.cc-more-btn`，`right: 38px; top: 2px`，68×26），打开补给站；随机战隐藏战役专属入口。
- 暂停：`#drill-pause`（`right: 0; top: 2px`，34×26）；暂停面板与设置见 `24`。
- **战役模式**：小地图包在 `.cc-minimap-rail` 内，与 `#cc-recall-top`（回城，在小地图**左侧**横排）同轨；列宽 `--cc-minimap-col-w`（150px / 窄屏 122px）。关卡目标 `.cc-mission` 仍在右上列下方。
- **非战役**：`.cc-minimap` 可仍为右上绝对定位（`top: 32px; right: 0; width: 150px`）；三态与敌军可见性见 `23` / `campaign.md`。
- 窄屏（`≤720px` 等）：战役下小地图列 122px、目标 `top` 约 130px；镜头钮字号收紧；**非战役** 时功能坞仍可 `bottom: 104px`。

### 2.3 底部功能坞（模式差异）

- **战役 / 随机战（`html.ic-campaign-mode`）**：指挥坞迁入 `cc-sketch-foot`（见 §8），与底中装备横排；`z-index: 10`，抽屉打开时仍可点。
- **练习场等非战役 HUD**：`#campaign-dock`（`.cc-dock`）仍可为居中贴底三钮（指挥 / 军务 / 情报，`data-hud-tab`）；窄屏时 `bottom: 104px` 上移避让技能区。
- 补给不占底栏，收进右上「补给」；部队/发展/分点/英雄/采运/战况/台账等在军务/情报 hub 子页与居中抽屉（见 §8.4、`23`）。
- 点位操作条为底部固定动作条，带 `#cc-point-close`；避让 `cc-sketch-foot`，细则见 `25`；首局情境提示见 `27` / §8.6。

## 3. 左上英雄状态卡（英雄 + 等级合并）

- 英雄卡为 `#drill-heading`（`.ic-panel.ic-heading`，由 `DrillUi` 渲染），点击回英雄视角；卡内包含：头像、生命条 + 生命文字（`#hero-health`）、主技能冷却条、英雄名、地图位置，以及预留的 `#hero-level-slot`。
- 战役模式由 `CampaignUi.mount()` 把 `#campaign-level-xp` 节点搬进 `#hero-level-slot`，成为英雄卡的最后一行：
  - 结构：`Lv.N` 徽章 + `· 经验 A/B` + 经验条；
  - 保留 `#campaign-level-xp` ID、`aria-label`/`title` 完整信息（距下一级、技能点）与原有经验计算；
  - 等级/经验行宽度 100%，`padding: 2px 0 0`，无独立绿底卡片边框。
- 战役模式英雄卡宽度为 `var(--cc-left-w)`（184 / ≤900 时 166）；`.ic-heading .ic-vital-line` 改为行内伸缩，生命文字移到生命条右侧，省出卡内高度；`#hero-health` 不换行。
- 演练/随机战：`#campaign-level-xp` 虽已挂在 `#hero-level-slot` 内，但按模式隐藏（随机战不显示战役队伍等级）；仅战役模式应用行内合并样式，演练/随机保持原竖排结构。
- 等级条与血条/守备面板仍共用 `--cc-left-w`，等宽约束沿用 `24` §1。

## 4. 左列（英雄卡下方）

`campaignLayout.hudMarkup()` 中左列 DOM 顺序为 `LEVEL_HUD + HERO_STATUS + VITALS + CONSUMABLES`；`LEVEL_HUD` 挂载后被搬入英雄卡，因此可见顺序为：

1. 英雄状态卡（上方，不在 `.cc-left-stack` 内）
2. 英雄减益 `#campaign-hero-status`（仅异常时出现）
3. 守备/出战/指挥面板 `#cc-vitals`
4. 消耗品 `#cc-consumables`（最下方）

- `.cc-left-stack`：绝对定位，`left: 0; top: 58px`（给合并后变高的英雄卡让位），纵向排列，`gap: 3px`；`≤900px` 或矮横屏时 `top: 108px`。
- 英雄减益：`max-width: var(--cc-left-w)`，`padding: 3px 8px`，圆角 8px；只在中毒/减速等异常时显示，不占常驻高度。
- 守备/指挥面板 `.cc-vitals`：宽度 `var(--cc-left-w)`，`padding: 3px 6px`，圆角 9px；含守备/出战滑条（高 16px）与 2×2 按钮网格（`#cc-mix-open` 兵种、`#cc-follow-btn` 跟随英雄、`#cc-regroup-btn` 集合回城、`#cc-recall-btn` 回城）；按钮最小高 24px、字号 9.5px。**回城在兵力条功能按钮区，不占英雄技能槽。**

## 5. 消耗品栏（当前实现）

- 位置：左列最下方（守备/指挥面板之下），**横向一排**，单格 40px。
- 外层 `.cc-consumables`：纵向承载消耗品行与宝物抽屉；**无“消耗品”标题、无底板、无外框**。
- 行 `.cc-consumables-row`：横向并排，`gap: 6px`。
- 按钮 `.cc-consumable`：宽 **40px**，纵向图标 + 下方名称；`data-consumable="<id>"`。
  - 图标 `.cc-consumable-ico`：**26×26**；
  - 名称 `.cc-consumable-name`：9px，位于图标下方，仅作提示且 `pointer-events: none`；
  - 数量角标 `.cc-consumable-count`：右上角，13px 高，缺省隐藏（`hidden`）。
- 4 个消耗品来自 `MARKET_RULES.items`（回血、攻速、回城、侦察）；空栏仍保留 4 个禁用按钮与图标位置。
- 禁用态只压暗图标与名称（图标 `opacity:.58` + 灰度/亮度，名称变灰），不改变尺寸、不隐藏按钮；hover/active 仅给按钮加淡金底/描边。
- **禁止回退**：不再做成“2×2、与左列同宽、带底板/标题”的旧版；不把消耗品移回等级条/指挥按钮之间。

## 6. 背包（左图标棋盘 + 右所选详情）

### 6.1 大厅「成长 → 装备」

- 大厅成长页签：熟练 / 进修 / **装备** / 槽位强化 / 军功 / 周目；装备页包含“持久背包”区。
- 布局 `.ce-bag-layout`：横向 flex，`gap: 8px`，`align-items: flex-start`。
  - 左 `.ce-bag-board-wrap`（`flex: 1 1 auto; min-width: 0`）内为 `.ce-bag-board`（`#campaign-equip-bag`）：`grid-template-columns: repeat(auto-fill, minmax(52px, 1fr))`，`gap: 4px`；每页 8 件（`createPager(..., { size: 8 })`）。
  - 右 `.ce-bag-side`（`#campaign-equip-detail`）：`flex: 0 0 216px`。
- 图标格 `.ce-bag-tile`：图标 26px、短名 8px（超长省略）、右上阶位徽标；只负责“选中”，选中态金色描边 + 淡金底；**不再在格内放“装备”按钮**。
- 右侧详情：名称/阶位、槽位、属性、战力；动作区为「装备」（已穿戴时不显示）、「加入合成槽」及禁用原因（已穿戴需先卸下 / 已在合成槽 / 合成槽已满 4/4）；下方列出“向上合成”配方与原料状态；合成槽最多 4 格、合成只消耗背包内未装备物品（规则见 `17`）。
- 选择行为：`this.equipSelected` 保存当前选中；未选中时默认选中背包第一件；点击图标格或已穿戴槽位都会刷新右侧详情；换装后旧装备回包并自动选中，已不在背包/槽位的选中项回退。
- 已穿戴物品仍可在右侧查看向上配方，但不能直接加入合成槽。

### 6.2 战斗「军务 → 英雄 → 背包」

- 战斗内“英雄”抽屉的页签为：队伍 / 技能装备 / **背包** / 营地。
- 布局 `.ce-bag-layout.ce-bag-layout--battle`：`gap: 6px`；左 `.ce-bag-board`（`#campaign-bag-list`）固定 3 列、每页 6 件（`size: 6`）；右 `.ce-bag-side`（`#campaign-bag-detail`）`flex-basis: 150px`。图标格最小高 48、图标 22px。
- 右侧详情：名称/阶位、槽位、属性、战力；动作区为「装备」「出售」（仍走既有 `campaign:extension` 链路）；`this.battleBagSelected` 保存选中，切换英雄/阵营/物品离开背包时自动回落。
- 战斗背包同时显示标题（`#campaign-bag-title`，`持久背包 N/上限`）、本局拾取提示（`#campaign-bag-persist-note`）、地上待拾取（`#campaign-drop-actions`）与材料说明（`#campaign-bag-note`）；本局拾取/穿脱/出售在胜利结算后保留、失败不结算（规则见 `17`）。
- 背包为空时左侧显示空态提示；仍保持左棋盘/右详情结构。

### 6.3 窄屏兜底

- `≤640px`：大厅背包 `.ce-bag-layout` 改为上下排布，右侧详情占满宽、棋盘 `minmax(48px, 1fr)`；战斗背包 `.ce-bag-layout--battle` 仍保持左右排布（详情 150px），避免抽屉内详情被压到棋盘下方。

## 7. 实现落点

- `src/ui/game/campaignLayout.js`：`HUD_DOCK`（指挥/军务/情报）、`HUD_MORE`（补给站）、`RES`、`hudMarkup()`、左列顺序与消耗品结构、`#campaign-vault`、`#campaign-level-xp`。
- `src/ui/game/campaign.css`：资源 4×2 网格与断点、左列/英雄卡/守备面板、消耗品横向 40px、背包左右布局与窄屏兜底。
- `src/ui/game/DrillUi.js`：`#drill-heading` 英雄卡、`#hero-level-slot`、`#drill-pause`、`#campaign-camera-follow`、`#map-zoom`。
- `src/ui/game/CampaignUi.js`：挂载时把 `#campaign-level-xp` 搬进 `#hero-level-slot`；HUD 渲染与状态同步。
- `src/ui/game/CampaignExpansionUi.js`：大厅/战斗背包的棋盘、详情、选中状态与合成槽接线。
- `src/ui/game/randomBattle.css`：随机战复用同一套 HUD/背包组件；仅模式差异覆盖（不另建 HUD）。

## 8. 战役模式 V2 草图版式（`html.ic-campaign-mode`）

> 窄屏参考图：`docs/ui-review/narrow-844x390/`（844×390 @2x，由 `scripts/capture-narrow-ui.mjs` 生成）。

### 8.1 左列 `cc-sketch-column`

- `.cc-left-stack.cc-sketch-column`：宽度 `--cc-left-w`（184 / ≤900px 时 166）。
- `.cc-sketch-panel`：守备 `.cc-vitals` + 「消耗品」标签区；玻璃底仅包住守备条，消耗品仍无厚底板。
- 英雄卡在列外上方（`DrillUi` `#drill-heading`）；等级条挂 `#hero-level-slot` 规则不变（§3）。

### 8.2 底中 `cc-sketch-foot`

- `#campaign-sketch-foot`：底中横排，`bottom: var(--cc-foot-rise)`，两侧留白 `--cc-foot-pad-x`（避让左右技能/摇杆）。
- 左段 `cc-sketch-gear-inline`：战役装备槽（由原悬浮位迁入底中）；右段 `#campaign-dock.cc-sketch-dock`：指挥 / 军务 / 情报。
- 演练模式隐藏右侧竖条 `.ic-funcs`、肖像等；技能团仍在 `ic-safe` 右下角（见 `campaign.css` `ic-equip` 定位）。

### 8.3 右上 `cc-minimap-rail`

- `#campaign-minimap-rail`：横排 flex，`#cc-recall-top` + `.cc-minimap`；回城不在守备 2×2 内重复占技能槽。
- 关卡目标 `.cc-mission` 仍在该列下方，与资源网格、镜头工具、暂停/补给并列顶部层。

### 8.4 抽屉与浮层

- `#campaign-drawer`：屏幕**水平居中**窄卡（约 380px），非贴底全宽；遮罩点击收起（`CampaignUi`）；子页内 Hub 卡片进部队/发展/台账等。
- `#cc-mix-modal`：兵种配比 **居中浮层**（约 400px），非抽屉内嵌满屏。
- 目标卡 `#campaign-target-card`、点位条 `#cc-point-menu`：底中胶囊条，避开 `cc-sketch-foot`；点位带右上角 `#cc-point-close`。
- 金库 `#campaign-vault-pop`：双栏 `cc-vault-bodies`（§2.1）；Esc 与遮罩关闭顺序见 `CampaignUi.handleHudEscape`。

### 8.5 长按释义 `v2Tooltip.js`

- 战役 HUD 安装 `installV2Tooltips`：资源 `.cc-pill`、装备槽、兵种格、指挥目标钮、技能等长按/按住显示浮动释义（不替代 `title` 无障碍完整句）。
- 顶栏资源 `pointer-events: auto`，与抽屉遮罩分层（`.cc-top` z-index）。

### 8.6 事件提醒与专注退让

- 王城遇袭：`#campaign-home-alarm`（`.cc-alarm-banner` 胶囊）+ `#campaign-alarm-edge` 边缘暗红。
- 首局引导：`#campaign-guide` 内 `.cc-coach`、`.cc-guide-ring`（V2 玻璃金边材质）。
- 情境提示 `#campaign-context-tip`：玻璃底板，`bottom` 抬升避让底栏。现行 `contextTips.js` 只产出引导说明，不带 `tone` 字段。
- **专注退让**：当 `ic-safe` 内技能 `.is-aiming` 时，弱化并停用左上英雄卡、左列、资源、小地图轨、目标卡、补给钮、指挥坞及其可点子节点；**不**弱化摇杆与技能团，便于瞄准施法。

### 8.7 结算壳（与 HUD 同文档索引）

- `#campaign-result` / 随机 `#random-result`：全屏压暗、`cc-result-crest`、摘要卡错峰、`#campaign-result-skip` 跳过仪式；详动效见 `docs/ui-review/redesign-v2/spec/03-动效与转场规范.md`。

### 8.8 实现落点（V2 增量）

- `src/ui/game/ui-v2-tokens.css`：圆角、玻璃、胶囊、按钮分级令牌。
- `src/ui/game/campaignLayout.js`：`cc-sketch-*`、`cc-minimap-rail`、`cc-vault-bodies`、点位关闭钮、结算 skip/crest。
- `src/ui/game/campaign.css`：§1301 起草图版式、退让态、alarm/coach/context。
- `src/ui/game/CampaignUi.js`：`handleHudEscape`、遮罩收起、`installV2Tooltips`、`closePointMenu`。
- `src/ui/game/v2Tooltip.js`：释义浮层。
- 自测：`tests/self-test-v2-drawer-ui.mjs`、`self-test-v2-esc-overlay.mjs`、`self-test-v2-focus-alarm.mjs`。
