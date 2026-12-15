# 世界表现层（Skin）抽象方案 · 以「饼干工厂」为首例

> 目标：数值内核保持本游戏不变，只把**表现形式**按世界可替换。通用骨架抽到基类，每个世界的独有视觉聚合进自己的 Skin 包；后续接入新世界 = 一份数字配置 + 一个 Skin 包，不改引擎与通用 UI。

## 1. 边界与原则

- **不动**：`core/`（大数、engine、state、save）、`systems/IdleSystem.js`、成就/补给/档案/转生/跃迁的数值与判定逻辑。
- **只改表现**：配色、核心造型、场景背景、生产者外观、卡片变体、事件精灵、动效与装饰。
- **世界特有逻辑不下沉引擎**：需要新机制时，先在 Skin 钩子层扩展；引擎保持世界无关。
- **优雅降级**：缺资源回退 emoji / 主题色，不得因缺图导致 UI 崩溃。
- **竖屏优先**：375–414px 宽适配，按钮最小触控 44px；动效支持 `reducedMotion` 关闭。

## 2. 现状耦合盘点

| 表现点 | 当前位置 | 现状 | 抽象方向 |
|---|---|---|---|
| 主题配色 | `world.theme` → `applyTheme` 写 CSS 变量 | 机制可用，值硬绑在世界配置 | 保留注入机制，值由 Skin 提供，扩展卡片纹理/圆角/描边令牌 |
| 核心按钮 | `UiRoot` `.core-btn` 圆形渐变 | 造型/徽章/粒子写死 | `Skin.core` 定义造型、尺寸、徽章、标签、粒子、辉光 |
| 场景背景 | `.scene` 渐变 + 事件层 | 背景单一 | `Skin.scene` 背景渐变、漂浮粒子、角落装饰/母题 |
| 生产者卡片 | `renderProducers`，emoji 图标 + 框色 | 视觉通用 | `Skin.producers` 按生产者给图标/立绘/框色/等级剪影；卡片变体由 `Skin.cards` 提供 |
| 事件精灵 | 固定金色星星 | 写死 | `Skin.events` 定义精灵外观与配色 |
| 阶段表达 | 通用阶段文案 | 无视觉区分 | `Skin.stages` 给阶段命名/徽章母题（可选） |
| 面板版式 | 研究/传承/成就/档案/图鉴/补给 | 通用版式 | **保持不变**，属于通用骨架 |

## 3. 分层架构

```
┌──────────────────────────────────────────────┐
│ 引擎 / 数值层  core/ + systems/（世界无关）      │
│  big · engine · state · save · IdleSystem      │
├──────────────────────────────────────────────┤
│ 世界定义层  config/worlds.js（数字 + 身份 + skinId）│
├──────────────────────────────────────────────┤
│ 表现 / 皮肤层  src/ui/skins/                    │
│  ├─ SkinRegistry  注册表 + 默认降级兜底          │
│  ├─ BaseSkin      通用骨架 + 主题注入 + 视觉钩子  │
│  ├─ default/     实验室当前视觉（默认皮肤）       │
│  └─ bakery/      饼干工厂皮肤包（本里程碑首例）   │
├──────────────────────────────────────────────┤
│ 渲染适配  domRenderer → UiRoot（只消费 Skin）    │
└──────────────────────────────────────────────┘
```

数据流向：`engine/IdleSystem` 产出账本快照 → `UiRoot` 向当前 `Skin` 取视觉描述 → 骨架 DOM 套用 Skin 令牌与钩子。**账本与表现不互相耦合。**

## 4. 通用抽离（BaseSkin 职责）

### 4.1 主题令牌注入
`applyTheme(world)` 读取当前 Skin 的 `theme`，写入 CSS 变量；预留可扩展令牌：

```
--bg --core --accent --card --card-line --card-text --good --warn --bad
--card-radius --card-texture --core-glow
```

