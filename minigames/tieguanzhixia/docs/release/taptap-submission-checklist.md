# 《铁冠之下》TapTap H5 提审准备清单

> 子游戏：`tieguanzhixia` ｜ 渠道：`channels/taptap` ｜ 整理日期：2026-12-20 ｜ 最近复核：2026-12-23
> 结论：**当前 zip 为 2026-12-23 13:10:21 重打：42,862,787 字节（约 40.88 MiB）/ 789 条目，SHA256 `696DA3ED7B13854814DC0841F225F78FD08EF112E1A17B2398F824D0E4F27EF5`；单层 `game/` 结构、无 `.md`、无 233 SDK/CDN，可作为上传候选。真机广告/登录/云存档/本机军需，以及后台素材、宣传语、开发者留言仍需补齐/自测后再正式提审。**

## 1. 本次接入已完成项

### 1.1 渠道工作区
- `channels/taptap/` 模板、`src` / `public` Junction 已挂载，`adapter/` 适配层、`vite.config.mjs`、`scripts/build-zip.ps1` 齐全。
- `build/vite-channel.mjs` 组装渠道插件：配置内联 + 按裁剪清单剔除 233 专属素材 + 场景文档 emit + 去掉不属于本渠道的 233 `iap.appKey/cpId`；保留 BGM wav（不删 bgm 音频，缺失才降级程序合成）。
- `build/publish-trim-dirs.json` 配置裁剪目录（仅非运行时 / 233 专属）：`platform-sdk`、`vendor`、`project-covers`、`project-icons`、`screenshots`。

### 1.2 平台能力适配（adapter）

> 业务侧的广告与军需/内购已走 `shared/platform`（`platform.ads` / `platform.commerce`）；下表是 TapTap 渠道的底层适配实现，由 `src/platformHost.js` 统一绑定（与 233 共用 host）。

| 能力 | 适配实现 | 本地无桥时降级 |
|---|---|---|
| 激励广告 | `tap-ad.js`（`tap.createRewardedVideoAd`） | 提示广告暂不可用，不阻断 |
| 资产 / 内购 / 订单 | `tap-commerce.js`（本地军需，宝石 / 券 / 称号落 `core/save.js`） | 本地库存与订单可查可兑 |
| 云存档 | `cloud-save.js`（`tapCloudSaveManager` 桥） | 隐藏云存档卡片，仅用本地存档 |
| APM | `apm.js`（`apm-stub.js`） | 空操作埋点 |
| 项目配置 | `game-config.js`（读内联 `__PM_PROJECT_CONFIGS__`） | — |

### 1.3 运行时键一致性
业务源码里 `__PM_SDK_REQUIRE__` 写死的 17 个键，与 `adapter/runtime-keys.js` 登记一一对应（iaa / asset / functions / debugPanels / iapDelivery / iap），无遗漏、无多余。

### 1.4 包体产物
- 上传包：`channels/taptap/dist-zip/tieguanzhixia-taptap-h5.zip`（42,862,787 字节 / 约 40.88 MiB，789 条目；2026-12-23 13:10:21 重打；SHA256 `696DA3ED7B13854814DC0841F225F78FD08EF112E1A17B2398F824D0E4F27EF5`）
- 当前工作区不保留 `channels/taptap/dist/` 与 `channels/taptap/dist-zip/staging/`；如需复核或重新打包，按 §6 执行 `npm run build` + `npm run pack` 重建后再校验。
- 结构校验：zip 内**单层 `game/`**，`game/index.html` 在位；无 `.md`、无 233 SDK CDN、无裁剪目录残留；无 233 SDK/CDN/APM 引用；不含 `iap.appKey/cpId`。
- 内容校验（打包时）：`metaGlobal`、`faction:`、`context_tip`、`tapCommerce`、`game/src/partymaker-scenes/{manifest,borderlands}.*` 均在；旧 `CLOUD_KEYS` 数组 0 命中；`campaignSave` 仅作为旧档迁移兼容键出现。

## 2. 本地冒烟验证（vite preview）

> 复核命令：`npm test`（全部 self-test + smoke-import）、`node --check` 全量源码/脚本语法检查、root `npm run build` + `npm run preview`、TapTap `npm run build` + `npm run pack` + zip 只读校验。
> 检查项：root 预览主菜单、9 关大厅、开始战役、练习、随机对战均成功，console errors/warnings 为 0（仅 favicon.ico 404）；错误 toast 在 844×390 与 1280×720 下可见；TapTap dist 预览中军需经 `platform.commerce` 连接本地军需（钱包/商品/招募页正常）；无 tap 时广告降级为“未完整观看或暂不可用”，不发奖、storage 无变化；HUD 844/801/800/667 资源/金库无重叠，左列底部进入视口；大厅背包空态左右布局正常。下表是此前本地冒烟记录，仍作为功能检查项保留；**真机 TapTap 桥仍未验证**。

