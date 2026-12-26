# 阶段 A · 稳定基线验收记录

日期：2026-12-24  
任务书：[v2-task-01-stable-baseline.md](./v2-task-01-stable-baseline.md)  
结论：离线回归、构建和无头浏览器抽检已完成。真机广告、支付、云端登录未测，阶段 A 总验收不关单，也不进入阶段 B。

## 怎么复查

在 `minigames/anheihuixiang` 执行：

```powershell
node scripts/selftest-20261218.mjs
node scripts/stage-a-save.mjs
node scripts/stage-a-input.mjs
node scripts/stage-a-data.mjs
node scripts/stage-a-diagnostics.mjs
node scripts/stage-a-platform.mjs
npx pnpm@9.15.4 run build
$env:PLAYWRIGHT_PATH = "<playwright 或 playwright-core 的绝对路径>"
node scripts/stage-a-browser.mjs
```

浏览器脚本需要本机 Edge 和 Playwright。存档、输入、平台脚本只用内存或替身，不读本机真实角色，不发起真实交易。

## 本轮结果

| 检查 | 结果 |
| --- | --- |
| 原有回归 | 43/43 通过 |
| 存档夹具 | 当前档、version 2/档案 6、缺字段残档、旧单角色、旧前缀、损坏、未来版本、写失败、云覆盖失败均通过 |
| 输入回归 | 键盘只直投一次；暂停、面板、竖屏、加载、页面隐藏不补放；失焦停止攻击；触屏药水仍采样 |
| 数据扫描 | 通过。无阻断级缺失引用 |
| 诊断日志 | 固定种子 115 条；开发显式开启，默认和正式环境关闭；开关不改变结算 |
| 平台离线 | 67 组通过，0 项待修复 |
| 构建 | 通过。保留既有大包体积警告 |
| 浏览器 | 七个用例通过。Edge 159 无头模式 |

## 持久化键

实际键名带项目隔离前缀 `pm:<projectId>:`。

| 键 | 版本 / 缺省 | 入口 |
| --- | --- | --- |
| `darkEchoProfiles` | 槽负载 version 3；档案 `profile.version` 7；缺字段由 `sanitizeProfile` 补默认 | `loadLocalSlots`、`saveSlots` |
| `darkEchoProfile` | 当前角色兼容别名，无独立版本 | 强制保存时同步 |
| `darkEchoProfiles.beforeMigration` | 迁移前原文 | `loadLocalSlots` |
| `darkEchoProfiles.beforeCloud` | 云档覆盖前的本地原文 | `applyCloudPayload` |
| `darkEchoProfiles.corrupt.<时间戳>` | 损坏原文，同一份只备份一次 | `backupCorruptSave` |
| `darkEchoRunCheckpoint` | 检查点 version 见 `runCheckpoint.js` | `saveRunCheckpoint` |
| `meta:keyLabelMap` | 调试标签，写失败不回滚主档 | `saveSlots` |
| `adRewardDaily` / `blessingAdDaily` | 当日广告次数 | `adRewards.js` |
| `localEmberWallet` | 本地展示钱包，不是权威账本 | `payments.js` |

旧前缀和裸键只读。迁移先备份再单键写入；失败不覆盖原主键。读档失败时暂停写入，菜单提供重新读取；损坏且副本可用时，确认后才恢复。清空单槽保留公共库。重置写入带时间戳的空槽，避免旧别名或较早云档把角色救回来。

## 浏览器数字

单次无头观测，不是性能承诺。耗时从建档或确认祝福计到场景就绪。峰值是第 1 层到穿戴结束、相机内存活怪和掉落，含夹具。