### 4.2 通用骨架（基类提供，子类不重复造）
- 顶部 HUD：资源 / 产速 / 宝石。
- 目标卡 + 转生条件进度（门槛、当前进度、差距、预计收益）。
- 生产者抽屉骨架：行布局、批量模式、成本/按钮、可见性门槛。
- 面板容器 / 头部（标题 + `?` 帮助 + 关闭）/ 滚动体。
- 教练引导、Toast、横幅、点击浮字、事件层。

### 4.3 视觉钩子（默认空实现，子类覆盖）
```
interface SkinHooks {
  // 核心容器装饰：造型/徽章/标签/粒子/辉光
  coreDecor(container, ctx): void
  // 单个生产者视觉：图标/立绘/框色/等级剪影
  producerVisual(producer, level): VisualSpec
  // 场景装饰：母题、角落挂件、背景粒子
  sceneDecor(scene, ctx): void
  // 事件精灵外观
  eventSprite(): SpriteSpec
  // 卡片变体（纹理/圆角/描边）
  cardVariant(): string
}
```

### 4.4 资源解析与降级
- `resolveAsset(ref)`：序列帧/立绘/SVG 路径 → 可访问 URL；缺失回退 emoji + 主题色。
- 资源按世界懒加载，切世界时回收上一世界未引用资源。
- 粒子数量与帧率设上限，`prefers-reduced-motion` 下关闭漂浮/弹跳。

## 5. 世界独有聚合（Skin 包结构）

```
src/ui/skins/
  registry.js            # getSkin(worldId)，缺失回退 default
  base-skin.js           # BaseSkin：骨架 + 主题注入 + 默认钩子
  default/
    default-skin.js      # 实验室当前视觉承接为默认皮肤
  bakery/
    bakery-skin.js       # 饼干工厂视觉聚合
    assets/              # 序列帧 / SVG / 音效（按需）
```

### WorldSkin 契约（示意）

```ts
interface WorldSkin {
  id: string
  theme: { bg: string; core: string; accent: string; card: string; cardLine: string }
  core: {
    shape: "circle" | "rounded" | "blob"
    size: number
    emblem: string            // emoji / 立绘引用
    label: string             // 核心按钮主标签
    particle: "crumb" | "spark" | "dust" | "none"
    glow: string
  }
  scene: {
    motif: string             // 背景母题/渐变
    particles: ParticleSpec[]  // 类型、数量、速度、颜色
    decorations: Deco[]        // 角落挂件
  }
  producers: Record<ProducerId, {
    icon: string
    sprite?: string
    frame: string
    tint: string
    levelIcon?: string
  }>
  cards: { variant: "wood" | "glass" | "metal"; texture: string; radius: number }
  events: { sprite: string; tint: string }
  stages?: Record<number, { name: string; badge: string }>
  hooks?: Partial<SkinHooks>
}
```

## 6. 饼干工厂视觉方案（对照市面放置烘焙 / 饼干类）

参考品类：Cookie Clicker、放置烹饪经营、猫咪汤屋类——暖色系、主角实物大图标、作坊逐级成长、丰收事件奖励。

### 6.1 主题令牌
- 背景：暖棕径向（深可可 → 焦糖暗部）。
- 主色：焦糖金；强调色：烘焙橙；卡片：深棕半透 + 木纹/烘焙纸描边。
- 文字：奶油白，次级为烘焙麦色。

### 6.2 核心（主角饼干）
- 大圆形饼干，边缘锯齿、巧克力豆点缀；点击回弹挤压，扬起**碎屑粒子**。
- 主标签随世界文案（如「烤一块饼干」），副标签显示点击收益。
- 辉光为暖金色，避免冷蓝科技感。

### 6.3 场景背景
- 面包房柜台暖光背景；漂浮面粉/热气微粒子；角落挂件（小烤箱、挂牌、面粉袋）。
- 母题与核心同色系，不抢主体。

### 6.4 生产者视觉

