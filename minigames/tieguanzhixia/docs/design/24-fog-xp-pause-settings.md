# 24. Phase 6：经验条等宽 + 暂停设置 + 战争迷雾过渡

- 状态：**已实现**（XP/暂停/设置/大厅同步；`drillRenderer.js` 迷雾）；回归见 `tests/self-test-fog-xp-pause-6.mjs`。
- 玩家反馈：① 左上经验条比血条/守备长，探出一截；② 暂停时不能调声音/画面，设置难找；③ 战争迷雾变成“硬切”，希望视野变化有过渡。
- 范围：只做 UI 布局/设置/视觉；不改玩法可见性、`fog.state`、`fog.version`、小地图、伤害/冷却/经济；不改 3A-3C 共享行为；不新增存档字段（复用 `audioSettings`）。

## 1. 经验条等宽（A）

- CSS：`html.ic-campaign-mode { --cc-left-w: 184px; }`；`@media (max-width: 720px) { html.ic-campaign-mode { --cc-left-w: 166px; } }`。
- 同宽对象：`html.ic-campaign-mode .ic-heading`（`#drill-heading`，英雄血条/信息板）、`.cc-level-hud`（`#campaign-level-xp`，等级/经验）、`.cc-vitals`（守备/出战）；`.cc-hero-status` 用 `max-width` 同变量；四者都走 `--cc-left-w`，不再各自硬编码。
- 不改等级/经验/短文本/aria/减益逻辑；`hero-rules`、`equipment`、`2B` 等旧 HUD 断言保持。
- 宽度约束：1536×769 与 844×390 下三块均 **184px**；700×390 窄屏三块均 **166px**。

## 2. 暂停设置与持久化（B）

### 2.1 暂停面板（`DrillUi.js`）
- **标题精简**：`#drill-pause-menu` 只保留 `<h2>游戏已暂停</h2>`；移除 eyebrow（“王城演练”）与说明 `<p>`（“英雄移动与技能冷却均已暂停”）；render 动态标题也固定“游戏已暂停”；设置头改“设置”。玩家反馈：暂停只留“游戏已暂停”。
- `#drill-pause-settings`（role=group，aria-label=游戏设置）内含：
  - `#drill-pause-sound` checkbox：声音开=`!audio.muted`；
  - `#drill-pause-fog-row` + `#drill-pause-fog` checkbox：迷雾过渡效果，仅 `world.fog` 存在时显示（演练无 fog 隐藏）；
  - `#drill-pause-fog-speed-row` + `#drill-pause-fog-speed` range **50..200 step 10**（默认 100=1.0×）+ `#drill-pause-fog-speed-value`（`1.0×`）：迷雾过渡速度；fog 关闭时 disabled；无 fog 时整行隐藏；
  - `#drill-pause-music` range 0..100 + `#drill-pause-music-value`；
  - `#drill-pause-sfx` range 0..100 + `#drill-pause-sfx-value`。
- 绑定：`change`/`input` 调 `app.audio.configure(key, value)`：muted=`!checked`、fogTransition=`checked`、music/sfx=`percent/100`、fogSpeed=`percent/100`（本地 50..200 夹取 → 0.5..2）；`drill-pause-fog` 处理同时把 `app.renderer.fogTransitionEnabled` 即时写为 checked 并禁用/启用速度滑杆；速度处理即时写 `renderer.fogSpeed` 与标签 `x.x×`。
- `syncPauseSettings()`：读 `app.audio.settings`；sound=`!muted`、fog=`fogTransition !== false`、`hasFog` 控制 fog/speed 行显示、speed disabled=`!hasFog || fogTransition===false`、speed 值/标签回填、music/sfx 百分比 + 标签；滑块聚焦（`document.activeElement`）时不覆盖输入；每次进入 `paused` 状态都同步（重新打开暂停/重开保持）。
- **z-index**：`.ic-pause { z-index: 70; }`（drill.css）高于 HUD `.cc-layer`（z7），844×390 暂停时不被 `#campaign-feedback`/底栏压住；`overflow:auto` 兜底。
- 暂停面板尺寸：1536×769 **420×350**；844×390 **420×283**，完整可见/无滚动、盖住 HUD；按钮（继续/重新/返回）可见。