| 用例 | 分辨率 | 营地 / 首层 | 怪 / 掉落峰值 | 自然机关 |
| --- | --- | --- | --- | --- |
| 法师 | 1366×768 | 497 / 1743 ms | 3 / 1 | 3 |
| 圣骑士 | 844×390 | 424 / 939 ms | 14 / 1 | 3 |
| 狂战士 | 1366×768 | 398 / 671 ms | 20 / 1 | 3 |
| 德鲁伊 | 844×390 | 285 / 1084 ms | 9 / 1 | 3 |
| 触控 | 844×390 | 284 / 823 ms | 未单列 | 3 |
| 二维回退 | 844×390 | 首层 62 ms | 未单列 | 0，职业卡直达时教学仍在，教学层本来不投放机关 |

四职业都完成移动、普攻、四技能、喝药、拾取穿戴、死亡回营、刷新后同槽。触控覆盖摇杆、瞄准、拖技能、蓝药、回城、竖屏保护和横屏恢复。844×390 与 667×375 的主控件在屏内。

## 缺陷

| 级别 | 问题 | 处理 |
| --- | --- | --- |
| 阻断 | 进地牢后每帧 `wolves is not defined`，后续战斗更新中断 | 已修。狼列表改为从当前召唤物收集 |
| 阻断 | 低配直接不投放机关，判定和预警一起消失 | 已修。仍投放，只去掉尖刺、浮泡和闪烁 |
| 阻断 | 读档或迁移失败后仍可能建档、继续或清掉检查点 | 已修。失败时暂停写入，保留重试和确认恢复 |
| 阻断 | 云档写入本地失败后仍可能显示已恢复 | 已修。先备份并写成功，再改内存 |
| 严重 | 同一按键被即时回调和下一帧采样各处理一次 | 已修。技能、药水、交互、回城只直投一次 |
| 严重 | 有技能加点时，拾取键盖住蓝药 | 已修。加点出现时拾取键左移 |
| 严重 | 药引祝福没有提高药水回复 | 已登记，未改结算，避免和属性修正重复加成 |
| 严重 | 待确认订单可再次下单、广告迟到回调、上传中删槽 | 离线复验已通过，见平台脚本 |
| 一般 | 自然精灵 `nature` 元素标签、首领冲锋 / 扇形弹幕预警 | 已修：`nature` 已入元素表与技能名表；冲锋按 `distance/telegraph` 铺车道预警，扇形弹幕补前摇预警 |
| 未测 | 真机广告、支付、云端登录、系统真后台、长期加载停滞、人工判断预警可读性 | 不标成通过 |

## 回滚

- 存档：迁移前原文在 `darkEchoProfiles.beforeMigration`。云覆盖前原文在 `darkEchoProfiles.beforeCloud`。损坏原文在 `darkEchoProfiles.corrupt.<时间戳>`。不要在未备份时手改主键。
- 诊断：去掉地址里的 `stageADiag=1` 并刷新。日志不进角色档。
- 源码：本批改动都在本子游戏内。回退时按文件恢复，不要用整库重置，以免碰到其他子游戏的未提交修改。
- 233 工具链在开工检查时从 0.2.25 更新到 0.2.37，属于工具自身改动，未回滚。本批没有上传、发布或真实支付。

## 2026-12-25 复核与处理口径

本轮按运行时代码重新复核缺陷表与「需跟进未改业务」，未改任何玩法结算。自测复跑结果：`selftest-20261218.mjs` 43/43 ALL PASS；`stage-a-save` / `stage-a-input` / `stage-a-data` 通过（数据脚本三条已知提示见下）；`stage-a-diagnostics` A5 通过、115 条记录；`stage-a-platform` 67 组断言通过、0 待修复；`stage-a-browser` 七个用例 `errors:[]`（Edge 159.0.4402.78，无头）。数量盘点与代码一致：33 暗金、6 套 24 部件、45 祝福、18 怪、7 首领、13 符文之语、33 符文、6×5 宝石，未发现文档与代码冲突。

### 1. 药引祝福未提高药水回复（严重 · 已按方案 A 修复）

**代码链路（`src/game/blessings.js`、`src/game/player.js`、`src/game/world.js`）**

