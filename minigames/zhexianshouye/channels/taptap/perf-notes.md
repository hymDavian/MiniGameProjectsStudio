# 战斗卡顿排查与优化记录（zhexianshouye《城头守夜》）

排查时间：2026-12-21。环境：桌面调试（CDP 9333 + 8812 静态服务），dpr=1、492×794；真机 TapTap H5 宿主复现卡顿，桌面仅用于定位 JS 主线程相对占比，光栅化/填充率在弱机上会被放大。

## 一、分段耗时实测（夜战接战，18 怪 / 3 英雄，桌面均值 ms/帧）

| 分段 | 均值 ms | 说明 |
|---|---|---|
| tick（账号计时/成就/提示） | 0.065 | 轻量 |
| step（模拟 sim） | 0.061 | 极轻，选敌为 O(英雄×敌人)，非瓶颈 |
| layout（读布局） | 0.014 | 已缓存 rect |
| placeChrome（写 DOM 定位） | 0.006 | 已改为视图变化才写 |
| **paint（Canvas 绘制）** | **0.672** | **主线程最大头，约占 70%** |
| sync（UI 签名比对 + DOM 同步） | 0.167 | 夜战已零重建 |

结论：瓶颈在 **Canvas 绘制（paint）**，不在模拟逻辑，也不在 DOM 回流/重建。桌面 JS 侧 paint 仅 0.67ms，但真机 WebView 的图片光栅化/填充率远弱于桌面，是卡顿主要来源。

## 二、本轮已落地的低风险代码优化

### 1. main.js：消除每帧布局回流
- `layout()` 缓存 `getBoundingClientRect()`，仅在缓存缺失或 `resize` / `orientationchange` 时重测。
- `placeChrome()` 记录视图签名（ox/oy/scale/width/height），未变化时跳过写 11 个内联样式，避免每帧触发样式重算/回流。

### 2. ui.js：夜战不再每帧重建隐藏 DOM 面板
- `live()` 签名原先把夜战中每帧波动、但 DOM 不显示的字段（木/粮/金/城门血/工事血量）纳入比对，导致签名每帧失效，隐藏的 sheet / 复活按钮 / 倍速按钮每帧 `replaceChildren` 重建。
- 改为按阶段拆分：夜战分支只保留 DOM 实际依赖的字段；`wood/food/gold/gate/buildings.hp` 仅在白天布阵/结算面板纳入签名。
- 工事串只留 `kind/level/broken`，去掉每帧变化的 `hp`（血条由 Canvas HUD 绘制）。

验证：正规入夜接战 3 秒以上，`sheet/night/speed/pop` 四个容器子节点重建次数均为 **0**；`npm test`（simCheck + balanceCheck）全绿，数值表未变。

## 三、待办缺口（按收益排序）

### A. 压缩单位超大图（真机填充率/内存主因，建议优先）
战斗单位实绘仅 42–76px，英雄站位 58–76px，但下列 11 张源图为 1536×1536 或 1280×1920，每帧把大图缩放到小尺寸采样，弱机光栅/内存压力大。建议压到边长 ≤256、WebP 质量 78–82（保留 2x 高清余量）：

| 文件 | 现 KB | 现尺寸 |
|---|---|---|
| characters/sy/enemy/sy-enemy-split-spore.webp | 291.1 | 1536² |
| characters/sy/enemy/sy-enemy-bomb-grub.webp | 275.2 | 1536² |
| characters/monsters/de-monster-treant-elder.webp | 271.3 | 1536² |
| characters/monsters/de-monster-winged-imp.webp | 269.4 | 1536² |
| characters/sy/portraits/sy-char-hero-lion-warden.webp | 267.0 | 1280×1920 |
| characters/monsters/de-monster-giant-spider.webp | 239.4 | 1536² |
| characters/monsters/de-monster-hellhound.webp | 212.8 | 1536² |
| characters/sy/portraits/sy-char-hero-bird-ranger.webp | 198.8 | 1280×1920 |
| characters/sy/portraits/sy-char-hero-hound-guard.webp | 166.1 | 1280×1920 |
| characters/sy/portraits/sy-char-hero-alchemist.webp | 132.9 | 1280×1920 |
| characters/sy/attack/sy-attack-enemy-toxic-slime.webp | 111.0 | 1536² |