| 生产者 | 图标/立绘 | 卡片框 | 等级提示 |
|---|---|---|---|
| 小烤箱 | 🍪 | 暖木框 | 等级角标，高等级炉身变红热 |
| 面团工位 | 🥖 | 案板框 | 面团体积随等级变大 |
| 甜点师 | 👨‍🍳 | 围裙色框 | 帽子/托盘变化 |
| 流水线 | 🏭 | 金属暖框 | 饼干传送密度上升 |
| 烘焙车队 | 🚚 | 车厢框 | 车型升级剪影 |
| 群岛灯塔 | 🗼 | 石塔框 | 光束强度随等级 |

> 首版允许 emoji + CSS 造型实现；序列帧立绘作为后续资源升级项。

### 6.5 事件精灵
- 金色饼干 / 礼盒；拾取扬起碎屑/星光，飘奖励浮字。

### 6.6 阶段表达
- 阶段母题：生面团 → 饼干 → 甜点 → 车队 → 传奇烘焙；阶段徽章与命名在 `Skin.stages` 覆盖，数值目标仍走引擎阶段配置。

## 7. 资源管线与降级

- **优先内联 SVG / 程序化 CSS**：零下载、易适配竖屏、改色方便；序列帧 PNG 仅在表现确实需要时引入。
- **缺失回退**：立绘缺失 → 配置 emoji；图标框缺失 → 主题色纯色；任何资源异常不阻塞渲染。
- **性能**：粒子数量、动画时长可配置；`reducedMotion` 关闭漂浮与弹跳；后台冻结时停粒子。
- **懒加载**：按当前世界加载其皮肤资源；切世界回收旧资源。

## 8. 实施里程碑

### M1 · 抽象打底（不改变现有观感）
1. 建 `skins/` 目录、`registry.js`、`base-skin.js`、`default-skin.js`。
2. 定义 `WorldSkin` 契约与钩子；把实验室现有视觉迁入默认皮肤。
3. `UiRoot` 改为向当前 Skin 取主题/核心/场景/生产者/事件视觉，移除写死的世界视觉。
4. 自测：实验室渲染不回归，自检与构建通过。

### M2 · 面包房皮肤包
1. 主题令牌、核心饼干造型、场景背景与粒子、六名生产者视觉、事件精灵。
2. 对照市面烘焙类表现调色与动效；竖屏 375/414 宽度核对。
3. 接入 `worlds.js` 的 `skinId`，数值配置不动。

### M3 · 资源管线与降级
1. `assets/worlds/bakery/` 目录 + 懒加载 + 缺失回退。
2. 音效槽位 `produce`（点击/购买）、`collect`（拾取事件）、`event`（事件出现）；三世界各挂一组本地短 WAV，按世界分音色：实验室冷脆方波、面包房暖柔三角波、星海空灵正弦波带轻颤音。引用经 `new URL(..., import.meta.url)` 交给 Vite 打包发出；音频缺失/解码失败静默回退，不阻塞玩法。
3. 粒子/动效开关与 `reducedMotion` 对齐。

### M4 · 扩展校验
- 新增一个占位世界（另一套配色/母题）验证：仅靠「数字配置 + Skin 包」即可接入，**不改引擎、不改通用骨架**。

