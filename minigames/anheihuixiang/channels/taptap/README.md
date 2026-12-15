# TapTap 渠道工作区（《暗黑回响》）

由 `node tools/distribution.mjs init --game anheihuixiang --channel taptap` 从公共模板生成。

## 纪律

1. 业务只改 `minigames/anheihuixiang/src` 与 `public`；本目录仅适配层与构建配置。
2. 删除 Junction 用 `rmdir <link>`，勿在资源管理器递归删除联接。
3. `npm run pack` 会把真实文件打进 zip，不会把联接条目本身上传。

## 启动壳

`index.html` 与子游戏根 index.html 保持同一套启动顺序：诊断脚本 → 25 秒兜底 → three 全局脚本 → `./adapter/platform.js`（装载运行时桥）→ `./src/boot.js`。
与 233 包的差别是去掉了 `pm-*` SDK 脚本、`system.min.js` 和 233 CDN 的 polyfill。

## 运行时桥

`src/services/*.js` 是 233 的「哈希键 + 直接解构」写法，`load(key)` 取不到就会抛 `SDK_RUNTIME_NOT_LOADED`。本渠道这样处理：

- `adapter/runtime-keys.js`：15 个键（广告、内购、资产、排行、用户信息、乐园桥、调试面板）逐个写死。业务里改了 `load("<key>")` 要同步这里。
- `adapter/sdk-runtime.js`：交给公共 `shared/distribution/adapter-common/leyuan-runtime-shim.js`，把键映射成能力降级实现，形状与 233 一致，不会在启动期崩。
- 广告走 `adapter/tap-ad.js`；`TAPTAP_AD_PLACEMENTS` 留空时 `isAdSupported()` 为 false，游戏内的广告入口自动禁用，不发假奖励。
- 内购（派对币充值）、挑战榜：返回 `capability_unavailable`，业务 UI 按渠道隐藏充值档位与「余烬服务」页签。
- 余烬币：本渠道无 233 资产服务器，走**本地钱包**（`src/game/payments.js` 的 `isLocalCommerceChannel()` 分支，localStorage 持久化）。广告完播 `isEnded` 后本地 +30；本地兑换目录含余烬祝福 30、仓库扩容 120、角色槽 200、额外祝福 20。本地余额可被改档，仅用于真机测试；233 服务端发奖路径不受影响。
- `adapter/apm.js` 替换业务 `src/runtime/apm.js`，渠道包不向 233 APM 上报。

## 渠道文案

`src/game/platformLabels.js` 读 `window.__PM_PLATFORM__`（本渠道写 `taptap`），主菜单副标题、打开环境提示、商业化失败文案都按渠道切换；233 包没有这个标记，仍是原来的 233 文案。

## 构建与上传

```powershell
cd minigames\anheihuixiang\channels\taptap
npm install        # 首次
npm run build      # → dist/
npm run pack       # → dist-zip/anheihuixiang-taptap-h5.zip（单层 game/）
```

`npm run pack` 会先跑子游戏根的 `scripts/trim-channel-models.mjs`：从产物里的 js/json 反查被引用的 `.glb`，删掉未引用的模型和 233 预览缓存，并在暂存区剔除 233/虎扑 inert 文件。当前产物：401 个文件、约 157 MB。

上传与绑定主包位在 TapTap 开发者后台人工完成。