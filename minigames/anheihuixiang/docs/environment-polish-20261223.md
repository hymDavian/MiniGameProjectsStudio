# 环境美化细化预案（2026-12-23）

> 承接 `update-design-20261223-combat-fx-env-audio.md` 阶段 3。本文基于当前源码与落盘素材重新摸底，给出可分批落地的方向、改动流程与美术缺口。
> 原则：装饰继续走 InstancedMesh / 精灵合批；保留程序化回退；`lowPower` 档关闭摇摆与环境动态粒子；新 draw call 计入 frameBudget。

## 1. 现状摸底（精确到代码与素材）

### 1.1 已具备贴图层（较完整，本轮不动）

- 三主题地表底图 + 32 格草皮 atlas：`public/terrain/themes/{crypt,ember,abyss}/ground_base.webp`、`grass_atlas.webp`。
- 树皮三主题：`public/terrain/prop/bark-{crypt,ember,abyss}.webp`。
- 水面深浅贴图、岸线过渡贴图（`dungeonLandscape.js` TEXTURE_PATHS）。

### 1.2 纯程序化 / 几何构成（renderer3d.js 装饰工厂 1395–1648）

| 装饰位 | 程序构成 | 形状问题 |
|---|---|---|
| `tree` / `maple` | `makeTrunk` 圆柱段 + 2~3 个 `IcosahedronGeometry` 冠团球 | 冠团是标准球，无轮廓变体；阔叶团 / 枫团两种 |
| `dead_tree` | 主干 + 两段斜枝圆柱 | 只有一种枯枝姿态 |
| `bush` | 两个 `ico` 二十面体 | 纯几何团，无叶丛轮廓 |
| `rock` | `dodeca` 十二面体 | 单一石块形状 |
| `reed` | 4 根 `cyl5` 细圆柱 | 直杆，无穗/叶 |
| `mushroom` | `cyl6` 柄 + `cap` 半球盖 | 单一体型 |
| `lily` | 平面圆垫 + 心 + 6 叶脉 + 花苞 | 几何拼合，尚可 |
| `log` | `cyl8` 横倒圆柱 | 单一倒木 |
| `firefly` / `ember_mote` / `wisp` | `makeGlowSprite` 径向柔光盘 | 静态挂在地块上，**无漂浮、无呼吸闪烁、无漂移** |

### 1.3 悬空素材（已落盘但代码未引用）

`public/terrain/prop/canopy-1~6.webp` 已在 `dungeonLandscape.js` 的 `CANOPY_PROP` 登记，但 `renderer3d.js` / `renderer.js` 均未 import、未挂接，树冠仍走几何球。目检分类：

| 文件 | 形态 | 类型 | 建议挂接位 |
|---|---|---|---|
| canopy-1 | 尖塔形针叶树（含细树干） | 整树 billboard | 针叶树装饰位（替换/新增） |
| canopy-2 | 圆形阔叶冠团（无干） | 冠团 billboard | 替换几何冠团 |
| canopy-3 | 盘曲树（含干、树根） | 整树 billboard | 盘曲老树位 |
| canopy-4 | 枯枝放射（无叶） | 整树 billboard | 替换/补充 dead_tree |
| canopy-5 | 圆团阔叶（碎叶） | 冠团 billboard | 替换几何冠团 |
| canopy-6 | 蕨类丛（贴地） | 贴地丛 billboard | 新增蕨丛位 |

### 1.4 雾 / 背景 / 墙面

- 雾：单色 `THREE.Fog`（near 18 / far 42）+ 纯色 `scene.background`；无地面雾团层次、无远景剪影层。
- 墙面：纯色 `InstancedMesh` + run / arch / buttress 几何段，墙面无石材/苔藓贴图。

## 2. 分批方向（按收益 / 成本 / 素材依赖排序）

### E1 · 树冠 billboard 变体挂接（素材现成，成本低，收益高）