### M5 · 场景与底部增量 UI 强差异化
- 目标：除主界面 6 个功能入口（研究/传承/成就/图鉴/补给/档案）共享外，每个世界的**整个场景**与**生产者视图 + 底部操作栏**各自重新布局，玩起来像不同游戏；数值内核不变。
- 布局契约（`BaseSkin.layout`）：`scene`（场景母题类后缀）、`producerLayout`（排布）、`producerCols`（列数）、`bottom`（底部栏变体）、`coreSize`（核心尺寸）、`actionLabel`（主按钮文案）。
- 两个 DOM 构建钩子：`buildProducerCard(p, view, ui)`（单个生产者卡片）、`buildGoal(view, ui)`（底部目标/操作栏）；基类给通用列表/卡片兜底，世界专属版式在子类聚合。`_ui()` 提供 onPress/onBuy/toast/onAction/onPrestige 上下文，皮肤不直接持有事件总线。
- 三套已落地版式：
  - 实验室 `lab`：反应堆场景 + 2×2 模块卡槽（`module-card`，图标槽/等级刻度/扩容按钮）+ 控制台横条（阶段/能量进度/启动产线）。
  - 面包房 `bakery`：作坊柜台 + 竖向工位列（`station-card` 木台面/工位图标/添料按钮）+ 订单票据（订单/面粉填充条/出炉一批）。
  - 星海 `neon`：港湾星空 + 三列泊位垫（`berth-card` 发光圆盘/船只/派遣按钮）+ 航港 manifest（航程进度/出航）。
- 接入新世界：在配置包给 `skinId`，新增 Skin 包实现 `layout` + 两个构建钩子 + 对应 CSS；引擎与通用骨架零改动。
- 关键约束：生产者列表必须按当前世界解析皮肤实例，不得复用上一世界旧皮肤；引导目标节点需判空，避免首次渲染打断目标栏填充。

### M6 · 场景活化工坊演替（场景随购买逐渐丰富）
- 目标：场景不是换色背景，而是会随生产者已购逐段进场、循环运转的活工坊；数值内核不变。
- 契约扩展：`sceneDecor(scene, ctx)` 的 `ctx` 提供 `{ save, ws, world }`；UiRoot 按「世界 + 已购生产者 + 等级」签名重建场景，购买/升级后场景刷新，而非只在切世界时建一次。
- 场景 act 约定：每个设备/角色是一个带 `scene-deco` 标记的子树，按 `ws.producers[id] > 0` 条件挂载；重建时统一清理 `.scene-deco`，避免旧节点残留重复。
- 面包房已落地演替链：初始单人案板和面 → p1 小烤箱（烤面包 + 蒸汽）→ p2 面团工位 → p3 甜点师挤花 → p4 流水线（传送带送饼干）→ p5 车队（推车循环出库）→ p6 群岛灯塔（光束扫过）。
- 动画全部走 CSS 循环（和面起落、面团揉压、炉门烤亮、蒸汽上升、传送带滚动、饼干位移、推车往返、灯塔扫光），并纳入 `prefers-reduced-motion` 关闭范围。
- 实验室/星海已按同一 act 契约补齐场景角色：
  - **实验室**：p1 算力节点（脉冲）、p2 轨道阵列（旋转轨道）、p3 量子核心（辉光呼吸）、p4 维度裂隙（旋绕）；
  - **星海**：p1 星港泊位（辉光呼吸）、p2 卫星阵列（上下浮动）、p3 深空瞭望（左右扫瞄）。
- 首版以字形 + CSS 动效跑通演替范式；美术序列帧/立绘作为后续资源升级项。

### M7 · 工坊即界面：场景事物可点击升级
- 目标：生产者不只有下方卡片列表一条升级路径；已进场的场景事物本身可点击弹出升级按钮升级，抽屉列表保留为备选路径。
- 共享视图：UiRoot 抽出 `_producerViews(save, ws, world)`，场景 act 与抽屉卡片共用同一份成本/等级/可购计算结果，避免两处口径漂移。
- 场景 act 结构：每个事物含视觉子树 + 等级徽章（`Lv.x`）+ 升级气泡（成本 + 购买按钮）；点击事物弹出自身气泡并收起其他；按钮复用 `ui.onBuy(producer.id)`，与抽屉购买走同一事件。
- 共享构建器：基类 `BaseSkin.buildSceneActor({ scene, p, view, ui, prefix, visual })` 统一产出徽章/气泡/按钮与点击收起逻辑，各皮肤只提供 `prefix` 与 `_visual(id)`；面包房保留自身专属视觉叠层，实验室/星海走共享 actor。
- 交互路径：首级由抽屉卡片买出 → 事物进场；后续等级既可点场景事物在气泡里升级，也可再打开抽屉列表升级。
- 兜底：未购买的生产者不在场景出现；缺立绘时回退字形 + CSS 动效，不阻断玩法。

