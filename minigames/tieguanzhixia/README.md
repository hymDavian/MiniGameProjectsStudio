# 铁冠之下

手机横屏的「指标式经营 RTS」：你只操控一名英雄走位、放技能、回城、插旗开路；主城的采集、建造、科技、训练与守备调度由 AI 城主负责，你通过守备配额、兵种配比、发展纲领、进攻/跟随/驻守/回城等指令改变战局。

- 子游戏 id：`tieguanzhixia`
- 引擎/形态：H5（JavaScript 直接模式）
- 版本：V0.5.0（内部可玩）
- 平台：`pipeline.json` 登记 233、TapTap；当前完整 H5 渠道工作区与发布包为 TapTap，233 发布链待补。

## 玩法与内容

- 战役：9 关，关卡目标各不相同（清野、占矿、夜袭侦察、坚守、断桥、双线、高地、铁壁、王庭决战）；占矿需要在场占领与驻军守备。
- 随机遭遇战：随机地形、营寨、矿点/林场/关隘、商店/佣兵营/泉水、遗迹、落石路障、敌方波次与 AI 分工；我方王城 + AI 盟友 + 敌方。
- 演练：单独的英雄清野场，用于试操作与英雄/技能。
- 成长：4 名英雄（盾卫/游侠/术士/枪骑）与战斗兵种、工人；科技、装备、圣物、天赋、军需、招募与多阵营基础框架。
- 操作：左下移动区、技能按住拖动瞄准、交互按钮、镜头拖动/跟随、小地图；桌面可用 WASD/方向键、J/K/U/L、Esc。

## 当前状态

已接入：

- 九关战役、随机遭遇战、演练、英雄战斗、AI 城主、经济/工兵、装备与局外成长等主循环。
- 233 平台抽象接入：广告、军需/内购业务走 `shared/platform` 的 `platform.ads` / `platform.commerce`；`src/platformHost.js` 负责把项目已安装的宿主能力交给公共层。
- TapTap H5 渠道适配：激励视频、本机军需、云存档、运行时键映射、打包脚本；本机军需 `tapCommerce` 随云存档与进度备份同步。
- 战斗 HUD 移动端收口：顶部资源 2×2、≤900px 左列 166px、英雄状态卡与等级/经验合并；消耗品为无底板 44px 单竖列（36×36 按钮、26px 图标）；大厅/战斗持久背包改为左图标棋盘 + 右详情。版式细节见 [docs/design/28-battle-hud.md](docs/design/28-battle-hud.md)。

发布前仍需确认：

- **233**：没有 `.233-agent` / `publish.json` / `pack:233`，后台商品与正式支付未在仓库内闭环；`pipeline.json` 声明 233+TapTap，`minigame.json` 只写 233，最终渠道口径需先收敛。
- **平台迁移剩余项**：本地存档、云存档尚未迁入 `shared/platform`（`core/save.js` 与 `services/cloudSave.js` 仍是原实现）；233 云存档、排行/成就/分析能力未接入，调用返回 `capability_unavailable` 时业务隐藏对应入口。
- **TapTap 真机**：激励视频、登录、云存档、本机军需仍需真机验收；当前只有 Node mock 与本地降级验证。
- **性能与包体**：HUD 每帧仍有较多 DOM 查询与序列化，未做真机 profiling；`public` 中仍有仅被 manifest 引用或未引用的素材，包体有继续压缩空间。
- **测试边界**：Node 自测不覆盖真机宿主、真实广告/支付、真机 FPS/内存/温升与完整九关数值平衡。

## 快速开始

```powershell
cd minigames/tieguanzhixia
pnpm install          # 或 npm install
npm run dev           # http://localhost:3000
```

常用命令：

```powershell
npm run build         # 本地/233 入口构建，输出 dist/（含 partymaker 场景 JSON 与工程索引）
npm run build:release # 对外 release 构建（legacy 兼容）
npm run preview       # 预览 dist
npm test              # 全部 Node 自测 + smoke-import（串行子进程）
npm run test:cloud    # 仅云存档自测
```

构建细节：