### 2.2 `CampaignAudio`（`src/audio/CampaignAudio.js`）
- `settings = { muted, music, sfx, fogTransition, fogSpeed }`；`fogTransition` 默认 **true**；`fogSpeed` 默认 **1.0**；旧存档缺 `fogTransition` 取 true（`saved.fogTransition !== false`），缺 `fogSpeed` 取 1；`fogSpeed` 经 `clampSpeed` 夹到 **0.5..2**（非法→1）；music 默认 .25、sfx .5、muted false。
- `configure(key, value)`：更新 `settings[key]`，`saveJson('audioSettings', this.settings)` 写全部五字段；fogTransition/fogSpeed 不触碰音频上下文（仅持久化 + 视觉开关）。
- 存档键 `pm:<projectId>:audioSettings`；`core/save.js` 的标签仍为“音乐与音效设置”（未改）。
- 旧存档兼容：`{muted,music,sfx}` 缺 `fogTransition/fogSpeed` → true/1；再 configure 后五字段齐。

### 2.3 大厅系统页
- `CampaignExpansionUi` 系统页新增 `data-ce-audio="fogTransition"` 复选框（“迷雾过渡效果”）+ `data-ce-audio="fogSpeed"` range 50–200 step10（“迷雾过渡速度”）；通用 `change` 事件 `dataset.ceAudio` → `app.audio.configure`（range 传 `value/100`）。
- 新增 `syncHallAudio()`：从 `app.audio.settings` 回填 muted/fog/fogSpeed/music/sfx；滑块聚焦时不覆盖；fog 关闭时 fogSpeed disabled；mount 初始化末尾调用；`renderHall` 每次调用；`updateFrame` 每 **250ms** 触发 `renderHall`（大厅可见时），因此暂停里改了音量/声音/迷雾/速度后回大厅系统页也显示最新值。
- 设置行为：暂停改 sound=false、fog=false、music=40%、sfx=70%、速度 1.0×→0.5×；重开暂停保持；localStorage `audioSettings` 为 `{muted,music,sfx,fogTransition,fogSpeed}`（对应 `muted=false`、`music=0.4`、`sfx=0.7`、`fogTransition=false`、`fogSpeed=0.5`）；fog 开关再点回 true；关雾时速度滑杆 disabled。

### 2.4 `ironCrown` 每帧同步
- `renderer.render` override 内、`renderWorld.call` 前：`renderer.fogTransitionEnabled = app.audio.settings.fogTransition !== false;` 与 `renderer.fogSpeed = app.audio.settings.fogSpeed || 1;`。
- 关闭 = `drawFog` 立即目标、无过渡/延迟；已进行的 active 会被收束；开启 = 正常逐格过渡；静态帧不重启动画；速度 0.5×–2× 缩放每格时长与错峰延迟（见 §3.1）。
- **过渡行为**：开关关闭/换图时把所有 active 直接写目标并清空；重新打开后从当前视觉状态继续，不跳回旧目标；设置持久化。
- 说明：`renderer.fogTransitionEnabled`/`renderer.fogSpeed` 也可由 `DrillUi` 的切换/滑杆即时写；`ironCrown` 下一帧从 `audio.settings` 再对账。

## 3. 战争迷雾过渡（C，`src/adapters/drillRenderer.js`）

