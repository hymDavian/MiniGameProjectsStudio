# 目标系统迭代：现状进度与新对话交接

- 文档标识：OBJECTIVE-PROGRESS
- 配套规则与总清单：`docs/objective-system-todo.md`
- 流程契约版本：1.0
- 本次交接修订：17（S08 completed）
- 领域契约状态：已冻结（D01～D12 见总清单 §5；S02/S03/S04/S05/S06 所需规则已闭合；S07.1/S07.2/S07.3 细化危险支线、7～9 层、终章结算与无尽入口，不改状态归属/凭据键/旧档边界；S08 完成综合回归与节奏收口，未改契约）
- 当前执行单元：无（本批 S01～S08 收口）
- 最近完成单元：S08（综合回归与节奏收口）
- 下一建议单元：无；不自动发布
- 全批状态：S02.1～S02.4、S03、S04、S05、S06、S07.1、S07.2、S07.3 与 S08 完成并有当前源码验证

> 新对话先读本文件与总清单，再核对指定阶段和相关源码。本文记录真实结果，不把设计意图、建议文件名、测试计划写成已实现。文档状态和阶段编号以总清单约定为准。

## 1. 一分钟恢复上下文

1. 用户已确认 `docs/gameplay-guidance-design.md` 的玩法方向：主线、每层仪式、随机可选支线、渐进式引导；其后明确将可行走新营地及配套 UI 纳入本批范围。
2. S01 已完成 D01～D12 定稿；S02.1 已落地区域上下文、`profile.quest` 迁移、`run.quests` 骨架、独立 `questRng`、事实去重与保存结果。
3. S02.2 已落地 `run.interactables[]`、`requestInteract` 单入口、优先级选择、视线/距离/面板/区域防重和 `interact.committed` 事实；当前 `F` 与触屏交互按钮共用同一输入动作，世界点击走 `worldClick`。
4. S03 已把 `scaffold_echo` 从游戏生成路径移除，替换为第 1 层正式主线：点亮两座引路火盆 → 击败守门者 → 在 Boss 房取回回响残片。主线对象、支线、`commitFloorClear`、开门/解锁和 HUD 已接真实入口。
5. 第 1 层自动接取“清剿令”轻量支线；奖励金币 + 治疗药水，满药水进入 pending；支线凭据按层稳定，刷新/重进同层不重复发奖。
6. S04 已将原服务面板升级为独立可行走 3D 营地：`area='camp'`、固定 22×15 营地地图/碰撞/七个站点、独立角色/相机/和平更新与营地 HUD；五类服务仍复用原营地面板。`J` 是攻击，`F` 交互，`O` 目标面板，`B` 在地牢挂起并回营。
7. 第 10 层起保持 `legacy` 通关路径；旧档 `maxDepth>1` 仍可进入深层，不补发历史首通。S03 当时只覆盖第 1 层，S05 扩展到第 1～6 层与八种基础支线，S07.2 已扩到第 1～9 层、锚点/尖塔与终章；无尽仍在 S07.3。
8. 当前没有本批正在运行的生成、构建或自测任务；不要因旧会话任务通知重复启动调查/生成。
9. S05 已完成：第 1～6 层固定章节/Boss/仪式与章末三烬印、SID01～SID08 八种支线、每层两项/首个轻量自动接取/最多两项并行、晚接回填、放弃重接、失效替换、满包/满药水、保存失败、HUD/面板同源与余烬链均已接真实入口。平台检查通过；`s05.sid.flow3` 42/42、`s05.chapter.flow3` 59/59、`s05.reward.flow4` 36/36、`s05.echo.flow2` 22/22、`s05.domain.evidence4` 8/8（领域 80 断言 0 失败、120 个种子样本 0 失败），page/script error 0；详见 §6.10。
10. S06 已完成：首次提示/余烬之声调度与一次性 seenHints、章节节点/三烬印槽/奖励预览、任务分类与待领取反馈、回响录分页与返回、营地推荐、死亡建议、刷新保持与 844×390 安全区均已接真实入口。最终源码 `source_sha 以最终平台证据台账为准` 的 `s06.flow.17` 通过 78/78 断言，page_errors=0、script_errors=0；领域回归 94 assertions/0 failures；详见 §6.11。
11. S07.1 已完成：SID09～SID16 八种危险/高阶支线、第 4 层起 35% 第三危险槽、SID11 90 秒/SID14 Boss 交战 120 秒/SID13 两次援军失败、危险 UI 与失败无惩罚均已接真实入口。最终源码 `source_sha=2cbc250197c9894d9e7a134d98dc8f49f42b71962ab0881725a0dd0dcf91e334` 的 `s07.1.danger.flow` 49/49 通过，page/script error 0；领域回归 102/0；详见 §6.12。
12. S07.2 已完成：覆盖表扩到第 1～9 层；7～8 层三座烬印锚点、9 层三座裂隙尖塔；终章“回响之影”有独立 Boss 数据、四技能、幽灵材质与专属回声。8/9 层章节奖励延迟到 S07.3（`rewardDeferred`，不新增烬印），第 10 层起 legacy。`s07.2.floors` 21/21、`s07.2.samples` 6/6（1～9 层 180 样本 0 失败），领域 107/0；详见 §6.13。
13. S07.3 已完成：第 8 层首通生成套装/暗金二选一 `pending(choice)`，不自动选择、不转金币，满包/重载保留、选择成功才写 `chapter:c4`；第 9 层首通结算保底暗金、称号「拾烬者」、`endless.unlocked` 与终章面板，`chapter:c5` 只结算一次、不新增第四枚烬印；面板可继续进入第 10 层 legacy 无尽或返回可行走营地。`s07.3.flow` 19/19、`s07.3.return` 9/9、领域 112/0；详见 §6.14。S08 随后由第 15 条完成。
14. 营地/地牢往返不调用 `startRun`：挂起 run 的种子、Boss、地面物、任务、HP/MP、冷却与 `run.clockMs` 保留；营地换装只在恢复时重算属性并只按新上限 clamp。
15. S08 已完成：新增 S08 只读矩阵/真实动作，修复 `prepareCombat` 在 S04 营地优先后未进入地牢的测试夹具缺口；`source_sha=293b599e649a7f013b66e7e3c5b547a77c86581f71e970ad2cb55852829c4a78` 上六条浏览器 flow 共 134/134 断言通过、page/script error 0，领域回归 119/0，180 种子 0 失败，证据门禁 passed（visual not_required）；详见 §6.15。未做发布、付费、真机专项与完整无尽扩展。

## 2. 阶段状态快照

| 单元 | 当前状态 | 真实结果/差额 | 下一动作 |
| --- | --- | --- | --- |
| INIT | completed | 已初始化规则/总清单与本进度文档；未改游戏功能 | 已由 S01 接续 |
| S01 | completed | D01～D12、状态/区域/交互/事实/奖励/迁移/随机/增益/暂停/配置、首层切片与 S02 子段已定稿；两文档一致性审查完成 | 无；不重复执行 |
| S02 | completed | S02.1～S02.4 已完成；S02.4 领域/交互/旧战斗回归与奖励路径均有当前源码证据 | 无；S03 已接续完成 |
| S02.1 | completed | area/activityContext、profile.quest v1 迁移、run.quests 骨架、questRng、事实去重、保存结果与领域回归已落地；未做交互/生成/奖励/HUD | 无；不重复执行 |
| S02.2 | completed | run.interactables、requestInteract 单入口、主/支线/传送门/地面优先级、距离/视线/面板/区域/防重/引导中断与 interact.committed 已落地；真实对象不写任务/奖励 | 无；不重复执行 |
| S02.3 | completed | scaffold_echo 最小任务实例、事实计数/完成、一次性奖励账本、凭证/待领取、保存失败可观察与 55 条领域回归已落地；不做第 1 层主线/HUD | 无；不重复执行 |
| S02.4 | completed | 领域 55 断言 0 失败；浏览器 65/65；F/触屏/世界点击、拒绝矩阵、满包/满药水/保存失败、旧战斗/教学均通过；未改源码 | 无；不重复执行 |
| S03 | completed | 第 1 层正式主线（2 火盆 + Boss + 残片）、1 个轻量支线、`commitFloorClear`/`requestDescend`、简版 HUD/`O` 面板、legacy 深层兼容与旧档不追溯已完成；证据见 §6.8 | 无；S04 已接续完成 |
| S04 | completed | 独立可行走 3D 营地、七站点、五类服务往返、远征挂起/恢复、死亡回营、菜单/继续、营地丢物/换装边界、Canvas 回退与触屏交互已完成；证据见 §6.9 | 无；S05 已接续完成 |
| S05 | completed | 第 1～6 层章节/Boss/仪式/章末烬印与 SID01～SID08 八种支线、并行/回填/放弃/替换/奖励/HUD 已完成；证据见 §6.10 | 无；S06 已接续完成 |
| S05.1 | completed | 第 1～6 层 fixed 章节、Boss、火盆/根须/魂灯、章末记忆/生命/代价之烬、章节奖励；第 7～9 层由 S07.2 覆盖，第 10 层起 legacy | 无；不重复执行 |
| S05.2 | completed | SID01～SID08 模板、生成、自动接取、并行、晚接回填、放弃/失效/替换、奖励与 pending | 无；不重复执行 |
| S06 | completed | 渐进式成长引导、章节/烬印/奖励 UI、回响录、推荐与死亡建议已接真实入口；最终 flow 78/78，领域 94/0 | 无；不重复执行 |
| S07 | completed | S07.1 危险支线、S07.2 第 7～9 层/终章、S07.3 二选一/称号/结算/无尽均已落地并有当前源码证据 | 无；S08 已完成（修订 17） |
| S07.1 | completed | SID09～SID16、第 4 层起第三项危险目标、限时/Boss 失败、UI 与领域回归均已落地；证据见 §6.12 | 无；不重复执行 |
| S07.2 | completed | 覆盖 1～9 层、7/8 层锚点、9 层尖塔、终章“回响之影”独立 Boss、延迟章节奖励与章节 UI 已完成；证据见 §6.13 | 无；S07.3 已接续完成 |
| S07.3 | completed | 章节二选一、称号、终章结算、无尽解锁与继续/返回已落地；证据见 §6.14 | 无；S08 已接续完成 |
| S08 | completed | 综合回归、节奏核查与必要测试夹具修复已落地；六条 flow 134/134、领域 119/0、180 种子 0 失败，证据见 §6.15 | 无；不自动发布 |

原策划 P1/P2/P3 不再用作执行编号；本文阶段为 S01～S08，原策划支线按 SID01～SID16 引用。当前没有进行中的子段，也没有用“契约完成”代替任何业务阶段完成。

## 3. 当前工程基线

### 3.1 已存在且应复用

| 范围 | 源码/文档入口 | 当前实际能力 |
| --- | --- | --- |
| 运行模式 | `game-runtime.json` | JavaScript direct，入口 `src/boot.js`；平台 fast 为静态检查，不等于运行验收 |
| 组装/循环 | `src/game/createGame.js`、`src/core/gameApp.js` | 单一游戏组装和主循环；渲染、输入、UI、教学、音频/加载共同接线 |
| 核心玩法 | `src/game/world.js` | 远征、怪物、战斗、掉落、拾取、Boss、通关、独立营地/挂起恢复、角色槽与存档等集中协调 |
| 营地 | `src/game/camp.js` | 独立 22×15 营地地图、固定七站点、碰撞/可达性、出生点、站点查询与只读快照；不改地牢 `MAP_W/MAP_H` |
| 地牢 | `src/game/dungeon.js`、`dungeonLandscape.js` | 随机房间/走廊；66×66 格，TILE=64；碰撞真源为地图可走格；自然风景包只负责表现 |
| 渲染 | `src/game/renderer3d.js`、`renderer.js`、`src/adapters/threeRendererAdapter.js` | Three.js 主渲染（含独立营地场景/相机/站点/角色）、Canvas 回退、固定倾斜俯视、英雄/怪物 GLB、覆盖层 |
| 操作 | `src/game/input.js` | 移动、自动/手动普攻、技能拖拽、药水、交互；`F` 已是交互；`J`/空格是攻击；营地世界点击与触屏交互共用 |
| 教学 | `src/game/tutorial.js`、`tutorialState.js`、`tutorialUI.js`；`docs/tutorial.md` | 在首层进行，真实移动/攻击/拾取/装备/镶嵌/熔炉；有独立领取/消费凭据 |
| UI/服务 | `src/game/ui.js`、`styles.js` | HUD、营地和平 HUD/站点交互、背包、比较、角色技能、营地远征/商人/熔炉/仓库/余烬五分页、帮助、死亡结果 |
| 角色/物品 | `src/game/player.js`、`itemFactory.js`、`stackInventory.js` | 角色 version=4，装备背包50格，材料堆叠、独立角色槽；读取重建白名单字段 |
| 保存 | `src/core/save.js`；`world.js` 的 loadSavedProfile/saveSlots/persistNow | 项目隔离 key，多角色容器与角色快照；S02.1 起 `saveJson/persistNow/flushSave` 返回 `{ok, reason}`，`world.lastSave` 可观察 |
| 配置 | `src/config/game.json`、`game.js`、`tuning.js` | JSON → 配置加载 → 解包/校验/回退 → 玩法读取；不能只改面板显示而未接线 |
| 自测 | `src/self-test/projectSelfTestContract.js`、`stackSystemsContract.js`、`stackSystemsRegression.js` | 已有项目扩展点、领域测试参考和业务观察；须按阶段补最小合同 |
| 素材/风格 | `docs/visual-style-reference.json`、`docs/resource-plan.md`、`src/game/artAssets.js` | 沿用已有暗黑/金色符文依据与已落地自然地表及模型；本批尚未新增营地/任务素材 |

`docs/creative-baseline.json` 与 `docs/game-design-model.json` 仍不存在；`src/partymaker-scenes/` 仍为空。S01/S03/S04 均未制造空模型或场景。S04 使用程序化 Three.js 营地场景与既有 UI/资源，不新增二维 Scene Document、不迁移旧地牢、不新增批量美术。

### 3.2 S01 复核到的关键当前行为

以下是 S01 只读基线，保留用于对照历史差异；S02～S04 已改变其中区域、时钟恢复、交互、事实、存档结果、键位和营地服务落点等项，当前真实行为以源码与 §3.4/§6.9 为准：

- 区域：没有 `world.area`；`openPanel('camp')` 只是暂停面板；`openPanel`/`closePanel` 以 `world.run` 是否存在决定行为（`world.js` 538–572）。
- 时钟：`canCombatAct` 为假时 `update` 只推进 `world.view.time`，战斗/AI/冷却冻结；`startRun` 重置 `this.time`（`world.js` 1101、1344–1352）。
- 恢复：`resumeRun` 在 run 存在时只切回 playing，不重建地图（`world.js` 527–536）；但没有真实营地。
- 通关：`bossDeath` 立即开门并提升 `maxDepth`；`descend` 不检查已通关；UI 没有独立下一层按钮（`world.js` 3024–3050；`ui.js` 1410–1411、2145–2159）。
- 交互：`interact` 先拾取再检查传送门；`pickup` 有 110 距离；`tapWorld` 直接触发；三者不统一检查面板/屏幕/区域（`world.js` 2948–3022）。
- 事实：升级同时发 `game:levelUp` 与 `game:levelup`，归一后重复；没有任务事实总线/去重（`world.js` 202–207、2165–2166）。
- 存档：只保存 profile；run 不持久化；`saveJson` 静默捕获异常，不返回失败（`core/save.js` 12–39）。
- 角色字段：`sanitizeProfile` 白名单重建；新增字段必须同时进入创建与清洗（`player.js` 32–162）。
- 暂停：所有面板通过 state machine 进入 paused；`canCombatAct` 阻止战斗；HUD 在 paused 仍可见（`world.js` 1466；`ui.js` 649、995）。
- 输入：`J`/空格攻击，`F` 交互，`I/C/B/H` 面板，`Esc` 关闭，`O` 未占用（`input.js` 23、445–468）。
- 随机：地图/怪物/掉落共用 `run.rng`（`world.js` 1046–1048、1121–1163、2818–2882）。
- 属性刷新：`refreshStats` 不按比例、不满血，只 clamp 到新上限；会重算视野（`world.js` 2169–2192）。
- 服务落点：`world.run` 存在时营地/合成溢出会写 `run.groundItems`（`world.js` 3349–3358、3524–3532）。