- 把 6 张 canopy 按 1.3 分组挂到对应装饰位：整树型用双面 billboard 平面（或 Sprite），冠团型叠在几何树干上方替换冠球，蕨丛型做贴地丛。
- 按 tile hash 在变体间随机选型，叠加现有缩放/朝向随机，丰富树形。
- 保留几何树作为贴图未就绪时的回退分支；billboard 未加载完成不阻断。
- 风险：整树图已含树干，不能再叠几何干；冠团图不含干，仍需几何树干。接入时按类型区分。

### E2 · 环境光点动态化（纯程序，零素材）

- 萤火虫 / 余烬 / 魂火：加小幅上下漂浮（正弦）、明暗呼吸闪烁（opacity/scale 脉动）、缓慢水平漂移。
- 复用现有 `makeGlowSprite`，只改节点变换与材质透明度，不新增粒子节点类型；对象池/复用现有自然装饰列表。
- `lowPower` 档关闭漂移动画。

### E3 · 植被微风摇摆（纯程序，零素材）

- 树 / 灌 / 蕨整组绕基部小幅摆动（改组 rotation.z/x 正弦，不改节点数、不加子节点）。
- 摇摆幅度按高度递减；`lowPower` 档关闭。

### E4 · 地面雾团 / 远景层次（程序为主，可复用 fx 柔盘）

- 低处贴地半透明雾团精灵缓慢漂浮（可复用 `fx_smoke_puff` / `glowTexture` 柔盘），做远近两层层次。
- 远景剪影树/山影叠在背景雾色层，拉开纵深（剪影需补素材，见缺口 C5）。

### E5 · 墙面细节贴图（需补素材）

- 墙面石材/砖石/苔藓无缝贴图替代纯色；按主题换皮。

### E6 · 新增植被变体（需补素材）

- 三主题各补阔叶 / 针叶 / 枯枝 / 盘曲整树 billboard，以及蕨丛、灌丛、草丛簇、落叶堆、碎石堆、倒木变体。

## 3. 美术缺口清单（待选定方向后再出对外提示词）

> 对外提示词文档将剥离项目内部路径，只保留素材描述与规格。

| 编号 | 素材 | 规格 | 用途 | 依赖方向 |
|---|---|---|---|---|
| C1 | 整树 billboard | 透明底、正视/双面、256²，三主题各 3~4 形（阔叶团冠 / 针叶塔 / 枯枝 / 盘曲） | E1 / E6 替换几何树 | **风格要求**：与场景低多边形块面俯视风统一——简化块面/团块轮廓、平光柔色、**无中心发光高光、无洋红/粉色描边杂边、无写实质感细节**；现有 6 张写实插画违和，树型已回退几何，仅蕨丛保留 |
| C2 | 贴地丛 billboard | 透明底、128~256²，蕨类 / 灌木 / 草丛簇 / 落叶堆 | E6 丰富岸线与林下 | E6 |
| C3 | 岩石石块变体 | 透明底、128²，2~3 形（圆石 / 尖岩 / 碎石堆） | E6 替换单一 dodeca | E6 |
| C4 | 环境动态粒子 | 64² 单帧：落叶 / 孢子 / 水雾 / 微光尘 | 主题漂浮粒子 | E4 |
| C5 | 远景剪影 | 深色调低对比，树影 / 山脊 / 雾带，可叠背景 | 纵深层次 | E4 |
| C6 | 墙面无缝贴图 | 512² 可平铺，石材 / 砖石 / 苔藓三主题 | E5 墙皮 | E5 |

## 4. 性能与回退约束

- 装饰合批继续走 `decorBatches` / InstancedMesh；billboard 树若 Sprite 化需统计 draw call，超出 frameBudget 时回退几何树。
- 摇摆/漂移只改变换与材质透明度，不增加节点数；环境动态粒子复用对象池。
- 所有新贴图保留程序化回退：图片未 complete / 无 naturalWidth 时走原几何路径。
- `lowPower` 降级项：关摇摆、关光点漂移与呼吸、关地面雾团与远景剪影、环境动态粒子减半或关闭。

## 5. 待决策