- root `vite.config.js` / `vite.config.release.js` 与 TapTap 渠道共用 `build/scene-documents.mjs`，把 `src/partymaker-scenes/*.json` 原样 emit 到 `dist/src/partymaker-scenes/`。
- root 构建在无 233 宿主时用 `src/local/partySceneRuntime.js` 读取场景文件；233 宿主注入场景运行时后本地运行时退场。
- root/233 入口依赖 `index.html` 中的 233 SDK 与 `public/vendor`；TapTap 渠道使用自己的入口与适配层。

## 代码与目录

| 路径 | 作用 |
|---|---|
| `src/boot.js` / `src/main.js` | 启动装配：配置加载（支持 TapTap 内联回退）、APM、资源登记、预览自测注册 |
| `src/ironCrown.js` | 游戏装配入口：GameApp、渲染器、系统、UI 层、输入、云存档、阵营切换与销毁 |
| `src/systems/` | 玩法：战役、随机战、英雄战斗、经济/工兵、存档/成长、订单、占点、工事、战斗主循环等 |
| `src/config/` | 数值、关卡、兵种/英雄（`factions/`）、随机战、发展规则、布局与战斗配置 |
| `src/adapters/` | Canvas/DOM 渲染适配、英雄/战斗绘制与视图层 |
| `src/ui/game/` | 大厅、战场 HUD、点位操作条、军需、招募、装备/背包、云存档等 DOM 界面与 CSS |
| `src/services/` | 233 SDK 封装（资产/内购/激励广告）、云存档服务与平台服务 |
| `src/world/` | 场景图派生、碰撞/寻路、迷雾视线、地形/建筑/单位绘制 |
| `src/partymaker-scenes/` | 场景文档与清单（运行时 fetch；构建时由 `build/scene-documents.mjs` emit） |
| `src/characters/` | 铁冠南北向角色分件/图集骨架与渲染 |
| `public/` | 运行时静态资源（图片、音频、场景数据、233 后台素材等） |
| `art/` | Vite 构建期通过 `import.meta.glob` 打包的 UI/兵种图像素材；`public/` 与 `art/` 不能按“普通附件”删除 |
| `build/` | 构建辅助：`vite-channel.mjs`、`scene-documents.mjs`、裁剪清单 |
| `channels/taptap/` | TapTap H5 渠道工作区（适配层、构建配置、最终 zip）；`dist/`、`dist-zip/staging/` 属可重建中间物 |
| `material/taptap/` | TapTap 正式提审素材（demo 视频、图标、横幅、5 张截图，共 8 个文件） |
| `material/promo/` | 可选宣传成片；不是 TapTap 提审必需，正式提审素材以 `material/taptap/` 为准；配套文案在 `docs/release/` |
| `tests/` | Node 自动化测试：`self-test-*.mjs`、`smoke-import.mjs`、faction 注入 loader 与测试 runner |
| `scripts/` | 构建/索引与素材管线：工程索引、内容 bundle、章节地图、角色图集、结构阴影、中立素材登记等 |
| `docs/` | 具体设计文档（`design/`）、发布文档（`release/`）与构建生成的 `project-index.json` |
| `packages/` | 本地 APM stub 依赖 |
| `.pipeline/` | 工作区流水线链接元数据 |

说明：

- `src/`、`public/`、`art/`、`build/`、`channels/taptap/` 源码与根配置文件属于业务/发布必需文件，清理或迁移时不要误删。
- 构建产物、测试证据、过程审核/验证记录不进入源码目录；需要复核时重跑 `npm test` / 构建命令即可。
- 自动化测试统一放在 `tests/`，不要在新脚本里直接写 `docs/` 或 `logs/` 下的过程文件。

## 平台与渠道

### 233

- 根入口 `index.html` 按 `platform-sdk.lock.json` 加载 4 个带 SRI 的 233 SDK（pm-iap / pm-iaa / pm-functions / pm-assets）；业务通过 `src/platformHost.js` 与 `shared/platform` 调用广告、军需/内购。
- 当前没有 `.233-agent`、`publish.json` 或 `pack:233`；233 上传、后台商品/活动、服务端发货未在仓库内闭环。若 233 要上线，先安装项目级 233 工具链并补发布配置，再收敛平台声明。

### TapTap H5

```powershell
cd channels/taptap
npm run build
npm run pack
# 产物：dist-zip/tieguanzhixia-taptap-h5.zip（根目录单层 game/）
```

