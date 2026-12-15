# 06 · 本轮开发日志（P0 全部落地 + 物编抽取）

时间：2026-12-12。基线：自测 50/50、平台/性能/引导 24/24、数值等值校验通过、资源槽 32 项通过。

## 一、物编抽取能力（先查再改）

结论：**能抽的都抽了**，但不是"什么都能进物编"。分三类：

| 类别 | 例子 | 现状 |
| --- | --- | --- |
| 已经是数据、物编可改 | 敌人形态/命名/营队、难度与解锁、词条、成就、全局数值、相机、资源槽、配方、商店、触发器 | 14 段 JSON，物编 11 页签全量可编，保存即生成 `gameData.js` |
| 藏在 JS 里的常量，本轮已抽 | 结算广告奖励系数（→ `balance.ads`）、音频音量/节流（→ `balance.audio`）、相机参数（上一轮已抽） | 现在改数值不用碰代码 |
| 抽了也没意义的 | 技能释放与寻路/战斗公式、地图程序化生成、体素角色拼装、UI 布局 | 属于"行为"，进物编会变成伪 DSL，维护成本高于收益；这类只做参数外露（倍率、冷却、范围） |

新增约定：**数值型进 `balance.json`，内容型进各自 JSON，行为型留在 kits/**。后面补音效/语音/美术，走 `data/assets.json` 的槽位，物编「资源」页把 `state` 从 `todo` 改 `done` 并填 `path`，代码不用动。

## 二、本轮实际改动

### 1. 音频系统接线（原 10% → 可用）

- 新增 `kits/AudioDirector.js`：调用方只认游戏语义（`cue('hit')`、`scene('boss')`），内部先查资源槽，**有素材播文件、没素材走合成音**，所以素材未完成也能验收。
- `client.js` 删掉原来 8 个方波音色的硬编码，全部改走 Director；静音开关改由 Director 持有；切后台自动暂停音频。
- BGM 分场景：大厅 / 第 1–4 章 / 头目战，头目存活时自动切战斗曲，头目死了回章节曲。
- 音量、SFX 最小间隔进 `balance.audio`，物编可调。

### 2. 新手引导改事件门控（原 9 页文字卡）

- 新增 `kits/GuideKit.js`：5 步（移动→开打→放技能→拾取→看地图），**只有玩家真做了才推进**，可"下一条"、可"跳过"、完成后写 localStorage；设置里可强制重看。
- 接的信号来自真实动作：`send()` 里的 move/attack/skill、事件流里的 `hit`（真打出伤害才算开打）、`loot`、打开大地图。
- 验收：进章节 → 点地面移动 → 面板自动从 `1/5 先走两步` 变 `2/5 打一只怪`（已截图确认）。

### 3. 性能分档（原未做）

- 新增 `kits/PerfKit.js`：按核数/内存/DPR/是否移动端定三档，决定抗锯齿、DPR 上限（1 / 1.35 / 2）、阴影开关与贴图尺寸（关 / 768 / 1024）。
- 运行时用环形缓冲采样帧时间，连续掉到 38fps 以下自动降一档（最多降两次，只降不升），并埋点 `perf_downgrade`。
- `kits/VoxelChibiKit.js` 加 Box/Edges 几何缓存：同尺寸方块共用几何体，角色反复生成不再持续吃显存；缓存几何打 `userData.shared`，清场时跳过 dispose。

### 4. 平台桥 + 激励视频闭环（原 5%）

- 新增 `kits/PlatformBridge.js`：检测宿主（容器 / 抖音 tt / 微信 wx / 纯浏览器）；宿主缺失时注入**行为等价的本地 SDK**（localStorage 当云存档、visibilitychange 当生命周期、vibrate 当震动），业务代码不再写 `if (sdk)`。
- 激励视频一套接口三种实现：宿主真广告 / 本地 3 秒占位面板 / 无宿主直接拒绝；统一回执 `{ ok, simulated, reason }`，只有 `ok` 才发奖。
- 埋点：`app_start / chapter_start / chapter_clear / chapter_lose / ad_request / ad_reward / ad_fail / guide_step / guide_finish / perf_downgrade`，宿主缺失时进内存环缓冲。
- 发奖走逻辑层 `grantAdReward(state, 'gold')`：只在结算页、每局一次、按击杀折算（`20 + kills*4`，上限 180），系数在 `balance.ads`。
- 验收：结算页出现「看广告 · 金币翻倍」→ 占位广告倒计时 3 秒 → 金币 0 → 20，提示「广告奖励：金币 +20」，按钮变「已领取 +20」并禁用。

### 5. 物编交互修补

- 页签过多会把品牌名挤掉：页签改为独立一行横向滚动，工具区右对齐。
- 长表默认折叠（子项 > 8 自动收起），资源页加「共 32 / 已交付 2 / 待生产 30」汇总条 + 「只看待生产」过滤，方便你后面按条补素材。

## 三、验收入口

```powershell
node tools/gen-gameData.mjs    # data/*.json → gameData.js（改完 data 必跑）
node tools/selftest.mjs        # 50/50
node tools/test-platform.mjs   # 24/24（平台桥/分档/引导）
node tools/test-assets.mjs     # 32 槽
node tools/test-parity.mjs     # 数值等值
node tools/serve.mjs 4177      # 起本地服务
```

浏览器调试参数：`?unlock=3` 解锁章节、`?autostart=1` 跳大厅、`?playtest=1` 免演出、`?debugResult=win` 直接进结算（验收结算卡与广告用）。

页内探针（控制台）：`__omGame.getPerf()` / `getAudio()` / `getAudioStats()` / `getGuide()` / `getAnalytics()` / `getPlatform()`。

## 四、还差什么（按优先级）

1. **血印消耗口**（Q1）——现在只进不出，经济断链。
2. **首关第一分钟重做**（Q5）——继续卡 + 旁白 + 走路，次留最大杀手。
3. **平台收口到单平台**（Q2）——真广告位、登录、云存档字段都要按第一个平台写死。
4. 词条从 5 条扩到 15 条、评级与战报图、难度专属机制、突围模式（设计已写，未开工）。
5. 素材批量生产：32 槽里 30 个待产，按 `data/assets.json` 的规格填，改 `state` 即生效。
## 五、P1 落地记录（Q1 / Q3 / Q5 / Q6 + 结算评级）

### 1. 血印变成真货币（Q1）

- 新增导出 `logic.rerollAffix(state, itemId, index)`：把一件带词条的装备第 `index` 条重摇，最多试 6 次尽量换出**不同**的 `affixId`；成功后重算 `statMods`、刷新动态装备、扣 `balance.meta.rerollBloodSeal`（默认 3）、写 `reroll` 事件 + 日志 + 存盘点。
- 拒绝原因分四种，UI 好提示：`no-state` / `no-affix` / `no-seal` / `roll-failed`；`validateAction` 白名单加 `'reroll'`，走同一条 `applyAction` 通道。
- 背包里带词条的装备会多一行「重抽词条（3 血印）」，点击按余额给不同 toast。
- **血印持久化修正**：元货币单独存 `scarlet-oath-meta-seal`，进局前灌进 `state._metaProfile`，局内花掉再写回；存档里的 `bloodSeal` 只作为兼容兜底，两边取大值。修之前「领了血印刷新就变 0」，修之后实测重载仍是 5。

### 2. 订阅与每日（Q3）

- `kits/RevenueKit.js`：平台能力矩阵（web / taptap / hupu / p233 / douyin / wechat）、`shouldShowAds()`、`claimDaily('seal')`（订阅直领 5、非订阅看广告领 2、按本地日期去重）、`purchase(sku)` 平台不支持时明确返回 `no-iap-on-platform`。
- 大厅钱包三件套：血印余额 + 订阅标记、每日按钮（已领则禁用）、订阅按钮（先试 `purchase`，失败降级 `grantLocalSubscription(30)` 本地开通，方便验收界面）。

### 3. 首关第一分钟（Q5）

- `loadCheckpoint` 与"已通关回访"不再塞 `state.dialogue`（原来会弹「继续 · 第N章」确认卡），改成一条 `pushLog`，进章即可操作。
- 旁白自动翻页默认开（`cutAuto` 由关改开，`localStorage` 里存 `'0'` 才关）；新号实测：跳过旁白后引导立刻是「1/5 先走两步」，点地面即「2/5 打一只怪」。

### 4. 训练场隐藏（Q6）

- 初始化时若 URL 没有 `?lab=1`，大厅训练场按钮 `hidden`。开发仍可用 `?lab=1` 露出。

### 5. 结算评级 + 战报（原第四条待办的一半）

- `logic.gradeRun(state)`：评分 = 击杀×`killWeight` + 通关×`clearBonus` − 秒数×`timePenalty` − 阵亡×`deathPenalty`，按 `balance.grade.thresholds` 给 S/A/B/C，全部权重在 JSON 里（物编「数值」页可调）。
- 结算卡加评级字母 + 战报列表（击杀 / 用时 / 目标 / 评分）+「复制战报」按钮，复制到剪贴板并发 `report_copy` 埋点；文案模板在 `client.reportText()`。
- 实测（`?playtest=1&debugResult=win`）：评级 B、评分 500、四行战报、按钮可点。

### 6. 新增自测

```powershell
node tools/test-economy.mjs   # 21/21：广告发奖一次/上限/读表、血印重抽四种拒绝、订阅每日、平台 IAP 回执
```

当前基线：`selftest 51/51`、`test-platform 33/33`、`test-economy 21/21`、`test-assets 32 槽`、`test-parity` 一致。

### 7. 仍然没开工（按优先级，非阻塞）

1. ~~词条池 5 → 15~~ **已完成（按选项②）：新增 hp / 暴击 / 暴伤 / 吸血四个维度，池子 16 条，见下方第六节。**
2. 难度专属机制（噩梦精英爆裂、地狱燃烧地面）——要动战斗结算。
3. 突围模式（无尽波次）——要新章节 + 波次调度 + 排行口径。
4. 平台真机收口（Q2 后置）：真广告位、登录、云存档字段。
5. 30 个资源槽待你批量生产，逻辑已按槽位兜底，不阻塞试玩。
## 六、词条池扩到 16 条 + 新属性维度（选项②）

### 1. 新属性（装备 → 战斗）

| 属性 | 汇总位置 | 战斗生效点 | 上限 |
| --- | --- | --- | --- |
| `hp` +生命 | `EffectRuntime.gearStatsFromEquip` → `logic.unitPower` → `syncHeroMaxHp` | `maxHp = _baseMaxHp + 装备生命`，每 15 帧对齐一次，换装即时生效 | 无（靠词条档位控制） |
| `crit` 暴击率 | 同上 | `dealDamage` 里叠加到基础暴击（刺 20% / 法 12% / 其他 15%） | 60% |
| `critMul` 暴伤 | 同上 | 暴击倍率 `1.5 + critMul` | +120% |
| `lifesteal` 吸血 | 同上 | 命中后按伤害比例回血，写 `heal` 事件（tag=lifesteal） | 30% |

- `syncHeroMaxHp` 用 `_baseMaxHp` 记基准，避免反复叠加；满血的人换装后仍满血，残血的人只抬上限。
- 卸装、自动装备掉落、手动装备三处都即时调用，不必等下一帧。

### 2. 词条池 5 → 16

- 新增 11 条：`hp_flat 体魄`、`hp_heavy 不摧`、`hp_ring 护心`、`crit_rate 锐眼`、`crit_dmg 破心`、`lifesteal 汲血`、`atk_relic 血誓`、`def_armor 壁垒`、`spd_boots 疾行`、`magic_def_relic 镇魂`、`elite_dmg_ring 斩将`。
- 全部在 `data/affixes.json`，物编「词条」页可改档位、槽位、显示文案，存盘即生效。
- **掷点修正**：`AffixKit.PERCENT_STATS` 把 `crit / critMul / lifesteal` 归入小数属性，否则 `Math.round(0.05)` 会把 5% 直接抹成 0。

### 3. 新增自测

```powershell
node tools/test-attributes.mjs   # 10/10：池子规模、百分比不归零、三项上限、生命词条加减与不叠加
```

当前基线：`selftest 51/51`、`test-platform 33/33`、`test-economy 21/21`、`test-attributes 10/10`、`test-assets 32 槽`、`test-parity` 一致。
## 七、难度专属机制 + 突围模式

### 1. 难度专属机制（数据开关，物编「难度」页可改）

`data/difficulty.json` 新增 `mechanics` 段，`kits/DifficultyKit.mechanicsOf(id)` 读取，缺省即关闭：

| 难度 | 机制 | 参数 |
| --- | --- | --- |
| 初息 | 无 | `{}` |
| 噩梦 | `eliteBlast` 精英/头目死亡血雾爆裂 | `radius 2.4`、`maxHpPct 0.12` |
| 地狱 | `eliteBlast` + `burnOnHit` 命中叠灼烧 | `radius 2.8 / 0.18`；灼烧 `1 层/次、上限 3、每跳 2% 最大生命、150 帧、每 30 帧跳一次` |

- 爆裂在 `awardKill` 后走 `applyDeathMechanic`，只对精英及以上触发，伤害走 `dealDamage` 复用倒地/团灭判定。
- 灼烧在 `dealDamage` 里给英雄挂 `buffs.burn`，`tickBurn` 每 `tickEvery` 帧结算一次，写 `burn` 事件供客户端后续接特效。
- 两个机制都能靠删字段关掉，不需要改代码。

### 2. 突围模式（无限波次）

- `logic.startBreakout(state, {difficulty})`：先按第 1 章铺地图（地形/相机/拾取都在），再清空敌人与营地、关掉剧情演出，交给波次调度。
- 波次公式：`数量 = min(8, 2 + floor((w-1)/2))`、`等级 = min(6, 1 + floor((w-1)/3))`、每 5 波出 1 只头目；清空后歇 2 秒自动补波。
- 每波把 `quest` 刷成「突围 · 第 N 波」，HUD 与任务卡直接可读；结算评级多一行「突围第 N 波」，战报文案也用它替换章节名。
- 最高波写 `_metaProfile.breakoutBest`，由 `logic.recordBreakoutBest(state)` 在结算时落库（结算后 tick 不再推进，所以不能靠 tick 记）。
- 大厅新增「突围」按钮（`#lobby-breakout`），走 `beginFromLobby` 的 `wantBreakout` 分支，不占战役存档、不影响章节进度。

### 3. 新增自测

```powershell
node tools/test-difficulty.mjs   # 12/12：机制表、数值区间、灼烧跳伤/不触发/能倒地
node tools/test-breakout.mjs     # 7/7：开局清场、第一波、清空补波、波次递增上限、最高波、评级行
```

当前基线：`selftest 51/51`、`test-platform 33/33`、`test-economy 21/21`、`test-attributes 10/10`、`test-difficulty 12/12`、`test-breakout 7/7`、`test-assets 32 槽`、`test-parity` 一致。

浏览器实测：大厅「突围」→ 无旁白直接开打 → 任务卡「突围 · 第 1 波」→ 2 只怪贴身开打，伤害数字正常，撤离按钮改名「撤离」。

## 八、平台规则核对 + 启动合规层（第八轮）

平台侧结论全部落到 `08-platform-compliance.md`，这里只记代码改动。

### 1. 启动合规层（各家审核的公共项）

- `index.html` 新增 `#compliance` 全屏层，位置在 `body` 第一项、canvas 之前，z-index 9999，不做透明遮罩而是实心卡片，避免"看起来能点"。
- 文案全部来自 `data/balance.json` 的 `compliance` 段：`ageRating` / `healthAdvice`（健康游戏忠告全文）/ `privacy` / `storageKey` / `enabled`。物编「数值」页签可直接改，改完 `node tools/gen-gameData.mjs` 生效。
- `client.js` 三个函数：`initComplianceGate()` 首次进入显示、`bindCompliance()` 绑按钮、`complianceAccepted()` 读 `localStorage`。同意后写 `scarlet-oath-compliance-v1`，刷新不再拦。
- 跳过条件：`?nocomply=1`、`?autostart=1` 等自动环境、`compliance.enabled=false`。第三条是给抖音/微信审核备用的开关——如果某家要求"每次启动都看忠告"，把 `enabled` 留 true 即可。
- 音效走 `audio.cue('ui.confirm')`，缺素材自动合成，不新增资源槽。

### 2. 平台能力矩阵补门槛字段

`kits/RevenueKit.js` 的 `PLATFORMS[*]` 新增：

```js
gate: { softwareCopyright, isbn, filing, entity }
```

值可以是 `true / false / '仅内购需要' / '待确认'`，先把"事实"和"待确认"分开标注，避免以后把猜测当结论。
同时按官方文档把 **TapTap 的 iap 从 true 改成 false**（无版号不得含内购）。这是本轮唯一一处"能力降级"，直接影响 `purchase()` 的返回值和大厅订阅按钮的可用性——但这是事实，不是妥协。

### 3. 自测同步

原来 3 条断言是"TapTap 有内购通路"，现在改成反向断言，防止以后有人手滑把 iap 改回 true：

```powershell
node tools/test-platform.mjs   # 47/47：gate 矩阵、无版号则无 iap、TapTap 内购被门槛拦、分享四级降级、广告位映射与超时兜底
node tools/test-economy.mjs    # 21/21：iap_taptap_gated（reason = no-iap-on-platform）
```

当前基线：`selftest 51/51`、`test-platform 47/47`、`test-economy 21/21`、`test-attributes 10/10`、`test-difficulty 12/12`、`test-breakout 7/7`、`test-assets 32 槽`、`test-parity` 一致。

浏览器实测：首进弹合规卡（标题/12+/忠告/隐私/按钮齐全）→ 点「已阅读，进入游戏」→ 卡片消失、大厅可点 → 刷新不再出现 → 控制台无 warn/error。

### 4. 分享口（战报分发）

`PlatformBridge.share(payload)` 四级降级，业务侧只认 `{ ok, channel }`：

```text
微信 wx.shareAppMessage → 抖音 tt.shareAppMessage → 宿主 sdk.share.post（虎扑一键发帖）→ navigator.clipboard 复制
```

- 结算「分享战报」按钮改走这条路；返回 `host-post` 提示「战报已发到社区」，`clipboard` 提示「已复制」，其余「已唤起分享」。
- 抖音的回调用 `success/fail/complete` 三选一 + 4 秒兜底，避免某些机型不回回调把按钮卡死。
- 埋点：`share_request` / `share_ok` / `share_fail` + `report_share{grade,score,channel,ok}`。

### 5. 包体实测（微信 4MB 口径）

```text
three.module.min.js  1.04 MB
logic.js              302 KB
kits/                 356 KB
client.js             198 KB
data/                 167 KB
style + index          68 KB
--------------------------------
运行时合计           2.13 MB
```

离 4 MB 只剩约 1.9 MB 给素材（30 个资源槽还没产）。结论：**BGM 必须走分包或 CDN**，音效控制总量；three.js 若日后吃紧可换 tree-shaken 构建省 500~600 KB。

### 6. 广告位映射（按平台 × 广告位）

`balance.ads.units` 新增三层结构：`{ default|result_gold|daily_seal: { wechat, douyin, taptap } }`，留空表示该平台/该位未开通。

- `PlatformBridge.adUnitFor(placement)`：先查「本广告位 × 本宿主」，再退 `default` 行，最后退构造时的单一 `adUnitId`。
- 广告实例按 unit 缓存进 `_ads` Map，不同广告位互不串号。
- 宿主不回调时的兜底：`adTimeoutMs`（默认 12 秒）到点返回 `{ ok:false, reason:'timeout' }`，避免结算按钮永久「处理中」——这是真机最常见的坑。
- 测试补 5 条：按位取号、退默认行、退旧字段、未配 unit 返回 `no-ad-unit`、超时守卫。

### 7. 下一步（不等拍板也能做的）

- 防沉迷/实名挂钩、敏感词过滤（TapTap 明确要求自定义文本自行过滤）。
- 启动画面预留"版号/软著号"一行元信息，拿到证号直接填。

## 九、三问已定 + 虎扑可投包（第九轮）

### 1. 决议落地

| 编号 | 结论 | 代码/文档动作 |
| --- | --- | --- |
| R1 | 首发 B：虎扑试水 + 软著后三家并行 | 产出 `build/web/` 上传包；`balance.share` 统一发帖文案 |
| R2 | 软著主体：个人 | 233 暂缓、微信/TapTap 内购不开；`PLATFORMS[*].iap` 全保持 false |
| R3 | 适龄 12+ | `balance.compliance.ageRating = '12+'`，开始画面已显示 |

### 2. 审批号占位行

`balance.compliance.approval = { isbn, copyright, publisher }`，任一有值就在合规卡底部显示一行「出版单位 · 版号 xxx · 软著 xxx」；全空则整行 `hidden`。抖音要求开始画面标这些号，拿到证直接填，不动代码。

### 3. 分享文案数据化

- `balance.share = { titlePrefix, tags: ['#猩红之约#'], board: '步行街' }`：标题 = `《猩红之约》战报 · 评级 A · 520 分`，正文尾部自动带话题，`query` 里带 `board` 给宿主发帖用。
- 三家平台共用一套文案，改词只改 JSON。

### 4. 防沉迷本地兜底

`balance.guard = { reminderMinutes: 45, remindText: '已连续游玩 {m} 分钟…' }`。
`client` 里每分钟累加一次（仅在 `running && !paused && !hostPaused` 时计数），到阈值弹一次「功绩 ·」提示并上报 `guard_remind`，每次会话只弹一次。平台有实名/防沉迷接口时以平台为准，这层只是保底。

### 5. 虎扑可投包（`tools/build-web.mjs`）

```powershell
node tools/build-web.mjs
```

- 只拷 `index.html / style.css / client.js / logic.js / kits / data / vendor / assets`，**不带** `object-editor`、`tools`、`design`（审核会看到源码目录，且体积翻倍）。
- 产出 `build/web/build-info.json`：体积、微信 4MB 余量、最重的 5 个文件、可用调试参数。
- 实测：**3436 KB = 3.36 MB，余 0.64 MB**。最重五项：three.module.min.js 675 KB、cover.png 374 KB、logic.js 309 KB、client.js 204 KB、heal.png 171 KB。
- 验收：`http://127.0.0.1:4177/build/web/index.html` 打开即大厅、4 章可选、`assets/fx/*` 全部 200、控制台无 error（修掉了首版漏拷 `assets/` 的 6 个 404）。

### 6. 包体收口建议（下一步做，不动玩法）

1. cover.png 与 6 组特效 PNG 转 WebP：预计 1.22 MB → 0.4 MB，余量回到 1.4 MB。
2. BGM/语音一律 CDN + 本地缓存，不进主包。
3. three.js 若仍吃紧，换按需构建（只留 WebGLRenderer + Scene + 用到的几何体）。

## 十、包体瘦身 + 虎扑投递包（第十轮）

### 1. PNG → WebP（省 692 KB）

`tools/optimize-images.mjs`：ffmpeg libwebp q82 批量转，原图归档到 `assets/_png-orig/`（仓库留档、打包排除），并把 `data/assets.json` 里转成功的槽名同步成 `.webp`。

| 文件 | 前 | 后 |
| --- | --- | --- |
| cover.png → webp | 373.8 KB | 29.3 KB（-92%） |
| heal | 170.7 KB | 82.9 KB（-51%） |
| cartoon-pow | 159.0 KB | 112.5 KB（-29%） |
| crit-hit | 136.1 KB | 68.4 KB（-50%） |
| blunt-hit | 110.1 KB | 45.3 KB（-59%） |
| poof | 95.8 KB | 60.9 KB（-36%） |
| collect-burst | 89.2 KB | 53.5 KB（-40%） |
| hit-spark | 21.1 KB | 11.5 KB（-45%） |
| **合计** | **1155.8 KB** | **464.3 KB** |

配套改动：
- `kits/PixelFxKit.js` 的图集加载改成 `webp → png` 回退（`loadFirst`），以后换图不用管格式。
- `tools/build-web.mjs` 加 `filter` 排除 `_png-orig`。
- 包体：**3.36 MB → 2.68 MB**，微信 4MB 余量回到 **1.32 MB**。
- 浏览器实测：7 组特效全部请求 `.webp` 且 200，`.png` 请求数为 0，控制台无 error。

### 2. 结算卡次级按钮补样式

「分享战报」「看广告 · 金币翻倍」原来吃默认浏览器样式（灰底方角），截图里很扎眼，已补胶囊描边样式，并把 `hidden` 纳入 `display:none` 规则。

### 3. 虎扑投递包 `build/hupu/`

```text
build/hupu/
  README.md                 # 投递清单：简介文案、必填项、截图说明、自检 5 步、复审风险
  screens/                  # 3 张实机截图（大厅 / 突围战斗 / 结算）
  web/                      # 解压即用的上传目录（同 build/web）
  scarlet-oath-web.zip      # 1.05 MB 压缩包（libwebp 后同源文件压缩率一般）
```

- 简介已写成可直接粘贴的 150 字版本，突出「3 人小队 + 4 章 + 3 难度 + 突围」。
- 明确写了**无内购**（无版号也能过审的前提）、12+、健康忠告位置。
- 风险表里给了改名备选（`猩红之约` / `暮村血契`），并标注"改名必须赶在软著提交前"。
- 压缩包已解压校验：`index.html` 在、`assets` 18 个文件、无 `_png-orig` 残留。

---

## 十一、改名「猩红之约」+ 14 条音效落地（12-12）

### 1. 全局改名：猩红誓约 → 猩红之约

拍板名「猩红之约」后做了两层替换，避免只改 UI 不改元数据导致平台/软著对不上：

| 层 | 文件 | 说明 |
|---|---|---|
| 运行时可见 | `index.html`（title / 两个 h1 / canvas aria-label）、`client.js`（战报文案、分享兜底标题）、`logic.js`（注释） | 玩家看到的名称 |
| 数据与元数据 | `data/meta.json`、`data/balance.json`（`compliance.title` / `share.titlePrefix` / `tags`）、`game.json`、`package.json`、`object-editor/db.js` | 下一级来源，改完必须重建 |
| 文档与工具 | `design/**`、`build/hupu/README.md`、`tools/build-web.mjs`（build-info 里的 name）、`tools/voxel-pipeline/*` | 投递与流水线侧 |
| 物编页面 | `object-editor/index.html` 标题 | 编辑器里也显示新名 |

- `game.json` 原值是「猩红誓约-扩展1」，框架据此注入 `<title>`，改完需同步 `index.html` 的 `<title>`，否则仍是旧名 + 后缀。
- 内部 `localStorage` key 仍为 `scarlet-oath-*`：玩家存档兼容，不随名称变，**不要改**。
- 验收：`gen-gameData.mjs` 重建 → `selftest 51/51` → 页面 `<title>` 与大厅 h1 均为「猩红之约」。

### 2. 音效批量合成：`tools/gen-sfx.mjs`

用 ffmpeg `aevalsrc` 现场算波形，一次出 14 条 mp3，不依赖任何外部素材：

```text
atk hit crit kill skill ult level loot chest hurt boss heal ui_click ui_open
单声道 22.05kHz · mp3 96k · 合计 74.4 KB
```

- 生成后脚本读 `data/assets.json`，把文件确实存在的槽自动标 `state=done`，并在 `note` 写明尺寸与时长。
- 电平抽查（`volumedetect`）：hit 峰值 −1.7 dB、atk −4.2 dB、boss −5.0 dB，全部不削波；ui_click 峰值 −11.5 dB（短促点击音本来要小）。
- 踩坑：`aevalsrc` 表达式里的逗号会被 filtergraph 当参数分隔符，必须先 `replace(/,/g,'\\,')`；`if(a,b,c)` 三参数形式在部分 ffmpeg 构建下解析不稳，已改写为 `lt(...)*x + gte(...)*y`。

### 3. 音效链路验证（不是"文件生成完就算完"）

| 环节 | 验证方式 | 结果 |
|---|---|---|
| 文件可被浏览器解码 | 页面内 `fetch` + `decodeAudioData` | 200 / 2866 B / 0.14s / 48kHz |
| cue 是否走真实素材分支 | node 里 stub `Audio`，调 `AudioDirector.cue()` | `atk/hit/crit/ult/boss` 全返回 `asset`（不再走合成兜底） |
| 浏览器是否真去请求文件 | Network 里筛 `audio/sfx` | 点大厅按钮与普攻后出现 `ui_click.mp3`、`atk.mp3` |
| 为什么没看到 `hit.mp3` | 该次跑未进入真实交战（敌人未进攻击范围），属 cue 未触发而非取用失效 | 已用 node 断言补上确定性命中 |

> 教训：靠"Network 里有没有某个文件"判断音频，容易被"这次没触发"误判。**用 `cue()` 的返回值断言更可靠**。

### 4. 回归与产物刷新

- `test-assets.mjs` 改为断言 `sfx.hit` / `sfx.ui_click` 可解析、`bgm.lobby` / `voice.lin.greet` 为 `null`，进度断言 `done=16 / todo=16 / total=32`。
- 全量自测：`51/51`、`47/47`、`21/21`、`10/10`、`12/12`、`7/7`、资源槽通过、等值校验一致，`node --check object-editor/editor.js` 通过。
- `build/web` 重打 **2.75 MB**（音效 +74 KB，微信 4MB 余量约 1.25 MB）；`build/hupu/web` 同步覆盖，`scarlet-oath-web.zip` 重压 **1.11 MB**。
- 截图按新名重截：`01-lobby.png`（大厅）、`02-battle.png`（第 1 章村口交战）、`03-badges.png`（功绩徽章墙）；原 `03-result.png` 用调试参数出的 B 评级卡带「击杀 0 / 用时 0 分 0 秒」，不适合对外，已弃用。

### 5. 仍未生产（16 槽）

6 BGM（`audio/bgm/{lobby,ch1..ch4,boss}.mp3`）、6 语音（`audio/voice/{lin,kane,orin}_{greet,battle}.mp3`）、3 立绘、1 logo。这些槽在 `assets.json` 里仍是 `todo`，运行时自动回落到合成音/占位图，**不影响逻辑验收**；生产完把 state 改 `done` 即热替换，不用改代码。

---

## 十二、程序化道具图标 + 大厅按钮配色（12-12）

### 1. 问题

`02-battle` / 背包 / 商店 / 铁匠四处的格子里全是字，白色按钮（突围/记事/功绩）是浏览器默认样式——上线包里最显眼的"没做完"信号。真美术还没生产，所以做**程序化兜底**，而不是等素材。

### 2. `kits/IconKit.js`：14 种形状的 canvas 图标

| key | 用在哪 | 画法要点 |
|---|---|---|
| `weapon` | 武器槽/剑类 | 剑身钢色渐变 + 中脊高光 + 金护手 + 皮革握把 |
| `shield` | 盾牌槽/盾类 | 木纹盾面 + 金边 + 盾心铆钉 |
| `armor` | 护甲槽/甲类 | 胸甲剪影 + 肩甲 + 甲片线；**按材质换色**（重甲钢/中甲皮革/轻甲布） |
| `boots` | 靴子槽/靴类 | 双靴 + 金扣带 |
| `ring` | 戒指槽 | 金环 + 血宝石 + 双描边 |
| `relic` | 徽记槽 | 六边金框 + 血滴符文 |
| `potion_heal/haste/ward` | 三种药剂 | 同一瓶型，液体换色 + 疾行加动感线、护体加盾纹 |
| `torch` | 营地火把 | 木柄缠布 + 双层火焰 |
| `ore` / `gem` / `rune` | 铁矿 / 宝石 / 神速符 | 矿石断面+金粒 / 多面晶体 / 符纸朱砂+印章 |
| `book` | 三本属性书 | 皮革封面（按属性换色）+ 书页 + 金属角 |

- 统一 64×64、2.4px 墨色描边、圆角连接，跟游戏的金/木/钢配色同源。
- 全部走 `dataURL` 缓存（`Map`），同一张图只画一次；node 环境无 `document` 时安全返回 `null`。
- **真素材优先**：`iconUrl('item', key)` / `iconUrl('slot', slot)` 命中就直接用那张图，没做才现画。

### 3. 资源槽新增 14 个（32 → 46）

```text
icon.slot.{weapon,shield,armor,boots,ring,relic}          → ui/slot_*.png
icon.item.{potion_heal,potion_haste,potion_ward,torch,ore,gem,rune,book} → ui/item_*.png
```

全部 `state=todo`。美术画完在物编「资源」页改成 `done` 就整界面热替换，**不需要改任何代码**，和音效是同一套机制。

### 4. 接入点

| 位置 | 改动 |
|---|---|
| 装备槽 | 图标（空槽画灰色剪影）+ 装备名，不再只显示"武器/空" |
| 共享背包 | 每格图标 + 名称 + 数量角标 |
| 左侧消耗品快捷栏 | 24px 图标 + 名称/数量，按钮改横向布局 |
| 商店（买/卖） | 每格 38px 图标 + 名称 + 价格 |
| 铁匠合成 | 配方卡带成品图标；材料格（`mat-chip`）带图标，缺料时去色压暗 |

### 5. 大厅按钮改配色

原来 `#lobby-tools button` 只定义了边框和圆角，背景走浏览器默认白底。改成：深绿渐变底 + 金边 + 暖白字，`hover` 转金、`active` 下沉；`突围` 选中态用金色描边+发光。四个按钮（突围/记事/功绩/说明）现在同一套视觉。

### 6. 回归

- 新增 `tools/test-icons.mjs`：20 个道具 **全部**能落到 14 种已知形状（不允许 `unknown`）、关键映射逐条断言、14 个槽位存在、无 `document` 时返回 `null`。
- `test-assets` 更新为 46 槽 / done 16 / todo 30，并断言 `icon` 组 14 个全待生产。
- `selftest 51/51` 通过；包体 2.75 → **2.78 MB**（IconKit + CSS，增量 23 KB）。
- 截图重出：大厅（新按钮）、第 1 章战斗（带图标的消耗品栏）、功绩墙。