环境当前无 sharp/imagemagick/jimp；需先装图像处理依赖或用外部工具重导出。其余 cbzf/unit 图已在 3–37KB，无需处理。

### B. 可选进一步优化（未落地，需权衡画质/风险）
- **背景离屏缓存**：夜战/城镇背景静态，可预渲染到一张设计分辨率离屏位图，每帧贴位图，省去每帧大图 cover 缩放 + clip。收益中等，多占一张 390×760 位图内存。
- **DPR 上限策略**：当前 `min(2, devicePixelRatio)`。弱机可评估降到 1.5 以减少缓冲像素（约 -44%），代价是文字/精灵略糊；竖屏 HUD 文字多，需真机对比可读性。
- **按需懒加载**：当前 237 张图启动全量 `preloadArt` 解码。可改为首屏必需（场景/已上阵英雄/UI）先加载，未解锁英雄、未遭遇怪物、皮肤图标首次用到再解码。改动面较大，需保证缺图回退与首屏就绪时序。

## 四、复测验收清单
- [x] `npm test` 全绿（simCheck / balanceCheck）。
- [x] 渠道目录 `npm run build` 产物无调试探针残留（`window.__ZHEXIAN__` 调试出口已限定 DEV 构建，生产包不挂载）。
- [ ] 真机夜战接战（多怪、第二/三夜）主观帧率顺滑，无周期性掉帧。
- [x] 压图后对比：包体体积、单位立绘清晰度无可见劣化。

## 五、第二轮落地记录（2026-12-21 晚）

### 1. 单位/图标超采图批量压缩（ffmpeg libwebp）
- 11 张战斗单位图：1536² / 1280×1920 → 256 边长（竖版 170×256），quality 80，保留 alpha；合计约 155KB（原 ~2.35MB，降 ~93%）。
- 6 张装备/道具图标（amulet/ring/polearm 各两份）：1536² → 128²，合计约 21KB；实绘仅 30×30px。
- 原图备份：`material/art-backup/`（按相对路径存放，可还原）。
- 渠道 art 与根 art 两份副本均已同步压缩。

### 2. 代码层优化
- **art.js 内容框按需扫描**：仅竖版（naturalHeight > naturalWidth×1.15）立绘做 getImageData 全像素测量；横/方形、背景、装备跳过，消除启动期大量主线程像素扫描。
- **render.js 静态背景离屏缓存**：新增 `drawArtCoverCached`，夜战/城镇静态背景按设计分辨率预渲染到离屏位图，每帧贴位图，省去每帧大图 cover 缩放采样；缓存键含 key/尺寸/mode/align/zoom。
- **main.js 调试出口**：`window.__ZHEXIAN__`（skipNight/give/账号会话 getter）仅 `import.meta.env.DEV` 挂载，生产提审包不暴露。

### 3. 体积与回归
- 渠道 dist 3.65MB；打包 zip 3.52MB / 234 文件（旧包 6.055MB，降约 42%），顶层单层 `game/`。
- `npm test` 全绿；`npm run build` 无探针残留。

### 4. 第二轮追加优化（2026-12-21 晚，单位少仍卡）
- **DPR 分级降采样**：`rawDpr >= 3`（iPhone 等）缓冲压到 1.5x，其余保留 2x。高 DPR 整屏光栅化缓冲像素约 -44%，为本轮填充率主杠杆。
- **去掉冗余整屏清屏**：`paint()` 不再先 `clearRect` 再底色填充，底色 fillRect 已兜底覆盖。
- **成就领取 / 特性提示降频**：`harvest()`、`checkFeatureHints()` 由每帧改为每 20 帧（约 0.33s）一次，减少主线程遍历；体力/跨天判定仍每帧。
- 复核：无 `shadowBlur`/径向渐变/复合操作；CSS `filter: grayscale` 仅作用于不可用置灰的 DOM 节点，夜战面板隐藏，不影响 Canvas。

