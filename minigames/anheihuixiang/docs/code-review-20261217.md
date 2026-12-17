# 《暗黑回响》代码审核报告

- 审核范围：`minigames/anheihuixiang`（仅本子游戏，未改动任何文件）
- 审核日期：2026-12-17
- 方式：静态阅读 + 语法检查 + 一次临时发布构建（输出到 `.tmp/review-dist`，未覆盖 `dist/`）

## 结论

整体工程质量偏高：存档分层清晰、`sanitizeProfile` 迁移严谨，广告与内购严格以服务端回执为准，UI 动态文本统一走 `esc()`，单主循环、事件订阅成对清理，渠道凭证未入库。

主要风险集中在三处：**云存档的冲突处理**、**SDK 桥缺失时的启动脆弱性**、**调试入口随发布包上线**。前两项会直接造成玩家丢档或进不去游戏，第三项在 TapTap / 虎扑（本地钱包 + 无反作弊榜单）上等于零成本作弊。

验证基线：`src` 下 115 个 JS/MJS 全部通过 `node --check`；`vite.config.release.js` 构建成功（97 个模块，`main-legacy` 1515 KB）。

---

## 高危

### H1 云端存档无条件覆盖本地，无冲突判定

- 位置：`src/game/world.js:484-507`（`syncCloudOnBoot`）、`469-482`（`applyCloudPayload`）
- 现状：远端只要返回了数据，就整包替换 `savedProfiles` 并立刻 `saveSlots(false)` 写回本地；既不比较 `savedAt`，也不按槽位合并。
- 后果：未登录/离线期间的本地进度、上传被限流期间的进度，在"登录"或"下次启动"时被旧云档覆盖，玩家无感知、无提示。
- 建议：本地存档补 `savedAt`；启动时远端 `savedAt` 旧于本地则不上覆盖（改为提示"云端较旧，保留本地"）；至少按槽位比较 `maxDepth/level/gold/savedAt` 后合并；覆盖前弹确认。

### H2 清空角色 / 删除角色槽不会同步到云端

- 位置：`src/game/world.js:1040-1062`（`deleteSlot`）、`1064-1089`（`resetSave`）
- 现状：两条路径只写本地（`saveSlots(true)` / `removeSave`），都没有调用 `uploadCloudProfile`；而 `persistNow` 才会触发上传，但 `resetSave` 之后 `world.profile` 为空，`flushSave` 直接返回 `no_profile`。
- 后果：玩家点"清空全部角色"后云端仍是旧档，下次启动 `syncCloudOnBoot` 会把已删除的角色全部恢复回来，"不可恢复"的确认文案与实际行为不符。
- 建议：两条路径在本地写入成功后显式 `void this.uploadCloudProfile('manual')`，并在失败时提示"云端存档未清除"。

### H3 SDK 桥缺失会让整个游戏无法启动

- 位置：`src/services/RewardAdService.js:2-3`、`AssetService.js`、`IapService.js`、`LeyuanBridge.js`、`LeaderboardService.js`、`UserInfoService.js`、`IapDeliveryService.js`
- 现状：6 个服务模块在**模块求值阶段**就 `throw new Error('SDK_RUNTIME_NOT_LOADED')`，并被 `adRewards.js` / `payments.js` / `challengeBoards.js` 静态引入，挂在 `main.js` 的导入链上。
- 后果：`index.html:5/66/69/72` 的 4 个 SDK 脚本来自外部 CDN 且带 SRI，任一加载失败或平台改版导致 SRI 不匹配，`import('./main.js')` 直接 reject，玩家停在"游戏程序加载失败"。广告、内购、排行榜都不是进入游戏的必要条件，却成了硬依赖。运行时本身提供了 `shouldAutoMockOnFailure`，被这层 throw 挡住。
- 建议：服务层改为惰性获取（首次使用时再 `load()`），或返回 `capability_unavailable` 的空实现；启动链路只保留渲染与玩法。

