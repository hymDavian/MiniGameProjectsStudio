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
$env:PLAYWRIGHT_PATH = "$env:LOCALAPPDATA\npm-cache\_npx\9833c18b2d85bc59\node_modules\playwright"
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
| 一般 | 自然精灵 `nature` 不在元素表；首领冲锋不按配置距离和预警 | 已登记，不在本批改表现 |
| 未测 | 真机广告、支付、云端登录、系统真后台、长期加载停滞、人工判断预警可读性 | 不标成通过 |

## 回滚

- 存档：迁移前原文在 `darkEchoProfiles.beforeMigration`。云覆盖前原文在 `darkEchoProfiles.beforeCloud`。损坏原文在 `darkEchoProfiles.corrupt.<时间戳>`。不要在未备份时手改主键。
- 诊断：去掉地址里的 `stageADiag=1` 并刷新。日志不进角色档。
- 源码：本批改动都在本子游戏内。回退时按文件恢复，不要用整库重置，以免碰到其他子游戏的未提交修改。
- 233 工具链在开工检查时从 0.2.25 更新到 0.2.37，属于工具自身改动，未回滚。本批没有上传、发布或真实支付。
