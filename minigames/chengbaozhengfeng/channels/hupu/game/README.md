# 虎扑 Shaper 构建目录（`channels/hupu/game`）

运营凭证在上一级 `channels/hupu/`（见 `shared/distribution/hupu-operator/README.md`）。

## compact 与 500 文件上限

1. 在 `public-compact/` 建立实体目录，只为上架保留必需素材（可为子集 Junction）。
2. `npm run build:compact && npm run pack`

## 安全域

勿把 233 APM、TapTap 礼包码等未批准域名留在包里；模板已通过 Vite alias 替换典型入口。上传前跑 Shaper 安全复检。