- 适配层：`adapter/tap-ad.js`（激励视频，仅完整观看成功）、`tap-commerce.js`（本机军需）、`cloud-save.js`（TapTap 云存储桥）、`runtime-keys.js`（运行时键映射）。
- 云存档：整份存档按 `savedAt` 取较新一份（last-write-wins），不逐笔合并；`tapCommerce` 是客户端本地广告钱包，不是服务端钱包。
- 进度备份：`{format:'tieguanzhixia.progress-backup', version:1, exportedAt, progress, tapCommerce?}`；旧裸 `progress` 备份兼容。
- 正式提审素材、包体校验与后台步骤见 [docs/release/taptap-submission-checklist.md](docs/release/taptap-submission-checklist.md)；更新说明见 [docs/release/update-notes-2026-12-23.md](docs/release/update-notes-2026-12-23.md)。

### 公共平台

- `vendor/platform` 指向 `shared/platform/h5`；业务通过 `src/platformHost.js` 导出的 `platform` 使用 `platform.ads` / `platform.commerce`。
- 233 宿主下由 `createLeyuanHost` 绑定 233 广告/军需；TapTap 构建复用同一个 host，底层由 `channels/taptap/adapter` 提供，`window.__PM_PLATFORM__ === 'taptap'` 时不提供顶层 `iap`。
- 业务 UI（`CampaignCommerce` / `CampaignShop` / `CampaignGacha`）不直接 import 233 SDK；`RewardAdService` / `IapDeliveryService` / `IapService` / `AssetService` 只由 `platformHost.js` 动态绑定。
- 未迁入公共层：本地存档、云存档、233 云存档、排行榜/成就/分析。这些能力缺失时业务应隐藏入口或降级，不要另写一套 SDK 封装。

## 测试与验证

- `npm test` 由 `tests/run-self-tests.mjs` 串行运行 `tests/self-test-*.mjs` 与 `tests/smoke-import.mjs`（当前 23 个脚本）；每个脚本在独立子进程中执行。
- 覆盖：真实模块/内存 localStorage/整局模拟、云存档 mock 桥、部分真实 update 循环、UI/CSS 静态断言、平台抽象、装备/招募/阵营/战斗内核等。
- 不覆盖：真机/浏览器宿主、广告与支付真实链路、真机 FPS/内存/温升、完整九关通关与数值平衡。
- 发布前建议顺序：`npm test` → `node --check` 关键入口 → root build + preview 冒烟 → TapTap build + pack + zip 结构校验 → TapTap 真机自测。
- 测试证据只在运行测试时生成；仓库内不保留 `logs/`、阶段截图与验证报告。

## 已知未完成 / 后续

1. 233 渠道发布链：`.233-agent`、`publish.json`、`pack:233`、后台商品与支付；平台声明（`minigame.json` 仅 233 / `pipeline.json` 233+TapTap）待收敛。
2. 平台层剩余迁移：本地存档、云存档、233 云/排行/成就/分析。
3. TapTap 真机：激励视频、登录、云存档、本机军需与备份导入。
4. 性能：HUD 每帧 DOM 查询/序列化、迷雾与大规模单位渲染的 profiling 与优化。
5. 包体与资源：未引用素材、仅 manifest 引用素材与无入口演示代码的清理；音频/图片压缩。
6. 少量 UI/无障碍细节：触控热区、弹窗焦点管理、`uiId` 契约与工程索引中的 `assetIds` 生成。

## 文档

- [文档索引](docs/README.md)：设计文档分组与编号说明。
- [设计文档](docs/design/)：早期整体设计（01–07、09、10、12）、多阵营与阶段设计（14–27）、当前战斗 HUD（28）。
- [TapTap 提审清单](docs/release/taptap-submission-checklist.md)：包体、素材、后台步骤与待办。
- [更新说明（2026-12-23）](docs/release/update-notes-2026-12-23.md)：V0.5 TapTap 渠道包更新公告。
- [商店 / 社媒更新文案](docs/release/store-update-copy.md)：短标题、完整公告与精简版要点。
- `docs/project-index.json`：由 `npm run build` 生成的模块/UI 索引，不要手改。

设计文档只描述玩法与系统设计；过程审核、验收记录、测试日志与旧版本快照不再保留在仓库中。设计与当前实现冲突时，以 `src/config/`、运行时代码与 `tests/` 为准。