### 3.3 文件指纹

用途是帮助新对话识别变更，不是运行测试证据。下表保留 S03 历史指纹；S04 收尾指纹在其后单独列出，当前以 S04 指纹为准。

| 文件 | S03 收尾 SHA-256 | 与 S02.4 收尾 |
| --- | --- | --- |
| `docs/gameplay-guidance-design.md` | `1f628396cf1fe2b5ed394e89edbb54b3d8a061a768bca335e666b989f1c0548f` | 未变 |
| `game-runtime.json` | `cd8816b0bb9eb0b096074932b00d39b0fe8ed71d6d96ccedf7781af404fa5239` | 未变 |
| `src/game/world.js` | `1dcb8626cbd191090b596debddb5ca818cec66817776fec9d2863579516c7f42` | 改：第 1 层生成、激活、`commitFloorClear`、`requestDescend`、Boss 门槛、HUD 投影、可发现提示 |
| `src/game/ui.js` | `94a2e1bf7aacaf3f01fe4a92dc6486fa178ce59fc8c86a5de60bfac9fdba0077` | 改：目标 HUD/详情、`O` 面板、待领取入口 |
| `src/game/styles.js` | `f409c43fdb811fe8965fa55f56247ac6766746937d73bff27d0a2a0b1cb200d0` | 改：目标卡与详情/待领取样式、移动端避开生命条、44×44 目标按钮 |
| `src/game/player.js` | `7c7b9d7f0afcd5e4beeed01c709f5c1db0b9cb800b2f0ec65de417fe3881d7c0` | 未变 |
| `src/game/dungeon.js` | `0ae0f73d17a109edc8eb477dd77658076af0f2e03865e26749eaa259faff1c68` | 改：`reachableRooms`、`roomCenter`、`openPointInRoom` 只读辅助 |
| `src/core/save.js` | `0e04c5062b486b051f02f2d18c577954130e1a8bf656441e4a7e824f989364ec` | 未变 |
| `src/game/input.js` | `bcd6ed3de2549e1143e594c616fad0486c74a45a7e130a987b4b692d7092794e` | 改：`KeyO → quest` |
| `src/game/tutorial.js` | `7693e0cb2a9fbb94abbb896ee3da2c17d33f9679223fd577a255d8a7f43da01b` | 改：done/skipped 通知 `onTutorialFinished` |

S03 任务文件指纹：`src/game/quests.js`=`fe9fbbbbd373a55f0a5d3e82c07b68236db2a3f6a89a01c5aaab036605bd70f4`，`src/game/data/quests.js`=`23eac7b499ecf5f1f9c69a4958659829b0a1a9894758ed9da111f8dbeeb86307`，`src/self-test/questSystemsContract.js`=`4f3914544bb0793e7f6532b316b6de1a433ae49dc50a1b08bc50fcfe405ce7e1`，`src/self-test/questSystemsRegression.js`=`7394959a11cd37ec43b50b602946b4b8051f32500b4e1fede03ebc047b74e50e`。`projectSelfTestContract.js`=`ed4937e04f0a22d4032d0cf40c943f1deaeb8d881d29a14933e0a2478f7bcfc6`，S03 未修改。

S04 收尾文件指纹（`static.inspect`，当前源码）：`src/game/camp.js`=`f0482248c98dbb1746cf9331b997a8b809a033165611f5896702835979bc86b7`，`src/game/world.js`=`861529bce17815db39f391b022c16e72e277a6fbf1d646db1a90814d8d94d354`，`src/game/renderer3d.js`=`9a6f0445d60b94bd9ee130a7bc1ecd711cdf8cb83539027f6324d17b68d55f41`，`src/game/renderer.js`=`031e0f4e29ec25ab1d48e7569e4cb2941dcf86757ac5aa2b1aae1f322f2e2b60`，`src/game/ui.js`=`ec89e6afa1dc7fd8b289a79144edc0892327d7cfdd8b0d05f794e7dd67beb185`，`src/game/input.js`=`8b1e35cdfbbcbeee3c33a7bed060c84749e52cd05c4f049b0f3258fa425a637d`，`src/game/createGame.js`=`89b2f6051bb8f0fe436ba7ec13ab2b1fc59be3e2959496ac242d271a34cf0de9`，`src/game/styles.js`=`e2156b93bcf132b524ba6ca2b6aa720f2d7fa748408ba5ff9d7f8e0d9b93f760`，`src/config/tuning.js`=`f7f3fc0e23a02b97d22b49c0d5dcbf52c3724f653e445712687e8f433a6f96f1`，`src/adapters/threeRendererAdapter.js`=`3b91edb1c41e1689075ff483b3d2298f17f621ba04e18ff5c17402ab893be3e2`，`src/game/tutorialUI.js`=`e079d018a542e7128b85a322c4554a1bd840a45676747fd70f500c8e765e4c1b`，`src/self-test/questSystemsContract.js`=`ae1d4cf7fe9b1267587d08c03668fb6a6317bcf701fe1eb9d74013c13d7fdb6c`，`src/self-test/questSystemsRegression.js`=`0849c1899cba1e9df3cc763d56a9784dd359e3454505e47d37441f12be91b28e`。`player.js`、`quests.js`、`data/quests.js`、`dungeon.js`、`save.js`、`tutorial.js` 与 `game-runtime.json` 未因 S04 改变。S04 `static.inspect` bundle=`799553934f92c45e719d0df5574d5dc74c024f8b67e9548120a3398ae0a6c2b1`。

S05 收尾文件指纹（`static.inspect`，当前源码）：`src/game/data/quests.js`=`29e2f0d173805f5f0d894fc0c113c0ea1ec54fdc418ed45afa10abd9af3aad02`，`src/game/quests.js`=`5d2126ffbfd73d049919dbd3cf5b1d2cfa03072399c5ba2258539cd51015713d`，`src/game/world.js`=`4fbc9b7a3ed1c233851b00a8864e1f7d057e7c6bceba7d135213b1ca201e9edf`，`src/game/ui.js`=`b5ea20a4859fd7c8a5e6181e52636045ca541b8111b1e224ba9b13f3e983195d`，`src/self-test/questSystemsContract.js`=`00b5f865da4f23c697be44bb9c141181aa384f0d96ff4936cdb9ccd6d12e2311`，`src/self-test/questSystemsRegression.js`=`5cf075216a3d85b37dab49d4ac422ecd19d0fcd1397a813e15f24270d87f7219`。`dungeon.js`、`player.js`、`input.js`、`styles.js` 与 S04 指纹一致，未因 S05 改变。S05 `static.inspect` bundle=`6af4acc4a01083b0c788f5430812709f0c4ff924e87776da0db0faab55bdc82f`。

S07.1 收尾文件指纹（`static.inspect`，当前源码，最终 source_sha 以平台证据台账为准）：`src/game/data/quests.js`=`f3cd8ec9b81d760cd91276c2f97fc062622f176a40804de370516ab920e2f1a7`，`src/game/quests.js`=`3f05f53cdebd3ef851bfd01433b31077672af0ccaac16900bf54f5188fade1e5`，`src/game/world.js`=`e53fa6369c38725d9e21fcfbd092980081a775efb9529061f07660d87d7d263f`，`src/game/ui.js`=`01c14b8b9a884f8e7d63174935fffb961d4a0e59428bdbcf4e2e2c8e62e3e991`，`src/game/styles.js`=`3ce4015274d49845549394d58d8c4556369ac2adfd35a44f652938563fc18be7`，`src/game/guidance.js`=`c96303f7e25ddb82fc6a0dfb4b75b83cf503834049cd69397e938d4b68d971bc`，`src/self-test/questSystemsContract.js`=`b2d796e1e89acee1461f88d9d755a5992e8bdcc0c2a3d312d0a7a008b3d15e5d`，`src/self-test/questSystemsRegression.js`=`ce9992ef6dfe5f37d7a43b3c81ad06b804851ef0b40fbce0f9ac7795920cca9b`。S07.1 `static.inspect` bundle=`5ab0d08202822a1b12f09b58e5502669ef2931134b0bd8715c67ff6ebaf266e1`。交接文档改写会改变工作区快照哈希，不代表游戏源码变化。

S08 收尾文件指纹（`static.inspect`，当前源码）：`src/game/guidance.js`=`0cc32b333c2c2afa2c0f03695693356f2538a21c487eab183c9f02c3d23e6732`，`src/self-test/questSystemsContract.js`=`b480c46494cad6978e165e3f9d0e1fe47c82d7d5110306fd0bff16f90f1add7d`，`src/self-test/questSystemsRegression.js`=`a4823e63f5f8d5c193a0dbf34c909fa48b056fe2ddf22a3a3b295b4f5db68747`，`src/self-test/projectSelfTestContract.js`=`c27c202e06d4c467eb25af6ebec929a5692e529bad5982a7f9e4a2c478645c33`。S08 `static.inspect` bundle=`e88270d905c1d5b371429b5d30c2a77198015e70c3e76d4e05a8e7c9c62c3edb`；其余游戏源码/配置/资源未因 S08 改变；APM SDK 保持 0.1.7 未升级。交接文档改写会改变工作区快照哈希，不代表游戏源码变化。

S03 源码修订：`project.check` 通过（direct，`compiled=false`、`runtime_verified=false`）；`static.inspect` 13 文件通过，bundle `c4c66b2ad8a6c653ce94a83ebc76d3bb92541b1480434d69cee1f072b710ca13`。当轮浏览器证据的 `source_sha`、artifact 与任务引用以平台交付台账为准；交接文档改写会改变工作区快照哈希，不代表游戏源码变化。

### 3.4 S02.1～S02.4 与 S03 落地后的工程状态

- `world.area`（`menu|dungeon|camp`）与 `activityContext()` 已存在；S04 起 `camp` 由 `src/game/camp.js` 的真实地图/碰撞/站点承载，不再是暂停面板或“第 0 层”。新建/继续角色先到营地；`enterDungeon` 只在真实新远征时调用 `startRun`。
- S04 挂起/恢复：地牢按 B 或 `enterCamp` 切到 camp，保留同一 `run` 对象；`resumeRun()` 只切回 dungeon、重算属性并 clamp，不重建地图/怪物/掉落/任务，不重置 `run.clockMs`。营地 `updateCamp` 只移动角色/相机、刷新站点提示；AI/投射物/冷却/玩法时钟全部冻结。
- S04 死亡与菜单：`playerDeath` 保留 10% 金币损失/装备/仓库/等级/解锁；`reviveToCamp` 结束 run 并进入可行走营地；`continueGame` 回营地且不恢复远征；刷新仍回菜单。`panelReturn` 记录从营地打开的页面，关闭后回到可行走营地。
- S04 营地业务边界：站点只打开原营地面板五类业务；营地丢物被拒绝且不写挂起 run `groundItems`；合成溢出只进背包/仓库/pending；营地换装只改 profile 派生属性，恢复时 `refreshStats` 应用到 run。
- S04 渲染/HUD：`renderer3d` 有独立营地场景/相机/站点道具/角色与覆盖标签，地牢场景在挂起时缓存；`renderer.js` 提供 Canvas 2D 营地回退；`ui` 按 `area` 切和平 HUD、隐藏战斗技能/血球/目标卡并保留交互按钮；`createGame` 按区域准备首帧加载与音频。
- `profile.quest` 版本 1 已进入 `createProfile` 与 `sanitizeProfile`；旧档无 quest 时默认生成，`maxDepth` 只按首通补足，不补发历史奖励；未来版本标 `compat='future'` 并保持幂等。
- 每次 `startRun` 生成 `runId`、独立 `run.questRng`/`questRngSeed`、`run.quests` 骨架与 `run.interactables=[]`；`run.clockMs` 只在可战斗更新分支推进。`startRun` 同时按 `profile.maxDepth` clamp 请求层数，避免绕过解锁。
- `world.emitQuestFact` 是事实唯一入口：分配 `seq`、裁剪载荷、同步交给 `QuestController`；已接 `monster.killed`、`boss.killed`、`item.picked`、`player.died`、`player.leveled`、`interact.committed`、`depth.cleared`，教学来源不计。
- `requestInteract(source, targetUid)`、主/支线/传送门/地面候选排序、距离 110+半径、视线、300ms 防重、引导中断与对象随 run 清理沿用 S02.2；F 与现有触屏按钮共用 `game:interact`，世界点击走 `worldClick`。
- S03 第 1 层 `mode='full'`：`spawnFloorQuest` 放置两座火盆与 Boss 房残片，`beginFloorQuest` 创建主线（2 火盆 + Boss + 残片末步）与自动接取的“清剿令”支线；教学未结束时主线 `active=false`，对象不可交互。
- `world.onTutorialFinished` 由 `TutorialGuide.step('done'|'skipped')` 调用，激活主线并刷新 HUD；不重开层、不补发教学奖励。
- 对象可用性由 `syncQuestObjects` 从步骤派生；火盆各自绑定 `targetUid`，残片需两座火盆与 Boss 均完成。前置未满足的交互事实不占用去重键，补完仪式后可再次交互。
- 唯一 `commitFloorClear(source)` 提交本层：守卫、`run.cleared`、主线奖励账本、`firstClears`、余烬 +1（上限 3）、`maxDepth=depth+1`、`exitActive=true`、`depth.cleared` 事实。`requestDescend` 与 `descend` 都检查 `exitActive && cleared`、存活与 110 距离。
- Boss 死亡在 `full` 层只推进 `boss.killed` 与主线步骤，不再直接开门/解锁；`legacy` 层保留原“Boss 死即开门/解锁”路径。
- 主线凭据 `main:d{depth}`；首层支线凭据 `side:d{depth}:{template}`（为满足刷新/重进不重复而按层稳定）。主线奖励使用 `questRng` 在生成时确定一次；满药水/满背包进入 `profile.quest.pending`，`claimQuestPending` 只有实际入账成功才移除。
- HUD/详情：`O` 打开 `quest` 面板，`Esc` 返回；HUD 只显示 `full` 且激活后的主线 3 行与支线进度；844×390 卡片左 8px、最高 120px，目标按钮 44×44。营地远征页复用同一快照显示目标与待领取。
- 可发现提示复用现有特效管线（低频 spark/pillar），没有改写渲染器；交互对象仍不进入 `groundItems`。
- S05/S07.2 覆盖与章节：`QUEST_COVERAGE.fullDepths=[1..9]`；1～2 层暮林湖岸/阿兹拉尔、3～4 层秋林湿地/格罗姆、5～6 层月影林泽/卡戎，仪式为 2 火盆/3 根须/3 魂灯；7～8 层为「第三章 · 三印归位」/3 个烬印锚点/三印守门者，9 层为「终章 · 回响尽头」/3 个裂隙尖塔/回响之影。第 2/4/6 层首通发记忆/生命/代价之烬与章节奖励；第三/终章不新增烬印，章节奖励延迟到 S07.3（`rewardDeferred`）；第 10 层起 `legacy`，仍按旧轮换 Boss/开门。
- S05 支线：`QUEST_SIDE_TEMPLATES` 定义 SID01～SID08 八种独立目标；`generateSideQuests` 每层 2 项、首个轻量自动接取、最多 2 个已接、同层不重复、最近 3 层降权、按真实怪物/精英/房间/可达校验，失败重抽后回退 SID01/SID07，宁缺毋滥。
- S05 生命周期：轻量/标准接取回填本层事实；SID06 接取后生成 3 枚受保护 quest 碎片（走堆叠材料，满包仍可拾取，90 件淘汰保护）；SID08 未死亡且主线完成才结算；对象缺失 10 秒后 `expired` 并免费替换一次；放弃后可重接；死亡/换层/回营/刷新由 run 生命周期统一清理。
- S05 奖励/HUD：奖励规格在生成时用 `questRng` 确定一次；金币/材料/药水/装备走现有入口，满包/满药水进入 pending；SID04 本层增益、SID03/SID07 地图显形在完成时一次性应用。HUD/`O` 面板/营地远征页读同一 `floorQuestSnapshot`，面板支持接取/放弃/重接，HUD 显示已接支线与可接数量。
- S05 余烬链：`startRun` 新远征按 `profile.quest.echo.stacks × 10` 加入 `stats.magicFind`（`run.echoBonus` 可观察）；`descend` 连续下降传 `continuous:true` 保留链，其他营地/菜单入口应用后清空；死亡不清链。
- 明确未做：真实发布/付费改动。S07.3 的章节二选一/称号/终章结算/无尽与 S08 综合回归已随后完成；S07.1 危险支线与 S07.2 第七至九层/终章已完成；`scaffold_echo` 已从游戏生成路径移除；S02.3 的奖励账本仍由主线/支线共用。