### 5. 未落地可选项（待真机复测后权衡）
- 按需懒加载：当前 237 张图启动全量解码，可改为首屏必需先加载、未解锁内容首次用到再解码，改动面较大。
- 背景位图按缓冲分辨率 1:1 缓存：避免每帧把设计分辨率缓存位图二次缩放光栅化，中等收益，需评估缓存内存。
- 签名 `live()` 内稳定对象（train/skill/worn/levels/tech）的 JSON.stringify 可做引用 memo，需防原地 mutate 漏检。

## 六、第三轮落地记录（2026-12-21，特效/投射物出现后仍卡）

### 1. 真机录屏量化
- 录屏 `ScreenRecording_12-21-2026 08-50-06_1.MP4`：HEVC 1320×2868，标称 60fps，**平均实际帧率仅约 20.6fps**（avg 149400/7261），12.17s 掉帧明显。
- 抽帧接战画面仅 3 英雄 + 2~5 野兽，单位数量很少；背景为单张 field_night 草地，无第二张全屏贴图。

### 2. CDP 探针复测（桌面，夜战接战，亚毫秒级，复现不出弱机掉帧）
- 分段均值 ms/帧：背景 0.098 / 工事城门 0.092 / fx 特效 0.007 / 单位绘制 0.253 / 投射物 0.006；step 与 ui.sync 均 <0.1ms。
- 峰值数组：projectiles 2、fx 4、floats 7、enemies 5、heroes 3，**无数组膨胀/泄漏**；特效图均 ≤96px、投射物为程序化图形，无大图超采。
- 已排除：音频（对象池+0.08s 节流）、DOM 无限动画（夜战面板隐藏）、shadowBlur/径向渐变/复合操作、getImageData 每帧重复扫描（仅加载期一次并缓存）。
- 结论：逻辑层（模拟/序列化/DOM 同步）桌面全部亚毫秒；真机 20fps 主因仍是弱 GPU 填充率/光栅化，桌面独显忽略不计。

### 3. 本轮落地
- **DPR 统一压到 1.5x**：原 ≥3→1.5、其余保留 2x；改为 `min(1.5, max(1, rawDpr))`，覆盖 Android 2x 设备，全屏缓冲像素进一步下降，背景/单位/血条填充率全受益。
- **cbzf 残留 12 张 384² 压到 256²**：7 单位 + 5 建筑（abomination/banshee/ghoul/grunt/shaman/tauren + archer-tower/chapel/farm/frost-tower/spear-tower/war-drum），q80 保留 alpha；合计约 361KB→166KB，省约 195KB。原图备份 `material/art-backup/characters/cbzf/`，渠道 art 与根 art 两份同步。
- 临时分段插桩（__seg/__st/__sy）已全部撤除；生产产物校验无 `__ZHEXIAN__` 调试出口与探针残留。

### 4. 体积与回归
- `npm test` 全绿（simCheck / balanceCheck）；`npm run build` 通过。
- 打包 zip **3.32MB / 234 文件**（第二轮 3.52MB），顶层单层 `game/` 合规。

### 5. 仍待真机复测确认
- 接战/特效投射物出现后帧率是否回升到可玩；若仍 20fps 级别，瓶颈更可能在宿主 WebView 整体渲染/软件渲染，代码侧剩余杠杆：背景位图按缓冲分辨率 1:1、按需懒加载、签名序列化 memo（均见第五节，需权衡内存/漏检风险）。

## 七、第四轮：交战中段长停顿定性（2026-12-21，满帧 + 偶发长阻塞交替）

### 1. 帧间隔重新量化（同一段录屏逐帧 pts）
- 249 帧 / 12.17s，平均实际约 20.6fps。逐帧间隔分布：16.7ms 满帧 **178 帧**；其余拉长到 33.3/50/66.7/100…ms；**超长停顿 583/435/416×3/400/366/333/317×2/283/267/200/183/167/150ms 多次**。
- 停顿集中在 **5.2~8.78s 交战中段（12 次）**，接战起 0.95/1.8s、后段 9.4/9.98(583ms)/10.3s 各有一次。
- 定性：**不是均匀掉帧**（均匀掉帧间隔会稳定在 ~50ms），而是「满帧 + 多次 0.15~0.58s 长停顿」交替，属**主线程偶发长阻塞**（GC 长暂停 / 同步大任务 / 解码阻塞），不是持续填充率不足。桌面独显 + 快 GC 复现不出。

