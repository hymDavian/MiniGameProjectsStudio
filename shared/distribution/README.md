# 多平台分发（总工作区）

把《噬渊回廊》已走通的 **233 + TapTap + 虎扑** 提炼为通用能力，供后续 H5 子游戏复用。**不包含游戏本体。**

## 模型

| 平台 | 构建位置 | 上传包规则 |
|------|----------|------------|
| 233乐园 | `minigames/<id>/` | zip 根即 `index.html`；`233 bundle-pack` |
| TapTap H5 | `minigames/<id>/channels/taptap/` | zip 内单层 `game/`；Python 正斜杠 |
| 虎扑 Shaper | `minigames/<id>/channels/hupu/game/` | zip 根即站点根；compact ≤500 文件 |

## 脚手架

```text
node tools/distribution.mjs init --game <id> --channel all
node tools/distribution.mjs link --game <id> --channel taptap,hupu
node tools/distribution.mjs status --game <id>
```

`init` 会同时在子游戏下生成：

- `build/vite-channel.mjs` — 默认挂上公共 Vite 插件  
- `build/publish-trim-dirs.example.json` — 构建后裁剪 dist 的目录列表（可复制为 `publish-trim-dirs.json`）  
- `scripts/gen-content-bundle.mjs` — 调用公共脚本生成 `contentBundle.js`（存在 `src/config` 时）

## 公共构建能力（来自噬渊回廊）

| 路径 | 作用 |
|------|------|
| `build/inline-configs.js` | 配置 JSON 内联进 `index.html`，省启动期批量 fetch |
| `build/trim-runtime-assets.js` | 构建后删除大图/WAV 等不上架目录 |
| `build/vite-channel-default.mjs` | TapTap/虎扑默认插件组合 |
| `build/presets/shiyuanhuilang-trim-dirs.json` | 地牢项目裁剪列表示例 |
| `scripts/gen-content-bundle.mjs` | 扫描 `src/config/*.json` 生成回退 bundle |
| `scripts/apply-material-urls.mjs` | 虎扑 compact 包 manifest 改写为素材库 URL |
| `scripts/write-asset-url-map.mjs` | 合并 activity 映射 → `adapter/asset-url-map.js` |
| `adapter-common/install-sdk-runtime.mjs` | `__PM_SDK_REQUIRE__` 安装工厂 |

渠道 `vite.config` 优先使用子游戏 `build/vite-channel.mjs`；没有该文件时回退到 `vite-channel-default`。

### 裁剪列表示例

```text
copy shared\distribution\build\presets\shiyuanhuilang-trim-dirs.json minigames\<id>\build\publish-trim-dirs.json
```

按游戏删减 `dirs` 数组即可；未配置则不做 trim。

### 扩展 Vite 插件

编辑 `minigames/<id>/build/vite-channel.mjs`：在 `defaultTap` / `defaultHupu` 之上追加 `plugins` 或 `alias`。

### 内联配置列表

默认自动扫描 `src/config/*.json`（跳过 `contentBundle`）。固定列表或额外文件可在 `vite-channel.mjs` 里给 `inlineConfigsPlugin` 传 `configFiles` / `extraFiles`（参考 `inline-configs.js` 注释）。

## 规范与模板

- `channel-spec.json` — 渠道路径与 artifact 约定  
- `templates/` — TapTap / 虎扑 / 233 目录模板  
- `hupu-operator/` — 虎扑凭证示例与上传说明  

商店素材建议：`minigames/<id>/material/<channel>/`。虎扑 `credentials.json`、TapTap `.env.local` 勿提交 git。