## 9. 文件级改动清单

**新增**
- `src/ui/skins/registry.js`
- `src/ui/skins/base-skin.js`
- `src/ui/skins/default/default-skin.js`
- `src/ui/skins/bakery/bakery-skin.js`
- `src/ui/skins/bakery/assets/`（按需）

**调整**
- `src/ui/UiRoot.js`：主题注入、核心、场景、生产者、事件精灵改走 Skin 钩子；骨架保留。
- `src/ui/styles.css`：抽取皮肤变体令牌（卡片纹理/圆角/描边/核心辉光），世界差异不写死在通用类。
- `src/config/worlds.js`：增加 `skinId` 引用；**数字曲线、门槛、生产者/阶段/升级配置保持不变**。

**不动**
- `src/core/`（big / engine / state / save / store / events）
- `src/systems/IdleSystem.js`
- 成就、补给、档案、转生、跃迁的玩法与判定逻辑

## 10. 风险与约束

- 防止世界特有逻辑渗进引擎；新机制先扩 Skin 钩子，确属通用再下沉。
- 竖屏窄宽下列表/卡片不横向溢出；触控目标 ≥44px。
- 存档结构不变，Skin 纯表现层；旧档在新皮肤下正常显示。
- 首版不追求全套美术序列帧，先用程序化造型 + emoji 跑通表现范式，再迭代资源。

## 11. M8 场景立绘接入（面包房先行）

- 面包房 6 个生产者各配一张 256×256 透明底 PNG，放在 `src/ui/skins/bakery/assets/`，在 `bakery-skin.js` 顶部静态导入，挂到生产者卡片槽位与场景事物视觉；缺失/加载失败自动回退配置 emoji。
- 立绘为静态帧，动作感由 CSS 关键帧叠层承担：揉面/挤花起伏、传送带流光、车队往返、灯塔扫光、烤箱蒸汽；全部纳入 `prefers-reduced-motion` 关闭。
- 加载器 `asset-loader.resolveAssetUrl`：已是路径（绝对/相对）或外链/ data / blob 的导入产物原样返回，不再按模块目录二次拼接，避免构建后 404。
- 实验室、星海已按同一范式补齐立绘：
  - **实验室** `default/assets/`：p1 算力节点、p2 轨道阵列、p3 量子核心、p4 维度裂隙（冷蓝科技）；
  - **星海** `neon/assets/`：p1 星港泊位、p2 卫星阵列、p3 深空瞭望（深紫星港）。
  - 均为 256×256 透明底 PNG，皮肤顶部静态导入并挂到卡片槽位与场景演员视觉；缺失/加载失败回退配置字形。Node 烟测只导入不引图片的 backdrop 模块，避免 ESM 解析 PNG 扩展名报错。

## 12. 叙事化布景（三世界阶段扩建）

- 场景签名 `sceneSig` 纳入 `stageIndex`：阶段推进时场景整体重建，背景层随阶段进出，而不是只在买生产者时刷新。
- 各世界背景层按已完成阶段数叠加，纯背景、不拦截触控、置于演员之下；布景构建各自独立成不引用图片的 backdrop 模块，便于无浏览器环境做结构烟测 `skinBackdropCheck.mjs`；轻动效（呼吸、旋转、摇摆、闪烁、漂浮）纳入 `prefers-reduced-motion` 关闭。
- **面包房**（`bakery-backdrop.js`）：
  - 阶段 0 新手订单：后墙 + 暖光小窗；
  - 阶段 1 小镇扩建：墙面货架 + 悬挂招牌；
  - 阶段 2 港口船队：出口箱堆 + 船坞栏；
  - 阶段 3 王国供应：条纹遮阳篷 + 彩旗；
  - 阶段 4 群岛传奇：奖杯 + 传奇光晕。
