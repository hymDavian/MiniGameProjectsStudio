# 《暗黑回响》迁入预留库

> 来源：`C:\Users\60175\Downloads\暗黑回响-源码`  
> 用途：与现行 `Art.lua` **独立**；接入前在 `Art.Legacy` 或专用表登记，避免覆盖战役主批次。

## 目录

| 路径 | 内容 |
|---|---|
| `assets/image/legacy/<类别>/…` | `artAssets.js` 中 121 个语义键；见 `docs/assets/ASSET_NAMING.md` |
| `assets/image/legacy/texture_ref/` | 地牢 / 森林地表参考 |
| `assets/image/legacy/draft/` | 概念草稿等未在 ART 表中的图 |
| `assets/audio/legacy/*.ogg` | BGM / SFX / 商店语音（可读英文名） |
| `assets/import/dark_echo/models/*.glb` | 13 战斗模型 + 10 备用/概念 GLB |
| `assets/import/dark_echo/fbx/*.fbx` | Blender 4.5 批量导出（含动画 bake，**待** Maker/UrhoX 转 `.mdl`） |
| `assets/import/dark_echo/sprites/` | 四职业 2D 序列帧包（Web 用，本作 3D 战斗仅作参考） |

完整映射与引擎相对路径：`docs/assets/legacy/LEGACY_DARK_ECHO_MANIFEST.json`。

## 本地转化工具（2026-11-26 实测）

| 工具 | 状态 | 用途 |
|---|---|---|
| **Python 3.12 + Pillow** | ✅ | WebP→PNG（本次 2D 主路径） |
| **ffmpeg 8.1** | ✅ | WAV/MP3→OGG |
| ImageMagick `magick` | ❌ | — |
| **Blender 4.5.16 LTS** | ✅ | 见下方路径；用于 GLB 检视 / 后续 FBX 导出 |
| Assimp（独立 CLI） | ❌ | — |
| `taptap-maker` CLI（PATH） | ❌ | MCP `generate_resource_meta` 已补 `.meta` |

**Blender 安装路径**（本机）：

```text
C:\Users\60175\AppData\Local\Programs\Blender\blender-4.5.16-windows-x64\blender.exe
```

### GLB 批量检视（不打开 UI）

```text
blender.exe --background --python scripts/tools/blender_inspect_glb.py -- assets/import/dark_echo/models/<name>.glb
```

输出 JSON：`bone_count`、`actions`（动画名）等。

### GLB 批量检视 + FBX 导出（推荐）

```text
python scripts/tools/run_dark_echo_glb_pipeline.py
```

一次处理 `assets/import/dark_echo/models` 下全部 `.glb`：写入 `assets/import/dark_echo/fbx/`，并在 `docs/assets/legacy/LEGACY_DARK_ECHO_MANIFEST.json` 的 `glb_pipeline` 记录骨骼、动画与 `suggested_game_id`（英雄/敌人接入建议）。

**3D**：控制台「构建与测试」无 FBX 导入；见 [LEGACY_DARK_ECHO_IMPORT.md](LEGACY_DARK_ECHO_IMPORT.md)（蓝图画布 / MCP `create_3d_asset`）。

代码：`Game/Data/LegacyArt.lua`（2D/音频路径）+ `Art.Legacy`；`Game/Data/LegacyModels.lua` 默认 **关闭**（MCP 骑士模型白模已搁置）。
剧情对话头像：在 `Art.Speakers` 登记说话人 → `DialogueBar` 读取。

## 重新搬迁

```text
python scripts/tools/migrate_dark_echo_assets.py
```

增量覆盖；不会删除 `Art.lua` 中已登记资源。