# 01 · 具体实现步骤

> 行号以 2026-12-12 审计版本为准；改动后以函数名为准。
>
> 工时按「1 名熟悉本项目的开发 + AI 辅助」估算，单位人日；含自测，不含美术外包等待。

## 总览

| 编号 | 任务 | 工时 | 依赖 | 阻塞上线 |
|------|------|------|------|----------|
| P0-1 | 音频系统接线 | 3.0 | 素材到位 | 是 |
| P0-2 | 引导改任务门控 | 2.5 | — | 是 |
| P0-3 | 相机与命中容差 | 1.5 | — | 是 |
| P0-4 | 性能分档与合批 | 4.0 | — | 是 |
| P0-5 | 平台桥（存档/广告/埋点） | 4.0 | 平台账号 | 是 |
| P1-1 | 掉落池扩容 | 4.0 | — | 否 |
| P1-2 | 血印消耗出口 | 2.0 | P1-1 部分 | 否 |
| P1-3 | 评级与战报图 | 2.0 | — | 否 |
| P1-4 | 难度机制化 | 3.0 | P1-1 | 否 |
| P1-5 | 突围模式（冷启动入口） | 8.0 | P0-5、P1-3 | 否 |

P0 合计 **15 人日**，约 3 周；P0 + P1 合计 **29.5 人日**，约 6 周。

---

## P0-1 · 音频系统接线

**目标**：从「8 个方波」做到「有大厅 BGM、每章 BGM、战斗音效分层、过场自动压低」。

**现状**：`kits/SafeAudioKit.js` 已实现首手势解锁、BGM/SFX 双总线、压缩器防爆音、后台自动暂停、BGM 不重叠加载、`startAudioTrack(url)` 循环播放、`startSynthBgm()` 合成兜底、`getAudioHealth()` 遥测。**功能齐全，但全项目零引用，`client.js` 用的是自己写的 `playCue()`。**

### 步骤

1. **新建 `kits/AudioDirector.js`**（约 180 行），包一层业务语义：

   ```js
   export class AudioDirector {
     unlock()                                   // 首手势
     sfx(name, { x, z, gain, rate })            // 世界音效，按距离衰减
     bgm(id, { fade = 0.6 })                    // 'lobby' | 'ch1'..'ch4' | 'boss'
     layer(name, on)                            // 'combat' | 'bloodmoon'
     duck(amount = 0.35, ms = 800)              // 过场/对话压低
     setMuted(v); persist()                     // 写入 profile.settings
   }
   ```

2. **保留 `playCue()` 作为兜底**，把内部实现改为转发 `director.sfx(kind)`；这样 `client.js` 里现有 20 余处调用点一行不改就能升级。

3. **素材清单**（建议商用授权库或自制）：

   | 类型 | 数量 | 时长 | 说明 |
   |------|------|------|------|
   | BGM | 6 | 60–90s 可循环 | lobby / ch1 暮村 / ch2 峡谷夜 / ch3 矿脉 / ch4 祭坛 / boss 战 |
   | SFX | 12 | 0.1–1.2s | 普攻、命中、暴击、受击、技能、大招、升级、拾取、开箱、头目阶段、泉水、交互 |

   放 `assets/audio/bgm/` 与 `assets/audio/sfx/`，保持 128kbps mp3，总预算 ≤ 3.5 MB（小游戏首包紧张时用分包）。

4. **事件挂点**：`client.js` 的 `pumpEvents()`（约 1738 行）已把逻辑事件翻译成表现。在 `switch (ev.type)` 分支里补：

   | 逻辑事件 | 音效 |
   |----------|------|
   | `hit`（普通） | sfx.hit |
   | `crit` | sfx.crit（叠加 rate 1.05） |
   | `kill` | sfx.kill |
   | `skill` | sfx.skill，按 `ev.skill` 分流大招 |
   | `levelup` | sfx.level |
   | `loot` / `chest_open` | sfx.pick |
   | `boss_phase` | sfx.boss_phase + `duck(0.5, 1200)` |
   | `heal_spring` | sfx.spring |

5. **BGM 切换点**：`showLobby()`（1009 行）→ `bgm('lobby')`；`startChapter` 成功后 → 按章 `bgm('ch'+ch)`；`state.cutscene` 由 null 变非 null → `duck()`，结束后恢复。

6. **距离衰减**：`sfx()` 用相机注视点和事件坐标算距离，> 18 世界单位直接丢弃（省声部）；音量 `gain = base * clamp(1 - d/18, 0.15, 1)`。

