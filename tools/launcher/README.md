# 小游戏测试台

根目录双击 **`启动测试台.bat`** 即可打开可视化测试台，在页面上选择已登记运行入口的子游戏，一键启动本地预览、停止、浏览器打开。

## 目录结构

```text
tools/launcher/
├── server.mjs        # 本地后端（纯 Node 内置模块，无第三方依赖）
├── registry.json     # 子游戏运行入口注册表
├── public/
│   └── index.html     # 可视化测试台页面
└── README.md
```

## 运行方式

- 双击根目录 `启动测试台.bat`，或命令行执行：

```powershell
node tools/launcher/server.mjs
```

测试台默认端口 `4399`（被占用时自动顺延），启动后自动打开浏览器。

## 运行类型

| type | 说明 | 启动方式 |
|---|---|---|
| `vite` | Vite H5 游戏 | 本地拉起 Vite 开发服务器；缺 `node_modules` 时自动 `pnpm install`（失败回退 `npm install`） |
| `static` | 纯静态页面游戏 | 内置静态文件服务器直跑，支持 SPA 回退 |
| `maker` | TapTap Maker 游戏 | `npx -y @taptap/maker preview --target-dir <游戏目录>`，预览由 Maker 客户端窗口承载 |

## 登记新子游戏

在 `registry.json` 的 `games` 数组新增一条：

```json
{
  "id": "my-game",
  "title": "我的游戏",
  "type": "vite",
  "preferredPort": 3010,
  "note": "H5 · 备注信息"
}
```

- `id` 必须与 `minigames/<id>` 目录名一致。
- 未在注册表登记的目录也会被扫描出来，按 `package.json` / `index.html` 自动识别类型，但标记为「未注册」，不可直接启动。
- `preferredPort` 为期望端口，被占用时自动顺延到下一个空闲端口。

## 停止

- 页面上点「停止」只关闭对应游戏；
- 关闭测试台命令行窗口，或 `Ctrl+C`，会一并停止所有已启动的游戏进程。