## 4. 关键接缝与 S01 结论

| ID | 位置 | 当前问题/实施风险 | S01 结论 | 后续阶段 |
| --- | --- | --- | --- | --- |
| R01 | world.bossDeath/descend/enterDungeon/tapWorld | Boss 死立即开门并解锁；descend 只查 run/profile；点击传送门距离校验分散 | 契约 D02：覆盖层通关唯一入口，legacy 保留旧路径 | S02/S03 |
| R02 | world.startRun | 新地图、满血蓝、清临时状态；不能用于恢复挂起层 | 契约 D01：恢复只切区域，不调 startRun | S02/S04 |
| R03 | renderer3d/render、输入、HUD、加载 | 多处用 run 是否存在选择地牢/菜单 | 契约 D01：活动区域独立，渲染/HUD 查 area/context | S04 |
| R04 | dungeon/renderer/adapter | 固定 MAP_W/MAP_H；营地不能全局改常量 | 契约 D01：营地独立区域/布局，不改地牢常量 | S04 |
| R05 | ui.campHTML；world.openPanel/closePanel | 营地只是暂停面板；返回来源与 campAccess 绑定 | 契约 D01/D11：S03 复用面板，S04 独立区域 | S03/S04 |
| R06 | world.pickup/tapWorld | 点击地面物有距离检查；新交互需统一入口 | 契约 D05：统一校验，地面物保留距离/背包检查 | S02.2 completed |
| R07 | world.levelUp/emitTest；eventBus | 归一化产生重复 game.levelup；击杀/拾取缺目标来源 | 契约 D06：单一事实、seq/实体去重、只认 player.leveled | S02 |
| R08 | player.createProfile/sanitizeProfile | 新字段不进清洗会丢；旧 maxDepth 不是首通 | 契约 D08：quest 自带版本、白名单迁移、firstClears 分离 | S02/S03 |
| R09 | core.save.saveJson | 写异常被吞，无成功返回 | 契约 D07：返回 {ok,reason}，奖励与凭据同快照 | S02 |
| R10 | tutorial.step/onRun | 教学在第一层；完成/跳过不重开 | 契约 D11/§5.13：教学结束激活主线，排除教学来源 | S03 |
| R11 | input.js、world.canCombatAct | J 已用于攻击；面板统一暂停 | 契约 D11：O 开目标面板，J 不重绑，详情暂停/HUD 不暂停 | S03/S06 |
| R12 | dungeon.rooms/markVisibility | 房间有环；照亮格不是访问房间 | 契约 D09：可达房间洪泛 + 进入房间统计 | S05 completed |
| R13 | run.rng、spawnDungeon、dropLoot | 随机流共用 | 契约 D09：独立 questRng，掉落序列不受扰动 | S02/S05 |
| R14 | updateGroundItems；库存/奖励 | 地面物有 90 件淘汰；任务物/奖励不能随它丢 | 契约 D05/D07：任务对象不入 groundItems，奖励走 receipt/pending | S03/S05 |
| R15 | world.run/服务产物/refreshStats | 营地产物和属性刷新会作用到挂起远征 | 契约 D01/D07：营地产物只进 profile，恢复时重算 | S04 |
| R16 | ui.panelSignature/renderPanel/tutorialUI | 整块重建和签名缓存；教学卡持 DOM | 契约 D11：目标面板复用现有面板，避让教学卡 | S03/S06 |
| R17 | 配置/文档/增益 | 文档与当前配置可能不同；本层增益/余烬与短时 Buff 不同 | 契约 D10/D12：链式余烬、layerBuff 分组取最高 | S05 |

S02.1 已落地 R07（事实单入口/去重）、R08（quest 迁移）、R09（保存结果）与 R13（独立 questRng）的底座；S02.2 已落地 R06（交互单入口/对象生命周期）。S03 已落地 R01（`commitFloorClear`/`requestDescend` 唯一入口与 legacy 分支）、R05（营地面板复用同一任务快照）、R10（教学完成/跳过通知）和 R16（目标面板复用现有面板/签名）。S04 已落地 R02（恢复不调 `startRun`）、R03（区域驱动渲染/输入/HUD/首帧）、R04（独立营地布局/碰撞，不改地牢常量）、R05（营地返回来源 `panelReturn` 与营地服务页）与 R15（营地产物/丢物/换装不写挂起 run）。R12 仍属于 S05。

## 5. 决策与实现登记

### 5.1 领域契约状态（已冻结）

D01～D12 **全部冻结**，详情与验收案例在总清单 §5，本文只索引：

| 决策 | 冻结摘要 | 总清单位置 |
| --- | --- | --- |
| D01 | area/activityContext、run.clockMs、挂起恢复不调 startRun、营地不改挂起 run | §5.1 |
| D02 | 仪式+Boss+最终交互合取；唯一 commitFloorClear；开门/解锁/下一层同源 | §5.2 |
| D03 | 首通金币/材料/余烬；章末烬印；终章/无尽边界 | §5.3 |
| D04 | 2 个支线（首个自动接取；S03 首层临时 1 个）、2 个并行；轻量可追溯回填、危险不追溯；失败无惩罚 | §5.4 |
| D05 | 统一 requestInteract；距离/视线/面板/防重/中断；主支线对象身份分离 | §5.5 |
| D06 | 事实信封、来源、实体/seq 去重、教学/召唤/奖励排除 | §5.6 |
| D07 | 奖励先确定后提交；receiptKey；pending；保存失败可观察 | §5.7 |
| D08 | quest 自版本 1；旧档保留 maxDepth/资产，不补发历史奖励；幂等 | §5.8 |
| D09 | 独立 questRng；可达房间；第 1 层火盆位置；可完成性回退链 | §5.9 |
| D10 | layerBuff 同类取最高；余烬链 +10/+20/+30；付费祝福隔离 | §5.10 |
| D11 | HUD 不暂停、详情面板暂停；O/F/J/Esc；教学衔接；844×390 | §5.11 |
| D12 | 内容数据 vs 数值配置；奖励预算；内容适配端口 | §5.12 |

相对原策划的技术修正：目标键 J→O、详情面板暂停、每层回响残片与章末烬印分离、支线回退不硬编码击杀 8、独立 questRng、余烬链模型、营地不写挂起地牢、旧档不追溯奖励。详见总清单 §5.16。

### 5.2 已落地模块/API/字段

S01 只改两份文档；S02.1 新增任务底座；S02.2 新增交互对象与单入口；S02.3 新增最小任务实例与奖励账本；S02.4 仅回归，未改运行时代码、配置、资源与自测合同：

| 事项 | 实际文件与符号/字段 | 作用和调用方 | 状态 | 证据 |
| --- | --- | --- | --- | --- |
| INIT 文档 | `docs/objective-system-todo.md`、本文 | 跨对话规则与真实进度 | completed | 首次写入成功；不构成玩法证据 |
| S01 契约 | `docs/objective-system-todo.md` §5、本文 §5/§7 | D01～D12/首层切片/S02.1 执行卡 | completed（文档） | 两文档修订 2、指纹未变、一致性核对通过 |
| 任务底座 | `src/game/quests.js`：`createQuestProfile`、`sanitizeQuestProfile`、`reconcileMaxDepth`、`withTutorialEndHint`、`createRunQuestState`、`boundFactPayload`、`QuestController`、`questSummary` | profile 迁移、run 骨架、事实消费/去重、只读摘要 | completed（S02.1） | 领域回归 23/23；浏览器主流程 29/29 |
| 任务静态数据 | `src/game/data/quests.js`：版本、模式、事实类型/来源、上限、默认 quest 包 | 任务模块只读常量 | completed（S02.1） | 静态检查与模块引用通过 |
| 档案字段 | `src/game/player.js`：`createProfile().quest`、`sanitizeProfile` 接入 quest 清洗并补足 `maxDepth` | 新档创建与旧档加载 | completed（S02.1） | 迁移样本 `maxDepth=7`、金币/背包/教学不变、首通空、幂等 |
| 区域/事实/时钟/保存 | `src/game/world.js`：`area`、`activityContext`、`runId/questRng/clockMs/quests`、`emitQuestFact`、`endRunQuests`、`lastSave` | 世界生命周期与业务事实 | completed（S02.1） | 真实开始槽、真实击杀/拾取、保存往返通过 |
| 保存结果 | `src/core/save.js`：`saveJson/removeSave` 返回 `{ok, reason}` | 所有调用方可忽略结果 | completed（S02.1） | `flushSave(true)` ok，`loadJson` 读回 quest 一致 |
| 自测合同 | `src/self-test/questSystemsContract.js`、`questSystemsRegression.js`；`projectSelfTestContract.js` 注册 | 只读观察/真实前态/领域回归 | completed（S02.1） | 观察与动作在预览桥可调用；回归 failures=0 |
| 交互对象契约 | `src/game/quests.js`：`createInteractable`、`addInteractable`、`objectInteractCandidates`、`rankInteractCandidates`、`commitInteractable`、`interactableSnapshot`、`cancel/tickInteractChannels`；`src/game/data/quests.js`：`QUEST_OBJECT_ROLES`、`QUEST_INTERACT_SOURCES`、`QUEST_INTERACT` | 对象规范化、候选排序、提交/引导、只读投影 | completed（S02.2） | 领域回归新增 7 组断言；浏览器主场景 36/36 |
| 交互单入口/生命周期 | `src/game/world.js`：`interactGuard`、`interactCandidates`、`requestInteract`、`updateInteractChannels`、`tapWorld`、`spawnScaffoldInteractable`、run.interactables | F/触屏/世界点击共用校验；对象随 run 清理 | completed（S02.2） | 远距/隔墙/面板/错误区域/重复/换层/死亡/回菜单均有当前源码证据 |
| 交互事实 | `world.emitQuestFact('interact.committed')` + controller 去重键 `runId+targetUid+stepKey` | 交互成功唯一事实；不写首通/奖励 | completed（S02.2） | 首次 +1、重复 seqDelta=0、committed 不重复 |
| S02.2 自测合同 | `questSystemsContract.js`：`quest.interact`、`quest.interact.worldclick`、`quest.interact.button`、`quest.interact.fixture`、`quest.interact.scenario`、`quest.interact.enter/menu/death`、`quest.portal.once`；观察 `quest.interactables`、`quest.interact.checks`、`quest.legacy.checks` | 真实前态/拒绝矩阵/生命周期/旧路径 | completed（S02.2） | 预览桥能力可见；两场景均通过 |
| 最小任务实例 | `src/game/quests.js`：`beginScaffoldQuest`、`advanceTargets`、`targetSnapshot`；`src/game/data/quests.js`：`QUEST_SCAFFOLD`、`QUEST_TARGET_STATES`、`scaffoldReceiptKey` | 生成单个 scaffold 目标、按事实推进、只读投影 | completed（S02.3） | 领域回归 + 浏览器靶向场景 |
| 奖励账本/凭据/待领取 | `quests.js`：`commitTargetReward`、`claimPendingReward`、`pendingSnapshot`、扩展 `sanitizePending`；`data/quests.js`：`QUEST_PENDING_KINDS` | 一次性奖励、稳定凭据、满包/满药水 pending、成功领取才移除 | completed（S02.3） | 49/49 浏览器断言，含满包/满药水与保存失败 |
| 世界奖励端口/领取入口 | `src/game/world.js`：`addQuestMaterial`、`addQuestPotion`、`addQuestItem`、`claimQuestPending`、`game:claimQuest`、`spawnScaffoldQuest`、`reward.granted` 事实 | 使用现有堆叠/药水/背包/保存入口 | completed（S02.3） | 真实完成、重进、保存往返 |
| S02.3 自测合同 | `questSystemsContract.js`：`quest.quests`、`quest.questChecks`、`quest.target.kill/interact`、`quest.quest.setup`、`quest.pending.collect`、`quest.reenter`、`quest.save.fail`；`questSystemsRegression.js` 新增 19 条断言 | 真实前态/重复/满包/保存失败/旧路径 | completed（S02.3） | 领域 55 断言 0 失败；浏览器 49/49 |
| S02.4 回归验收 | 未新增运行时代码；复用 `quest.s02.4.regression` 浏览器流、`quest.regression.run` 与两份交接文档 | 领域/交互/旧战斗/奖励路径回归 | completed（S02.4） | 领域 55 断言 0 失败；浏览器 65/65、page/script error 0；证据门禁 passed |
| 第 1 层覆盖/生成 | `data/quests.js`：`QUEST_COVERAGE`、`isCoveredDepth`、`questModeForDepth`、`QUEST_MAIN_D1`、`QUEST_SIDE_D1`、奖励公式/凭据键；`world.spawnFloorQuest`、`findOpenPointNear`；`dungeon.reachableRooms/roomCenter/openPointInRoom` | 仅第 1 层 full；两火盆 + Boss 房残片；自动接取清剿令 | completed（S03） | 领域 `coverage.mode`/`floor.generate`；浏览器 59/59 |
| 主线推进/对象可用性 | `quests.beginFloorQuest`、`activateMainQuest`、`syncQuestObjects`、`findMainTarget/findSideTarget`、`advanceTargets` 前置/延迟去重 | 教学激活、火盆/Boss/残片顺序容错、对象可用性派生 | completed（S03） | 领域 `floor.boss_then_ritual`/`floor.ritual_then_boss`；浏览器 A2/A3 |
| 通关/开门/解锁 | `world.commitFloorClear`、`requestDescend`、`descend`、`bossDeath`、`interactCandidates`/`updatePrompt`、`startRun` 深度 clamp | 唯一提交、首通/余烬/解锁/开门、legacy 旧路径 | completed（S03） | 证据流 cleared/firstClearCount/maxDepth/repeat/legacy；savefail 16/16 |
| 支线/奖励/待领取 | `beginFloorQuest` 支线、`commitTargetReward` 共用账本、`floorQuestSnapshot.pending`、`claimQuestPending` | 自动接取、金币+药水、满药水 pending、重进不重复 | completed（S03） | 浏览器 side/pending/claim/reenter；领域 pending 断言 |
| HUD/详情/键位 | `ui.renderQuestHud`、`questHTML`、`panelSignature`、`campExpeditionHTML`、`styles` 目标卡；`input KeyO` | 简版目标卡、O 面板、Esc 返回、844×390 安全区、44×44 按钮 | completed（S03） | `quest.hud.layout` 与 assert_visible/assert_text；浏览器 59/59 |
| S03 自测合同 | `questSystemsContract.js`：`quest.floor.setup/tutorial.skip/brazier.interact/boss.kill/fragment.interact/side.kill/floor.descend/floor.repeat/floor.reenter/floor.legacy`、`quest.floor.state/last`、`quest.hud.layout`；回归 61 断言 | 真实入口与浅层投影 | completed（S03） | `quest.s03.floor.flow` 59/59、`quest.s03.savefail` 16/16、领域 61/0 |
| 营地地图/布局 | `src/game/camp.js`：`CAMP_TILE/CAMP_W/CAMP_H/CAMP_THEME`、`CAMP_STATIONS`、`createCampMap`、`campTileAt/isCampWalkable/moveCampCircle`、`campSpawnPoint`、`campStationById/nearestCampStation/campStationAtPoint`、`campReachableTiles/validateCampLayout/campSnapshot` | 独立 22×15 固定布局、七站点、碰撞/可达/出生/查询 | completed（S04） | 领域 7 条营地断言；A1-A2 布局 7/7 站可达 |
| 区域/挂起/恢复 | `world.js`：`area='camp'`、`enterCamp/ensureCamp/campViewSnapshot/canCampAct/updateCamp/campTapWorld/campInteract/openCampPanel/resumeRun`、`panelReturn`、`reviveToCamp` | 营地和平更新、服务入口、挂起/恢复不重建、死亡回营 | completed（S04） | A3 52/52；多次往返种子/Boss/地面/任务/HP/MP/冷却/clock 不变 |
| 营地渲染/回退/首帧 | `renderer3d.js` 独立 `campScene/campCamera/campGroup/campHero/campHeroParts`、站点道具/篝火/门/商人/仓库/熔炉/碑/余烬、`drawCampOverlay`；`renderer.js` `drawCamp` Canvas 回退；`threeRendererAdapter` `whenCampReady/hasCampScene/hasRenderedCamp`；`createGame` camp 首帧任务 | 真实 3D 营地、独立相机、和平 HUD、Canvas 回退与加载 | completed（S04） | A1-A2/A4-A5 画面与 `camp.canvas.render`；vision 复核 |
| 营地 HUD/输入/服务返回 | `ui.js`：营地 banner、`renderCampHud`、`hud.is-camp`、`ui:campTab`、`panelSignature` 含 area/nearStation/panelReturn；`styles.js` `.de-hud.is-camp`；`input.js` camp tapWorld/触屏交互；`tutorialUI.canShow` 排除 camp | 和平 HUD、五类服务页、关窗回营地、快捷键/触屏 | completed（S04） | A1-A2 55/55、A4-A5 触屏与按钮 53/53 |
| 营地产物/换装/丢物边界 | `world.dropItem` camp 拒绝；`cubeCraft` camp 前置容量并溢出到仓库；`buyPaidService` camp 产物只进 profile/仓库；`refreshStats` 恢复时只 clamp；`camp.equip.probe` 验证换装 | 不写挂起 run 地面物，不免费满血，恢复重算属性 | completed（S04） | A4/A5 `camp.drop`、`camp.equip.probe`；A3 hp/mana/attackCd 保留 |
| S04 自测合同 | `questSystemsContract.js`：`camp.summary/layout/state/controls/moved/last`、`camp.enter/suspend/walk/stand/station/tap/close/resume/enterDungeon/side.kill/dungeon.prepare/tomenu/continue/death/revive/drop/freeze.capture/freeze.compare/canvas.render/touch.capture/touch.compare/equip.probe`；回归 68 断言 | 真实营地入口、往返冻结、服务、死亡、触屏与 Canvas | completed（S04） | `camp.s04.a12` 55/55、`camp.s04.a3` 52/52、`camp.s04.a45` 53/53、领域 68/0 |
| 章节/仪式/烬印 | `data/quests.js`：`QUEST_CHAPTERS`、`chapterForDepth/isChapterEndDepth/chapterReceiptKey/bossKeyForDepth/ritualForDepth`、`QUEST_SIDE_TEMPLATES`/`QUEST_SIDE_STATES`/`QUEST_SIDE_LIMITS`；`quests.js`：`beginFloorQuest` 通用仪式、`commitChapterReward`；`world.spawnFloorQuest` 2 火盆/3 根须/3 魂灯/3 锚点/3 尖塔、`spawnDungeon` 章节 Boss | 1～9 层 fixed 章节；2/4/6 章末烬印，7～8 锚点、9 终章且无新烬印；第 10 层起 legacy | completed（S05.1/S07.2） | 领域 `s05.chapters/ritual/chapter_reward`；`s07.2.floors` 21/21 |
| 八种支线 | `quests.js`：`generateSideQuests`、`buildSideTarget/Steps/RewardSpec`、`acceptSideQuest/abandonSideQuest/applyBackfill/tickSideQuests/completeSideQuest/replaceSideTarget`；`world.placeSideObjects/spawnQuestShards/onSideAccepted/applySideCompletion/revealQuestMap` | 每层两项、并行、回填、放弃/替换、奖励/效果 | completed（S05.2） | 领域 `s05.generate/accept_parallel/backfill/explore/relic/unbroken/expire_replace`；`s05.sid.flow2` 42/42 |
| 支线 HUD/面板 | `ui.renderQuestHud/questHTML`、`game:questAccept/Abandon`、`world.acceptQuestSide/abandonQuestSide`、`floorQuestSnapshot.sides/chapter/seals` | 同一快照、接取/放弃/重接、章节/烬印/待领取 | completed（S05.2） | `s05.reward.flow3` 36/36 含 HUD 安全区 |
| S05 自测合同 | `questSystemsContract.js`：`quest.s05.state/compact/samples`、`quest.s05.enter/accept/abandon/kill/side.interact/shards/rooms/main.ritual/samples`；回归 107 断言 | 1～9 层、八种基础/八种危险支线、并行/晚接/放弃/死亡/换层/营地、满包/满药水/保存失败、180 样本、余烬链 | completed（S05/S07.1/S07.2） | `s07.2.samples` 6/6；领域 107/0；180 样本 0 失败 |
| S07.2 7～9 层/终章 | `data/monsters.js` 新增 `warden`/`echo_shadow`；`monsterModels.js`/`renderer3d.js` 幽灵材质与残影回退；`quests.js` 延迟章节奖励/快照；`world.js` 7～9 层标签/交互光柱/终章回声；`ui.js`/`guidance.js` 5 章节条与无烬印标签 | 7～8 层锚点、9 层尖塔、三印守门者/回响之影、延迟奖励与 UI | completed（S07.2） | `s07.2.floors` 21/21；领域 `s07.chapters/ritual_objects/boss_data/reward_deferred/coverage` |