7. **静音与平台联动**：`#mute` 按钮（`client.js:3222`）改调 `director.setMuted`；`platform.onAudioChange`（4871 行）同步；静音状态写入 `profile.settings.muted`，下次启动读取。

8. **首手势解锁**：现有 `unlockAudio()`（3191 行）改为 `director.unlock()`，并在 `#lobby-play` 点击时再次调用（小游戏平台有时机差异）。

### 验收

- [ ] 首次点击后 300ms 内大厅 BGM 起，无重复叠加（`contextsCreated === 1`）
- [ ] 切章 BGM 交叉淡入 ≤ 0.8s，无爆音（`getAudioHealth().peakDb < -3`）
- [ ] 同时战斗声部 ≤ 12，密集战斗中不出现「糊成一片」
- [ ] 切后台 10 秒回来，音频自动恢复且不叠加
- [ ] 静音状态跨启动保持

---

## P0-2 · 引导改任务门控

**目标**：新号 15 秒内完成第一次击杀，60 秒内学会第一个技能；教程永不禁用手牌。

**现状**：`COACH`（`client.js:3524`）9 条纯文字卡，靠「下一条」翻页；`index.html:142` 是固定底部的引导板。玩家在读完 9 条之前不知道该干嘛。

### 步骤

1. **新建 `data/coach-gates.js`**，只留 4 个门：

   ```js
   export const COACH_GATES = [
     { id: 'move',   tip: '推摇杆或点地面移动',        done: (s) => s.movedDist > 6 },
     { id: 'attack', tip: '点敌人，或按「攻」锁定追击', done: (s) => s.kills >= 1 },
     { id: 'skill',  tip: '按 Q 放技能，升级后学新技能', done: (s) => s.castCount >= 1 },
     { id: 'bag',    tip: '「包」里穿戴掉落的装备',     done: (s) => s.bagOpened },
   ];
   ```

2. **`client.js` 增加一个轻量计数器对象**（`coachStats`），在 `syncUnitAnim` 的位移累计、`pumpEvents` 的 `kill` 分支、`applyAction` 技能分支、`#btn-bag` 点击处各打一个点。

3. **`tickCoachGates()`** 放进渲染循环（约 4792 行附近），每帧检查当前门的 `done()`，满足即换下一条；全部完成写 `localStorage` 标记，本次不再弹。

4. **引导 UI 降级为「气泡 + 高亮」**：底部板改成场景内浮标（`#world-prompt` 同层），只显示一行，不遮挡操作区；`pointer-events: none` 除按钮外全禁，避免拦点击。

5. **原来的 9 条长文案不要删**，整体搬进 `#help` 面板的「新手四件事」小节，供主动查看。

6. **第 1 章 S1 前 30 秒压缩**（这是留存关键，属于数值微调，不改结构）：
   - `gnollsCleared` 目标 3 → 2（`logic.js` 中 S1 判定处）
   - 在出生点 8 单位内保证 2 只豺狼存在（`seedNeutralCamps` 后补一个 `ensureS1OpeningPack(state)`，只在首通且未清 S1 时生效）
   - 村长对话可跳过（`#cut-skip` 已有，确认首次出现即可见）

7. **第一次掉落必给武器**：S1 第一只豺狼必掉一把武器（`grantAffixedDrop` 强制 slot=weapon，rarity=magic），保证 30 秒内出现「换装备」的正反馈。

### 验收

- [ ] 新号 15 秒内首次击杀（自动化跑 `pilot()` 统计）
- [ ] 60 秒内首次施法
- [ ] 引导期间所有按钮可点、摇杆可用
- [ ] 老号（已有存档）不再触发

---

## P0-3 · 相机与命中容差

**目标**：手机上角色高度 ≥ 屏高 1/7，点击敌人不脱靶。

**现状**：`camSize = camSizeBase = 14`（`client.js:308-309`），`resize()`（1868 行）按 `camSize*0.62` 定上下边界。截图实测英雄约占屏高 1/10。

### 步骤

