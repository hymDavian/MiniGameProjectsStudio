# 虎扑 Shaper 构建目录（《暗黑回响》· `channels/hupu/game`）

运营凭证在上一级 `channels/hupu/`（见 `shared/distribution/hupu-operator/README.md`）。

## 启动壳

`index.html` 与子游戏根 index.html 同序：诊断脚本 → 25 秒兜底 → three 全局脚本 → `./adapter/platform.js` → `./src/boot.js`；去掉了 233 的 `pm-*` SDK、`system.min.js` 和 233 CDN polyfill。

## 运行时桥

- `adapter/runtime-keys.js`：业务 `src/services/*` 实际使用的 15 个 233 键，手工写死。
- `adapter/sdk-runtime.js`：激励视频走虎扑 `ColorboxAI.vatask.completeRewardVideo`；其余能力（内购、233 资产服务器、挑战榜）由公共 `leyuan-runtime-shim` 返回 `capability_unavailable`。
- 内购入口「余烬商店」页签（`camp.tab.ember`）由 `adapter/platform.js` 注入样式隐藏。
- `adapter/apm.js`、`adapter/gift-code-stub.js` 已通过 Vite alias 顶掉 233 APM 与礼包码入口，包内不再出现 233 域名。

## 构建

```powershell
cd minigames\anheihuixiang\channels\hupu\game
npm install          # 首次
npm run build        # → h5/
npm run pack         # → dist-zip/anheihuixiang-hupu.zip（zip 根即站点根）
```

`npm run pack` 会先跑子游戏根的 `scripts/trim-channel-models.mjs` 裁掉未引用模型。当前产物：289 个文件、约 135 MB（裁剪前 331 个 / 152 MB），低于 500 文件上限。

## 渠道文案

`src/game/platformLabels.js` 读 `window.__PM_PLATFORM__`（本渠道写 `hupu`），主菜单副标题显示「虎扑小游戏」，打开环境提示改成「请在虎扑 App 内打开」，商业化失败文案同样按渠道切换。

## compact 包（已启用，37 MB）

虎扑上传网关单次 POST 实测 50 MB 上限，135 MB 整包会被 413 拒绝，所以正式走 compact：模型与音频放素材库外链，包里只留图片、精灵、vendor 和代码。

```powershell
cd minigames\anheihuixiang\channels\hupu
node upload-assets.cjs <素材库文件夹 id>     # 模型/音频传到素材库（已传过可跳过）
node sync-material-map.cjs <文件夹 id>       # 素材库清单 → activity/material-resolved.json
node build-url-maps.cjs                      # → activity/{material,audio}-url-map.json
node ..\..\..\..\..\shared\distribution\scripts\write-asset-url-map.mjs .   # → game/adapter/asset-url-map.js

cd game
pwsh -File scripts\prepare-compact.ps1       # public → public-compact（剔除 models/audio/terrain）
npm run build:compact                        # publicDir=public-compact，产出 h5/ 约 41 MB
npm run pack                                 # → dist-zip/anheihuixiang-hupu.zip 约 37 MB / 219 文件
```

要点：

- 外链映射键是 `public/models/xxx.glb`，`src/ui/publicAsset.js` 的 `manifestPathToUrl()` 命中 `window.__PM_ASSET_URL_MAP__` 时直连素材库 URL，未命中回落到包内相对路径（233/TapTap 不受影响）。
- `terrain/` 只被 `dungeonLandscape.js` 的常量表引用、运行时不请求，compact 包里直接不打包。
- `assetsInlineLimit: 0`：小 json（`src/runtime/project-meta.json`）若内联成 `data:` URL，预览域 CSP `connect-src 'self' https:` 会拦掉 fetch，启动会停在「加载未完成」。
- `npm run pack` 最后会跑 `shared/distribution/scripts/sanitize-remote-domains.mjs`，把 `cdn.233xyx.com`、`github.com` 这类非批准域名链接从渠道包里清掉（虎扑发布门禁会拦），只作用于 staging 副本，不动 `h5/`。

## 上传与预览

```powershell
cd minigames\anheihuixiang\channels\hupu
node skills\shaper-debug\scripts\upload-preview.js --source game\dist-zip\anheihuixiang-hupu.zip
```

返回 `previewUrl`（本机/自动化验收用）与 `appPreviewUrl`（虎扑 App 扫码预览）。退出码 2 表示安全门禁阻断，先看 `validation.findings` 修完再传。素材库上传脚本的参数用 `@参数文件` 传，命令行内联 JSON 在 Windows 下容易被吞。