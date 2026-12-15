# 本地开发说明 · 城堡争锋

- 引擎：H5 + Vite 8（原生 ESM，无 three 等渲染库）
- 入口：`src/boot.js`（先预载 `src/config/game.json`、`src/runtime/project-meta.json`，再动态接入 `src/main.js`）
- 方向：横屏（战场 world 1600×560）
- 运行时桥：沿用 233 工坊 `__PM_SDK_REQUIRE__` 哈希键桥；渠道 adapter 已对齐这些键（见 `channels/*/adapter/runtime-keys.js`）

## 环境

- Node.js 20+，pnpm 9.15.4（corepack 可用）
- 根目录共享平台联接：`vendor/platform` → 总集 `shared/platform/h5`，由根目录 `node tools/pipeline.mjs link --game chengbaozhengfeng` 重建，不要手工提交

## 常用命令（在本目录执行）

```powershell
pnpm install
pnpm run dev            # 本地开发
pnpm run build          # 普通构建（产物 dist/）
pnpm run build:release  # 233 上架 legacy 构建（产物 dist/）
pnpm run pack:233       # 233 打包（依赖 .233-agent 工具链，见下文）
```

渠道构建在对应目录：

| 渠道 | 目录 | 构建 | 打包 |
| --- | --- | --- | --- |
| 233 | 本目录 | `pnpm run build:release` | `pnpm run pack:233` |
| TapTap | `channels/taptap` | `pnpm run build` | `pnpm run pack`（`scripts/build-zip.ps1`） |
| 虎扑 | `channels/hupu/game` | `pnpm run build` / `build:compact` | `pnpm run pack`（`scripts/build-zip.ps1`） |

## 本地离线包说明

- `mta-apm-aig` 走本地 stub 包：`packages/mta-apm-aig-stub`，不联网上报；渠道构建由 adapter alias 到空实现 `apm-stub.js`。
- 233 包的 APM SDK 本地副本在 `public/vendor/mta-apm-aig.esm.js`，SystemJS 副本在 `public/vendor/system.min.js`。

## 渠道适配要点

- **TapTap / 虎扑无内购**：adapter 隐藏 `data-ui-id` 前缀 `cg.shop.buy.` 的购买按钮；内购服务在渠道运行时返回 `capability_unavailable`，业务侧商店购买按钮按 `storefront` 状态禁用。
- **激励视频**：TapTap 走 `adapter/tap-ad.js`（广告位 ID 在 `adapter/tap-ad-config.js`，上架后台回填）；虎扑走 `ColorboxAI.vatask` 桥。
- **配置内联**：渠道构建由 `shared/distribution/build/inline-configs.js` 把 `src/config/game.json`、`src/runtime/project-meta.json` 内联进渠道 `index.html`，启动期少一次 fetch。

## 233 工具链待绑项

本目录尚未安装 `.233-agent` 工坊工具链。首次 233 上架前需在本目录执行工具链 `install-project`，绑定项目后回写：

- `src/runtime/project-meta.json` 的 `projectId`（存档 key 前缀也随它变化）
- `src/config/game.json` 的内购 `appKey` / `cpId`
- `src/runtime/iap-sandbox.json` 的项目凭证

在完成绑定前，`pack:233` 无法跑通 bundle-pack；TapTap / 虎扑渠道包可独立构建打包。