1. `camSizeBase` 14 → **11**；新增 `camSizeCombat = 9.6`。
2. `followCam()`（1838 行）增加战斗态判定：`state.heroes[state.selected].targetId` 非空时，目标 `camSize` 取 `camSizeCombat`，插值系数沿用 0.08，避免镜头抖动。
3. `resize()` 里按 `aspect` 兜底：`aspect < 1.55`（窄横屏）时 `base += 0.8`，防止上下切边；`aspect > 2.4`（超宽屏）时 `base -= 0.5`。
4. **命中容差**：拾取/交互的判定半径统一加 `+0.6` 世界单位（约 24 CSS px）；`nearestPromptTarget()` 的筛选改为「屏幕距离最近」而非「世界距离最近」，手感提升明显。
5. 小地图与任务指示器不动，只改世界相机。
6. **验证对比图**：改造前后各截一张 1280×720 与 720×360，存 `design/launch-readiness/refs/`。

### 验收

- [ ] 1080p 手机上英雄高度 ≥ 屏高 1/7
- [ ] 10 次盲点敌人，命中 ≥ 9 次
- [ ] 过场镜头（`CutsceneKit.cameraPose`）不受影响
- [ ] 窄屏（16:9 以下）不出现地形边缘露底

---

## P0-4 · 性能分档与合批

**目标**：中端安卓稳定 ≥45fps，draw call < 350。

**现状**：`antialias: true` + `shadowMap.enabled = true` + DPR ≤ 2（`client.js:296-299`）；`VoxelChibiKit.js:6` 只缓存材质，每个单位重新构建几何；建筑、单位无合批。

### 步骤

1. **几何缓存**（收益最大，先做）：`kits/VoxelChibiKit.js` 增加

   ```js
   const GEOM_CACHE = new Map();       // key: `${specId}|${boss}|${color}`
   ```

   `buildVoxelChibi()` 命中缓存时 `geometry.clone()` 或直接共享 geometry + 独立 material，避免每只小怪重建 15+ 个 box。

2. **静态合批**：`VoxelBuildingKit` / `VoxelPropKit` 生成的建筑与道具，用已 vendor 的 `BufferGeometryUtils.mergeGeometries` 按「同材质」合并成 1 个 mesh；树、石、草已 instanced（`addInstancedDetails`，523 行），保持。

3. **新建 `kits/PerfGovernor.js`**：

   | 档位 | 触发条件 | 动作 |
   |------|----------|------|
   | high | 默认 | DPR min(2, dpr)、阴影开、antialias 开 |
   | mid | 连续 3 秒平均帧时 > 28ms | 关阴影、DPR → 1.5 |
   | low | 再连续 3 秒 > 33ms | DPR → 1、关闭像素水反射、粒子数 ×0.6、视距雾 near/far 收紧 |

   只在档位变化时重建材质相关状态，不重建 renderer（antialias 只能在构造时定，所以启动期判定）。

4. **启动期启发式**：`navigator.deviceMemory < 4` 或 `hardwareConcurrency <= 4` 或渲染器字符串命中低端 GPU 名单 → 直接 `mid` 起步。

5. **粒子预算**：`PixelFxKit` 生成的特效实例加全局上限（建议 60 个并存），超出丢弃最旧的非暴击特效。

6. **降帧保护**：逻辑 20Hz 不变；渲染 `requestAnimationFrame` 在 `document.hidden` 时暂停（多数情况已有，确认）。

### 验收

- [ ] 中端机（骁龙 7 系 / 天玑 8000 档）1080p 平均 ≥45fps，1% low ≥30fps
- [ ] 30 单位 + 头目战时 draw call < 350
- [ ] 低档位下画面仍可辨认敌我与任务点
- [ ] 切后台回来不泄漏纹理（连续切 20 次，`renderer.info.memory.textures` 不增长）

---

## P0-5 · 平台桥（存档 / 广告 / 埋点）

**目标**：一套接口，Web、微信、抖音三种运行环境都能跑；换机不丢档；商业位可回调。

**现状**：`client.js` 直接把 `getSdk()?.storage` 散在 6 处（3250/3256/3266/3283/3342），没有抽象层；无广告、无分享、无埋点。

### 步骤

1. **新建 `kits/PlatformBridge.js`**，能力探测 + 空实现兜底：

   ```js
   export const Platform = {
     ready(), login(),
     saveLocal(key, val), loadLocal(key),
     saveCloud(key, val), loadCloud(key),      // 无云能力时 no-op
     showRewarded(placement) -> Promise<'ok'|'skip'|'fail'>,
     showInterstitial(placement),
     share({ title, imageUrl, query }) -> Promise<boolean>,
     track(name, props),
     vibrate(kind),
   };
   ```