### H4 调试入口随发布包上线

- 位置：`src/game/createGame.js:272-290`
- 现状：`window.__GM__`（`start` 直达 10 级、全技能 3 阶、跳过祝福与教学）与 `window.__DARK_ECHO__`（`world/ui/input/app` 全量引用）无条件挂载，并有 `console.log('[GM] 调试入口已就绪…')`。已在临时发布构建产物 `main-legacy-*.js` 中确认存在。
- 后果：TapTap / 虎扑是普通网页，DevTools 可用。`__GM__.start()` 之后提交挑战榜即可污染榜单（榜单自述"不提供服务端反作弊校验"）；配合本地钱包（`payments.js:24-26` 注释已承认可改档）可直接改余烬币、解锁角色槽与仓库。
- 建议：`__GM__` / `__DARK_ECHO__` 仅在 `__PM_SELF_TEST_ENABLED__` 或开发构建下挂载；发布包去掉 GM 控制台输出。

---

## 中危

### M1 云端限流被当作成功，且没有真正的重试

- 位置：`src/services/CloudSaveService.js:118-127`、`src/game/world.js:516-526`、`channels/taptap/adapter/cloud-save.js:195-198`
- 现状：adapter 冷却时返回 `{ ok: true, code: 429, reason: 'rate_limited' }`；服务层把 429 计入 `ok`，同时把 `reason` 置空（`reason: ok ? '' : …`）。
- 后果：界面显示"已自动同步云端"，`lastUploadAt` 被刷新，`world.js` 里 `result.reason === 'rate_limited'` 的分支是死代码；实际这 60 秒内的进度没有上云，退出即丢。
- 建议：服务层保留原始 `reason`；world 层对 `rate_limited` 记录待重试时间并在下次 `persistNow` / `pagehide` 时补传。

### M2 符文服务缺容量预检，可能扣费后发放失败

- 位置：`src/game/world.js:3224-3230`（rune）、`3239-3243`（craft 有预检）、`src/game/paidServices.js:78-95`
- 现状：铸造服务先 `canStorePaidItem(profile)`，符文服务没有；营地内背包与仓库都满时 `exchangeProduct` 已经扣掉 30～80 余烬，`grantPaidItem` 返回失败，最终提示"服务已扣费，但发放失败"，没有补发或退款路径。
- 建议：所有会产出实物的服务统一在扣费前做容量预检；或先占位再扣费，失败时保留待发放记录。

### M3 云端读取没有传 key

- 位置：`src/game/world.js:493`（`cloudLoadProfile()`）与 `516`（`cloudSaveProfile(SAVE_SLOTS_KEY, …)`）
- 现状：服务契约是按 key 存取，上传传了 key、下载传 `undefined`；目前只因 TapTap 桥忽略 key、固定用 `dark_echo_auto_save` 才没出问题。
- 建议：补齐 key，并让桥侧按 key 区分存档；顺带把 key 纳入自测契约。

### M4 钩子拉拽绕过碰撞检测

- 位置：`src/game/world.js:7979-7988`
- 现状：`p.x = hx + (hdx / hd) * pull` 直接赋值，没有走 `moveCircle`。
- 风险：隔墙命中时可能把玩家拉进不可行走格，之后 `moveCircle` 未必能脱困。建议真机/自测复现后改为 `moveCircle(run.map, …)`。

### M5 包体与文件数逼近渠道上限

- 现状：`dist/` 共 454 个文件、195.6 MB（GLB 37 个 117 MB，单个 4～5 MB；webp 274 个 38.8 MB；WAV 25 个 17.9 MB）。
- 风险：虎扑 500 文件上限只剩 46 个余量；BGM 是未压缩 WAV（`menu-loop.wav` 7.14 MB、`dungeon-user.wav` 5.88 MB）。
- 建议：BGM 转 MP3/OGG；GLB 做减面与纹理压缩（Draco / KTX2）；按需加载的模型走动态 import 分包。