仍未实现：真实发布/付费改动。S07.3 与 S08 已随后完成；S05 只覆盖第 1～6 层，S07.1/S07.2 已扩展危险支线与第 7～9 层；`scaffold_echo` 已从游戏生成路径移除，S02.3 的奖励账本由正式主线/支线共用。上述未实现项不能填入本表冒充完成。

### 5.3 S06 实际落地登记（交接修订 10）

- `src/game/data/quests.js`：新增 `QUEST_GUIDE`、`QUEST_GUIDE_ENTRY`、`QUEST_GUIDE_FIRST_SIDE`、`chapterVoiceHint`、`sealVoiceHint`、`QUEST_CODEX`、`QUEST_SEAL_ORDER`；提示频率、可见时长、队列上限和回响录分页规则集中于数据层。
- `src/game/guidance.js`：新增纯函数 `guideHintSeen`、`voiceCandidates`、`voiceBlockedReason`、`chapterTimeline`、`sealSlots`、`rewardPreview`、`pendingEntryLabel`、`recommendNext`、`deathAdvice`，作为 UI/世界/快照共同读取的引导投影。
- `src/game/quests.js`：`sideSnapshot`、`floorQuestSnapshot`、`pendingSnapshot` 增加奖励预览、章节进度、三烬印槽、章节完成与待领取展示字段；UI 仍只读 `floorQuestSnapshot`。
- `src/game/world.js`：`createInitialWorld().ui` 增加 voice/codex 状态；`WorldSystem` 接入余烬之声队列/节流/关闭、回响录分页/返回、推荐下一步、死亡建议、待领取反馈；新增预览合同动作 `game:voiceDismiss`、`game:openCodex`、`game:codexTab`、`game:codexTurn`、`game:closeCodex`、`game:guideNext`、`game:deathAdvice`。
- `src/game/ui.js`：新增余烬之声卡、营地推荐卡、死亡建议、章节节点、三烬印槽、任务分类徽标、奖励格、待领取反馈、回响录分页与返回；所有新入口有稳定 `data-ui-id`，并复用同一快照。
- `src/game/styles.js`：新增 S06 卡片/章节/烬印/奖励/回响录/死亡建议样式，短横屏安全区避让，关键按钮最小 44×44。
- `src/self-test/questSystemsContract.js`：新增 S06 浅层观察与真实动作；`quest.start`/`camp.continue` 等自测入口等待真实启动首帧；`waitLoadingReady` 等待加载状态稳定；不写生产奖励或业务状态。
- `src/self-test/questSystemsRegression.js`：新增引导、章节、烬印、奖励预览、推荐/死亡建议与一次性提示断言。

### 5.4 S06 验证与边界

- `project.check(profile=fast)`：direct JavaScript 静态检查成功，`source_sha 以最终平台证据台账为准`；`compiled=false`、`runtime_verified=false`，仅作语法/引用/JSON 检查。
- 最终浏览器证据：`game.self_test.browser.submit`，scenario `quest.s06.guide.flow`，flow，844×390，Chromium 145；最终 `request_key=s06.flow.17`、`job_id=15029ed7-aa9a-4df8-a904-5ef6e4111c7f`，当前源码绑定 artifact；**78/78 断言通过**，`page_errors=0`、`script_errors=0`。覆盖首次提示只出现一次、余烬之声关闭/避让、章节/三烬印、任务/奖励/待领取、回响录翻页与返回、营地推荐跳转、死亡建议跳转、刷新保持、844×390 触控与安全区。
- 领域回归：同一最终 flow 的 `quest.regression.run` 返回 **94 assertions、0 failures、failedCases=""**；本轮没有修改支付/IAP/广告/发布/gameVersion。
- 截图只作流程证据；平台返回 `visual_verdict=unverified`，未将其扩展为主观视觉验收或真机/WebView 验收。测试隔离拦截 BAAS/APM 外网请求属于环境边界，page/script error 仍为 0。
- 未完成且明确停止（S06 当轮）：S07 的 SID09～SID16、危险目标、终章、无尽与第 7～9 层内容当时未实现；S08 综合回归/节奏收口当时未执行；未进行真实发布或付费改动。S07/S08 随后已完成。

### 5.5 S07.1 实际落地登记（交接修订 11）

- `src/game/data/quests.js`：新增 SID09～SID16 八项模板（符文猎取、诅咒宝箱、限时猎杀、腐化图腾、破祭、斩首、词缀悬赏、商队遗物），每项独立 `objective`、层级、奖励与 `dangerous/dangerText/timeLimitMs/startOn/failOn/summonLimit`；新增 `QUEST_SIDE_LIMITS.dangerMinDepth=4/dangerousChance=0.35/dangerOfferCount=1` 与 `BOSS_ENGAGED/BOSS_SUMMONED` 事实类型。
- `src/game/quests.js`：危险模板生成只从第 4 层起加入第三槽，永不自动接取；接受后按 `run.clockMs` 启动 SID11 90 秒或 SID14 Boss 交战 120 秒计时；SID13 在 Boss 第 2 次召唤时失败；SID10 只计 `questSource=SID10` 守卫、SID15 只计指定词缀精英、SID09 只计符文；`sideSnapshot` 增加危险/失败/计时字段；奖励支持 `materialCount`。
- `src/game/world.js`：接入 Boss 交战/召唤事实、SID10 精英+4 小怪波次、SID12 每座图腾波次、SID09 两枚符文保底、SID12 本层增益、危险失败提示与新增环境对象名称；失败不发奖、不扣金币、不结束远征。
- `src/game/ui.js`、`src/game/styles.js`：目标 HUD/面板显示危险徽标、倒计时、失败原因与危险说明；新增危险样式，保持 844×390 安全区与 44×44 按钮。
- `src/self-test/questSystemsContract.js`、`questSystemsRegression.js`：新增 `quest.s07.*` 观察/动作与 S07.1 领域用例；领域回归从 94 增至 102 断言，覆盖 SID09～SID16 完成/失败、第三槽、计时冻结与危险快照。

## 6. 验证台账

### 6.1 S01 本轮

- 范围：只读复核两交接文档、原策划、关键源码入口；定稿两文档；未改源码/配置/资源。
- 已取得：D01～D12 契约；状态所有权/转移/交互/事实/奖励/迁移/随机/增益/暂停/配置；首层切片；S02 子段；源码指纹与当前行为证据；两文档交接修订 2。
- 没有执行：游戏运行、浏览器试玩、构建、发布、媒体生成。S01 是文档阶段，不需要用这些证明契约闭合。
- 既有文档中的历史通过次数、截图和旧构建结果，不是本批目标系统的验收结果。

### 6.2 后续证据记录格式

| 字段 | 内容 |
| --- | --- |
| 单元与验收项 | Sxx.y、对应复选条目/决策 ID |
| 输入/前态 | 职业、层数、seed、旧档类型或容量状态；不存个人数据/凭据 |
| 操作与预期 | 真实玩家动作或纯领域操作、预期事实/状态、不得发生的副作用 |
| 范围/结果 | 静态/领域/运行交互/画面/真人体验，分别写 passed/failed/unverified/not_run |
| 版本绑定 | 当前 source_sha/平台制品/相关文件哈希，以实际工具返回为准 |
| 引用 | 有界证据文件相对路径或平台任务引用，不记录服务器绝对路径 |
| 结论与剩余 | 覆盖范围、失败原因、是否仍阻塞当前阶段、下一最小动作 |

### 6.3 S01 一致性审查结果

- [x] 两文档交接修订均为 2；S01 completed、S02 pending、下一建议 S02.1 一致。
- [x] D01～D12 全部有冻结摘要与验收案例，不再有“待 S01 定稿”。
- [x] 状态所有权、指令契约、模块职责与 world.js 接线表已补齐（总清单 §5.0.4）。
- [x] S02.1 有允许修改/禁止修改、实现契约、7 项验证和停止点。
- [x] 首层切片与 legacy 深层兼容写清，未出现“为了分段开发锁死其他层”。
- [x] 当前行为、目标行为、工程默认/修正分开记录；未冒充用户逐条确认。
- [x] 仍待用户决定的事项不阻塞 S02/S03，已列明边界。

### 6.4 S02.1 验证台账（当前源码）

- 单元：S02.1；验证绑定提交时的当前源码修订（`project.check` JavaScript direct 静态/模块/JSON 检查通过，`compiled=false`、`runtime_verified=false`）。任务引用与确认记录以平台交付台账（`tasks.delivery.confirm`）为准，本文不复制易过期的 job_id。
- 静态证据：`game.self_test.static.inspect` 通过 14 个文件；bundle `d959923e12de55e75c5b54acbe81d612afc680b513a305804409b9516b04b6e7`。新增文件 SHA-256：`src/game/quests.js`=`ef328c4fc4d3e7b5970a9edf42369b34dab845beec42905847f2274d49d87a92`，`src/game/data/quests.js`=`ad3a324228bca36787ddf7939aec6c8e11138124d868d5eacd625232dd5be5e1`，`src/self-test/questSystemsContract.js`=`f2bfea5dee44998e9d5d97e1959d1512fa2139039abf4ee9873cf41cb06c5c3b`，`src/self-test/questSystemsRegression.js`=`9431b9b115594cc1eb36aedf1520fffc7330b198409f17420de7496ee381b57a`，`src/self-test/projectSelfTestContract.js`=`ed4937e04f0a22d4032d0cf40c943f1deaeb8d881d29a14933e0a2478f7bcfc6`。`ui.js`、`dungeon.js`、`input.js`、`tutorial.js`、`game-runtime.json` 未变。
- 浏览器主流程（证据）：`game.self_test.browser.submit`，scenario `quest.s02.1.base`，flow，844×390，Chromium 145 headless；断言 29/29 passed，page/script errors 0。关键结果：`quest.start` 返回非空 `runId`、`questRngSeed`、`area=dungeon`、`mode=legacy`、`clockMs=0`；首帧加载后 summary 的 `runId`/种子不变、`clockMs` 开始推进。迁移样本 `{ok:true,maxDepth:7,gold:3210,firstClears:[],compat:'current',idempotent:true}`。同一 `monsterId` 两次事实 `0→1`、`duplicates=1`。领域回归 23 断言、0 失败（含教学怪/教学掉落排除）。真实击杀 `0→1` 且 `monster.killed` accepted；拾取 `item.picked` accepted；`flushSave(true)` ok 且 `loadJson` 读回 quest 一致（`profileQuestVersion=1`、`storedQuestVersion=1`）；`combat.prepare` 后真实普攻计数 1。
- 浏览器移动/教学（证据）：scenario `quest.s02.1.movepad`，flow，844×390；断言 13/13 passed，page/script errors 0。真实进层、等首帧后 `tutorial.summary.step=welcome/active=true`、`quest.moved` 由 `no` 变 `yes`、`area=dungeon/mode=legacy`。此前输入诊断（diagnostic）确认移动未生效是因为地牢首帧加载期间输入被暂停；最终以 `#app[data-loading-state="ready"]` 等待后再测通过。
- 环境边界：后端测试隔离拦截 BAAS/APM 外网请求（`external_request_not_allowed`），不是游戏错误；两项验收任务 page error 与脚本 error 均为 0。`visual_verdict=unverified`，截图不作为视觉验收；未做真机/移动端专项。保存失败可控注入与旧档 `maxDepth>1` 深层兼容属于 S03/S08 回归项，本轮未执行。
- 未完成项：S02.2 交互对象与单入口、S02.3 任务实例/奖励、S02.4 回归均未开始；S02 保持 `partial`。

### 6.5 S02.2 验证台账（当前源码）

