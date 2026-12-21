# 世界美术源码包比对核对记录（2026-12-21）

## 背景

提供一份历史完整源码包 `铁冠之下-源码.zip`，要求把其中的**世界美术接入实现**（树石素材、兵种/英雄整图、分件骨骼动画、接入点、清单登记）抄入本游戏，**只抄内容实现、不整文件覆盖**，避免冲掉磁盘上已恢复的玩法/UI/商业化改动。

本次核对方式：解压 zip 到临时目录，逐文件与 `minigames/tieguanzhixia` 磁盘现状做字节级 + 内容级比对，再按"素材 / 接入代码 / 中间产物"三层归类。

## 总结论

**说明里描述的整套世界美术实现，在当前磁盘上已全部在位，且与源码包字节一致，无需重复抄入、无需覆盖。**

- 正式运行素材：37 张图 + 1 份骨骼清单，全部在位、webp 头合法、JSON 可解析。
- 接入代码：4 个 world 美术模块 + 2 个 adapter 接入点 + 场景清单登记，链路完整。
- 中间加工产物：拆层目录、装配/预览脚本、核对图、审计记录与说明文档，全部在位。
- 玩法/UI/商业化文件：磁盘为前几轮重构后的较新状态，源码包是改动前旧态，**保留磁盘现状，不回退**（详见第 4 节）。

## 1. 正式运行素材（打包进游戏）

| 类别 | 路径 | 数量 | 核对结果 |
| --- | --- | --- | --- |
| 树石透明底单图 | `public/images/props/` | 7 | 在位，webp 合法（树甲/树乙/树桩/岩石甲/岩石乙/落石堆/巨岩） |
| 兵种整图（回退基准） | `public/images/units/` | 12 | 在位，webp 合法（我方 7、敌方 5） |
| 英雄整图 | `public/images/heroes/` | 3 | 在位，webp 合法（guard / ranger / mage） |
| 分件图集 | `public/characters/units/rigs/` | 15 | 在位，webp 合法 |
| 骨骼装配清单 | `public/characters/units/unit-rigs.json` | 1 | `version=1`，15 个单位，bones/parts 非空 |

## 2. 接入代码核对（与源码包实现一致）

### 2.1 world 美术模块（`src/world/`）

- `propArt.js`：7 项树石注册表；`ensurePropArt()` 初始化一次性加载；同类物件按节点 id 稳定哈希分甲乙版；`propSprite(kind, node)` 按节点宽高等比贴合（树取高上限 1.25 倍宽、树桩 0.22 高/0.7 宽、落石堆 1.25 高、巨岩 1.2 高、岩石 1.15 高）；图未加载/失败返回 `null`，绘制方回退程序化造型。
- `unitArt.js`：12 兵种整图注册表；`allyArtKey` / `foeArtKey` 取图，缺图退回程序化；`unitSprite` 按标准体型高宽比返回。
- `heroArt.js`：3 英雄整图注册表；`heroArtKey` 取图，缺图退回程序化；`heroSprite` 返回。
- `unitRig.js`：轻量 2D 骨骼运行时。启动只拉一次 `unit-rigs.json` 与各图集，按单位键缓存；清单/图集缺失直接返回 `false` 回退单图。动作三态：待机 2.4s 呼吸、行走（相位由实际移动驱动）、攻击（0.28 蓄力 / 0.27 出招 / 0.45 收势）；攻击曲线分挥砍 / 突刺 / 拉弓 / 施法四种；只做左右镜像，不改坐标、碰撞与伤害时点。

### 2.2 三处接入点（`src/adapters/`）

- **我方小兵** `drillRenderer.js` → `drawAlly`：`allyArtKey` 取键，`unitRigReady` 判分件；行走由位置差判定（速度 >6 像素/秒并保持 0.12 秒）；攻击进度取 `unit.state === 'attack'` 配剩余冷却；先画分件骨骼，画不出再贴整图，最后回退程序化造型。
- **敌方小兵** `heroCombatPainter.js` → `drawCombatEnemy`：攻击进度取敌方攻击间隔与剩余冷却；行走取 `mode` 与位移表；先分件后整图，再回退程序化。
- **英雄/带队官** `heroCombatPainter.js` → `drawHeroSprite`：攻击进度取英雄出手计时（`attack.elapsed/duration`），行走用玩法维护的 `hero.moving`；倒地（`down`）时不画分件、改贴整图；受击叠亮、倒地旋转、回城光圈与影子保留原样；guard / ranger / mage 先分件，lancer 等无整图原型继续走程序化造型。
- 初始化：`drillRenderer.js` 初始化时一次性调用 `ensureUnitArt / ensureHeroArt / ensurePropArt / ensureUnitRigs`。

