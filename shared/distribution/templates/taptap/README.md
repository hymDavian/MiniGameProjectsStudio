# TapTap 渠道工作区（每款 H5 子游戏一份）

由 `node tools/distribution.mjs init --game <id> --channel taptap` 从公共模板生成。

## 纪律

1. 业务只改 `minigames/<id>/src` 与 `public`；本目录仅适配层与构建配置。
2. 删除 Junction 用 `rmdir <link>`，勿在资源管理器递归删除联接。
3. `npm run pack` 会把真实文件打进 zip，不会把联接条目本身上传。

## 入口脚本

`index.html` 默认加载 `./src/boot.js`（233 模板）或 `./src/main.js`。生成后按子游戏实际入口改一行即可。

## 可选：子游戏构建插件

在子游戏根目录新增 `build/vite-channel.mjs`，导出 `taptapPlugins` / `taptapAliases`（参见《噬渊回廊》的 `inline-configs`、`trim-runtime-assets`）。

## 上传

TapTap CLI / MCP 上传 `dist-zip/<id>-taptap-h5.zip`，绑定主包位与提审在开发者后台人工完成。