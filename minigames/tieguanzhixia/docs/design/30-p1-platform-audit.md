# 30 · P1 平台与包体复核（2026-12-23）

> 范围：P0 战役基线收口后，按"稳为先、不主动扩展"原则复核 P1 事项。
> 233 乐园**暂缓上线**：本游戏留待多种族、多玩法扩展完成后再上 233；当前只维护 TapTap H5 渠道。

## 一、本轮已完成（低风险、已自测）

### 1. 渠道声明口径对齐（仅保留 TapTap）
- `pipeline.json`：`tieguanzhixia.platforms` 由 `["233","taptap"]` 改为 `["taptap"]`；`distributionChannels` 本就只有 `taptap`，保持不变。
- `minigame.json`：`platforms` 由 `["233"]` 改为 `["taptap"]`，与 pipeline、实际脚手架一致。
- 现状核对：本目录**没有** `.233-agent/`、没有 233 打包脚本（`pack-233*`）、没有 `channels/hupu/`；渠道脚手架只有 `channels/taptap/`（`src` 为指向根 `src/` 的 junction）。
- 233 SDK 绑定代码（`platformHost.js` 的 pm-iaa/pm-iap/pm-assets）**保留未删**：后续扩展完成再上 233 时直接复用。

### 2. 未引用音频包体清理
- 全工程（src / 渠道 adapter / 配置 / HTML）逐文件核对：下列 9 个音频**无任何代码或清单 id 引用**。
  - BGM：`ai_music_35b920dc53a4.wav`（7.57 MB，未接线）
  - SFX：`ai_sfx_03f412f4ec91 / 1198f6fcee4a / 4e0677a0396c / 536d06422401 / 61c391326f20 / 8c8a53aa89e0 / b464cb2fd439 / f88b25352585.wav`
- 已从 `public/audio/` 删除，并从 `public/data/asset_manifest.json` 移除对应 9 个音频槽位（清单槽位 46 → 37）。
- 保留已接线音频：`bgm/campaign_loop.wav` + 8 个 sfx（hit/hurt/order/delivery/wave/level/victory/defeat）。
- 体积：`public/audio` 12.83 MB → **2.57 MB**；`public` 总量 43.1 MB → **32.9 MB**。
- 构建复核：根 `npm run build` 通过；TapTap 渠道 `npm run build` 通过（产物含 index.html、保留接线音频、无孤立 ai_*）。

### 3. 自测回归
- `npm test`：**28 个脚本，0 失败**（124.7s）。

## 二、平台能力接线现状（核对结论）

| 能力 | 公共层入口 | 本游戏业务接线 | 兜底 |
|---|---|---|---|
| 激励广告 `ads.rewarded` | `platform.ads.showRewarded` | `CampaignCommerce.js` 广告宝石/看广告领奖 | 未完整观看/失败/冷却不发奖；不可用提示重试，单机成长不受影响 |
| 军需/内购 `commerce` | `platform.commerce.assets / iap` | `CampaignCommerce.js`（assets）、`CampaignShop.js`（iap） | 无服务时 `commerce_*_unavailable`，提示"军需/商店暂未连接"，免费关卡正常 |
| 本地存档 `storage.local` | `platform.storage.get/set` | 实际走 `core/save.js`（未迁公共层） | 本地 localStorage 兜底 |
| 云存档 `cloud.save` | `platform.cloud.get/set` | 走独立桥 `services/cloudSave.js` + `window.__PM_CLOUD_SAVE_BRIDGE__`（TapTap adapter 注入） | 无桥时 `unsupported`，不阻断进入游戏；本地档兜底 |
| 排行 `leaderboard` | `platform.leaderboard.submit/list` | **业务层未调用**（无排行入口） | 公共层未绑定返回 `capability_unavailable` |
| 成就 `achievements` | `platform.achievements.unlock` | **业务层未调用**（称号/圣物/图鉴只记本地 meta，未上报平台成就） | 同上 |
| 分析 `analytics` | `platform.analytics.event` | 业务层未走该入口；仅有 233 APM 监控（`runtime/apm.js`，TapTap 包由 adapter 换空实现） | APM 初始化失败静默降级 |

> 结论：未接的排行/成就/分析/公共云存档，当前都有"能力不可用即隐藏/降级"的路径，不会出现调用空接口报错；不影响单机通关。

## 三、遗留项（留待多种族多玩法扩展阶段，本轮不做）

1. **大文件拆分（高风险，暂缓）**
   - `src/systems/campaign.js` 4170 行、`src/ui/game/CampaignUi.js` 3303 行。
   - 两者函数间共享大量内部状态/闭包，强行抽模块易引入回归；当前 28 自测全绿、功能无回归。待扩展新种族/新玩法需要再叠系统时，按段落（战斗/招工/发展/占点/地形/雾）分批拆。
2. **排行 / 成就 / 分析接入**：待确定要上的渠道后台（TapTap 排行/成就或 233 后台）后，经公共层 `platform.leaderboard / achievements / analytics` 统一接入，业务不再直连 SDK。
3. **云存档迁公共层**：当前 `cloudSave.js` 独立桥与公共 `platform.cloud` 是两套；后续收敛到 `createPlatform` 绑定。
4. **包体进一步瘦身**：`public/generated` 12.85 MB、`public/images` 11.98 MB 为大头，需逐图核对是否被引用（场景图/立绘/图标），再决定裁剪或转 webp；本轮只清了明确无引用的音频。
5. **233 上线**：扩展完成、多种族多玩法稳定后，再装 233 工具链（`.233-agent/`）、补 `pack-233` 脚本与 `publish.json`，并回填渠道声明。

## 四、真机验收清单（上 TapTap 前逐项过）

### 构建与产物
- [ ] 根目录 `npm run build` 成功，`dist/` 生成 `index.html`，无未捕获报错。
- [ ] `channels/taptap` 下 `npm run build` 成功，`dist/`（清空旧残留后重建）含 `index.html` 单层 `game/`。
- [ ] `npm run pack` 产出 `dist-zip/tieguanzhixia-taptap-h5.zip`，解压后根目录即 `index.html`，无多余 `.md`、无 233 iap 凭据。
- [ ] 包体大小在渠道上限内；`public/generated`、`images` 无未引用大图。

### 启动与存档
- [ ] 冷启动进首屏不卡、无 NaN / 白屏；音频首次交互后才加载，缺失时退回程序合成。
- [ ] 本地存档：通关/解锁/天赋圣物/设置，刷新页面后保留。
- [ ] 云存档（TapTap 登录态）：登录后自动对齐；手动"从云端恢复"覆盖本地；无桥环境显示"当前渠道未接入"且不阻断。

### 战斗与经济
- [ ] 招兵/训练/招工队列、资源（金木石粮）增减正确，无负数、无重复扣料。
- [ ] 英雄/带队官/工人/佣兵行动、占点、迷雾、波次、遗迹探索符合预期。
- [ ] 激励广告：完整观看才发奖；取消/跳过/失败/超时/冷却均不发奖；不可用时按钮有提示。
- [ ] 军需/商店：无服务时隐藏购买入口并提示可单机游玩；回执确认后才发奖/扣款。

### 渠道降级
- [ ] TapTap 包内 APM 不向 233 域名上报；无 233 凭据残留。
- [ ] 未接能力（排行/成就/分析）在界面上不出现不可用按钮，不抛未定义错误。

### 已知环境备注
- 本机 `channels/taptap/dist` 旧目录出现 ACL/句柄残留导致 `rmdir` 被拒（环境问题，非代码）；重启或以管理员权限清理该空目录后，再按上面步骤重建即可。
