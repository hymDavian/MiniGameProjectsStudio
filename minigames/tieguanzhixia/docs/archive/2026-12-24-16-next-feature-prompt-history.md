# 《铁冠之下》后续功能推进提示词（新对话粘贴用）

> 把下面「提示词正文」整段复制到新对话即可。本文件只做交接，不替代运行时代码；开工前仍以源码现状为准。

## 提示词正文

继续迭代子游戏《铁冠之下》（H5 指标式 RTS），目录 `G:\MyProjects\agent-work\MiniGameProjects\minigames\tieguanzhixia\`。先读根目录 `G:\MyProjects\agent-work\MiniGameProjects\minigames\AGENTS.md` 并严格遵守：一次只改本子游戏，业务改动只进 `minigames/tieguanzhixia/`，平台能力走 `shared/platform`，不要顺手改其它子游戏、总策划文档或公共库。

### 一、项目定位与运行约束

- 手机横屏、指标式指挥 RTS，不做框选编队与逐兵微操；战役 + 随机对战共用兵种/建筑/英雄/科技/中立规则。
- 技术栈：原生 ESM + three.js + Vite；自测命令 `npm test`（runner `tests/run-self-tests.mjs`，自动拾取 `tests/self-test-*.mjs`，无需手工登记）；单脚本 `node tests/self-test-<name>.mjs`。Windows 环境，Bash 不可用，只用 PowerShell。
- 自测环境样板：fake localStorage（内存 Map）、`window.__PM_PROJECT_CONFIGS__` 注入 `src/runtime/project-meta.json` 与 `src/config/battle.json`、`globalThis.dispatchEvent=()=>true`；`deriveSceneMap(...)` 造 `CAMP_MAP`；进度对象经 `normalizeMeta({},['iron-crown'])`。

### 二、已完成基线（不要重做、不要推翻重接）

以下已落地并全量回归通过，开工前先读对应源码确认，勿重复实现：

1. **战报事件流**：战役击杀、己方阵亡（工人走 `recordWorkerLoss` 不重复记）、英雄倒地/复活已接入 `world.log`，口径对齐随机战；带 `mode==='campaign'` 保护。自测 `tests/self-test-battle-log.mjs`。
2. **克制矩阵建筑口径**：友军单位/英雄/敌军拆建筑、随机战 `hitStructure` 都走共享 `combatMultiplier`；现有普通/穿刺/魔法敌兵对建筑倍率恒为 1，不动固定种子基线。自测 `tests/self-test-counter-building.mjs`。
3. **兵种标签展示**：`src/config/shared/combat.js` 提供 `roleLabel/formationLabel/behaviorLabel`；目标信息卡带出角色·行为行，兵种面板带队形·行为标签；战役/随机战共享 HUD。自测 `tests/self-test-unit-tags.mjs`。
4. **测试夹具**：`src/systems/testFixture.js` 全解锁满配 + 只读快照，主菜单「功能验证」入口，已接入只读契约。
5. **二阶进阶（全队）**：`unit-upgrade-1 老兵 → unit-upgrade-2 精锐`，主城 3/5 级门槛，已在场单位即时生效。
6. **skill3 技能链路已通**：6 名英雄配置了 skill3（iron-quake / thorn-trap / flame-storm / lancer-sweep），施法、冷却槽 `cooldowns[2]`、命中统计、瞄准 `skillAim` 槽位、UI 按钮 `drill-skill3` + 快捷键 U 均已接线；registry 校验 skill3.kind 合法性。

### 三、本轮优先范围（先复核现状，再补缺口；不要凭文档/配置推断）

> 方法要求：先读运行时接线与 UI 代码确认真实现状，再动手；结论必须能在源码中指到具体文件/行。下列每一项都先给「现状核查结论 + 可执行方案 + 代码 + 自测验收清单」，不要只给理论建议。

#### 1. 大招体系深化（对应路线图 §6.1「主主动 + 副技能 + 专属技 + 被动/光环 + 大招」，对标 6 级大招）

先核查并回答：当前 skill3 是否就是规划里的「大招」，是否混装了「专属技」；现状缺口可能在：

- **等级/科技解锁门槛**：现配置即视为可用，无解锁条件。确认是否需要按英雄等级 / 主城等级 / 科技节点解锁大招（未解锁时 UI 隐藏或置灰，与 `unlock` 既有口径一致）。
- **能量/充能槽**：现状纯冷却，无能量积累。确认规划是否要大招充能槽（参战/命中/受击充能，满了才放），若要则补槽位读数、UI 充能条与自测。
- **大招强化阶位 / 被动光环位**：技能结构里的「被动/光环」是否落地；大招是否有可升级阶位。
- **信息标识**：大招在目标信息卡、兵种/英雄面板、按钮上的定位文案与图标标识是否齐全。

注意：改动不能破坏现有 skill3 施法/冷却/统计链路；未确认要做能量槽前，不要先造一套充能数值。

#### 2. 单兵进阶与外观标识（路线图 §5.1）

- 现状是**全队**二阶进阶；核查是否需要单个兵种的进阶线（独立阶位、属性分段、跨局熟练星级）。
- 进阶外观/标识变化：兵牌、血条/边框、信息卡上的阶位标识是否展示；复用既有装备/宝物/消耗品三套体系时不要混（局内消耗品 `world.consumables`、局内宝物 `world.roster.treasures`、持久装备 `roster.inventory` + `entries[hero].equipment` 三槽，三者勿混）。

#### 3. 标签 AI 驱动（高风险，单独立项评估，勿在本轮擅改索敌/走位）

- `behavior`（hold-line/flank/skirmish/support/siege/scout/work）目前仅 flank 在 `pickUnitTarget` 的 regroup 分支被读；`formation`（front/center/back）AI 完全未读。现有单位距离由兵种射程、能力字段（heal/support/splash/worker）驱动。
- 若要让标签真正影响 AI（风筝拉距、顶线、阵型站位槽位），需先出站位槽位与行为分支设计，评估对固定种子基线的影响，再小步落地并跑全量回归。

### 四、口径与坑位（务必遵守）

- 随机战 `randomBattle.js` 自己的 kill/loss/建筑伤害链路不要被战役改动污染；战役日志/加成判断带 `world.mode==='campaign'` 保护。
- 固定种子基线：现有对局会出现的攻击×护甲组合倍率维持 1.0，新增克制/加成格子只作用于新组合。
- 平台广告/存档/排行/成就只走 `shared/platform` 公共接口；`capability_unavailable` 时业务隐藏对应按钮，不另写一套支付/分享。激励视频只有 `ok/success` 为 true 才发奖。
- 新自测必须复用真实 `createCampaignWorld` 世界叠加夹具，不要另造平行世界；预置金额会被雇佣/训练扣费，断言阈值留余量；兵种种类含雇佣兵且 kind 可能同名，断言用子集包含而非精确条数。
- 每完成一批：先跑对应单脚本至全绿，再跑 `npm test` 全量回归，要求 0 失败再交付。

### 五、交付清单（每项都给）

1. 现状核查结论（文件 + 行号 + 真实行为，区分配置存在与运行时生效）。
2. 可执行方案与改动代码。
3. 新增/更新的自测脚本与断言口径。
4. 全量回归结果（脚本数、失败数）。
5. 未做项与风险标注，列出需要我拍板的开放选择。

### 六、其它待办长线（本轮不做，仅备忘）

计策/支援技能栏扩展、物品栏扩容、天赋第四线「兵法」、图鉴/周常/赛季容器、对战图池与 AI 性格、后续新阵营（荒野氏族 → 亡骨 → 森林 → 熔岩）。路线图见 `docs/design/15-version-roadmap-and-content.md`。