1. 首批先做哪几项：建议 E1（现成素材挂接）→ E2（光点动态）→ E3（摇摆），E4/E5/E6 待补素材。
2. 树木路线沿用此前定的「程序化变体 + 贴图集」，不上 GLB 低模。

## 6. 落地记录

### E1 · 树冠 billboard 挂接（2026-12-23 落地，树型已回退）

- 6 张 canopy 按 tree / crown / fern 分组接入 `tree` / `maple` / `dead_tree` / `bush`；hash 随机选型，几何兜底 + 异步补贴贴图，`lowPower` 走几何。
- 代码：`renderer3d.js` `ensureCanopyTexture` / `applyCanopyMap` / `makeCanopySprite`；帧循环补贴段在 `naturalDecor` 可见性循环内。
- **复验结论**：树型写实插画（中心发光 + 洋红杂边 + 高细节）与低多边形几何场景违和；`TREE_BILLBOARD_ENABLED=false`，tree/maple/dead_tree 回退几何树，仅蕨丛 `canopy_6` 保留。代码分支保留，待 C1 风格匹配素材。
- 过程修复：遮挡淡出翻转 transparent 致黑块（Sprite 恒透明）；素材裁 alpha bbox + ratio 落地锚点，解决悬浮。
- 下一步候选：E2 环境光点动态化（纯程序）。

### E2 · 环境光点动态化（2026-12-23 落地，纯程序零素材）

- 萤火虫 / 余烬 / 魂火光点由静态改为小幅上下漂浮 + 缓慢水平漂移 + 呼吸明暗；`wisp` 辉光与白心同相位跟随。
- 代码：`renderer3d.js` `envMotes` 登记数组、`registerMote` 闭包（基础位置/透明度/相位/频率/幅度）、`updateEnvMotes()` 每帧在 syncEffects/syncTelegraphs 后调用。
- 降级：`lowPower` 档早退保持静态；lily 花苞微光不登记，保持稳定。
- 验收：`node --check` + 28 条自测全过，`vite build` 通过；待浏览器复验漂浮/呼吸节奏。
- 下一步候选：E3 植被微风摇摆（纯程序，零素材）。

### E3 · 植被微风摇摆（2026-12-23 落地，纯程序零素材）

- 独立树冠团与蕨丛 Sprite 做小幅风摆，树干不动；`updateSway()` 每帧在 `updateEnvMotes` 后调用，登记基准旋转/相位/幅度。
- 代码：`renderer3d.js` `swayNodes` 数组、`registerSway` 闭包、`updateSway` 方法。
- 边界：合批 InstancedMesh（几何灌木/芦苇/蘑菇/睡莲叶）StaticDraw 不逐帧改矩阵，保持静态；枯枝不摆；lowPower 早退。
- 验收：`node --check` + 28 条自测全过（连跑 3 次稳定），`vite build` 通过；待浏览器复验风摆节奏。
- 下一步候选：E4 地面雾团 / 远景层次（程序为主，可复用 fx 柔盘；需少量远景剪影素材）。

### E4 · 地面雾团（2026-12-23 落地，程序柔盘零素材；远景剪影待 C5）

- 贴地压扁柔盘分远近两层，NormalBlending 低透明度弥漫地面，缓慢水平漂移 + 呼吸明暗；`updateGroundFog()` 每帧在 `updateSway` 后调用。
- 代码：`renderer3d.js` `groundFog` 数组、工厂内雾团散布、`updateGroundFog` 方法；颜色取主题雾色，数量按面积 `/44` 封顶控制 draw call。
- 边界：lowPower 不生成不更新；远景剪影（树影/山脊/雾带）留待缺口 C5 素材，本轮未上程序化外围团块避免边缘穿帮。
- 验收：`node --check` + 28 条自测全过（连跑 3 次稳定），`vite build` 通过；待浏览器复验雾团层次。
- 下一步候选：E5 墙面细节贴图（需补素材 C6）；E6 新增植被变体（需补素材 C2/C3）。