| 验证项 | 结果 |
|---|---|
| 首页加载、标题「铁冠之下」 | ✅ 正常渲染，canvas 挂载 |
| 王城大厅（9 关 / 8 个分区导航 / 进度显示） | ✅ 正常 |
| 军需 · 招募（保底计数、招募记录） | ✅ 正常 |
| 军需 · 商品（5 个宝石包分段看广告领取 + 5 个宝石兑换） | ✅ 正常，无内购按钮；高包需累计多次完整观看 |
| 设置（音量、本地存档、导出 / 导入备份） | ✅ 正常 |
| 控制台致命错误 | ✅ 无 JS 错误（首屏偶发 1 次 404，刷新不复现，不阻断） |
| 云存档卡片 | ✅ 无桥环境自动隐藏，符合设计 |

> 说明：本地预览无 TapTap 真机桥，广告 / 云存档走降级分支；真机上的激励视频、登录同步仍需在 TapTap 开发者后台真机自测。

## 3. 提审素材清单

参考已上线渠道「暗黑回响」实际回写规格。素材分两类：美术生成的主视觉（webp 已转 PNG，正式候选）与实机录屏截取（玩法展示），统一放在 `material/taptap/`；当前仅保留 8 个正式文件（1 个演示视频 + 1 个图标 + 1 个横幅 + 5 张截图），`_draft/` 等旧裁切版已清理。

| 项 | 字段 / 规格 | 产物（`material/taptap/`） | 状态与待办 |
|---|---|---|---|
| 演示视频 | `gameplay_demo_video`，1920×1080 / 30fps / H.264+AAC / 45s / 16.9 MB | `tieguanzhixia-demo-1080p.mp4` | ✅ 已出；源片段 252–297s（干净战斗段），含原声。后台上传后核对时长 / 大小限制 |
| 应用图标 icon | 512×512 PNG | `icon/icon-512x512-knight.png`（银蓝王冠骑士徽章，正式候选） | ✅ webp 转 PNG；上架前核对图标在小尺寸下的识别度 |
| 横幅 banner | `banner_4`，2047×1152 PNG | `banner/banner-4-keyart-2047x1152.png`（金色标题 + 弓箭手方阵 + 城堡主视觉） | ✅ webp 转 PNG；纯主视觉无 HUD |
| 游戏截图 | 1920×1080 PNG，≥3 张 | 实机：`screenshot-1-main-castle.png`（王城）、`screenshot-2-defense.png`（防御部署）、`screenshot-3-assault.png`（进攻交战）、`screenshot-4-campaign.png`（战役大厅·章节选择，含真实关卡缩略图）；插画：`screenshot-5-night-camp.png`（夜营守卫，无 UI 无文字） | ✅ 共 5 张；可再补军需 / 英雄页实机截图 |
| 游戏简介 description | 中文长文 | 草稿见 3.1 | 待润色后填入后台 |
| 宣传语 promotion_text | 一句短文案 | ❌ 未撰写 | 后台填，例：「你当英雄，AI 当城主 —— 指标式经营 RTS」 |
| 开发者留言 developer_message | 中文长文 | ❌ 未撰写 | 后台填 |
| 分类 category | 后台可选枚举 | `create-app.json` 暂填 `strategy` | 后台核对合法分类（策略 / 角色扮演 / 模拟） |
| 分级 / 地区 | `is_level=false`；地区标记 | 草稿已置 `is_level=false` | 后台按年龄分级与上线地区确认 |

### 3.0 素材处理说明

- **webp 转换**：美术生成素材原为 webp，已按用途转为 TapTap 接受的 PNG（图标 512×512、横幅 2047×1152、截图 1920×1080，LANCZOS 缩放，未改色）。
- **录屏方向**：源录屏为横屏游戏被竖屏采集，逆时针旋转 90° 后还原横屏；裁掉左侧系统栏（电量 / WiFi / 信号 / 录屏红点 / 时间）与右侧 Home 指示条，保留游戏 HUD，统一缩放到 1920×1080。
- **录屏已剔除的无效片段**：招募 / 商店 / 指令弹窗段、末尾手机控制中心（约 330s 后）。

### 3.1 简介草稿（待润色）