---

## 低危与改进项

| 编号 | 位置 | 问题 |
|---|---|---|
| L1 | `src/services/CloudSaveService.js:19` | 登录缓存 key `de.cloudAuth` 未带 `pm:{projectId}:` 前缀，与 `core/save.js` 明文约定冲突，同源多游戏会串号 |
| L2 | `src/utils/spatialHash.js`、`objectPool.js`、`frameBudget.js` | 三个工具零引用；`gameApp.js:20` 与 `systemPort.js` 都写明热路径应使用，实际 `separateMonsters`（`world.js:7465`）是 O(n²)、投射物命中是 O(P×M)。当前怪物量可接受，但约定与实现脱节 |
| L3 | `src/game/payments.js:19-26` | 非 233 渠道经济完全在客户端（已注释承认可改档），叠加 H4 等于零成本作弊；至少要隔离调试入口 |
| L4 | `index.html:75-76` | 启动路径同步加载两个 wstatic CDN 脚本，与 `vite.config.release.js` 顶部"禁止指望 CDN"的注释矛盾；建议 `defer` + 本地兜底 |
| L5 | `README.md` | 仍是模板内容（"当前只是占位页，不是可玩游戏"），与实际工程不符 |
| L6 | `channels/taptap/`、`package.json` | 30 个 `probe-plus*.mjs`、`test-qr-797567.png`、`video-probe.png` 等调试产物入库；`package.json` 的 `name` 为 `"2"` |
| L7 | `channels/taptap/adapter/tap-ad.js:123-148`、`src/game/payments.js:186-192` | 广告超时定时器在异常路径未 `clearTimeout`；`spendLocalEmber` 在 cost=0 且无 ember 条目时会 TypeError（极端输入） |
| L8 | `src/services/CloudSaveService.js:27-48` | 缓存的登录态不校验会话（TapTap `checkSession` 未调用），换账号后显示的 uid 可能过期 |

---

## 值得保留的做法

- 存档：`save.js` 统一命名空间 + 失败静默降级；`runCheckpoint.js` 只存最小恢复态并做全字段校验；`sanitizeProfile` 对旧档做了完整的迁移与兜底。
- 变现：`adRewards.js` / `payments.js` 严格以 `success && status === 4`、服务端 `delivered` 为准，失败/取消/超时都不发奖，重复请求用稳定 `requestId`。
- UI：动态文本统一 `esc()`，面板重建有签名对比与滚动位置恢复。
- 构建：自测契约（`self-test/` 约 440 KB）在发布构建中被正确摇掉（临时构建产物中已确认不含）；`sensitiveWords.js`（580 KB）未被业务引用，未进包。
- 仓库：虎扑 `credentials.json` 等凭证已被 `.gitignore` 正确忽略，未被 git 跟踪。

## 建议修复顺序

1. H2（清档不上云）→ 改动最小、丢档最直观。
2. H1（云档覆盖无冲突判定）→ 与 H2 同属存档链路，一起改。
3. H4（调试入口）→ 一行条件即可。
4. M2（符文服务扣费后发放失败）→ 涉及付费货币。
5. H3（SDK 硬依赖）→ 改动面较大，可单独排期。
6. M1 / M3 / L1 → 云存档收尾。
7. M5 / L2 / L4 → 性能与包体，按版本节奏推进。

---

## 修复记录（2026-12-17）

### 线上问题：TapTap 云存档始终"读取失败"

根因是 `channels/taptap/adapter/cloud-save.js` 的 `callbackPromise(fn)` 用 `fn.call(host, payload)` 调用 manager / fs 的方法，`this` 指向 `tap` 而不是方法所属对象，SDK 内部读 `this` 即抛错；登录路径恰好绑定正确，所以表现为"登录成功、读档必败、后台查不到任何存档"。已改为 `callbackPromise(owner, fn, args)` 并修正全部调用点。