### 2. 逐一复核并排除的路径
- 图片解码：boot 先 `await preloadArt()` 全量解码才建 DOM 进营地，夜战不再触发图片解码。
- 存档写盘：`persist()` 原为同步 `JSON.parse(JSON.stringify(account))` 深拷贝后再交异步链；夜战 persist 低频（tickAccount 仅跨天/体力/缺字段/首次巡逻；harvest/checkFeatureHints 已降 20 帧）。
- DOM 重建：夜战 sheet/night/speed/pop/modal 均 hidden，`ui.sync()` 签名稳定早退；夜战 HUD 走 Canvas `hudRow`；`#fx` DOM 层仅 playLoot/点击水环塞元素，夜战击杀不调 playLoot。
- 音频：playSfx 每音效对象池 ≤4 实例 + 0.06~0.12s gap 节流；BGM 单元素复用，syncBgm 短路。
- 模拟逻辑：寻目标 O(英雄×敌人)，溅射/连锁遍历 enemies，单位规模 3 英雄 + 2~5 怪，无 O(n²) 膨胀；damageEnemy/hurtHero 均为轻量数值运算。
- 回流读取：`layout()` 缓存 rect；getBoundingClientRect 仅弹窗/掉落/签名失效分支进入，夜战早退。
- 渲染状态：无 shadowBlur/径向渐变/globalCompositeOperation；CSS filter grayscale 仅作用于隐藏置灰节点。

### 3. 本轮落地（低风险减负，降每帧分配与主线程拷贝）
- **glyph 字体字符串缓存**：`render.js` 加 `fontCache` Map，按字号复用 `700 ${size}px sans-serif`，消除每帧每个文字的模板字符串拼接与对象分配；`hudRow` 13px 字体一并走缓存。
- **persist 去冗余深拷贝**：`main.js` 不再先 `JSON.parse(JSON.stringify(account))` 做整对象快照，直接把 account 引用交给异步存档链；`storage.set` 在微任务内同步序列化，省去主线程一次全对象深拷贝遍历。
- 叠加第三轮：DPR 统一 1.5x、cbzf 12 图压 256。

### 4. 体积与回归
- `npm test` 全绿（simCheck gate 4.6 / kills 6 / beast 27 / knight 12，balance ok）；`npm run build` 通过，JS 189.66KB（gzip 65.41KB）。
- 打包 zip **3.32MB / 234 文件**，顶层单层 `game/`。
- 残留大图均为非战斗帧（title/style_key/cover_16x9/背景/图标）；king 384²(5.7KB)/giant 320²(6.8KB)/gate 384×256(5.3KB) 字节量小、后期少量出现，保留清晰度未压。

### 5. 下一步：真机抓 profile 定位 0.15~0.58s 停顿来源（桌面复现不出）
- **Android**：`adb forward tcp:9229 tcp:9229` → 电脑 Chrome 打开 `chrome://inspect/#devices` → 小游戏面板「开发调试→打开调试」→ inspect，跑 Performance / CPU Profiler，看中段停顿帧是 GC 尖峰、单条长任务还是解码。
- **iOS**：需 macOS Safari 网页检查器（设备开网页检查器 → Mac Safari 高级→开发者菜单→开发→TapTap game-runtime）；Windows 本机只能用游戏内 vConsole 看日志/帧率浮层。
- 官方文档：`https://developer.taptap.cn/minigameapidoc/dev/dev-support/debugging/`；另有 VS Code 插件「TapTap MiniGame Debugger」扫码局域网调试。
- 若 profile 指向 GC 尖峰：落地 sim 层 floats/fx/projectiles 对象池复用；若指向解码：落实背景位图按缓冲分辨率 1:1 缓存 + 按需懒加载；若指向宿主软件渲染：需在后台/宿主侧确认硬件加速，业务代码已无明显长任务。