- 单元：S02.2；两项浏览器验证绑定 `source_sha=61cf44e9a7ba0cad672477b82fb3cc85a3086b54af0433d7af52893ac89b7ee0`。其后的交接文档编辑不改变游戏源码；收尾平台检查在当前修订 `6ed63d4cd0474a49727e222a4091a86d9bf06eb8697372683a9759a1f7417141` 仍通过（`compiled=false`、`runtime_verified=false`），不作为玩法通过。任务引用与确认以平台交付台账为准，本文不复制易过期 job_id。
- 浏览器主场景（证据）：`game.self_test.browser.submit`，scenario `quest.s02.2.interact`，flow，844×390，Chromium 145 headless；断言 **36/36 passed**，page error 0、script error 0。关键结果：
  - 真实进层后 `objects=1`、`firstState=idle`、提示为“按 F 交互：回响刻石”；首次 `quest.interact` 返回 committed，`interact.committed` accepted，`committed=1`、`firstState=done`。
  - 同一 target 再次请求返回 `already_done`，`committed` 仍为 1。
  - 现有触屏按钮（真实 PointerEvent 绑定）提交后 `committed=2`、`canPickup` 转 false；世界点击命中新对象后 `committed=3`、`lastKind=echo_stone`。
  - 拒绝矩阵：`far=too_far`、`wall=blocked_los`（阻断前 `wallPreLos=true`）、`panel=panel_open`、`area=wrong_area`；随后成功提交 `successFact=true`，重复 `duplicate=already_done`、`seqDelta=0`、`counterDelta=1`、`objectInGround=false`、`cleanupOk=true`、`committed=4`。
  - 生命周期：真实换层入口后新 run `objects=1`、`firstState=idle`、`committed=0`；真实 `playerDeath` 后 `objects=0`；回菜单后 `game.snapshot.screen=menu`、`interactables=0`。
  - 旧入口冒烟：新角色 `tutorial.step=welcome`；`combat.prepare` 加载完成后真实普攻 `source=auto`；领域回归 `failures=0`（旧 23 + 新增 13 = 36 断言）。
- 旧路径场景（证据）：scenario `quest.s02.2.legacy`，flow，844×390；断言 **13/13 passed**，page/script error 0。地面物 `groundItems` 1→0 且 `quest.counters.itemsPicked=1`；真实 `requestInteract` 在 `exitActive` + 站位后选择传送门并 `descend`，`portalKind=portal`、`depth 1→2`、`entered=true`；领域回归 `failures=0`。
- 领域回归新增覆盖：对象字段/uid 去重、距离 110+半径、视线豁免、主线优先于更近支线、同优先级距离+uid 稳定排序、不可用/已完成、事实键去重、引导开始→中断→完成、面板阻塞、只读投影与 run 结束清理。
- 测试边界：死亡清理使用真实 `playerDeath`，只作用于匿名测试槽；交互 fixture/隔墙格与玩家站位是测试前态，均在同一动作内恢复或清理，不写奖励、首通或凭据。后端测试隔离拦截 BAAS/APM 外网请求（`external_request_not_allowed`），不是游戏错误；WebGL `ReadPixels` 警告为渲染性能提示，不是玩法失败。`visual_verdict=unverified`，截图不作为视觉验收；本轮未做真机/移动端专项。
- 未完成项：S02.3 任务实例/计数/奖励凭据与 S02.4 综合回归未开始；S02 保持 `partial`。`interact.committed` 尚未驱动任务完成或奖励。

### 6.6 S02.3 验证台账（当前源码）

- 单元：S02.3；收尾平台检查在最终修订通过（`compiled=false`、`runtime_verified=false`），浏览器靶向场景在收尾源码快照上通过（49/49 断言、page/script error 0）。具体 source_sha、artifact 与 job 引用以平台交付台账为准，本文不复制易过期标识，也不把编译/静态检查当玩法通过。
- 浏览器靶向场景（证据）：`game.self_test.browser.submit`，scenario `quest.s02.3.targets`，flow，844×390，Chromium 145 headless；断言 **49/49 passed**，page error 0、script error 0。逐项结果：
  - 新角色真实进层后 `targetCount=1`、`state=accepted`、`template=scaffold_echo`、`receipts=0`、`pending=0`；教学入口仍为 `welcome/active`。
  - `quest.regression.run` 返回 `failures=0`（S02.2 的 36 条 + 本轮新增 19 条 = 55 条断言）。
  - 真实击杀 1 只后 `killProgress=1`、`state=accepted`；真实交互后 `interactProgress=1/interactDone=true`；再真实击杀 2 只后 `state=completed`、`rewardState=granted`、`receipts=1`、`pending=0`、`saveState=clean`。
  - 完成后继续击杀，`state/receipts=1` 不变；`quest.reenter` 新 run 仍为 `completed`、`reenterReceipts=1`，再次交互不补发。
  - S02.2 交互矩阵真实通过（`quest.interact.checks.scenarioOk=true`，含远距/隔墙/面板/区域/首次/重复）；真实战斗路径 `quest.realkill` 的 `killOk/killKilled/killFactAccepted=true`。
  - 满背包（50 格）+ 满药水完成一次新任务：`pending=2`、`receipts=1`；满时领取药水与装备均失败且 pending 保持 2；腾出一格背包与一瓶药水后，装备领取成功（`pending=1`、`inventory=50`），药水领取成功（`pending=0`、`receipts=1`）。
  - 保存失败：完成瞬间 `saveState=dirty`、`receipts=1`、`pending=0`；恢复存储后 `quest.saveroundtrip` 返回 `saveOk/saveMatches=true`，`saveState=clean`，未出现半份奖励。
- 领域回归新增覆盖：任务生成/快照、重复实体与过期 seq、交互 targetUid 匹配、单次完成与单次奖励、重进已完成视图、药水满/背包满 pending 与领取、保存失败 dirty 与恢复、目标随 run 清理、同种子奖励确定、药水/材料 pending 清洗。
- 测试前态说明：`quest.target.kill` 会关闭教学限制、清掉普通怪并在玩家附近用真实 `createMonster` 生成 1 HP 普通怪，再走真实普攻/死亡/事实路径；`quest.quest.setup` 的满背包/满药水与腾位、`quest.save.fail` 的 Storage 覆盖均在动作内恢复或 5 秒兜底恢复。这些前态不直接改任务进度、凭据或奖励。
- 环境边界：后端测试隔离拦截 BAAS/APM 外网请求（`external_request_not_allowed`），不是游戏错误；`visual_verdict=unverified`，截图不作为视觉验收；未做真机/移动端专项。
- 过程记录：早期诊断场景曾出现 `addStackMaterial is not defined`（world.js 导入遗漏）与 `arguments_too_deep`（动作回传整份投影）；均已按真实错误修复并用当前源码复测通过，不作为遗留缺陷。

### 6.7 S02.4 验证台账（当前源码）

- 单元：S02.4；未修改任何游戏源码、配置、资源或自测合同。平台 `source_sha`、artifact 与 job 引用以交付台账为准；`project.check` direct 通过（`compiled=false`、`runtime_verified=false`），只证明静态/模块/JSON，不替代玩法。
- 静态证据：`game.self_test.static.inspect` 13 文件 passed，bundle `3e2d81d37b6de4a25cfee842be84087247f11af5eabe3390f7a28bcb9fe4bb04`；关键文件哈希见 §3.3。
- 领域回归：`quest.regression.run` 返回 `assertions=55`、`failures=0`、`cases=55`、`failedCases=""`；覆盖迁移、幂等、未来版本、`maxDepth`、pending 清洗、事实去重/水位/上限、questRng、交互对象/优先级/距离/视线/引导、任务生成/推进/单次完成、满包/满药水 pending 与领取、保存失败与恢复、run 结束清理、同种子奖励确定性。
- 浏览器主场景（证据）：`game.self_test.browser.submit`，scenario `quest.s02.4.regression`，flow，844×390，Chromium 145 headless；断言 **65/65 passed**，page error 0、script error 0；WebGL1/2 supported；截图 capture 319384 bytes。关键结果：
  - 真实新角色：`app.ready=true`、`tutorial.summary=welcome/active`、`quest.summary.area=dungeon/mode=legacy`、`targetCount=1/state=accepted/template=scaffold_echo`；触屏移动板真实移动 36px，`quest.moved=yes`。
  - 旧战斗/拾取：真实击杀事实 `monster.killed` accepted；`quest.counters.itemsPicked=1`。
  - 真实交互：任务刻石交互 `interactDone=true`；拒绝矩阵 `far=too_far`、`wall=blocked_los`、`panel=panel_open`、`area=wrong_area`；首次提交 `successFact=true`、重复 `already_done`、`seqDelta=0`、`counterDelta=1`、`objectInGround=false`、`cleanupOk=true`。
  - 单入口输入：F（`game:interact`）后 `committed=3`；现有触屏按钮后 `committed=4`；世界点击后 `committed=5` 且 `lastKind=echo_stone`。（F/触屏路径不更新合同的 `lastKind`，因此只以业务提交计数验证；这是测试观测口径，不是功能缺失。）
  - 任务/奖励：完成 `state=completed`、`rewardState=granted`、`receipts=1`、`pending=0`；重复击杀保持 `completed/receipts=1`；已完成对象再次交互 `already_done`，`lastInteractOk=false`；`quest.reenter` 后 `reenterState=completed`、`reenterReceipts=1`。
  - 生命周期：换层后 `objects=1/committed=0`；真实死亡后 `objects=0`；回菜单 `game.snapshot.screen=menu/interactables=0`。
  - 满包/满药水：完成时 `pending=2/receipts=1/inventory=50`；药水领取失败且 pending 保持 2；腾出一瓶药水与一格背包后药水领取成功（pending=1），装备领取成功（pending=0）。
  - 保存失败：完成瞬间 `saveState=dirty/saveWindow=true/receipts=1/pending=0`；恢复存储后 `saveOk=true/saveMatches=true`，`saveState=clean`，无半份奖励。
- 证据门禁：`game.self_test.evaluate` 对 build/source/logic/state/canvas/screenshot 组返回 `verdict=passed`、`missing_requirements=[]`；`visual_verdict=not_required`（旧项目无视觉契约，截图不作为视觉验收）。
- 环境边界：后端测试隔离继续拦截 BAAS/APM 外网请求（`external_request_not_allowed`），不是游戏错误；WebGL `ReadPixels` 为性能提示。未做真机/移动端专项。
- 过程记录：本轮浏览器场景的前三次失败均为测试场景问题：能力名需小写、后段观察被 100 项上限截断、先运行 `combat.prepare` 会重建地图导致任务对象不可达、F/触屏路径不写合同 `lastKind`。另有一次只读渲染观察探针因 `render.3d.*` 未声明返回 `unverified`，未作为验收证据。按新恢复条件修正后 65/65 通过；未发现需修改游戏源码的缺陷。
- 未完成项（S02.4 当时）：S03～S08 未开始；目标 HUD、第 1 层主线、`commitFloorClear`、首通/余烬/烬印、真实营地仍未实现。S02 completed 只代表基础能力。

### 6.8 S03 验证台账（当前源码）

- 单元：S03；证据绑定当轮平台 `source_sha`，`project.check` direct 通过（`compiled=false`、`runtime_verified=false`）。任务引用、artifact 与 source_sha 以交付台账为准，本文不复制易过期标识。
- 静态证据：`game.self_test.static.inspect` 13 文件 passed，bundle `c4c66b2ad8a6c653ce94a83ebc76d3bb92541b1480434d69cee1f072b710ca13`；关键文件哈希见 §3.3。
- 浏览器主流程（证据）：`game.self_test.browser.submit`，scenario `quest.s03.floor.flow`，flow，844×390，Chromium 145 headless；evidence 浏览器任务（引用以交付台账为准），断言 **59/59 passed**，requirement_ids `S03-A1～A6`，page/script error 0，截图 checkpoint `s03_floor_complete`。关键结果：
  - 教学 `skip` 后 `mode=full/mainActive=true/mainState=accepted`，主线卡可见且标题为“暮林湖岸”；`quest.hud.layout` 返回 `overlaps=false, heightOk=true, leftOk=true`；`O` 打开 `panel.quest` 并显示“主线步骤”，`Esc` 关闭后 HUD 仍在。
  - 仪式先完成：火盆 0→1→2，残片保持 `finalLocked=true`；Boss 死亡后 `exitActive=false`，`requestDescend` 返回 `exit_locked`；残片交互后 `cleared/exitActive/firstClearCount=1/echoStacks=1/maxDepth=2/mainReceipts=1`。重复 `commitFloorClear` 返回 `already_cleared`。
  - 重进第 1 层：`cleared=false`、任务重新生成、首通/余烬/凭据不重复；Boss 先死时残片不可用，补两座火盆后解锁并正常完成；第二次通关保持 `mainRewardState=already_granted`。
  - 支线：满背包（50 格）+ 满药水时完成清剿令，`sideState=completed/pending=1/potionsFull=true/inventoryFull=true`；领取失败原因为 `potions_full`；腾出药水与背包格后领取成功 `pending=0`；重进同层 `sideReceipts=1` 不补发。
  - 旧档迁移样本：`quest.migration={ok:true,maxDepth:7,firstClears:[],compat:'current'}`；第 2 层 `mode=legacy/targets=0`，Boss 死开门并成功下降到第 3 层。领域回归 `failures=0`。
- 保存失败（证据）：scenario `quest.s03.savefail`，evidence 浏览器任务（引用以交付台账为准），断言 **16/16 passed**，requirement_ids `S03-A4`。可控 Storage 失败下提交通关：`cleared=true/exitActive=true/mainReceipts=1/saveState=dirty`；恢复存储后 `quest.saveroundtrip` 返回 `saveOk=true/saveMatches=true`，未出现半份奖励。
- 证据门禁：`game.self_test.evaluate` 对 build/source/logic/state/dom/canvas/screenshot 返回 `verdict=passed`、`failed_evidence=[]`、`missing_requirements=[]`；`visual_verdict=not_required`（旧项目无视觉契约），`vision=not_run` 不冒充视觉验收。
- 领域回归：`quest.regression.run` 返回 **61 assertions、0 failures、failedCases=""**；新增覆盖覆盖表、正式主线生成/教学门禁/激活、两座火盆独立计数、延迟去重键、先仪式后 Boss 与先 Boss 后仪式、主线奖励单次、支线自动接取/完成/重进视图、满药水 pending、满背包 item 账本、保存失败/恢复、run 结束清理、同种子确定性与快照字段。
- 环境边界：后端测试隔离继续拦截 BAAS/APM 外网请求（`external_request_not_allowed`），不是游戏错误；WebGL ReadPixels 为性能提示。`visual_verdict=unverified`，截图不代表视觉验收；未做真机/移动端专项。
- 过程记录（已修复）：`mainRewardSpec` 缺少 `rollGem` 导入导致 ReferenceError；前置未满足的残片交互事实占用去重键，补完仪式后无法再次提交（已改为延迟去重键）；自测动作返回整份投影触发 `object_too_large`（已改为浅层字段）；`quest.migrateSample` 能力名需小写；`O` 需等待首帧加载结束后发送；`quest.floor.legacy` 结果需同步写回 `lastFloorAction` 才能被观测。均为本轮发现并按真实错误修复，复测通过，不作为遗留缺陷。
- 未完成项（S03 当时）：S04～S08 未开始；可行走营地、八种基础支线、章节/烬印、危险、终章与无尽当时均未实现；其中 S04 已由交接修订 8 接续完成。

### 6.9 S04 验证台账（当前源码）

