# 窄屏 UI 审查（844×390 @2x）

生成时间：2026-12-25T10:27:44.056Z

本目录为 **《铁冠之下》**（暂定名）在 **横屏窄屏**（逻辑宽 844px、高 390px，设备像素比 2×）下的界面截屏，用于评估功能堆叠后的 **布局密度、字号可读性、单手/双手触点** 与 **抽屉/叠层** 是否挡视野。

**本次自动化已尽量覆盖**：主流程大厅、战斗中 HUD 与抽屉、补给轨、金库、科技树、宝物条、**分点底部工事条**、**目标信息卡**、**战役/随机结算页**。  
**刻意未纳入产品化**（与当前版本范围一致）：地图工坊、赛季排行榜、**周常挑战分页**（图鉴仍保留作收集向 UI 参考）。

---

## 游戏定位与一局怎么玩

副标题：**你当英雄，AI 当城主**——英雄 RPG（角色扮演）+ **指标式经营** 的手机 RTS（即时战略）。

| 层 | 谁在操作 | 玩家做什么 | 频率感 |
| --- | --- | --- | --- |
| **玩家层** | 你本人 | 操控**唯一出战英雄**：走位、普攻/技能、吃药、回城、点选地图目标 | 全程，操作最密 |
| **意图层** | 你 + HUD 面板 | 改 **编制额度**（守备/机动）、兵种优先级、发展纲领、进攻/驻守/跟随/回城等 **机动指令**、分点指标 | 约每分钟数次 |
| **执行层** | **城主 AI** | 派工采集、入库、建造、科技、训练、分兵驻守与投资分基地 | 全自动 |

硬约定：

1. 你不能对 **单个兵、单座建筑、单个科技节点** 下微观命令，只能调 **指标与方向**。
2. AI **绝不** 代你操作当前出战英雄，也不替你点地图行军——地上只认你下的令与英雄肉身。

### 模式结构

- **战役**：章节关卡（选关、英雄/圣物/天赋/成长/档案/商店/系统），每关有明确 **胜利目标**（摧毁指定建筑、占矿守点、坚守波次、试炼、撤离、工事等），通关给战勋与局外成长。
- **随机对战**：大厅用 Chips 选敌方营数、地图 archetype（地形模版）、节奏、资源、胜负规则、AI 性格等，单局地图与阵营组合按种子生成；胜负多为 **拆光敌方建筑** 或规则变体（守城、波次、资源领先等）。
- **练习场**：无战役压力，熟悉摇杆与技能，可进暂停/设置。
- **图鉴**（局外）：五族单位/英雄收集展示；**周常** 入口在图鉴内但 **本产品化暂缓**，截屏只保留图鉴页。

### 经济与世界（和 UI 的关系）

金、木等必须由 **工人真实背回王城** 才入库，不是按时间凭空涨。外矿要先 **占领** 再采；地图上有桥、浅滩、关隘、林场等 **分点**，已在己方占领的分点旁可用 **底部工事条** 做分点专属建设/调兵。点选敌方建筑或单位会弹出 **目标信息卡**，可读血量、攻防类型、克制与战术标记。

一局结束（战役或随机）会进入 **结算页**：用时、击杀、训练、王城剩余、改指标次数、战勋等；战役额外有 **战报分页**（真实事件流水，翻页阅读），对应设计的「城主工作日报」留存点。

更完整设计见 `docs/design/01-game-design.md`，现行规则以 `campaign.md` 与 `src/config/` 为准。

---

## 截屏说明（按玩家路径）

### 局外 · 主菜单与 meta

#### [01-main-menu.png](./01-main-menu.png)

**功用**：游戏首屏。顶/侧 **阵营条** 决定当前出战种族皮肤与战役进度绑定；主按钮进入 **战役大厅**、**随机对战**、**练习场**；开发/验收用 **功能验证关** 入口也在此。  
**窄屏关注**：模式按钮与阵营信息是否同屏可读、误触率；横屏下安全区是否挤占标题。

#### [02-meta-codex.png](./02-meta-codex.png)

**功用**：主菜单「图鉴」全屏层。**五族** 单位/英雄解锁与收集展示（只读进度，不改战斗数值）。  
**说明**：**周常** 分页 intentionally 未截（功能暂缓）。  
**窄屏关注**：分页 Tab 与长列表在 390px 高度下的滚动与关闭键可达性。

### 战役大厅（局外成长）