### 2.3 资源登记

- `src/partymaker-scenes/manifest.json`：登记 12 兵种整图、3 英雄整图、7 树石共 22 张静态图。
- 15 张分件图集与 `unit-rigs.json` 由清单 JSON 内 `atlas` 字段直接指向，运行时经 `manifestPathToUrl` 统一地址解析，无硬编码线上地址、无额外 CDN 依赖。

## 3. 中间加工产物（不参与绘制，保留用于复现审计）

| 产物 | 位置 | 核对结果 |
| --- | --- | --- |
| 拆层原始结果 | `public/generated/` | 181 个文件在位 |
| 装配脚本 | `scripts/build_unit_rigs.py` | 在位 |
| 姿态核对脚本 | `scripts/preview_unit_rigs.py` | 在位 |
| 六格核对图 | `docs/unit-rig-preview/` | 15 张在位 |
| 装配审计记录 | `docs/unit-rigs-build.json` | 在位 |
| 说明文档 | `docs/env-props-and-unit-rigs.md`、`docs/full-content-status.md` | 在位 |

> `public/generated/` 约 6MB，是 public 主要体积来源；打包时可排除，但删除后无法重新装配，建议保留。

## 4. 玩法/UI/商业化 DIFF 方向判定（保留磁盘，不回退 zip）

源码包与磁盘有 22 个文件字节不同。逐行比对后确认：**磁盘是前几轮玩法重构后的新态，源码包是改动前旧态**。若用源码包覆盖会冲掉已确认的改动，故全部保留磁盘现状。主要差异方向：

- **局内精锻档位移除**：旧态（zip）装备有 `grade` 局内档位，可在局内 `refine` / `refine-max` 一键精锻到 +5、消耗材料，出售/丢弃返还锻造材料；新态（磁盘）单件等级移除，改走**局外槽位提前强化**（`slotUpgradeMul`，三槽、不设档位上限），局内捡到对应槽位装备套用槽位强化倍率。
- **应急回防调度取消**：旧态王城遇袭时抽调机动部队回防、改岗位；新态遇袭仅作屏幕告警（边缘暗红闪烁 + 顶部提示），不调度部队、不改岗位。
- **UI 新布局**：大厅英雄/成长页签承接改造，装备强化槽位、常显预览、分段广告等按前序界面方案落地。

涉及文件（磁盘保留）：`CampaignShop.js`、`CampaignCommerce.js`、`CampaignUi.js`、`campaignLayout.js`、`campaign.css`、`drill.css`、`DrillUi.js`、`RandomBattleUi.js`、`campaignRoster.js`、`randomBattleHeroes.js`、`randomBattleSystem.js`、`systems/campaign.js`、`campaignOrders.js`、`CampaignExpansionUi.js`、`CampaignGacha.js`、`GameControls.js`、`config/campaign.js`、`config/campaignExpansion.js`、`config/randomBattle.js`、`systems/gacha.js`、`systems/randomBattle.js`、`systems/randomBattleSystem.js`、`docs/project-index.json`。

## 5. 校验证据

- 语法：`src/` 下 118 个 `.js/.mjs` 全量 `node --check`，**0 失败**。
- 构建：`vite build` 105 模块转译闭合、118 模块索引，无 error（仅既有 chunk 体积与 legacy/vendor 提示）。
- 浏览器加载：本地 dev 实测，12 兵种整图、3 英雄整图、7 树石、15 分件图集、`unit-rigs.json` 均由 ensure 触发并请求成功（200，transferSize 非 0）。
- 素材合法性：37 张图均为 `RIFF…WEBP` 头；清单 JSON 可解析、骨骼树与部件齐全。

## 6. 遗留限制（非本次美术接入缺陷）

- 根目录为 233 渠道壳，本地 `vite dev` 无平台场景宿主注入 `window.PartyMakerSceneRuntime`，进入战场时"展开地图"会在 10 秒后超时提示。该行为在源码包基线中同样存在：正式预览/真机环境由宿主注入真实运行时；本地可调试场景走渠道隔离工作区的本地测试台。
- 分段广告、云存档、内购全链路需真机宿主后台验收，本地/静态预览无 TapTap/233 宿主，走降级分支。
