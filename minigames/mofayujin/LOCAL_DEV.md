# 本地开发说明 · 末法余烬

- 引擎：H5 + Vite 8（原生 ESM，无 three 等渲染库）
- 入口：`src/boot.js`（先预载 `src/config/game.json`、`src/runtime/project-meta.json`、`src/config/layout.json`，再接入 `src/main.js` → `src/app/launchEmber.js`）
- 方向：横屏（场景画布 1920×1080）
- 场景：`src/partymaker-scenes/`（入口 + 4 个战斗点位，partymaker-scene-2d）
- 平台：沿用 233 工坊 `__PM_SDK_REQUIRE__` 哈希键桥（广告 pm-iaa / 内购 pm-iap）；公共接口通过 `vendor/platform` → 总集 `shared/platform/h5` 挂载，宿主见 `src/platformHost.js`

## 环境

- Node.js 20+，pnpm 9.15.4（corepack 可用）
- 公共平台联接：`vendor/platform` → 总集 `shared/platform/h5`，由根目录 `node tools/pipeline.mjs link --game mofayujin` 重建，不要手工提交

## 常用命令（在本目录执行）

```powershell
pnpm install
pnpm run dev            # 本地开发
pnpm run build          # 普通构建（产物 dist/）
pnpm run build:release  # 233 上架 legacy 构建（产物 dist/）
```

## 本地测试台（无 233 宿主的场景运行时）

233 工坊预览/正式环境由宿主注入 `window.PartyMakerSceneRuntime`；直接 `pnpm run dev` 或用根目录测试台启动时没有宿主，
`src/local/partySceneRuntime.js` 会按同一份 `src/partymaker-scenes/manifest.json` + 场景文档提供最小本地运行时：

- 渲染入口与点位场景，入口传送门带 `.pm-scene-runtime__node--portal`
- 点击“进入余烬法核”派发 `partymaker:scene-gameplay`（`exit-game / entry.start`）交给游戏接管
- 检测到平台注入或处于 iframe / 233 构建（`__PM_BUILD_PROFILE__`）时自动退场，不影响线上包

## 本地离线包说明

- `mta-apm-aig` 走本地 stub 包 `packages/mta-apm-aig-stub`（与城堡争锋一致），避免拉取 233 私有依赖；`public/vendor/` 保留浏览器侧 APM/SystemJS 副本
- 广告/内购 SDK 不可用时游戏自动降级，不影响单人玩法

## 233 工具链待绑项

本目录尚未安装 `.233-agent` 工坊工具链。首次 233 上架前需在本目录执行工具链 `install-project`，绑定项目后核对：

- `src/runtime/project-meta.json` 的 `projectId`（存档 key 前缀也随它变化）
- `src/config/game.json` 的内购配置
- `src/runtime/iap-sandbox.json` 的项目凭证