- **实验室**（`lab-backdrop.js`，冷蓝科技母题）：
  - 阶段 0 数据萌芽：后墙板 + 监控显示器；
  - 阶段 1 轨道成型：服务器机架 + 线缆导管；
  - 阶段 2 量子跃迁：量子舱 + 双层全息环；
  - 阶段 3 维度震荡：维度裂隙 + 能量弧；
  - 阶段 4 超维边界：边界网格线 + 信标。
- **星海**（`neon-backdrop.js`，深紫靛蓝母题）：
  - 阶段 0 近港巡航：岸线 + 港湾水面；
  - 阶段 1 星轨组网：天线/吊塔 + 港桩；
  - 阶段 2 深空信标：信标塔 + 航标浮标。
- 接入范式：`sceneDecor(scene, ctx)` 读 `ctx.ws.stageIndex` 调 `buildBackdrop(stage)` 挂到场景；节点统一带 `scene-deco` 类，场景重建时由清理选择器整体移除。

## 13. 设置开关接线（档案面板）

- 档案面板底部新增「⚙ 设置」区，两个开关：**音效**（`settings.sfx`）、**减弱动效**（`settings.reducedMotion`）；音乐暂无播放管线，字段保留但不暴露开关。
- 开关经 `store.mutate` 写入 `save.settings` 并 `save:flush` 落盘；每帧 `render` 把存档同步到皮肤：`skin.audio.muted = !settings.sfx`、`skin.forceReducedMotion = settings.reducedMotion`，并在宿主挂/卸 `reduced-motion` 类。
- 动效关闭口径：系统 `prefers-reduced-motion` 与玩家手动关闭取或；JS 侧由 `motionEnabled` 拦截粒子/循环叠层，CSS 侧由 `#app.reduced-motion` 规则关闭与媒体查询同一批演员的关键帧动画。
- 存档迁移：旧档缺 `settings` 字段时由 `migrateSave` 补齐默认值；开关状态跨重载保留。

## 14. 场景演员随等级成长（A3）

- 演员不再只区分「买没买」：基类 `actorTier(level)` 按等级分 4 层（0 新手 / 1 成型 / 2 规模 / 3 成熟，阈值 5 / 12 / 30），`unitCount(level)` 给出场景内同单位数量（1 → 2 → 3，封顶 3）。
- `buildSceneActor` 把多份立绘放进一个 `.actor-units` 集群，整组仍是同一个可点击对象、复用同一升级气泡；层级以 `actor-tier-0..3` 类挂在演员上，CSS 按层级放大单位并叠加辉光。
- 面包房自定义 `_actor` 走同一套层级/数量规则；实验室、星海复用基类演员。数值口径不变，仅表现层随等级增强。
- 动效关闭：分层缩放/辉光不属于循环动画；演员内部既有关键帧动画仍由 `prefers-reduced-motion` 与 `reduced-motion` 宿主类统一关闭。

## 15. 第 4 世界接入：丹道工坊（古风炼丹）

### 15.1 接入范式（沿用既有抽象，不改引擎/骨架）

新增一个世界只需四步，与前三个世界一致：

1. 在 `src/config/worlds.js` 增加世界配置（数值/生产者/阶段/转生/主题），并加入 `WORLDS`；
2. 在 `src/ui/skins/dao/` 新建皮肤包：`dao-skin.js`（主题/布局/卡片/演员视觉/音频槽位）+ `dao-backdrop.js`（阶段布景层，独立成模块便于无浏览器烟测）；
3. 在 `src/ui/skins/registry.js` 登记 `DaoSkin`（`skinId → 皮肤类`），缺失仍回退 `DefaultSkin`；
4. 在 `src/self-test/skinBackdropCheck.mjs` 补布景阶段断言与演员分层/单位数契约断言。

引擎、`BaseSkin`、通用 DOM/资产/音频管线、设置开关均不改动。