- 原子 `vital.potionPower` 元数据带 `stat: 'potionPower'`（`data/blessings.js`），`recomputeBlessings` 把它归入 `statMods`；`deriveStats` 经 `blessingStatMods` 写入 `stats.potionPower`（1 级 = 12，钳制 -50~100）。
- 原 `usePotion` 却走 `blessingQuery(run.blessings, 'vital.potionPower')`；该原子未进入 `snapshot.queries`，查询恒为 0，导致加成未生效（不是已经重复加成）。

**修复口径（方案 A，2026-12-25 落地）**

- `usePotion` 改读 `run.stats.potionPower`，与装备 / 祝福 statMods 同一汇总链路，只加算一次；移除该路 `blessingQuery`。原子的 `stat` 映射保留，未走 statMods 与 query 双读叠加。
- 对照试验（`stage-a-data.mjs` 同款夹具）：maxLife 1000、初始生命 1，未选 / 选 1 级药引回复 **350 / 392**；`stats.potionPower=12`，回复量 = 基础 × (1 + 12/100)，单路加算与属性汇总一致。
- 回归：`selftest` 43/43；`stage-a-save / input / data / diagnostics / platform` 全过；`npm run build` 构建通过。
- **存档兼容**：不涉及存档字段；药水比例等常量仍在 `config/tuning.js`，未散落渲染逻辑。

**遗留说明**：若后续有新装备 / 祝福写入 `stats.potionPower`，同一汇总链路自动生效；不要再在 `usePotion` 另开查询表读取，避免双读。

### 2. 自然精灵 `nature` 元素标签（一般 · 已补入元素表）

- `data/core.js` 的 `ELEMENTS` 已补 `nature: 自然`，`skillDetail.js` 的 `ELEM_NAME` 同步补 `nature`；德鲁伊 `oak_sage / nature_spirit` 的 `nature` 元素不再落空标签。
- 备注：`element.nature` 与 `element.magic` / `element.holy` 一样暂无对应祝福原子，动态查询按 0 加成，属既有基线，登记不改动。

### 3. 首领技能前摇预警（一般 · 已按配置落地）

- `charge`：`triggerBossAbility` 读 `ability.distance` 定距、`ability.telegraph` 设前摇，前摇内铺 `charge_telegraph` 锥形车道，前摇结束才 `commitBossCharge` 突进；`slam` / `nova` / `root` 仍走通用落点预警分支。
- `fan` 扇形弹幕：原触发即发射，无前摇；现按 `ability.telegraph`（默认 600ms）进入 `fanWindup`，先铺锥形预警再提交弹幕，方向以触发时锁定为准。
- 备注：普通怪 `special: 'charge'`（`updateCharger`）另有硬编码 110 / 360、冷却 5200，与首领配置无关，一并登记。

### 4. 真机与环境未测项（未测，不标通过，未书面豁免）

**浏览器抽检备注（2026-12-25 二次复测）**：早先「全新进程首例页面卡住」的现象已定位为**无头 Edge 首导航挂起**，发生在游戏 JS 执行之前：本机系统代理为 `127.0.0.1:29290`，无头浏览器首导航经代理挂起，与职业、玩法代码无关。复测在抽检脚本启动参数补 `--no-proxy-server`（直连），并加一次性空白页预热与初始导航一次重试（重试不作用于局内等待）。最终七个用例 `errors:[]` 全部通过（Edge 159.0.4402.78，无头）：四职业 webgl 走通营地装配→进本→移动/普攻/四技能/喝药/拾取穿戴→死亡回营→刷新同槽；`fallback` 二维回退多像素非黑屏；`touch` 摇杆/瞄准拖技能/蓝药/回城/竖屏保护/面板暂停/模拟隐藏/机关与预警/回城全部成立，两组分辨率 HUD 无遮挡、观察项全 yes；`retry` 配置 503 后重试进入菜单。Playwright 模块未入项目依赖，`PLAYWRIGHT_PATH` 指向临时目录内 `playwright-core` 绝对路径即可。真机广告/支付/云端/真后台/长时加载停滞仍属下节未测项，不因本次无头通过而标已测。

