# 233乐园 H5（主构建在子游戏根目录）

233 不分渠道副本：在 `minigames/<id>/` 安装 `.233-agent`、维护 `publish.json`，与玩法同仓构建。

## 推荐脚本

子游戏 `package.json` 增加：

```json
"pack:233": "powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/pack-h5.ps1"
```

`pack-h5.ps1` 模板见 `pack-h5.ps1.template`（与 `anheihuixiang` 已走通逻辑一致）。

## 提交

```powershell
cd minigames\<id>
.\.233-agent\233.ps1 check
.\.233-agent\233.ps1 publish .\exports\game-xxx.zip --compatibility-reviewed
```

CLI 成功只表示内容已提交，提审仍在开发者平台作品页人工发起。