- 单元：S04；A1/A2 当前源码复测绑定 `source_sha=1429b765a08f026ab4aa069b98a67e013aeadc758f7bbd9cbb144dcff0da39e3`，A3/A4-A5 各绑定其当轮 source_sha；游戏源码文件哈希见 §3.3，交接文档改写会改变工作区快照哈希但不改变游戏源码。`project.check` direct 通过（`compiled=false`、`runtime_verified=false`）。任务引用与 artifact 以交付台账为准，本文只保留稳定场景名与 source_sha 说明。
- 静态证据：`static.inspect` 12 个 S04 关键文件通过的 bundle=`799553934f92c45e719d0df5574d5dc74c024f8b67e9548120a3398ae0a6c2b1`；另 6 个未改/对照文件（`tutorialUI/tutorial/player/quests/data/quests/game-runtime`）单独 inspect 通过；关键哈希见 §3.3。
- 证据门禁：`game.self_test.evaluate` 对 build/source/state/logic/screenshot/vision 返回 `verdict=passed`、`failed_evidence=[]`、`missing_requirements=[]`、`functional_verdict=passed`；旧项目无视觉契约，`visual_verdict=not_required`。独立 vision 复核了 8 张检查点，确认营地真实 3D/和平 HUD/营地无教程卡/地牢恢复与换装恢复无黑屏或资源缺失；仍不把该复核扩展为整款游戏视觉验收。
- A1/A2 浏览器（证据）：scenario `camp.s04.a12`，flow，844×390，Chromium 145 headless；断言 **55/55 passed**，requirement_ids `S04-A1`、`S04-A2`，page/script error 0，checkpoints `camp_loaded`、`camp_stations`、`camp_services`。关键结果：
  - 新角色进入营地，`app.ready=true`；`camp.summary` 为 `area=camp/screen=camp/campLoaded=true/layoutOk=true/stationCount=7`，站点顺序 `campfire/gate/merchant/stash/forge/monument/ember`；`camp.layout` 为 `spawnOk=true/blocked=[]/unreachable=[]`。
  - `camp.controls` 为营地 HUD/banner 可见、无教程卡、输入启用；真实 `camp.walk` 移动并保持 `walkable=true`；七个站点逐一 `camp.stand` 通过。
  - 五类服务页与目标页均可从站点打开：商人/仓库/熔炉(cube)/余烬/远征门(expedition)/回响碑(quest)；关闭后回到 `area=camp/screen=camp` 的可行走营地；重复打开商人两次后仍无残留面板；键盘 `I` 从营地打开背包并可关闭。
- A3 浏览器（证据）：scenario `camp.s04.a3`，flow，844×390；断言 **52/52 passed**，requirement_ids `S04-A3`，page/script error 0，checkpoints `a3_prepared_dungeon`、`a3_suspended_camp`、`a3_resume_once`、`a3_resume_twice`。关键结果：
  - 真实第 1 层完成两火盆、Boss、残片并 `cleared=true`，支线完成 8/8；满背包（50 格）下完成奖励未产生 pending（现有奖励为金币/堆叠材料/药水，均直接入账），`pending=0` 被冻结比较覆盖。
  - `camp.dungeon.prepare` 准备非满 HP/MP、Boss 0 HP、地面物、火盆 2、攻击冷却与 `clockMs`；挂起后 `camp.freeze.compare(mode=camp)` 返回 `clockDelta=0`、`runRebuilt=false`、`same` 中种子/开始时间/Boss/地面物/火盆/支线进度/pending/HP/MP/攻击冷却/交互对象全部 true；营地内开回响碑目标页仍读同一份 cleared/支线进度，关闭后再次比较仍为 0。
  - `camp.resume` 后 `freeze.compare(mode=resume)` 返回 `runRebuilt=false`、同一 `runId`/种子/开始时间，`notFullHeal=true`；恢复后 `same.hp/mana` 为 true（允许 ≤3 点自然回复，HP/MP 未满且无免费满血），Boss/地面物/火盆/支线/pending/攻击冷却保持。第二次挂起/恢复重复通过。
  - 领域回归 `quest.regression.run` 返回 **68 assertions、0 failures**；包含 S04 新增的营地布局、站点可走、出生点、碰撞、站点查询、快照与常量断言。
- A4/A5 浏览器（证据）：scenario `camp.s04.a45`，flow，844×390；断言 **53/53 passed**，requirement_ids `S04-A4`、`S04-A5`，page/script error 0，checkpoints `a4_death`、`a4_revive_camp`、`a4_suspended_camp`、`a5_touch_services`、`a4_equip_resume`。关键结果：
  - 死亡：`lossOk=true`（实际损失 10% 金币）、`deathsDelta=1`、`maxDepthKept/inventoryKept/equipmentKept/stashKept/levelKept=true`；死亡页正常，返回营地后 `runPresent=false`、`sideState=''`、布局仍 ok。
  - 菜单/继续：`camp.tomenu` 回菜单；`camp.continue` 回营地，`maxDepth=1`、无 run，未恢复已结束远征；随后新远征生成新 run。
  - 营地边界：新远征挂起后 `camp.drop` 返回 `ok=true/itemStill=true/area=camp`，不写挂起 run 地面物；`camp.canvas.render` 返回非空画面；触屏摇杆真实移动（`camp.touch.compare` `enabled=true/paused=false`）；商人前点真实触屏交互按钮打开营地面板并关闭回营地。
  - 换装恢复：`camp.equip.probe` 返回 `equipped=true/suspendedUntouched=true/campApplied=true`，即营地装备只改 profile 派生属性，恢复时 run 按新装备重算。
  - 音频：`audio.muted=no`、`audio.catalog.complete=yes`；Canvas 回退与音频目录状态正常。
- 测试边界与过程记录：本轮诊断场景失败均为测试预期问题，不是游戏缺陷——触屏按钮首次断言误读测试合同的 `lastCampAction`（按钮走真实 `campInteract`，不写该测试字段），改为商人页打开断言后通过；恢复比较首次因自然回蓝 1 点误判，改为 resume 模式允许 ≤3 点自然回复并强制 `notFullHeal`，营地模式仍严格 0 冻结；一次主线完成场景因未等加载导致火盆交互 `loading`，改用 `camp.enterdungeon` 等待后通过；一次 `quest.floor.last` 断言使用了该动作不返回的字段，改为 `rewardGranted=true` 后通过。上述均按真实错误修正并复测，不作为遗留缺陷。
- 环境边界：后端测试隔离拦截 BAAS/APM 外网请求（`external_request_not_allowed`），不是游戏错误；WebGL `ReadPixels` 为性能提示。S04 未做真机/移动端专项，也未进入 S05。
- 未完成项（S04 当时）：S05～S08 未开始；八种基础支线、章节/烬印、完整成长 UI、危险支线、终章与无尽仍未实现。S04 completed 只代表可行走营地与已有五类服务、往返/死亡/菜单边界。

### 6.10 S05 验证台账（当前源码）

- 单元：S05（S05.1 章节/烬印 + S05.2 八种支线）。下列五项浏览器证据绑定当前最终源码；具体 `source_sha`、artifact 与任务引用以平台交付台账为准，交接文档改写会改变工作区快照哈希，不代表游戏源码变化。`project.check` direct 通过（`compiled=false`、`runtime_verified=false`）；`static.inspect` 10 文件通过，bundle `6af4acc4a01083b0c788f5430812709f0c4ff924e87776da0db0faab55bdc82f`。
- 八种支线（证据）：`s05.sid.flow3`，flow，844×390，Chromium 145 headless；**42/42 passed**，requirement_ids `S05-SID01～SID08`，page/script error 0，checkpoint `s05_sid_all`。实际结果：
  - SID01 清剿令在真实第 1 层击杀本层指定类型 8 只后 `completed`；
  - SID02 精英悬赏先在 offered 状态击杀强化/精英，再接取，回填后 `completed`（晚接回填真实路径）；
  - SID03 引路火盆 3 座、SID04 失落祭坛 1 座、SID05 隐秘货箱 1 个通过真实 `requestInteract` 完成；
  - SID06 遗物回收接取后生成 3 枚 SID06 碎片，真实拾取后 `completed`；
  - SID07 全图探索按真实房间访问统计完成；SID08 不灭之火在完成第 2 层主线（2 火盆+Boss+残片）后 `completed`，同时记录记忆之烬（`seals=100`）。
- 章节/生命周期（证据）：`s05.chapter.flow3`，flow，844×390；**59/59 passed**，requirement_ids `S05-CH1/CH2/CH3/PARALLEL/CAMP/DEATH/DESCEND`，page/script error 0，checkpoint `s05_chapters`。实际结果：
  - 第 1 层生成 2 项支线、首个轻量自动接取；接取第二项后 `acceptedSides=2`；放弃后 `abandoned=1/acceptedSides=1`，重新接取恢复 2；`camp.suspend` 后 `freeze.compare(camp)` 为 `ok=true/clockDelta=0`，`camp.resume` 后 `runRebuilt=false` 且支线状态保留；
  - 真实死亡后回营，`sideCount=0/chapterId=0`，旧支线不结算；
  - 第 2 层通关获得记忆之烬与章节奖励（`chapterRewardState=already_granted`），`quest.floor.descend` 真实换到第 3 层；第 4 层获得生命之烬（`seals=110`）；第 5 层仪式为 3 步；第 6 层获得代价之烬（`seals=111`）。
- 奖励/保存/HUD（证据）：`s05.reward.flow4`，flow，844×390；**36/36 passed**，requirement_ids `S05-PENDING-POTION/PENDING-ITEM/SAVE-FAIL/HUD`，page/script error 0，checkpoint `s05_rewards`。实际结果：
  - 满药水+满背包完成 SID01：药水进入 pending，领取返回 `potions_full` 且 pending 保留；腾出药水后领取成功；
  - 满背包完成 SID05：魔法装备进入 pending；腾出一格背包后领取成功；
  - 真实 SID03 完成期间可控 Storage 失败：`saveState=dirty`、凭据保留；恢复存储后 `quest.saveroundtrip` 为 `saveOk=true/saveMatches=true`；
  - 844×390 目标卡 `visible=true/overlaps=false/heightOk=true/leftOk=true`。
- 领域回归/生成样本（证据）：`s05.domain.evidence4`，quick，844×390；**8/8 passed**，requirement_ids `S05-DOMAIN/SAMPLES`，page/script error 0。`quest.regression.run` 返回 **80 assertions、0 failures、failedCases=""**，既覆盖原 68 条 S02～S04 断言（覆盖表/run 骨架按新契约改为 1～6 层、7 层 legacy），也新增 `s05.chapters/ritual/templates/generate/accept_parallel/backfill/explore/relic/unbroken/chapter_reward/expire_replace/snapshot`。`quest.s05.samples` 返回 **samples=120、failures=0**（6 层 × 20 个确定性种子），每层主线对象、章节 Boss、支线依赖数量/可达对象/房间目标均通过可完成性校验。
- 余烬链（证据）：`s05.echo.flow2`，flow，844×390；**22/22 passed**，requirement_id `S05-ECHO`，page/script error 0。连续下降第 2→3 层 `echoBonus=10/echoStacks=1`、第 3→4 层 `echoBonus=20/echoStacks=2`，第 4 层首通后经营地/菜单式入口进入第 1 层为 `echoBonus=30/echoStacks=0`，符合 §5.10 链式规则。
- 测试边界：后端测试隔离继续拦截 BAAS/APM 外网请求（`external_request_not_allowed`），不是游戏错误；WebGL ReadPixels 为性能提示。`visual_verdict=unverified`，截图只作流程证据，不代表视觉验收；未做真机/移动端专项。`s05.enter` 通过测试夹具临时提升 `maxDepth` 以覆盖 1～6 层，生产解锁仍只由 `commitFloorClear` 提升。
- 过程记录（已修复）：`rollDropItem` 未导入、`run.skeleton`/覆盖断言仍按 S03 单层、显式支线模板未从 `spawnFloorQuest` 转发、`missingSince=0` 导致 10 秒失效不触发、无 run 时 `chapterForDepth(0)` 误解析为第 1 章、测试观察返回过深对象。均按真实错误修复并复测通过，不作为遗留缺陷。
- 未完成项：S06 成长 UI/回响录/推荐、S07 SID09～SID16/终章/无尽、第七至九层内容、真实发布/付费改动未实现。S05 completed 只代表第 1～6 层基础章节与八种基础支线。

### 6.11 S06 验证台账（最终源码）

- 单元：S06；最终源码 `source_sha 以最终平台证据台账为准`。平台 `project.check(profile=fast)` 成功，direct 模式，`compiled=false`、`runtime_verified=false`；这部分只证明静态/模块/JSON。
- 最终浏览器证据：`game.self_test.browser.submit`，scenario `quest.s06.guide.flow`，`request_key=s06.flow.17`，`job_id=15029ed7-aa9a-4df8-a904-5ef6e4111c7f`，844×390，Chromium 145；**78/78 passed**，`page_errors=0`、`script_errors=0`，6 个流程检查点已捕获。断言覆盖首次提示一次性、余烬之声关闭与安全区、章节节点/三烬印/奖励格/任务分类、回响录分页/返回、pending 满药水失败与成功领取、营地推荐、死亡建议、刷新保持和触控入口。
- 领域证据：同一最终 flow 的 `quest.regression.run` 返回 **94 assertions、0 failures、failedCases=""**；S02～S05 行为未出现回归失败。
- 运行边界：测试隔离拦截 BAAS/APM 外网请求，属于环境诊断，不是游戏脚本错误；平台 `visual_verdict=unverified`，检查点只作为流程证据，未宣称主观视觉或真机验收通过。
- 未完成项：S07 危险支线 SID09～SID16、终章、无尽与第 7～9 层；S08 综合回归/节奏收口；真实发布、IAP/IAA 与 `gameVersion` 均未触碰。

### 6.12 S07.1 验证台账（当前源码）

- 单元：S07.1；最终浏览器证据绑定当前源码快照，具体 `source_sha`、artifact 与任务引用以平台交付台账为准；`project.check(profile=fast)` 通过（direct，`compiled=false`、`runtime_verified=false`）。
- 静态证据：`game.self_test.static.inspect` 8 文件通过，bundle `5ab0d08202822a1b12f09b58e5502669ef2931134b0bd8715c67ff6ebaf266e1`；关键 SHA-256：`data/quests.js`=`f3cd8ec9b81d760cd91276c2f97fc062622f176a40804de370516ab920e2f1a7`，`quests.js`=`3f05f53cdebd3ef851bfd01433b31077672af0ccaac16900bf54f5188fade1e5`，`world.js`=`e53fa6369c38725d9e21fcfbd092980081a775efb9529061f07660d87d7d263f`，`ui.js`=`01c14b8b9a884f8e7d63174935fffb961d4a0e59428bdbcf4e2e2c8e62e3e991`，`styles.js`=`3ce4015274d49845549394d58d8c4556369ac2adfd35a44f652938563fc18be7`，`guidance.js`=`c96303f7e25ddb82fc6a0dfb4b75b83cf503834049cd69397e938d4b68d971bc`，`questSystemsContract.js`=`b2d796e1e89acee1461f88d9d755a5992e8bdcc0c2a3d312d0a7a008b3d15e5d`，`questSystemsRegression.js`=`ce9992ef6dfe5f37d7a43b3c81ad06b804851ef0b40fbce0f9ac7795920cca9b`。
- 浏览器主流程（证据）：`game.self_test.browser.submit`，scenario `s07.1.danger.flow`，flow，844×390，Chromium 145；**49/49 断言通过**，`page_errors=0`、`script_errors=0`，checkpoint `s07_1_danger_flow`。覆盖：SID11 第三危险槽仅手动接取、危险徽标/倒计时 UI、面板暂停冻结（`clockDelta=0`）、SID11 超时失败且无奖励；SID10 开箱刷 5 名守卫并击杀完成；SID13 Boss 第 2 次召唤失败；SID14 Boss 交战后 120 秒超时失败；SID09 符文、SID16 商队遗物、SID12 腐化图腾真实完成。
- 领域回归（证据）：同一流程内 `quest.regression.run` 返回 **102 assertions、0 failures、failedCases=""**；新增用例覆盖 SID09～SID16 全部八种模板、第三危险槽、计时冻结、超时/Boss 召唤失败、危险奖励与快照；SID15 词缀悬赏由领域用例完成（浏览器主流程未单独拉取该随机模板）。
- 证据门禁：`game.self_test.evaluate` 返回 `verdict=passed`、`failed_evidence=[]`、`missing_requirements=[]`、`functional_verdict=passed`；`visual_verdict=not_required`（旧项目无视觉契约），截图只作流程证据。
- 环境边界：后端测试隔离继续拦截 BAAS/APM/IAP 外网请求，属于环境诊断，不是游戏错误；WebGL `ReadPixels` 为性能提示。未做真机/移动端专项。过程记录：`press` 步骤需提供可聚焦 target（已改为 `body`）；S07.1 首轮浏览器诊断暴露 `s05.templates` 仍按 8 项断言（已更新为 16 项），以及多步目标完成后快照回落到第一步（已改为显示最后一步），均按真实错误修复后复测通过。

### 6.13 S07.2 验证台账（当前源码）