2. **存档改造**：现有 `STORE_CP` / `STORE_META` 双 key 保留，新增 `updatedAt` 字段；启动时本地与云端各读一次，取 `updatedAt` 新者；写盘节流 5 秒 + 切后台强制写。跨境/多账号场景按 `openid` 分键。

3. **广告位接线**：`showRewarded(placement)` 预留 5 个 placement 常量（见 `03-monetization.md`），业务侧只认 placement 字符串；回调三态必须都有处理，`fail` 要给玩家文字提示而不是静默。

4. **埋点**：`track()` 进内存队列，每 20 条或切场景时 flush；离线时落 localStorage，上限 200 条。核心 8 个事件见 `04-launch-kpi.md`。

5. **分享**：`share()` 传战报图 URL（P1-3 产出）+ 带参数 `query`（用于归因，如 `from=ch1_clear`）。

6. **把 `client.js` 里 6 处直连 storage 全部改成 `Platform.loadLocal/saveLocal`**，行为不变。

### 验收

- [ ] 断网可正常游戏与存档
- [ ] 换设备登录后进度恢复（手动构造两份存档验证 `updatedAt` 合并）
- [ ] 广告 `fail` 时玩家看到「暂时没有广告，请稍后再试」而不是卡死
- [ ] 8 个核心事件可在后台查到

---

## P1-1 · 掉落池扩容

**目标**：把「2 小时毕业」拉到「20 小时仍在追词条」。

### 步骤

1. **底材 7 → 16**（`AffixKit.BASE_POOL`）：补 `relic` 槽底材 2 个、`ring` 2 个、`armor` 2 个、`weapon` 2 个、`boots` 1 个；每类分 3 个 ilvl 段（低/中/高）。
2. **词条 5 → 15**（`data/affixes.js`），新增建议：

   | 词条 | 组 | 作用 |
   |------|----|------|
   | 暴击率 / 暴击伤害 | offense | 让普攻有峰值 |
   | 吸血 | sustain | 支撑近战贴脸 |
   | 火焰 / 冰霜伤害 | elemental | 与奥林法术联动 |
   | 生命上限 / 法力上限 | defense | 提高容错 |
   | 冷却缩减 | tactical | 技能流 Build |
   | 拾取范围 / 金币加成 | utility | 刷本效率 |
   | 对头目伤害 | tactical | 挑战向 |

   每条给 4 个 tier，沿用现有 `rollTierValue` 管道。
3. **3 件套 5 套**：如「猎魔三件 → 对精英伤害 +30% 并回蓝」「烈焰三件 → 普攻附带灼烧」「疾行三件 → 移速 +15% 且闪避后短暂加速」。套装只做 3 件，不做 6 件（降低理解成本）。
4. **掉落曲线**：普通怪 12% 掉装、精英 45%、头目 100%（随机 1–2 件）；`mf` 沿用 `scalingOf().mf`。
5. **背包容量** 30 格不变，增加「一键分解白装」按钮（`#bag` 内）。
6. **数值表外置**：所有新词条/套装进 `data/`，不写死在 kit 里。

### 验收

- [ ] 20 条词条可正确 roll 且 UI 显示不溢出
- [ ] 3 件套触发有明确提示（面板高亮）
- [ ] 模拟 10 小时游玩的掉落分布：传奇占比 8–12%，不出现某槽位断供

---

## P1-2 · 血印消耗出口

**目标**：让血印从「一个数字」变成「一种选择」。

**现状**：`logic.js:2759` 初始化、`AchievementKit.js:115` 只累加，全项目无扣减。

### 步骤

1. **新建 `data/bloodseal-shop.js`**：

   | 商品 | 价格（血印） | 效果 |
   |------|--------------|------|
   | 重铸一次词条 | 3 | 保留底材，重 roll 全部词条 |
   | 重置属性点 | 2 | 返还本章获得的 `attrPts` |
   | 解锁下一难度 | 4 | 替代「通关解锁」，给不愿打二周目的人一条路 |
   | 洗一次角色被动 | 2 | 重选 2 个 `passives` 槽 |
   | 复活符 | 1 | 持有上限 3，倒地时消耗免一次誓石 |

2. **UI**：大厅新增「誓约台」入口（`#lobby-tools` 加一个按钮），面板复用 `#race-hub-panel` 的样式骨架。
3. **逻辑**：新增 `spendBloodSeal(state, id)`，统一扣减 + 事件 + 写入 meta。
4. **产出侧配合**：`daily` 之外，把「无伤通关 / 章节首通 / 挑战首杀」的血印产出写清楚，避免通胀。

