# 《暗黑回响》本地开发说明

## 环境

- **Node.js** 18+（当前已用 Node 24 验证 `build:release`）
- **pnpm**：`npx pnpm@9.15.4 <命令>`（未全局安装 pnpm 时）
- 依赖镜像：根目录 `.npmrc` → `registry.npmmirror.com`

## 命令

```powershell
npx pnpm@9.15.4 install
npx pnpm@9.15.4 run dev          # http://localhost:3000
npx pnpm@9.15.4 run build:release # 乐园上架用 dist/
```

## mta-apm-aig

公网 npm 无 `mta-apm-aig` 包。本地使用 `packages/mta-apm-aig-stub` 以满足 Vite 构建；浏览器运行时仍走 `index.html` importmap → `public/vendor/mta-apm-aig.esm.js`。

## 233 工具链

```powershell
.\.233-agent\233.cmd check
.\.233-agent\233.cmd auth
.\.233-agent\233.cmd game/list
.\.233-agent\233.cmd game/bind <code>
```

授权在浏览器打开 [开发者平台 AI 授权](https://portal.ark.online/#/ai-auth) 完成。若 `auth` 因网络失败，可完成授权后再次执行 `auth`。