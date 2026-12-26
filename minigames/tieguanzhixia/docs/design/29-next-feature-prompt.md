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
5. **二阶进阶（全队）**：`unit-upgrade-1 老兵 → unit-upgrade-2 精锐`，两段都在主城 3 级解锁，已在场单位即时生效。信息卡、战场名牌、兵种面板兵牌与详情都会显示阶位。
6. **skill3 技能链路已通**：7 名英雄都有专属技能。对外叫专属技能，「大招」只作角标。队伍 6 级解锁，充能满 100 才能放。
7. **V1.1 人族兵种已落地（两批）**：长枪/教士/投石车 + 骑士/民兵/斥候/破城锤/工程师；三名新英雄、局内宝物。民兵走工人征召（**至少保留 1 名工人**）；斥候 `visionBonus` + `detectStealth` 接口；工程师 `repair` 已接主循环，`mineLayer`/`trapDisarm` 预留。
8. **护送目标（escort）**：战役第 10 关；`world.escort` 辎重车、贴近才前进、抵达关隘判胜；自测 `tests/self-test-v1-escort.mjs`。
9. **突围目标（evacuate）**：战役第 11 关；撤至商路遗迹、`capturePresence` 判胜；王城陷落 150 秒限时；自测 `tests/self-test-v1-evacuate.mjs`。
10. **坚守关波次**：`spawnEnemy` 来袭波次满编时挤占守军/短时超限，避免第三波卡死；自测 `tests/self-test-survive-waves.mjs`。
11. **英雄试炼（trial）**：战役第 12 关；编制 3、禁招兵，击败遗迹试炼教官；自测 `tests/self-test-v1-trial.mjs`。
12. **火法/术士进阶**：军备精研解锁烈焰学院/咒术尖塔；火法落地火区、术士腐咒 DoT；自测 `tests/self-test-v1-magic-units.mjs`。
13. **工程师布雷/拆陷阱**：`world.fieldTraps`、第 10 关关隘外地雷阵；自测 `tests/self-test-v1-engineer-traps.mjs`。
14. **V1.5 对战图池 / AI 性格**：`randomBattleMapPool.js` 十类图 + 六地貌；大厅可选地图/地貌/敌方性格；敌方营寨挂 `personality` 影响守备、波次与出兵表；自测 `tests/self-test-v1-map-pool.mjs`、`tests/self-test-v1-ai-personality.mjs`。

### 三、本轮优先范围（先复核现状，再补缺口；不要凭文档/配置推断）

> 方法要求：先读运行时接线与 UI 代码确认真实现状，再动手；结论必须能在源码中指到具体文件/行。下列每一项都先给「现状核查结论 + 可执行方案 + 代码 + 自测验收清单」，不要只给理论建议。

#### 1. 专属技能（skill3）

现行口径：三槽都是该英雄主动技能；第三槽对外叫专属技能，「大招」只作角标。解锁与充能已落地。后续只修缺陷，不另起一套大招体系。

#### 2. 单兵进阶与外观标识（路线图 §5.1）

- 现行是**全队**二阶进阶。信息卡、战场名牌、兵种面板兵牌与详情已显示老兵/精锐。单个兵种独立进阶线仍未做，若要做需先拍板。
- 复用既有装备/宝物/消耗品三套体系时不要混（局内消耗品 `world.consumables`、局内宝物 `world.roster.treasures`、持久装备 `roster.inventory` + `entries[hero].equipment` 三槽，三者勿混）。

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

14. **V4+ 图鉴/周常 UI**：主菜单「图鉴 · 周常」（`MetaContainersUi.js`）；全局 `metaGlobal.codex/weekly`；战役胜利 `settleRoster` 写关卡/英雄/兵种；周常 `weeklyChallengePayload` 固定种子开局、胜利 `computeWeeklyScore` 刷本周最高；自测 `tests/self-test-v4-meta-containers.mjs`。
15. **阵营机制补全（2026-12-25）**：林间荆棘护卫树甲回血（`tickWoodlandBark`）、浓雾关/夜雾密林隐身加速；熔岩巨兽 `magma-beast`（攻城坊解锁、火焰吐息）；亡骨收尸按价值转金。自测分别扩在 `self-test-v3-wildwood.mjs`、`self-test-v35-magma-empire.mjs`、`self-test-v25-bone-legion.mjs`。
16. **招魂经济 / 标签 AI / 兵法 / 缺图提示词（2026-12-25）**：亡骨掘墓工改收尸转化金木石粮，墓场滴漏；标签 AI 补攻城优先建筑、斥候巡逻、挡线不离站；天赋第四线「兵法」6 节点。缺图提示词见 `docs/design/31-faction-art-prompts.md`。地图工坊与赛季榜仍搁置。

### 六、其它待办长线（本轮不做，仅备忘）

地图工坊雏形、赛季榜 UI、各阵营建筑换皮、月亮井/墓场专属建筑。路线图见 `docs/design/15-version-roadmap-and-content.md`。