## 八、第五轮：定位「造成伤害/特效飘字出现后变卡」的根因（2026-12-21 晚）

### 1. 桌面软件光栅复测（无头 Edge，`--disable-gpu`，逐 Canvas API 计时）
- 夜战 5s / 301 帧，帧间隔恒定 16.7ms；全部 Canvas 调用 JS 计时合计约 **0.22ms/帧**
  （drawImage 20 次 33.7ms 总、fillText 16 次 25.8ms 总、set:fillStyle 65 次 15.1ms 总）。
- 结论重申：**JS 与光栅指令层不是瓶颈**，桌面任何条件都复现不出真机的 0.15~0.58s 长停顿，
  只有设备端原生子系统才会产生这种「满帧 + 长阻塞」波形。

### 2. 本次找到的真凶（真凶是第四轮「已排除」里唯一没实测的一项：音频）
- 战斗伤害触发的 `cue('hit'/'bite'/'arrow'/'die'/'heal')` → `playSfx` → `pool()` 会**在交战中途**
  懒创建 `new Audio(src)`（每个音效最多 4 个），每次播放再 `currentTime = 0`（seek）+ `play()`。
- 在 Android WebView 上，创建/准备/seek/播放 HTMLMediaElement 走原生媒体管线（每个元素一个解码器），
  首次播放与并发池扩容都是**主线程阻塞**；越打越多的音效池 = 越打越卡。
  这与「一造成伤害就卡、越到交战中段停顿越多、桌面与 JS 计时都看不出来」完全吻合。
- 次要隐患：`setBgm` 在曲目相同但 `paused` 时（宿主拦截自动播放/系统暂停）会**每帧**调用一次 `play()`。

### 3. 本轮落地
- **重写 `src/game/audio.js`：SFX 改走 WebAudio**
  - 首次手势解锁时创建 AudioContext 并把 21 个 SFX `fetch → decodeAudioData` 成 AudioBuffer（实测 21/21 成功，约 1.5s 内完成，远早于入夜）；常用音效优先解码，其余 400ms 后补。
  - 播放只创建 `AudioBufferSourceNode + GainNode`，带 6 路并发上限与原有 gap 节流；战斗中 **不再创建/seek 任何媒体元素**（实测一场 6s 夜战 `HTMLMediaElement.play` 调用 = 0，BufferSource 播放 10 次）。
  - 宿主拦截 `fetch` 或解码失败时，自动回落原媒体元素池（每音效 ≤2 实例），不改变功能。
  - BGM 仍为单个 loop 元素；`tryPlayBgm()` 每个曲目只尝试一次，`visibilitychange` 回到前台再重试，修复每帧 `play()`。
- **每帧零分配收尾**
  - `art.js`：背景位图缓存命中走 `bgLast` 字段比较，不再每帧拼缓存键字符串；尺寸变化比对由模板字符串改为数值比较。
  - `render.js`：`unitBuf` 不再 `length = n` 截断（原写法每帧丢弃单位槽对象并重新分配）；改用固定池 + `unitSorted` 复用数组与模块级比较器；HUD 三项改为复用对象；`paintFloats` 字体/对齐/基线每帧设一次，循环只改颜色与透明度；`labelWidth` 超过 240 条清空。
  - `main.js`：`placeChrome` 改数值比较，不再每帧拼 5 段定位签名。
  - `ui.js`：`sync()` 早退路径仅在 `session.pop` 存在时才 `querySelector('.pop')`（夜战每帧少一次 DOM 查询）。

### 4. 回归
- `npm test` 全绿（simCheck / balanceCheck）；`channels/taptap` `npm run build` 通过（JS 192.91KB / gzip 66.89KB）。
- 本地夜战探针：60fps 恒定、21 个音效全部解码成功、战斗中媒体元素播放 0 次。
- 待真机验证：入夜交战/溅射/多怪时是否还有 0.15s 以上长停顿；若仍有，下一步直接 `adb` + Chrome inspect 抓 Performance，重点看是否仍指向媒体/GC 或宿主渲染。
