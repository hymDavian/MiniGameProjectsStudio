# 虎扑 Shaper 运营目录（每款游戏一份）

与玩法隔离：凭证与活动绑定放在 `minigames/<id>/channels/hupu/`，构建在 `channels/hupu/game/`。

## 初始化

```text
node tools/distribution.mjs init --game <id> --channel hupu
```

从本目录复制：

- `activity.json.example` → `minigames/<id>/channels/hupu/activity.json`
- `credentials.json.example` → `minigames/<id>/channels/hupu/credentials.json`（**勿提交 git**）

## 预览上传

1. 在总工作区解压或同步虎扑 AI Game Skills（本仓库 `tools/hupu-ai-game-skills.zip`），其中 `shaper-debug/scripts/upload-preview.js` 负责直传预览。
2. 在 `channels/hupu/game` 构建并打包：

   ```powershell
   cd minigames\<id>\channels\hupu\game
   npm run build:compact
   npm run pack
   ```

3. 在 `channels/hupu` 执行上传（路径按你解压 skills 的位置调整）：

   ```powershell
   cd minigames\<id>\channels\hupu
   node path\to\skills\shaper-debug\scripts\upload-preview.js --source game/dist-zip/<gameId>-hupu.zip
   ```

`upload_complete` 只生成预览，不替代后台审核与上线。

## 素材 URL 映射（可选）

若 compact 包裁掉本地大图/音频，可在 `channels/hupu/activity/` 放置 `material-url-map.json` 等，`game/scripts/build-zip.ps1` 会在 staging 包内改写 manifest（与《噬渊回廊》走通逻辑一致）。
## 素材库维护

素材全部在素材库「暗黑回响」（folderId `cedcd2c4-82e6-47b9-af72-c56fd13be043`），共 37 个文件：模型 18、音频 19。

重复上传清理用 `node dedupe-material-library.cjs <folderId> [--prepare]`：不带 `--prepare` 只统计，「不在 `activity/material-resolved.json` 里」的一律视为多余副本；带 `--prepare` 生成删除计划，脚本不会自己删，必须把清单和风险提示给到人，拿到「确认删除」后再跑 `material-library.mjs delete '{"planId":"...","confirmation":"确认删除"}'`。删除的素材 30 天内在素材库「最近删除」可恢复。