#### [04-hall-levels.png](./04-hall-levels.png)

**功用**：战役 **选关**——关卡列表、brief、解锁状态；从这里开局进地图。  
**窄屏关注**：关卡卡密度与「开始」是否被手指遮挡。

#### 05-hall-*.png（hero / relic / talent / growth / archive / shop / system）

**功用**：同一 **战役大厅** 壳下的分页——

| 截屏 | 作用 |
| --- | --- |
| [05-hall-hero.png](./05-hall-hero.png) | 英雄名册：出战选择、等级、技能概览 |
| [05-hall-relic.png](./05-hall-relic.png) | 圣物装配，局外战力倾向 |
| [05-hall-talent.png](./05-hall-talent.png) | 天赋树/点数分配 |
| [05-hall-growth.png](./05-hall-growth.png) | 成长汇总、 mastery 等长线进度 |
| [05-hall-archive.png](./05-hall-archive.png) | 档案/剧情或关卡记录类只读信息 |
| [05-hall-shop.png](./05-hall-shop.png) | 消耗战勋或资源的局外商店 |
| [05-hall-system.png](./05-hall-system.png) | 音量、操作与其它系统项 |

**窄屏关注**：大厅 Tab 数量多，需在窄宽下仍能做 **横向 Tab 扫读**；各页表单勿超出一屏导致找不到「关闭」。

### 随机对战

#### [06-random-hall.png](./06-random-hall.png)

**功用**：随机局 **脸谱配置**——敌方/友军 **营数**、地图类型、生物群系、节奏、起手资源、胜负规则、敌方 AI 性格等，底部摘要一行复读当前组合。  
**窄屏关注**：Chips 换行是否过高挤占「开始对战」；摘要字号。

#### [06b-random-battle-hud.png](./06b-random-battle-hud.png)

**功用**：随机局 **默认战斗 HUD**（与战役共用大部分战役 UI 壳，根节点带 `rb-mode`）。可见顶栏资源、目标简述、底部 **指挥 Dock**、小地图/镜头区。  
**窄屏关注**：随机模式隐藏了战役专属钮（如撤军）后，剩余控件是否仍对称。

#### [31-random-result.png](./31-random-result.png)

**功用**：随机局 **结算叠层**（`#random-result`）。展示胜/负标题、本局种子、用时、击杀、拆楼进度、王城血量百分比、地图/性格摘要等；可 **再来一局** 或 **回菜单**。  
**窄屏关注**：长摘要是否换行挡按钮；与战役结算信息密度对比。

### 练习场

#### [07-drill-battle.png](./07-drill-battle.png)

**功用**：无胜负压力的 **操作沙盒**，验证摇杆、技能环与基础 HUD。  
#### [08-drill-pause.png](./08-drill-pause.png)

**功用**：练习场 **暂停菜单**——继续、回主菜单、可跳战役/随机大厅或系统（与 Drill 导航一致）。

### 功能验证关（第 6 关「双线」夹具）

以下多张图均在 **测试夹具** 中拍摄：真实战役逻辑 + 全解锁预置（资源、科技、宝物等），关卡为 **第 6 关**——前哨与主寨分线、木桥/浅滩、北矿南林场，专门用来压测 **分点工事** 与多抽屉。

#### [09-battle-hud-default.png](./09-battle-hud-default.png)

**功用**：进图后 **默认 HUD**：画布占最大面积；顶为资源与目标条；底为 **指挥 / 军务 / 情报** 三 Dock；右侧补给入口等。  
**窄屏关注**：390px 高下画布是否过矮；Dock 是否挡摇杆区。

### 底部抽屉（指标与情报）

打开方式：点底部 **指挥 / 军务 / 情报**；部分子页从 **Hub 卡片** 再进一层。