### 3.1 接口/常量（已冻结）
- 导出（调参后最终）：`FOG_TRANSITION_MS=1100`、`FOG_SPREAD_MS=500`、`FOG_DELAY_PER_CELL_MS=13`、`FOG_STATE_COLORS`（冻结三态：0 `[6,12,18,236]`、1 `[8,16,22,108]`、2 `[20,33,41,0]`；0 的 RGB 调深以与 1 形成颜色差）。
- 追加原因（玩家：“过渡还是一段一段/阶段性硬切，可以长过渡，但要迷雾往外慢慢揭开”）：500ms 过渡 + 220ms 延迟在多批刷新下仍显阶段感；改为更长 1100ms + 500ms 错峰 + smoothstep，并按多批重叠铺开。**当前实际刷新节拍 `FOG_INTERVAL=0.20`**（`campaign.js`/`randomBattle.js`；更密刷新也让雾更连续）。
- `renderer.fogTransitionEnabled` 默认 true（只读 `!== false`）；`renderer.fogNow` 可选测试时钟（默认 `performance.now()`）；`renderer.fogTransitions` Map（index → `{from,to,start,duration}`，只含 active）；`renderer.fogStateSnapshot` 上次目标 state（Uint8Array）；`renderer.fogImage` 保留 `width/height/data`，**data 是当前视觉 RGBA，不是目标**；`fogDrawnVersion/fogDrawnState` 保留。
- 计数：`fogBlurRebuilds`（实际重建 3px 离屏 blur +1）、`fogImageWrites`（实际 putImageData +1）；`fogImageDirty/fogBlurDirty`；`fogCanvas/fogBlurCanvas` 保留。
- 新变化格：`delay = min(500, hypot(cellX-heroCellX, cellY-heroCellY) * 13)`，`start = now + delay`；已在 active 的格子再变向 `delay=0`、`from=变向瞬间视觉值`；`duration=1100`；缓动函数名保留 `fogEaseOutCubic` 但曲线改为 **smoothstep** `v*v*(3-2v)`（先慢后慢，避免整带“亮一下”）；0ms 仍为旧值；近格 1100ms 到目标；最远格 delay 500 → 最晚约 **1600ms** 完成。英雄半径约 40 格：29 格≈377ms、最外 40 格≈520ms→封顶 500ms，同一批新雾内约 120ms 由内向外错峰（按距离×13ms 计算，最远封顶 500ms）。
- **速度（Phase 6c，`renderer.fogSpeed` 默认 1、夹 0.5..2）**：每次状态变化 `duration = FOG_TRANSITION_MS / speed`、`delay = fogDelayForCell(...) / speed`；0.5× → 2200ms、最大延迟 1000ms（最晚约 3200ms 完成）；2× → 550ms、最大延迟 250ms；开关关闭/换图/初始直落仍立即目标，不受速度影响；不改 simulate/FOG_INTERVAL。`ironCrown` 每帧写 `renderer.fogSpeed = app.audio.settings.fogSpeed || 1`，`DrillUi` 滑杆即时写。
- 仅 `fog.version` 变化或 state 数组引用变化才扫描（`version===undefined` 的旧夹具每帧比对）；真实模拟每次刷新 version +1（测试原地改 state 必须 bump）。
- 强制直落（无过渡）：首次/首次 draw、换图（`world.map` 引用）、换 `fog` 对象、`cols/rows/cell` 变化、`fogImage` 重建；直接目标并清 active。
- 开关：关闭时所有 active 立即写目标清空；关闭状态下新变化直接目标；开→关会收束；关→开不重启动画；静止不重建。开→关后若像素无变化，blur 不再重建。
- 静止/延迟未开始：像素不变不 putImageData、不重建 blur；只有实际像素变化/初始/换图才重建；延迟未开始或 raw=0 不重建；主 canvas resize 不影响世界 blur 缓存。
- 兼容：无 `fog` 直接 return；无 `hero` 延迟 0；无 state/非法网格安全；旧 `fogCanvas/fogImage/fogDrawn*` 字段保留。
- **不改** `fog.state`/`fog.version`/玩法可见性/小地图；迷雾只影响 `drawFog` 视觉。`FOG_INTERVAL` 当前实际为 0.20（非本任务设置；3B/3C 已复跑通过，无需改基线）。

### 3.2 实现要点
- `fogAdvanceTransitions(data, now)`：只推进 active；未到 start 跳过；到目标写目标并删除；中间按 eased 写 RGB+alpha（Math.round）；返回是否脏。
- `fogFinishTransitions(data)`：开关关闭/换图时把所有 active 写目标并清空。
- `drawFog`：先推进已有过渡（启用）/收束（关闭），再按 version/state 扫描建新过渡；写入 `fogImage.data` 仅在实际像素变化时 `putImageData` / 置 `fogBlurDirty`；离屏 3px blur 只在 `fogBlurDirty` 时重建。
- 连续 2→1→2：变向时 `from` 取当前视觉中间值，避免跳回旧目标；active 格子不再加延迟。
- 多批 200ms 连续性（按当前 `FOG_INTERVAL=0.20`）：0→2 分三批（1000/1200/1400ms）刷新时，目标格 alpha 无回跳、变化有界；移动期 active 无空档；末批最远格约 2872ms 完成、2900ms 清空、3000ms 静止不重建。

## 4. 设计边界
1. 窄屏：`<720px` 时左列宽度变量仍为 166px；更窄屏、超长字体与遮挡需在真机复验。
2. 音频：设置模型/持久化/绑定由 HUD 保证；实际声音输出与静音/音量仍走既有 `CampaignAudio` 路径，不在 UI 设计内另行保证。
3. 兼容：`audioSettings` 四字段（muted/music/sfx/fogTransition）需保持可读；更早的非对象/损坏值走 `loadJson` fallback；`fogSpeed` 纳入同一设置对象。
4. 运行时接口：`fogTransitions`/`fogImageWrites`/`fogBlurRebuilds` 等字段是 `drillRenderer` 暴露的状态接口；重构改名需同步上层与既有回归。
5. 性能边界：迷雾过渡只承诺视觉连续与按需重建，不承诺 60fps 或真机性能；未做帧率、像素级差分或长时间录像。