- 单元：S07.2；最终浏览器与样本证据绑定当前源码快照，具体 `source_sha`、artifact 与任务引用以平台交付台账为准；`project.check(profile=fast)` 通过（direct，`compiled=false`、`runtime_verified=false`）。
- 数据与规则：`QUEST_COVERAGE.fullDepths` 扩到 1～9；`QUEST_CHAPTERS` 新增 id=4「第三章 · 三印归位」（7～8 层，3 个 `seal_anchor`，Boss `warden` 三印守门者）与 id=5「终章 · 回响尽头」（9 层，3 个 `rift_spire`，Boss `echo_shadow` 回响之影）；两章 `rewardDeferred=true`、`sealKey/sealName` 为空，`chapterHasSeal` 为 false。`beginFloorQuest`/`commitFloorClear` 不生成或提交 8/9 层章节奖励，快照返回 `chapterRewardState='deferred'`；第 10 层起 `legacy`。
- 世界与表现：7～9 层使用同一主线仪式/Boss/最终交互闭环，锚点与尖塔固定生成、可寻路、可交互；`world.interactLabel`/交互光柱/可发现提示区分两种新对象。`data/monsters.js` 新增三印守门者与回响之影独立 Boss 数据；回响之影 1680 HP、冷色、`fan/nova/charge/summon` 四技能、独立台词，并在交战与死亡时触发冷色回响；`monsterModels.js` 映射 `warden/echo_shadow` 并调大体型，`renderer3d.js` 使用幽灵材质、漂浮与专属程序化残影回退。
- UI：章节条扩展到 5 节；无烬印章节显示“无新增烬印”，不出现空烬印槽或空名称；目标面板区分“章节回响/已封存 · 待终章结算”；营地与目标面板提示改为第 1～9 层需完成仪式/守门者、第 10 层起 old flow。`quest.s07.floor` 提供短键只读投影，避免预览桥单对象过大。
- 浏览器主流程（证据）：`s07.2.floors`，flow，844×390，Chromium 145；**21/21 断言通过**，`page_errors=0`、`script_errors=0`。覆盖：真实进入第 7 层并确认第三章/三印守门者/3 个 `seal_anchor`；依次真实通关 7、8、9 层；第 8 层章节完成、无烬印、奖励 deferred；第 9 层终章完成、Boss `echo_shadow` 回响之影、3 个 `rift_spire`；目标面板 5 个章节节点、2 个“无新增烬印”；营地远征区提示包含“第 1～9 层”与“无新增烬印”。
- 样本与领域（证据）：`s07.2.samples`，flow，844×390；**6/6 通过**。`quest.s05.samples` 覆盖 1～9 层 × 20 个确定性种子，返回 **samples=180、failures=0、depths=9**；`quest.regression.run` 返回 **107 assertions、0 failures、failedCases=""**。新增领域用例覆盖章节元数据、7/8/9 层仪式对象、回响之影独立 Boss 数据、8/9 层延迟奖励与 1～9 层连续覆盖。
- 证据门禁与环境：最终 `game.self_test.evaluate` 以平台台账为准；`visual_verdict=unverified`（旧项目无视觉契约），截图只作流程证据。后端隔离继续拦截 BAAS/APM/IAP 外网请求，属于环境诊断，不是游戏错误；WebGL `ReadPixels` 为性能提示。过程记录：首次 `app.ready` 断言在适配器注册前执行导致 `observation_not_declared`，改为先 `wait_visible` 再执行动作；`quest.s07.state` 对象过大导致 `object_too_large`，新增 `quest.s07.floor` 短键投影；目标面板本身没有“第 1～9 层”提示（提示在营地远征区），按真实页面修正浏览器步骤后复测通过。
- 未完成项：S07.3 的章节奖励二选一、称号、终章结算、无尽解锁与继续/返回闭环；S08 综合回归；真实发布/付费改动。S07.2 completed 只代表第 1～9 层主线内容与终章 Boss 已可真实进入、通关和查看，不代表无尽或结算已完成。

### 6.14 S07.3 验证台账（当前源码）

- 单元：S07.3；最终浏览器、截图与领域证据绑定当前源码快照，具体 `source_sha`、artifact 与任务引用以平台交付台账为准；`project.check(profile=fast)` 通过（direct，`compiled=false`、`runtime_verified=false`）。
- 数据与规则：`data/quests.js` 第四章（8 层）`chapterReward={choice:true,itemRarities:['set','unique']}`，第五章（9 层）`chapterReward={itemRarity:'unique',title:'拾烬者',endlessUnlock:true}`；两章继续无 `sealKey`，不产生第四枚烬印。`defaultQuestProfile`/`sanitizeQuestProfile` 增加 `titles[]` 与 `endless.unlocked`；新增 `QUEST_TITLE_FINALE`、`QUEST_ENDLESS_UNLOCK_DEPTH=10`。
- 奖励账本：`commitDeferredChapterReward` 在第 8 层首通创建 `pending:chapter:c4:choice`，两个选项由本层 `run.questRng` 的 `rollDropItem` 生成套装/暗金装备，来源键 `chapter:c4`，未选择不写章节凭据、不自动入包或转金币；第 9 层首通自动承接保底暗金、写 `chapter:c5`、称号只加一次并解锁无尽，满包转 pending。`choosePendingReward` 校验选项与承载入口，装备/材料按现有背包/堆叠规则承接，失败（如满包）保留 pending，成功才移除并写章节凭据与 `rewardClaimed`；重复选择返回 `not_found`。
- 世界与 UI：`world.commitFloorClear` 对 8/9 层调用延迟章节奖励，第 9 层首通生成 `ui.finale` 并打开终章面板；新增 `game:questChoose`、`game:finaleContinue`、`game:finaleReturn`，继续真实进入第 10 层 legacy 无尽，返回真实进入 `camp`；换层/新建远征清理终章面板。`ui.js`/`styles.js` 增加二选一按钮行、章节奖励状态、称号/无尽展示、终章结算面板与安全区；`guidance.js` 推荐“选择/领取”待选奖励。第 10 层起不显示章节奖励或烬印承诺。
- 浏览器主流程（证据）：`s07.3.final.main`，flow，844×390，Chromium 145；**18/18 断言通过**，`page_errors=0`、`script_errors=0`。覆盖：第 8 层首通后 `choice_pending` 两个真实装备选项、待选行可见、适配器选择后入包并写 `chapter:c4`、第 9 层终章面板打开并显示称号/无尽/保底暗金、继续进入第 10 层且 `endless=true`、第 10 层无章节奖励/新烬印。重复选择与满包由领域回归覆盖。
- 返回路径（证据）：`s07.3.return`，flow，844×390；**9/9 断言通过**，`page_errors=0`、`script_errors=0`。第 9 层首通后终章面板返回按钮真实回到 `camp`，深度保持 9、称号与无尽保留、终章面板关闭。
- 领域回归（证据）：`quest.regression.run` 返回 **112 assertions、0 failures、failedCases=""**；新增 `s07.choice_pending/choice_apply/choice_full/finale_reward/persist`，覆盖二选一 pending、选择成功后凭据与记录、满包保留、终章只结算一次/称号不重复/无尽解锁/无新烬印、清洗后选项/称号/无尽保留与重载后可选择。
- UI 截图（证据）：实现阶段选择界面截图流程 9/9 通过，独立 vision 确认两个选项按钮完整可见且未被摇杆遮挡；`visual_verdict=unverified`，截图只作流程与遮挡检查，不冒充主观视觉验收。
- 过程记录（已归因）：首轮面板候选按钮使用的选择器同时匹配两个合法选项，Playwright 以 `locator_strict_mode` 报 `selector_ambiguous`；改用面板内唯一的待选行选择器后 18/18 通过。这不是按钮被遮挡或不可点击，而是测试选择器不唯一；真实触控仍建议在 S08/真机专项复核。
- 环境边界：后端测试隔离继续拦截 BAAS/APM/IAP 外网请求，属于环境诊断，不是游戏错误；WebGL `ReadPixels` 为性能提示。未做真机/移动端专项。
- 未完成项：S08 综合回归与节奏收口；完整无尽模板/奖励体系；真实发布、IAP/IAA 与 `gameVersion` 未触碰。S07.3 completed 只代表章节二选一、终章结算/称号/无尽入口与继续/返回闭环，不代表独立无尽玩法扩展已完成。

### 6.15 S08 验证台账（当前源码）

- 单元：S08；浏览器证据绑定游戏源码快照 `source_sha=293b599e649a7f013b66e7e3c5b547a77c86581f71e970ad2cb55852829c4a78`。`project.check(profile=fast)` 通过（direct，`compiled=false`、`runtime_verified=false`）；交接文档改写后其工作区快照为 `7309f40ca3ef6e5b0ddaf75e9d297681c360186cf0029ac5608eefe09e719bda`，但四个游戏/自测源码文件 SHA-256 与 bundle 未变，不代表游戏源码变化。`game.self_test.static.inspect` 4 文件通过，bundle `e88270d905c1d5b371429b5d30c2a77198015e70c3e76d4e05a8e7c9c62c3edb`。关键 SHA-256：`src/game/guidance.js`=`0cc32b333c2c2afa2c0f03695693356f2538a21c487eab183c9f02c3d23e6732`，`src/self-test/questSystemsContract.js`=`b480c46494cad6978e165e3f9d0e1fe47c82d7d5110306fd0bff16f90f1add7d`，`src/self-test/questSystemsRegression.js`=`a4823e63f5f8d5c193a0dbf34c909fa48b056fe2ddf22a3a3b295b4f5db68747`，`src/self-test/projectSelfTestContract.js`=`c27c202e06d4c467eb25af6ebec929a5692e529bad5982a7f9e4a2c478645c33`。
- 实际落地：`guidance.js` 新增 `questFunnel` 本地完成统计/漏斗投影（只读 `profile.quest` 凭据与当前 run，不新增持久化字段、不上报网络）；`questSystemsContract.js` 新增 `s08.matrix`、`s08.regression`、`s08.classes`、`s08.systems`、`s08.slot.start`、`s08.samples` 与浅层 `s08.last`；`questSystemsRegression.js` 新增 S08 迁移/多槽/章节/16 模板/奖励单调性/漏斗/终章边界用例；`projectSelfTestContract.prepareCombat` 修复 S04 营地优先后未进入地牢导致 `run` 为空的测试夹具缺口。未改战斗、任务、掉落、经济或 APM 生产规则。
- 浏览器证据（844×390，Chromium 145，均绑定 `source_sha=293b…`）：`s08.core.flow` **42/42**、`s08.rewards.flow` **33/33**、`s08.classes.flow` **10/10**、`s08.finale.continue` **13/13**、`s08.finale.return` **13/13**、`s08.slots.flow` **23/23**；page/script error 0。覆盖教学→第 1 层通关→换层、营地冻结/恢复/死亡、菜单/真实 reload/多槽隔离、满包/满药水/待领取/保存失败/重复事件、四职业真实普攻、装备/镶嵌入口/熔炉/药水/六营站点、8/9 层二选一/终章/第 10 层无尽/返回营地、HUD 安全区与 Canvas 回退。
- 领域与样本：`s08.regression` 返回 **119 assertions、0 failures、failedCases=""**（计数 job `cb064fe3-6efb-41bc-81fb-d32f71051366`）；`s08.samples` 覆盖 1～9 层 × 20 个确定性种子，返回 **samples=180、failures=0**。
- 证据门禁：`game.self_test.evaluate(acceptance_id=S08-COMPREHENSIVE)` 返回 `verdict=passed`、`functional_verdict=passed`、`failed_evidence=[]`、`missing_requirements=[]`、`visual_verdict=not_required`（旧项目无视觉契约）。
- APM 预检：`apm_sdk_preflight(mode=check)` 显示当前 `mta-apm-aig` 0.1.7、目标 0.1.8 可升级；本轮未升级、未改 APM，聚合查询网关不可用，不把预览日志当线上健康数据。任务完成统计采用本地 `questFunnel`，不新增线上埋点。
- 节奏核对：5 章、1～9 层 `full`、16 个支线模板唯一、2 项并行、第 4 层起 35% 危险槽、引导 90 秒节流/队列 4；主线金币 `80+25×层`，支线金币 `90+10×层`（1～9 层 100～180）。支线金币在 3～9 层低于策划稿 §4.6 的分层上限带，本轮未擅自改经济，保留为后续产品决定。
- 环境与验证缺口：后端测试隔离继续拦截 BAAS/APM/IAP 外网请求（`external_request_not_allowed`），属于环境边界，不是游戏错误；WebGL `ReadPixels` 为性能提示。未做真机/WebView 专项、未做 release/发布、未扩展完整无尽模板/奖励体系。真人可理解性与主观乐趣未取得真人样本；截图只作流程证据，不冒充视觉验收。
- 过程记录（测试/场景修正，非生产缺陷）：首轮适配器注册前立即断言导致 `observation_not_declared`，改为等待 `#app[data-loading-state="ready"]`；`quest.s07.state` 单对象过大改为 `quest.s05.compact`/`quest.questchecks`/`quest.s07.floor`；四职业夹具 `fixture:TypeError` 归因于 `prepareCombat` 未进入地牢，已修复；`s08.last` 深层对象触发 `arguments_too_deep`，已改为浅层标量；`game.startslot` 返回整份 snapshot 触发 `object_too_large`，新增紧凑 `s08.slot.start`；终章 flow 先建角色再通关；死亡后 `runPresent` 在 revive 前为 true，修正断言。复测均通过。

## 7. 下一新对话执行卡

### 当前执行单元：无（S08 completed，本批 S01～S08 收口）

**实际结果：** S08 已完成综合回归、节奏核查与测试夹具修复；六条浏览器 flow 共 134/134 断言通过，领域 119/0，180 种子 0 失败，证据门禁 passed（visual not_required）。详见 §6.15。未自动发布，未改付费/IAP/IAA/gameVersion。

### 下一建议单元：无

**说明：** 本批 S01～S08 已收口。如继续做完整无尽模板/奖励体系、真实发布、IAP/IAA 或真机/WebView 专项，需要用户单独指定范围。

### 历史执行卡：S06——渐进式成长引导与完整配套 UI（completed）

**实际结果：** 已完成首次提示/余烬之声一次性调度与关闭、章节节点/三烬印槽、任务分类/奖励预览/待领取反馈、回响录分页与返回、营地推荐下一步、死亡页建议、刷新保持、触控命中与 844×390 安全区。UI 全部读取 `floorQuestSnapshot`/引导纯投影，不直接发放奖励、消费、装备或加点。

**落地文件与关键符号：** `src/game/data/quests.js`（`QUEST_GUIDE`/`QUEST_CODEX`/提示工厂）、新增 `src/game/guidance.js`（`voiceCandidates`/`chapterTimeline`/`sealSlots`/`recommendNext`/`deathAdvice`）、`src/game/quests.js`（奖励/章节/烬印/待领取快照）、`src/game/world.js`（voice/codex/guide/death 入口与反馈）、`src/game/ui.js`（完整 S06 UI）、`src/game/styles.js`（安全区与 44×44 命中区）、`src/self-test/questSystemsContract.js` 与 `questSystemsRegression.js`（观察/动作/领域回归）。