> 《铁冠之下》是一款「你当英雄，AI 当城主」的英雄 RPG + 指标式经营手机 RTS。
>
> 你只操控一名出战英雄：走位、普攻、技能、回城、插旗开路；主城的采集、建造、科技、训练、守备调度全部交给城主 AI。你不直接指挥单个兵，而是下指标——机动与守备各留多少人、兵种优先级、发展路线、部队去打哪个点，AI 据此重新排工、转移编制、补齐缺口。
>
> 战役共九关：清野占矿、夜袭侦察、坚守王城、断桥牵制、双线推进、高地争夺、铁壁防守、王庭决战。关卡目标各不相同，拆敌主寨不能替代本关任务；占矿需要部队占领并有效驻军守备，击退反扑。
>
> 英雄、圣物、天赋、成长与收藏体系随战役推进解锁；军需可看激励广告领取宝石包，招募券用于征募英雄。本地存档自动备份，支持导出 / 导入进度备份；接入 TapTap 云存档后进度可跨设备同步。
>
> 无体力条、无每日打卡；免费战役与成长内容完整可玩。

## 4. 后台提交步骤（人工）

1. 登录 TapTap 开发者后台，新建 H5 小游戏（应用信息草稿见 `channels/taptap/create-app.json`）。
2. 上传 `channels/taptap/dist-zip/tieguanzhixia-taptap-h5.zip`，绑定主包位。
3. 上传 `material/taptap/` 下的候选素材（演示视频、5 张截图、横幅、图标），并补简介、宣传语、开发者留言。
4. 真机自测：激励视频完整观看后发奖、登录与云存档同步、兑换与招募流程、战斗与过关结算。
5. 确认分级与上线地区后提交审核。

## 5. 已知待办 / 风险

- **文案（2026-12-23 已修）**：TapTap 的导出/导入说明、招募、云存档面板已按渠道改写；233 服务端文案保留。“付费资产始终从服务器读取”仅在 233 分支成立。
- **云存档/备份边界（2026-12-23 已接）**：TapTap 本机军需 `tapCommerce` 随整份云档同步，并写入进度备份 wrapper；云档冲突是整份存档 last-write-wins，不做逐笔合并，也不是服务端钱包；换设备/并发离线仍可能互相覆盖。`pending*` 待确认请求不进云/备份。
- **平台抽象（2026-12-23）**：广告与军需/内购业务已走 `shared/platform`（`platform.ads` / `platform.commerce`）；`src/platformHost.js` 用 `createLeyuanHost` 绑定真实 233 服务，TapTap 复用同一 host（adapter 提供底层，id=taptap、顶层 iap=false）。本地存档/云存档、233 云/排行/成就/分析仍未迁。
- **手机 HUD / 背包版式（2026-12-23）**：顶部四资源 2×2、状态/金库 2×2；≤900 左列 166px，≤800 资源下移；左列紧凑，消耗品为 44px 单竖列（36×36 按钮、26px 图标、无底板/标题），位于守备/指挥面板下方；大厅装备与战斗背包为左图标棋盘/右详情。现行设计见 [28-battle-hud.md](../design/28-battle-hud.md)。
- **音频体积**：`audio/` 全为 wav，当前包体 40.88 MiB 主要来自音频与图片；后续可将 bgm / sfx 转 ogg / mp3 进一步瘦身。`ai_music_35b920dc53a4.wav`（约 7.6 MB）未被代码直接引用，可核实后剔除。
- **未接内购**：TapTap H5 渠道未接支付，宝石包改为分段激励视频领取——60/300/748/1472/3936 五档分别需完整观看 1/2/4/7/12 次，进度按天累计、跨天归零，看满才一次性发宝石；招募与兑换走本地军需，后台版本描述需与此一致。
- **真机验证未做**：本地降级分支已验证，真机广告 / 登录 / 云存档 / 本机军需 / 备份导入需后台自测。
- **233 渠道待决策**：项目无 `.233-agent`/`publish.json`/`pack:233`；若 233 也要发，需安装项目级工具链并核对后台商品/支付。若只发 TapTap，请把 `minigame.json`/`pipeline.json` 的 233 声明收敛（当前仍不一致）。
- **性能/资源未收口**：迷雾已按视野源预过滤（桌面 Node 隔离 A/B 约 8.7–11.6×），但 HUD 每帧仍全量渲染，真机 FPS/内存未测；资源未引用清单（约 12.24 MiB）和 `CharacterSampleViewer` 等无入口代码未清理。
- **functions / 排行榜 / 用户信息模块**：业务主链路未引用，映射到空运行时；后续若开放排行榜 / 账号体系需另接 TapTap 对应能力。
- **素材复核**：图标与横幅已用美术主视觉（webp 转 PNG）；实机截图来自录屏，带游戏 HUD。演示视频与截图如后台有画质 / 时长 / 大小限制，需按要求重导。

## 6. 复现构建命令

```powershell
cd minigames/tieguanzhixia
npm test           # 全部 self-test + smoke-import（串行子进程）
npm run build      # root dist；含 scenes（本地预览/233 入口）

cd channels/taptap
# 依赖已安装；如需重装：npm install
npm run build      # vite build → dist/
npm run pack       # 打包 → dist-zip/tieguanzhixia-taptap-h5.zip
```