| 截屏 | 功用与玩法关系 |
| --- | --- |
| [10-drawer-order.png](./10-drawer-order.png) | **指挥**：跟随/进攻/驻守/回城等 **机动指令**、目标选择与国王令；你改的是 AI 执行方向 |
| [11-drawer-army.png](./11-drawer-army.png) | **部队**：守备 vs 机动 **编制滑块**、招兵、训练队列；AI 按额度补兵 |
| 11b | **兵种配比** 弹层（若本页有 mix 控件）：细化各兵种优先级 |
| [12-drawer-dev.png](./12-drawer-dev.png) | **发展**：科技纲领、城建队列入口；与城主 AI 建造/研究挂钩 |
| [13-drawer-posts.png](./13-drawer-posts.png) | **分点**：各矿/林场/关隘的守备额度与建设倾向（指标，非单兵微操） |
| [14-drawer-facilities-hub.png](./14-drawer-facilities-hub.png) | **设施** Hub：箭塔、市场等投资的入口聚合 |
| [15-drawer-hero.png](./15-drawer-hero.png) | **英雄/队伍**：装备、技能、非出战英雄岗位（带队官由 AI 执行） |
| [16-drawer-work.png](./16-drawer-work.png) | **采运**：工人与资源流状态（验证经济是否「真采集」） |
| [17-drawer-field.png](./17-drawer-field.png) | **战况**：前线交战、拆除进度等现场摘要 |
| [18-drawer-ledger.png](./18-drawer-ledger.png) | **台账**：对局内 **事件/决策** 记账，辅助复盘（非结算战报分页，但同源 `world.log` 思路） |

**窄屏关注**：抽屉高度 `max-height` 与 Hub 双列卡片在窄宽下是否需改为单列；关闭把手是否拇指可达。

### 补给轨、金库、科技、宝物

| 截屏 | 功用 |
| --- | --- |
| [19-supply-rail.png](./19-supply-rail.png) | 右上 **更多** 展开后的 **补给轨**：计策、补给站等快捷入口 |
| [20-stratagem.png](./20-stratagem.png) | **计策栏**：一次性战术技能（冷却/消耗可见） |
| [21-supply-market.png](./21-supply-market.png) | **补给站/商店**：局内购买消耗品或应急资源 |
| [22-vault-gold.png](./22-vault-gold.png) | **英雄金库 · 金币页**：英雄身上携带金与发包给城主的交互 |
| [23-vault-reserve.png](./23-vault-reserve.png) | **城主储备**：转入/转出与 AI 可用国库的边界展示 |
| [24-tech-tree.png](./24-tech-tree.png) | **科技树** 完整节点图（发展抽屉内 Chip 切入） |
| [25-treasure-drawer.png](./25-treasure-drawer.png) | **本局宝物** 横滑抽屉：战斗内被动加成列表 |

### 对局中叠开大厅

**说明**：当前 `CampaignUi.render` 在 `playing` / `paused` 时会 **强制关闭** 战役大厅（`inBattle && hallOpen` 分支），因此 **对局内无法** 与主菜单一样叠开选关/天赋大厅；局外入口见上文 **04 / 05-hall-***。若未来允许「暂停时进大厅」，需单独评 UI 与 27 工事条、底部 Dock 的 z-index。

### 分点工事条 · 目标卡 · 结算（本轮新增重点）

#### [27-point-menu.png](./27-point-menu.png)

**功用**：`#cc-point-menu` **底部固定工事条**。英雄站在 **己方已占领** 的矿点/林场/关隘等 **≤约 220 世界单位** 内，点 **交互** 开合。  
**能做什么**：仅该点位允许的动作——分点驻防召回、分点专属建造（左右列工事卡）、随机局分点箭塔等；**中立点** 不弹条（靠占领进度自动推进）。  
**玩法意义**：把「分基地投资」压成 **地图上的点位决策**，避免全图 micro。  
**窄屏关注**：条宽 `min(480px, 100vw-28px)`、底边距与 Dock 是否重叠；工事双列是否需纵向滚动。

#### [28-target-card.png](./28-target-card.png)

**功用**：`#campaign-target-card` **目标信息卡**。点击画布上 **可见** 的敌方建筑/单位（或自测发 `target:inspect`）弹出。  
**展示**：名称、血量、攻/防类型、克制提示、角色/阵型标签、掉落或拆毁收益简述。  
**操作**：**进攻 / 集火 / 绕开** 等战术标记会写入 AI 机动逻辑（与指挥抽屉目标一致）。  
**窄屏关注**：卡片区是否挡中央战场；三按钮在窄宽下是否可点。

#### [29-campaign-result-defeat.png](./29-campaign-result-defeat.png)

**功用**：战役 **失败结算**（`#campaign-result`）。典型入口：部队抽屉 **撤军结算**。  
**内容**：失败原因、用时/击杀/训练、王城剩余、改指标与国王令次数、战勋、局外成长摘要；下方 **战报分页** 为 `world.log` 真实事件（每页 3 条）。  
**按钮**：下一关（未解锁则灰）、再来一次、返回大厅。

