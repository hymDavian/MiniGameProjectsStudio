# 音效资源

由 `tools/sync-shared-audio.mjs` 从 `art/audio/`（`copy-art` 登记的公共美术库副本）同步而来。
登记来源与许可见 `art/manifest.json` 与 `shared/art/catalog.json`；运行时由 `src/utils/soundFx.js` 播放，
加载失败静默回退到 WebAudio 合成短音。

共 30 个短音效（m4a/AAC）。