**验证：** 最终源码 `source_sha 以最终平台证据台账为准`；`s06.flow.*（最终 job 引用以平台证据台账为准）78/78 passed，page/script error 0；领域 94/0。文档改写后须用新的 request_key 重跑同一最终 flow 再确认哈希绑定。

**停止：** 未进入 S07；SID09～SID16、危险支线、终章、无尽及第 7～9 层仍未实现。

### 历史执行卡：S05——第一至第六层基础章节与 SID01～SID08（completed）

**实际结果：** 第 1～6 层固定章节/Boss/火盆·根须·魂灯仪式、章末记忆/生命/代价三烬印与章节奖励；SID01～SID08 八种支线、每层两项、首个轻量自动接取、最多两项并行、晚接回填、放弃重接、失效替换、满包/满药水 pending、保存失败与 HUD/面板同源均已完成。平台检查通过；`s05.sid.flow2` 42/42、`s05.chapter.flow2` 59/59、`s05.reward.flow3` 36/36、`s05.domain.evidence3` 8/8（领域 80 断言 0 失败、120 样本 0 失败），page/script error 0；详见 §6.10。未进入 S06。

### 历史执行卡：S04——可行走 3D 营地（completed）

**实际结果：** 独立 `camp` 区域与固定 22×15 地图/碰撞/七站点、独立 3D 场景/相机/角色、营地和平 HUD、五类服务页往返、地牢挂起/恢复、死亡回营、菜单/继续、营地丢物/换装边界、Canvas 回退与触屏交互均已完成。平台检查与静态证据通过；`camp.s04.a12` 55/55、`camp.s04.a3` 52/52、`camp.s04.a45` 53/53，领域 68 断言 failures=0，page/script error 0，证据门禁 passed；详见 §6.9。未进入 S05。

### 历史执行卡：S03——第一层端到端纵切片（completed）

**开始条件：** S02 completed，用户明确指定只执行 S03。若用户未指定，先报告建议，不自行开工。

**实际结果：** 第 1 层正式主线/轻量支线/唯一通关入口/HUD 与旧档兼容已完成；平台检查通过，`quest.s03.floor.flow` 59/59（S03-A1～A6）、`quest.s03.savefail` 16/16、领域 61 断言 failures=0，page/script error 0。详见 §6.8。未进入 S04。

**先读：** 本文与总清单 → 总清单 §5.2/§5.3/§5.4/§5.6/§5.7/§5.9/§5.11/§5.13/§5.14 → 本文 §6.7 → `world.js` 的 `startRun`、`bossDeath`、`descend`、`enterDungeon`、`endRunQuests` 与教学衔接 → `ui.js` 的 `renderHud`/`renderPanel`/`panelSignature` → `dungeon.js` 的可达/出生/Boss 房只读辅助 → 现有自测合同。不要重读无关支付/资源/SDK。

**允许修改：**

- `src/game/quests.js`、`src/game/data/quests.js`：第 1 层主线/1 个轻量支线、奖励、覆盖表。
- `src/game/world.js`：主线激活、`commitFloorClear`、`requestDescend`、任务对象生成/事实/生命周期、教学结束接线。
- `src/game/ui.js`、`styles.js`：简版目标 HUD/详情与 `O` 键、触屏按钮；只读任务快照，不直接发奖。
- `src/game/dungeon.js` 只读可达辅助；`tutorial.js` 只做完成/跳过通知。
- 自测合同与两份交接文档。

**禁止：** S04 可行走营地地图、SID01～SID08 全量、SID09～SID16、危险目标、终章/无尽、真实付费/发布；不重写渲染器，不删除旧深层路径。

**本段交付（按总清单 §5.13 与 S03 复选条目）：**

1. 教学 `done/skipped` 后激活第 1 层主线，教学怪/教学掉落不计。
2. 两座可达火盆 + Boss 条件 + Boss 房最终交互；先仪式后 Boss、先 Boss 后仪式都可完成。
3. 唯一 `commitFloorClear` 提交首通/奖励/解锁/开门；`requestDescend` 校验 `exitActive && cleared` 与距离；不能靠营地选层绕过。
4. 1 个轻量支线（自动接取）、奖励承接/待领取；满包/满药水/刷新/重进不重复。
5. 简版目标 HUD/详情（`O` 键；844×390 安全区）；第 2 层起 `legacy` 保持旧通关，不露空任务、不误锁层。
6. 旧档 `maxDepth>1` 可进深层，不补发历史首通；`scaffold_echo` 由正式主线替换，不能只改名。

**验证要求（全做）：** 平台检查通过；浏览器 flow 覆盖 S03-A1～A6；领域回归扩展且 `failures=0`；page/script error 0；`commitFloorClear` 重复事件/重进幂等；满包/保存失败可观察。

**停止条件：** 上述有当前源码证据后停止，S03 标 completed；不自动进入 S04，不宣称营地或八种支线完成。

### 历史执行卡：S02.4——领域回归与真实交互回归（completed）

**开始条件：** S02.1～S02.3 completed，用户明确指定只执行 S02.4。若用户未指定，先报告建议，不自行开工。

**实际结果：** 未改运行时代码/配置/资源/自测合同；领域回归 55 断言 0 失败；浏览器 `quest.s02.4.regression` 65/65；F/触屏/世界点击、拒绝矩阵、任务/奖励、满包/满药水、保存失败与旧战斗/教学均通过；证据门禁 passed（visual not_required）。详见 §6.7。

### 历史执行卡：S02.3——最小任务实例、计数与奖励凭据

**开始条件：** S02.1、S02.2 completed，用户明确指定只执行 S02.3。若用户未指定，先报告建议，不自行开工。

**先读：** 本文与总清单 → 总清单 §5.4、§5.6、§5.7、§5.9、§5.14 → S02.2 已落地的 `src/game/quests.js`（controller/事实/交互）、`src/game/world.js`（`startRun`、`emitQuestFact`、`requestInteract`、`endRunQuests`）→ `player.js` 的 `profile.quest` 清洗 → `stackInventory.js` 的现有材料/药水入口 → 现有自测合同。不要重读无关支付/资源/SDK。

**允许修改：**

- `src/game/quests.js`、`src/game/data/quests.js`：一个最小任务模板/实例、事实计数、完成判定、奖励凭据与 pending。
- `src/game/world.js`：真实生成一个最小任务实例、完成时调用奖励账本、保存与事实接线；不重建地图。
- `src/self-test/questSystemsContract.js`、`questSystemsRegression.js`：任务/奖励观察、真实前态与回归。
- 两份交接文档。
- 若保存失败路径确实无法用现有返回值和注入观察，再最小改动 `src/core/save.js` 并说明影响。

**禁止：** UI/`styles.js`、`dungeon.js`/`tutorial.js`、资源、配置面板、构建发布、付费；不做第 1 层主线、不做 HUD、不做 `commitFloorClear`、不接多个支线模板、不发首通/余烬/烬印。奖励不改现有库存/堆叠规则。

**本段交付：**

1. `run.quests.targets` 中一个真实最小任务实例（优先绑定本层实际生成的怪物/对象，目标可完成），随 run 销毁；不进入 `interactables` 真值以外的第二份状态。
2. 事实驱动计数：`monster.killed` / `interact.committed`（按模板需要）推进；重复事件和过期 seq 不重复计数。
3. 完成判定只发生一次；奖励只确定一次，使用现有金币/材料/药水入口，凭据键进入 `profile.quest.receipts`，重复事件/重进不补发。
4. 满背包/药水满按 §5.7 进入 `profile.quest.pending`（已有清洗字段），领取成功才移除；保存结果可观察，不出现半份奖励。
5. 自测：任务摘要、进度、凭据/pending、重复事件、满包/满药水、保存失败（若可控）与旧交互/战斗不退化。

**验证要求（全做）：**

1. 平台检查通过。
2. 真实进层后最小任务实例生成，目标来自真实本层内容且可完成。
3. 真实击杀/交互推进计数；重复事实不重复推进。
4. 完成后奖励只发一次；重复事件、重复读档/重进不补发。
5. 满包/药水满进入 pending；领取成功后入包/入堆叠，凭据不重复。
6. 保存结果可观察；失败路径不产生凭据已存但奖励未存的半份状态。
7. 领域回归 0 失败；S02.2 交互与旧战斗/教学最小冒烟不退化。

**停止条件：** 1～7 有当前源码证据后停止；S02.3 标 completed、S02 保持 partial（S02.4 未做），记录 S02.4；不自动进入 S02.4/S03，不做第 1 层主线或 HUD。

## 8. 阻塞与下一步

- 当前技术阻塞：无。
- 当前待定事项：支线金币在 3～9 层低于策划稿 §4.6 的分层上限带；本轮未擅自改经济，保留为后续产品决定。完整无尽模板/奖励体系、真实发布、IAP/IAA、真机/WebView 专项均未获授权。
- 可测性债务（不阻塞）：预览桥单任务仍 `capabilities_truncated=true`（上限 100）。S08 已用 `s08.matrix`、`s08.last`、`s08.regression`、`quest.s05.compact`、`quest.questchecks`、`quest.s07.floor` 等浅层投影；后续继续优先复用紧凑字段，避免新增动作/观察挤掉既有能力。
- 视觉债务（不阻塞）：旧项目无视觉契约，`visual_verdict=not_required`；六条 flow 的截图只证明流程与页面存在，不是主观视觉验收。真实触控与真机/WebView 仍需单独专项。
- 体验验证缺口：未取得真人样本，不能声称新人可理解性/主观乐趣已验证。
- 下一建议：无（本批 S01～S08 收口）。后续工作需用户明确指定，不自动发布或扩展完整无尽。

## 9. 紧凑变更记录

| 交接修订 | 单元 | 实际变化 | 阶段/验证结论 | 下一建议 |
| --- | --- | --- | --- | --- |
| 1 | INIT | 首次建立总清单与分段规则、现状进度与交接卡；只读复核现有工程 | 文档初始化完成；目标功能未开发、未进行玩法验收 | S01 |
| 2 | S01 | 定稿 D01～D12、状态/区域/交互/事实/奖励/迁移/随机/增益/暂停/配置；首层切片与深层兼容；拆出 S02.1；同步两文档 | 契约闭合、一致性审查完成；未改源码/配置/资源，未构建/试玩 | S02.1 |
| 3 | S02.1 | 新增 quests/data 与自测合同；接入 area/activityContext、profile.quest v1 迁移、run 骨架/runId/questRng/clockMs、五类事实去重、保存结果/lastSave；同步两文档 | S02.1 completed；平台检查与静态证据通过，浏览器主流程 29/29、移动/教学 13/13；未做交互/生成/奖励/HUD；S02 保持 partial | S02.2 |
| 4 | S02.2 | 新增 run.interactables 与交互对象契约；接入 requestInteract 单入口、优先级/距离/视线/面板/区域/防重/引导；F/触屏/世界点击共用入口；interact.committed 事实与生命周期；新增自测动作/观察/领域回归；同步两文档 | S02.2 completed；平台检查通过，浏览器主场景 36/36、旧路径场景 13/13，page/script error 0；未做任务实例/奖励/HUD；S02 保持 partial | S02.3 |
| 5 | S02.3 | 新增 scaffold_echo 最小任务实例、事实计数/完成、一次性奖励账本、凭证/待领取（含药水/材料清理）与奖励 host/领取入口；新增自测观察/动作与 19 条领域断言；同步两文档 | S02.3 completed；平台检查通过；浏览器靶向场景 49/49、领域 55 断言 failures=0、page/script error 0；未做第 1 层主线/HUD/开门；S02 保持 partial | S02.4 |
| 6 | S02.4 | 未改运行时代码/配置/资源/自测合同；以 `quest.s02.4.regression` 复核领域、真实交互、旧战斗/教学、满包/保存失败与生命周期；同步两文档与指纹、修订 | S02.4 与 S02 completed；平台检查与 static.inspect 通过；浏览器 65/65、领域 55 断言 failures=0、page/script error 0；证据门禁 passed；S03 未开始 | S03 |
| 7 | S03 | `data/quests` 覆盖表/正式主线/支线/奖励键；`quests` 主支线生成、对象可用性、延迟去重、奖励账本共用；`world` 第 1 层生成/激活/`commitFloorClear`/`requestDescend`/Boss 门槛/HUD 投影/提示；`ui` 目标卡/详情/待领取/`O`；`styles` 目标卡安全区；`dungeon` 可达辅助；`input` KeyO；`tutorial` 完成通知；自测合同 61 断言与新动作/观察；移除游戏路径中的 `scaffold_echo`；同步两文档 | S03 completed：平台检查通过；`quest.s03.floor.flow` 59/59（S03-A1～A6）、`quest.s03.savefail` 16/16、领域 61 断言 failures=0、page/script error 0；visual unverified；S04 未开始 | S04 |
| 8 | S04 | 新增 `camp.js` 独立地图/碰撞/站点；`world` area=camp、挂起/恢复、死亡回营、菜单继续、营地服务/丢物/合成/换装边界；`renderer3d` 独立营地场景/相机/道具/角色与覆盖层；`renderer` Canvas 营地回退；`ui/styles/input/tutorialUI` 和平 HUD、服务返回、触屏交互；`tuning` 营地参数；`threeRendererAdapter/createGame` 营地首帧；自测合同与回归扩展到 68 断言；同步两文档 | S04 completed：平台检查与 18 文件静态证据通过；`camp.s04.a12` 55/55、`camp.s04.a3` 52/52、`camp.s04.a45` 53/53、领域 68/0、page/script error 0；证据门禁 passed；独立 vision 复核通过；S05 未开始 | S05 |
| 9 | S05.1/S05.2 | `data/quests` 扩到 1～6 层章节/Boss/仪式/三烬印、SID01～SID08 模板与限制；`quests` 通用主线生成、八种支线生成/回填/接取/放弃/失效替换/章节奖励、快照 sides/chapter/seals；`world` 2 火盆/3 根须/3 魂灯、章节 Boss、支线对象/碎片/效果、房间访问事实、余烬链 MF、120 样本入口；`ui` HUD/面板支线接取放弃与章节烬印；自测合同/回归扩到 80 断言与 120 样本；同步两文档 | S05 completed：平台检查与 10 文件静态证据通过；`s05.sid.flow3` 42/42、`s05.chapter.flow3` 59/59、`s05.reward.flow4` 36/36、`s05.echo.flow2` 22/22、`s05.domain.evidence4` 8/8（领域 80/0、样本 120/0）、page/script error 0；visual unverified；S06 未开始 | S06 |
| 10 | S06 | `data/quests`/`guidance` 引导与回响录纯投影；`quests` 快照扩展；`world` 余烬之声/codex/推荐/死亡建议/待领取反馈；`ui/styles` 完整配套 UI 与安全区；自测合同与领域回归扩展 | S06 completed：最终 `s06.flow.17` 78/78，page/script error 0，领域 94/0；最终 source_sha=`5147abd1e9c0a2de68a42836630f0f1fb84115333f1e32370197dc293205a39f`；未进入 S07 | S07 |
| 11 | S07.1 | `data/quests` 新增 SID09～SID16/危险字段/第三槽限制；`quests` 危险计时/失败/奖励/快照；`world` Boss 事件、SID10/SID12 波次、SID09 保底、失败反馈；`ui/styles` 危险徽标/倒计时；自测合同与 8 条领域用例 | S07.1 completed：`s07.1.danger.flow` 49/49，page/script error 0，领域 102/0；source_sha 与 job 以平台证据台账为准；未进入 S07.2 | S07.2 |
| 12 | S07.2（启动） | 登记 S07.2 范围与停止点；扩展覆盖表、第三/终章数据与 `rewardDeferred` 骨架 | S07.2 in_progress；未宣称完成 | S07.2 |
| 13 | S07.2 | `data/quests` 覆盖 1～9、第三/终章、无烬印与延迟奖励；`data/monsters` 新增 `warden`/`echo_shadow`；`quests` 延迟章节奖励/快照；`world` 7～9 层仪式、标签、Boss 回声；`monsterModels/renderer3d` 幽灵材质与残影；`ui/guidance` 5 章节条、无烬印标签与提示；自测合同 `quest.s07.floor`、9 层样本与 5 条领域用例 | S07.2 completed：`s07.2.floors` 21/21、`s07.2.samples` 6/6（180 样本 0 失败），领域 107/0，page/script error 0；source_sha 与 job 以平台证据台账为准；未进入 S07.3 | S07.3 |
| 15 | S07.3 | `data/quests` 第 4/5 章延迟奖励改为二选一/终章结算，新增称号与无尽字段；`quests` 延迟章节奖励、二选一 pending、领取幂等与清洗；`world` 终章面板、继续/返回入口与换层清理；`ui/styles/guidance` 选项按钮、称号/无尽、终章面板与推荐；自测合同与 5 条领域用例 | S07.3 completed：`s07.3.final.main` 18/18、`s07.3.final.return` 9/9，领域 112/0，page/script error 0；source_sha 与 job 以平台证据台账为准；S07 整体 completed，S08 未开始 | S08 |
| 17 | S08 | 新增 S08 只读矩阵/真实动作与 `questFunnel` 本地统计；修复 `prepareCombat` 在 S04 后未进入地牢的测试夹具；更新两文档 | S08 completed：`s08.core.flow` 42/42、`s08.rewards.flow` 33/33、`s08.classes.flow` 10/10、`s08.finale.continue` 13/13、`s08.finale.return` 13/13、`s08.slots.flow` 23/23；领域 119/0；180 种子 0 失败；证据门禁 passed（visual not_required）；source_sha=293b… | 无（本批收口） |