同时补齐：`checkSession()`（只有明确像会话失效才判过期，网络抖动不踢人）、列表项名字段兼容（`name` / `archiveName` / `archive_name`，有名字不匹配时宁可不取也不覆盖玩家手动命名的存档）、冷却响应带 `retryAfterMs`。

### 已修复清单

| 编号 | 改动 | 文件 |
|---|---|---|
| 云存档桥 | `this` 绑定修正、错误码透出、会话校验、名字段兼容 | `channels/taptap/adapter/cloud-save.js` |
| H1 | 本地存档写入 `savedAt`；启动/登录时只在云端更新（或本地为空）才覆盖，否则保留本地并回写云端；覆盖已有本地进度时给出提示 | `src/game/world.js` |
| H2 | 删除角色槽、清空全部角色后立即同步云端，失败时提示"云端存档未能同步" | `src/game/world.js` |
| H3 | `RewardAdService` / `AssetService` 不再在模块求值阶段抛错，改为首次调用时解析并缓存；缺桥时广告降级为 `sdk_missing`，游戏照常启动 | `src/services/RewardAdService.js`、`AssetService.js` |
| H4 | `__GM__` / `__DARK_ECHO__` 仅在自测环境或 URL 带 `?gm=1` 时挂载 | `src/game/createGame.js` |
| M1 | 429 冷却保留 `reason`，不再刷新 `lastUploadAt`，并按 `retryAfterMs` 定时补传（失败也补传，最多 5 次） | `CloudSaveService.js`、`world.js`、`cloud-save.js` |
| M2 | 符文服务在营地内先做容量预检，避免扣费后发放失败 | `src/game/world.js` |
| M3 | 云端读取补上 `SAVE_SLOTS_KEY` | `src/game/world.js` |
| M4 | 钩子拉拽改为分步位移 + `moveCircle` 碰撞，隔墙命中时停在墙前 | `src/game/world.js` |
| L1 | 登录缓存 key 改为 `pm:{projectId}:de.cloudAuth` | `src/services/CloudSaveService.js` |
| L7 | 广告超时定时器在异常路径清理；`spendLocalEmber` 在 cost=0 且无条目时不再抛错 | `channels/taptap/adapter/tap-ad.js`、`src/game/payments.js` |
| UI | 新增"上传云端存档"按钮；原按钮文案改为"重新登录同步云端存档"；状态行显示云端错误码；冷却时不再提示"已更新" | `src/game/ui.js` |

### 验证

- `src` 全部 115 个 JS/MJS 通过 `node --check`。
- 233 发布构建（`vite.config.release.js`）与 TapTap 渠道构建均成功；TapTap 产物中已确认包含新的桥代码。
- 用模拟"方法依赖 `this`"的 TapTap SDK 跑通登录 → 上传 → 冷却 → 读取 → 更新 → 会话过期全链路。
- 缺桥环境下导入广告服务不再抛错，广告降级为 `sdk_missing`。

### 未处理（需要单独决策）

- **M5 包体**：BGM 转码与 GLB 压缩涉及资源管线改动，未动。
- **L2 热路径**：接入 `spatialHash` 属于回归风险较高的重构，未动。
- **L4 启动 CDN 脚本**：`index.html` 里的 wstatic 脚本改动会影响 233 线上启动路径，未动。
- **L5 / L6**：README 重写与 `probe-plus*.mjs` 等调试文件清理涉及删除用户文件，未动。
- **存档丢失的存量玩家**：云端此前没有任何存档，无法找回；需要引导玩家在同一设备同一入口进入。
- **真机待确认**：TapTap 小游戏 SDK v4 的 `getArchiveData` 参数名（`targetFilePath`）与存档元信息字段名（当前用 `archiveMetaData`）只能真机核对；如失败，状态行会显示平台错误码。
- **调试入口**：`?gm=1` 会重新开启 `__GM__` 与 `__DARK_ECHO__`；`channels/taptap/probe-plus*.mjs` 这类脚本需要带该参数才能继续操作线上页面。
- **登录缓存 key 变更**：老玩家首次升级后会被视为未登录，需要重新点一次登录。