### 验收

- [ ] 5 个商品均可用、扣减正确、余额不足有提示
- [ ] 血印余额在面板与徽章墙一致
- [ ] 模拟 30 天产出/消耗比在 1.2–1.5 之间

---

## P1-3 · 评级与战报图

**目标**：结算从「一个数字」变成「一个可炫耀的成绩」。

### 步骤

1. **评级算法**（写进 `logic.js` 的 `summarize()`）：

   ```
   grade = S  if score >= 目标分 && deaths == 0 && time <= 目标时长
           A  if score >= 目标分 * 0.85
           B  if score >= 目标分 * 0.6
           else C
   ```

   目标分/时长按章写进 `data/grade-targets.js`（可从现有 `score` 分布标定）。
2. **结算页改造**：`#card` 增加评级徽记（大字号 S/A/B/C）+ 三项拆解（击杀 / 用时 / 倒地次数）。
3. **战报图**：新增 `kits/ShareCardKit.js`，用离屏 canvas 生成 1080×1920 竖图：章节名 + 评级 + 队伍三人 + 用时 + 二维码/小程序码位。`toDataURL` 后交 `Platform.share()`。
4. **破纪录反馈**：`state.best` 已有（`client.js:4699`），结算时若破纪录加一行高亮。
5. **大厅名片**：徽章墙已有的 `equippedBadge` 接到大厅标题区，形成「展示—获取」闭环。

### 验收

- [ ] 四章各跑一次，评级分布合理（首通多在 B/A）
- [ ] 战报图在手机上可读（字号 ≥ 28px）
- [ ] 分享回调成功/失败均有 UI 反馈

---

## P1-4 · 难度机制化

**目标**：噩梦/地狱不再只是「血更厚」。

### 步骤

1. 保留现有乘数，**叠加机制层**：

   | 难度 | 新增机制 |
   |------|----------|
   | 噩梦 | 精英必带光环（`campAffix` 已有 `haste`/`stone`，扩到 4 种）；固定夜间时段；契约冷却 ×0.85（已有） |
   | 地狱 | 血月常驻（见 `02` 的④）；死亡扣 1 件随机装备不销毁（掉在尸体旁可跑回去捡）；禁用 `召回` |

2. 机制开关走 `data/difficulty-mods.js`，逻辑侧只读表。
3. UI：难度选择时显示「机制标签」而非只有倍数。

### 验收

- [ ] 同一关在噩梦下通关时长增幅 1.4–1.8 倍（不是 3 倍）
- [ ] 地狱的扣装可回收，玩家不会因一次失误崩盘
- [ ] 机制标签在大厅可见

---

## P1-5 · 突围模式

详见 [`02-gameplay-breakthroughs.md`](./02-gameplay-breakthroughs.md) 的「突破①」，实现步骤：

1. `data/mode-breakout.js`：波次表（12 波）、3 选 1 增益池（20 条）、每波敌人编成。
2. `logic.js` 新增 `startBreakout(state, { seed, chapter })`：复用某一章的 region bbox 作场地，四周加软墙（`triggerSoftWall` 已有）；波次 spawner 复用 `makeEnemy` + `Diff.scaleEnemyStats`。
3. 增益池实装为「临时 buff + 临时词条」，复用 `FX.applyBuffTo` 与 `AffixKit`。
4. 客户端新增 `#breakout-hud`：波次 / 倒计时 / 已选增益条；复用现有 HUD 样式变量。
5. 结算接 P1-3 的评级与战报图。
6. 入口：大厅首屏正中（冷启动默认进这里，战役入口降为次按钮）。

### 验收

- [ ] 单局 3–5 分钟可完成，中途退出可续
- [ ] 20 条增益无死组合（至少 3 条能形成 build）
- [ ] 与战役共用装备/英雄成长，不产生两套进度

---

## 执行顺序建议

```
第 1 周：P0-4（先保命）→ P0-3（手感）→ P0-1 素材下单
第 2 周：P0-1 接线 → P0-2 引导
第 3 周：P0-5 平台桥 → 内部 20 人盲测
第 4 周：P1-3 评级战报 → P1-2 血印出口 → 小规模买量测试
第 5–6 周：P1-1 掉落扩容 → P1-4 难度机制
第 7–8 周：P1-5 突围模式 → 全量
```

先做 P0-4 的理由：性能不达标时，后面所有手感调优的结论都会被帧率噪声污染。