### 15.2 丹房配置要点

- 母题：古风炼丹；配色朱砂红 `#c85a3a` / 青玉 / 暖金 `#e8b05a`，刻意区别于 lab 冷蓝科技、bakery 暖棕烘焙、neon 深紫星港。
- 范式：`plain`，4 生产者、4 阶段；转生 threshold 1000、离线效率 0.5、离线封顶 6 小时。
- 生产者：p1 丹炉（15 / 0.10）、p2 药臼（100 / 1，累计 100 解锁）、p3 灵草圃（1100 / 8，累计 1.00K 解锁）、p4 符箓架（12000 / 47，累计 12.00K 解锁）。
- 阶段：初识丹火 → 药圃初成 → 灵丹成炉 → 丹道通玄（目标 100 / 10K / 1M / 100M）。

### 15.3 通用抽离 vs 丹房独有聚合

**复用基类（通用，不重复造）**

- 演员分层 `actorTier` / 单位数 `unitCount` / 集群 `.actor-units` / 等级徽章 / 升级气泡 / 购买按钮；
- 生产者卡片骨架（图标槽 + 等级刻度 + 安装/扩容）、底部目标栏骨架；
- 音频三槽位注册（produce / collect / event）与缺失回退、动效开关联动。

**丹房独有（聚合在皮肤包内）**

- 布景层节点：`dao-wall / dao-hearth`（恒有）→ `dao-herbs / dao-mortar`（阶段1）→ `dao-cauldron / dao-garden`（阶段2）→ `dao-scrolls / dao-ring`（阶段3）；
- 演员内部动效：丹炉炉火呼吸、药臼捣压、灵草摇摆、符箓旋浮；余烬粒子 `spark-ember`；
- 卡片配色变体 `jade`、事件精灵 🔮 与主题色、场景布局（forge / 2 列网格 / console 台账）。

### 15.4 资源与验证

- 立绘：4 张 256×256 透明底 RGBA PNG（`p1-furnace / p2-mortar / p3-herb / p4-talisman`），经 Seedream 5.5 出图、PIL LANCZOS 缩放，校验角点 alpha=0、中心不透明。
- 音效：3 段 mono 44100 16-bit WAV，numpy/wave 程序化合成，音色偏暖木与铜铃，区别于 lab 冷脆方波、bakery 暖柔三角波、neon 空灵正弦颤音；峰值不削波。
- 回归：`numeraCheck.mjs`（数值内核 7 组）、`skinBackdropCheck.mjs`（四世界布景 + 演员契约）通过；`vite build` 产出 4 张带 hash PNG 与 3 段 WAV；浏览器四世界场景渲染、立绘解码、控制台无 warn/error。

### 15.5 解锁链路

- `IdleSystem.unlockWorld(payload)` 按传入的世界 id 校验：非法 id 不回退默认世界、已解锁不重复扣费、宝石不足不扣费；付费世界按 `priceGems` 扣费并补齐进度档，免费世界直接入档。图鉴入口透传目标世界 id。
- 自检覆盖：扣费入档、余额归零、补齐进度档、计数同步、宝石不足锁定、重复解锁不扣费、非法 id 不改列表。

### 15.6 存档与云存档适配层

- 本地 localStorage 为当前真相源；`saveService.js` 抽出存储适配层，`registerCloudSave(hook)` 注入远程钩子（`onSave / onClear`），未接入平台 SDK 时为 null，云同步失败不阻塞本地存档。
- 重置入口在「档案 → 存档管理」：两步确认（首次点进入待确认态、3 秒不点自动取消，二次点才执行），清档后重载到新档；`save:reset` 事件由系统层处理，UI 不直接改账本。
- 存档迁移：空档/损坏档回退新档，缺字段按默认补齐，缺失世界进度档自动创建。
- 待平台接入：远程上传/拉取合并、多端冲突策略、重置后的云端清理，均走上述钩子，不改结算与 UI 流程。