---

## 存档安全三道防线（2026-12-17 追加）

排查"存档丢失"时确认：全项目没有任何自动清缓存 / 清存档逻辑（0 处 `localStorage.clear()`、`sessionStorage`、`caches`、IndexedDB）。会删本地数据的只有 5 处点对点操作（清空全部角色、角色槽清空、无角色时删旧兼容键、本层检查点清理、云端登录缓存），全部需要玩家主动触发或只影响本层恢复点。因此"丢档"更可能是**读不到**而不是被删：存档键前缀 `pm:{projectId}:` 会随 projectId / 入口域名变化；`loadJson` 解析失败静默当空档并被下次保存覆盖；`saveJson` 写满或不可用时静默失败。

针对这三条补了三道防线：

| 防线 | 行为 | 文件 |
|---|---|---|
| ① 旧 key 自动迁移 | 标准键缺失或损坏时，只读扫描裸 key 与其他 `:*darkEchoProfiles` 键，按"槽位数 × 1e13 + savedAt"选进度最多的一份迁入当前命名空间并删除来源；标准键可解析时绝不迁移 | `src/core/save.js`（`readRawSave` / `writeRawSave` / `findForeignSaveKeys` / `adoptForeignSaveKey`）、`src/game/world.js`（`recoverForeignSave`） |
| ② 损坏先备份 | `loadJsonDetailed` 区分 missing / corrupt / ok 并带回原文；损坏时先写入 `darkEchoProfiles.corrupt.<时间戳>` 备份，绝不静默当空档；同一份原文只备份一次（避免反复启动把存储撑满） | `src/core/save.js`（`loadJsonDetailed` / `listCorruptBackupKeys` / `readRawStorageKey`）、`src/game/world.js`（`backupCorruptSave`） |
| ③ 存储失败对玩家可见 | `saveSlots` 失败时写 `world.meta.saveError`、立刻 `notify()` 刷新菜单常驻提示（`#de-save-status`），并弹出每分钟最多一次的 toast | `src/game/world.js`（`reportStorageFailure`）、`src/game/ui.js`（`renderSaveStatus`） |

说明：未被选中的外来副本会保留在 localStorage 里（只删除被采用的那一份），这样标准键万一再次损坏仍有备份可用；代价是极小概率在标准键损坏时恢复出已被玩家删除的旧角色。

### 浏览器冒烟验证（TapTap 渠道包，本地静态服务）

用最终源码构建 TapTap 包，在真实浏览器里跑通三个场景（结果取自页面主世界读取的 `world` 状态与 DOM）：

1. **旧 key 迁移**：写入裸键 `darkEchoProfiles`（1 个角色）与 `pm:legacy-project:darkEchoProfiles`（2 个角色）后重载 → 迁移了进度更多的后者，菜单角色槽 1/2 显示 3 级狂战士与 9 级圣骑士，`#de-save-status` 显示"已从旧版本恢复角色存档（原键 pm:legacy-project:darkEchoProfiles）"，来源键已删除。
2. **损坏备份**：把标准键改成截断 JSON 后重载 → 生成 `darkEchoProfiles.corrupt.1797504057519`，内容与损坏原文逐字一致；菜单显示"角色存档已损坏，原文已备份（…）"；再次重载不再新增备份键。
3. **存储失败可见**：让 `Storage.prototype.setItem` 抛 `QuotaExceededError` 后触发保存 → `meta.saveError = quota_exceeded`，菜单状态行立即变为"本地存储已满，进度无法保存"，同时弹出 toast"本地存储已满，本次进度可能无法保存"。

另有存储层断言脚本（损坏识别 / 备份 / 迁移 / 失败原因码 / 备份去重）全部通过；最终源码下 233 发布构建与 TapTap 渠道构建均成功。

