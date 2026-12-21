# pixelfx 序列帧

从 [pixelfx](https://github.com/patch-gg/pixelfx)（MIT）导出的静态 sprite sheet，
由 `node tools/import-pixelfx.mjs` 重新生成；不要手工覆盖已有资源 id。

- 每个子目录：`sheet.webp`（透明帧网格）、`frames.json`（帧数/fps/pivot）、`effect.meta.json`（用途与来源）。
- 运行时由 `src/adapters/pixelFx.js` 按 `pixelFxCatalog.js` 的纯数据逐帧绘制，不引入 pixelfx 运行时代码。
- 版权声明见 `LICENSE.txt`、`NOTICE.md`（含 Sprite Fusion / Hollow Crown 的 MIT 归属）。

采样帧率 12fps，共 12 个效果。
