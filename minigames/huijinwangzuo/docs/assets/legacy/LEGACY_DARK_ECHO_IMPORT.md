# 暗黑回响模型 → UrhoX `.mdl`（更正版）

> **更正**：Maker 控制台 **没有**「上传 FBX → 自动转 .mdl」入口。  
> 你截图里的 **「构建与测试」** 只做本地预览 / 远端构建 / 二维码，**不负责模型导入**。

## 控制台各页签能做什么

| 顶栏 | 用途 | 能否导入 FBX |
|---|---|---|
| **构建与测试** | 本地预览、构建、日志 | ❌ |
| **蓝图画布** | 生图 / 识图 / **AI 生成 3D 模型卡**（Tripo 流程） | ❌ 不是拖 FBX |
| **UI 编辑器** | `assets/ui/*.ui.json` | ❌ |
| **项目 / 其他** | 配置、项目检查、UI 动效 | ❌ |

3D 官方路径在 **蓝图画布 → 角色/模型类模板或模型卡**：用**参考图**走 `create_3d_asset` 同类流程，生成结果落到 `assets/model/`（与现有灰烬民兵一样）。

## 推荐路径（按成本）

### A. 复用已迁入的 GLB（省 Maker 生模积分）

暗黑回响 GLB 已在 `assets/import/dark_echo/models/`，且与 Tripo 骨骼兼容（`Root`/`Hip`/…）。

**在 Cursor 对话中**让 AI 调用 Maker MCP **`create_3d_asset`**，并说明「用本地 GLB / 已有 Tripo 资产做 post_process / 交付」——需按当次工具 schema 传参（`action`、`target_dir` 等）。  
若远端不支持「本地 GLB 直传」，走 **B** 或 **C**。

### B. 蓝图画布重新生成（扣积分，最省心）

1. 控制台顶栏打开 **蓝图画布**。
2. 添加带 **3D / 角色 / 模型** 的模板或模型卡（与文档 `MAKER_CONSOLE.md` 中 model 卡一致）。
3. 参考图用本项目已有图，例如：  
   `assets/image/legacy/hero/portrait_sorceress.png`  
   或 `Art.lua` 里的 `art_hero_knight_*.png`。
4. 生成确认后，在 `assets/model/` 下找到 `.mdl`，填入 `LegacyModels.lua`。

### C. 仅静态占位（不推荐主角）

`.cli/blend_to_urhox.py` 可导出**无骨骼**网格，不适合战斗角色蒙皮动画。

## 导入后接入代码

1. 将 **Model 资源路径** 写入 `scripts/Game/Data/LegacyModels.lua` 对应项的 `mdl`。
2. 该项 `enabled = true`，全局 `LegacyModels.enabled = true`。
3. `generate_resource_meta` 补 `.meta`（若构建未自动生成）。
4. 可选：在 `scripts/Game/Data/Art.lua` 的 `Art.Models` 登记同一路径，便于清单检索。
5. 本地预览：`taptap-maker preview validate --target-dir <项目>`（见 `run-lua-validate` skill）。

### 已完成示例：`hero_knight`（2026-11-26）

| 项 | 值 |
|---|---|
| MCP 参考图 | `assets/image/ref/mcp_hero_knight_reference_1k.png`（须放在 `assets/image/` 下供代理识别） |
| 流程 | `create_3d_asset` → balanced → `post_process` rig（biped） |
| asset_id | `d45ebc9fceeb4e419d44e08fd940796b` |
| rig `.mdl` | `model/d45ebc9fceeb4e419d44e08fd940796b/Meshes/rig-1-7becc17b-24bf-4adf-9bdb-960bc2910d56.mdl` |
| 材质 | `Materials/M0/ToonSimple.xml`（`LegacyModels` + `CharacterView.Create`） |

默认局外英雄为 **灰烬骑士**（`Data.DEFAULT_HERO = hero_knight`），进战斗会走上述 rig。

## 骨骼说明

- 暗黑回响：**Root / Hip / L_Thigh**（程序化 `CharacterView` 当前写的是 **Bip001**）。
- 有蒙皮的 `.mdl` 应优先播 **动画剪辑**（idle/walk/attack）；仅靠 Bip001 程序化不会驱动 Tripo 骨架。

## 本地预备文件（仍可当参考图来源）

- FBX：`assets/import/dark_echo/fbx/`（Blender 导出，非控制台导入用）
- 清单：`docs/assets/legacy/LEGACY_DARK_ECHO_MANIFEST.json` → `glb_pipeline`