#### [30-campaign-result-victory.png](./30-campaign-result-victory.png)

**功用**：战役 **胜利结算**——本关目标完成（夹具中为目标建筑被摧毁）后 `campaign:settled` 弹出。  
**与失败差异**：标题/战勋/解锁下一关可用态；战报同样可翻页复盘 **城主 AI** 本局行为。

---

## 快速索引表（自动生成）

| 文件 | 一句话 |
| --- | --- |
| [01-main-menu.png](./01-main-menu.png) | 主菜单（阵营条 + 模式入口） |
| [02-meta-codex.png](./02-meta-codex.png) | 图鉴分页（五族收集） |
| [04-hall-levels.png](./04-hall-levels.png) | 战役大厅 · 选关 |
| [05-hall-hero.png](./05-hall-hero.png) | 战役大厅 · hero |
| [05-hall-relic.png](./05-hall-relic.png) | 战役大厅 · relic |
| [05-hall-talent.png](./05-hall-talent.png) | 战役大厅 · talent |
| [05-hall-growth.png](./05-hall-growth.png) | 战役大厅 · growth |
| [05-hall-archive.png](./05-hall-archive.png) | 战役大厅 · archive |
| [05-hall-shop.png](./05-hall-shop.png) | 战役大厅 · shop |
| [05-hall-system.png](./05-hall-system.png) | 战役大厅 · system |
| [06-random-hall.png](./06-random-hall.png) | 随机对战大厅（选项 Chips） |
| [06b-random-battle-hud.png](./06b-random-battle-hud.png) | 随机对战 · 战斗中 HUD（默认） |
| [07-drill-battle.png](./07-drill-battle.png) | 练习场 · 战斗 HUD |
| [08-drill-pause.png](./08-drill-pause.png) | 练习场 · 暂停与设置 |
| [09-battle-hud-default.png](./09-battle-hud-default.png) | 功能验证关 · 默认战斗 HUD |
| [10-drawer-order.png](./10-drawer-order.png) | 抽屉 · 指挥 |
| [11-drawer-army.png](./11-drawer-army.png) | 军务 · 部队（招兵/配比） |
| [12-drawer-dev.png](./12-drawer-dev.png) | 军务 · 发展（科技/纲领） |
| [13-drawer-posts.png](./13-drawer-posts.png) | 军务 · 分点 |
| [14-drawer-facilities-hub.png](./14-drawer-facilities-hub.png) | 军务 · 设施入口 |
| [15-drawer-hero.png](./15-drawer-hero.png) | 军务 · 英雄/队伍 |
| [16-drawer-work.png](./16-drawer-work.png) | 情报 · 采运 |
| [17-drawer-field.png](./17-drawer-field.png) | 情报 · 战况 |
| [18-drawer-ledger.png](./18-drawer-ledger.png) | 情报 · 台账 |
| [19-supply-rail.png](./19-supply-rail.png) | 右上角补给轨（计策/补给站） |
| [20-stratagem.png](./20-stratagem.png) | 计策栏 |
| [21-supply-market.png](./21-supply-market.png) | 补给站 / 商店 |
| [22-vault-gold.png](./22-vault-gold.png) | 金库与储备 · 同屏 |
| [23-vault-reserve.png](./23-vault-reserve.png) | 金库与储备 · 城主储备列 |
| [24-tech-tree.png](./24-tech-tree.png) | 发展 · 科技树 |
| [25-treasure-drawer.png](./25-treasure-drawer.png) | 本局宝物抽屉 |
| [27-point-menu.png](./27-point-menu.png) | 分点底部工事条（己方矿点） |
| [28-target-card.png](./28-target-card.png) | 目标信息卡（敌军前哨） |
| [29-campaign-result-defeat.png](./29-campaign-result-defeat.png) | 战役结算 · 失败（撤军） |
| [30-campaign-result-victory.png](./30-campaign-result-victory.png) | 战役结算 · 胜利（摧毁主寨） |
| [31-random-result.png](./31-random-result.png) | 随机对战结算 · 胜利 |

---

## 如何复现截屏

在子游戏目录：

```powershell
$env:PLAYWRIGHT_PATH = "C:\Users\60175\AppData\Local\npm-cache\_npx\f0a362733743bae2\node_modules\playwright"
node scripts/capture-narrow-ui.mjs
```

需本地 Vite + Chromium；脚本会起 `127.0.0.1:5193` 并写入本目录 PNG 与本文件。