离线替身已过：激励视频仅在成功回调后发奖；内购以待确认订单可查询、不重复补发为准；渠道能力不可用时按钮隐藏；云存档失败本地可玩并有提示。以下项**未测**，关单条件待真机验收后逐条满足：

| 项 | 未测原因 | 关单 / 豁免条件 |
| --- | --- | --- |
| 真机激励广告 | 无真机与真实广告环境 | 真机仅 `ok` / `success` 发奖；取消、失败、超时、迟到回调不发奖；每日上限与预览可见 |
| 真机支付 / 内购 | 无真实订单与服务端联调 | 到账以服务端 / 既有发货结果为准；待确认订单可查询；不靠重复下单补发；客户端余额不作权威账本 |
| 云端登录 / 拉档 / 冲突 | 桥接为离线替身 | 真机登录拉档、冲突覆盖、失败本地可玩与可见提示均验证通过 |
| 系统真后台 | 现用页面隐藏模拟 | 真机切后台 / 来电暂停结算，回前台不补放技能、不自动喝药 |
| 长期加载停滞 | 未做长时间观测 | 加载失败 / 停滞保留详情与重试，不进入半初始化黑屏 |
| 预警可读性人工判断 | 仅核对绘制事实 | 横屏下 Boss 血条、预警圈、机关前摇经人工判读清晰可辨 |

**总验收口径**：A2 / A3 上述真机项未关闭前，不进入阶段 B 玩法改动；本轮只产出 B 任务书草案，待拍板。

### 5. 配套体验项（已落地）

- **装备净变化比较（B5-a，已落地）**：`itemFactory.js` 派生 `diffItemStats`（词条并集、涨/跌/持平/单边），`ui.js` 装备详情对比块补充词条级净增减（↑ 绿 / ↓ 红 / 持平 灰），套装件显示"穿上后 a/b"推演与断点"已激活 / 未激活（差 n 件）"，专属机制给可读提示；缺字段安全回退。纯展示派生，无存档字段。
- **失败结算回顾（B5-b，已落地）**：死亡屏补本局时长（`formatDeathDuration`）、失败原因细化（`describeDeathCause`：来源 · 动作 · 元素）、本局掉落清单与本局装备摘要；无掉落 / 无装备整块省略。均为当局内存快照，不写长期存档。

### 6. 表现债（登记，不塞本批）

投射物本体、冰晶、血滴、荆棘、护盾穹顶等程序化缺口沿用既有方案；`lowPower` 降级策略与投射物 / 特效 / 同屏怪上限保持不变，本批不提高既有上限。

### 7. 设置项缺口（schema 已落地，触点留下一批）

本批只补了 `player.js` 设置 schema 与旧档兜底，未接运行时触点，避免留下半接线半成品：

- **已落地**：`settings.volume`（0–100，缺省 80）、`settings.vibration`（缺省 true）、`settings.fxQuality`（`auto/high/low`，缺省 auto）；默认 profile 与 `sanitizeProfile` 两处兜底，旧档读取安全回退。
- **待接（下一批）**：
  - 音频全局音量系数：`audioMixer` master gain 乘 `volume/100`，暴露 `setVolume(v)`，两处写死的 0.12 基准增益接入系数。
  - 震动：玩家受击 / 死亡触点封装 `navigator.vibrate`，受 `settings.vibration` 控制；不支持的环境静默降级。
  - 特效强度：`fxQuality` 覆盖 `renderer3d.js` / `traps.js` 的 `lowPower` 自动判定——`auto` 沿用现有自动判定，`high` 强制不降档，`low` 强制降级。
  - UI：设置面板在声音开关旁补音量滑条、震动开关、特效档位三控件，接 world 动作方法与事件分发，进游戏时读取当前档位初始化。
