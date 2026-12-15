# 美术资产执行规格（美术总监复核版 · full 评审）

> 版本：v1 · 2026-11-27 · 状态：**待执行**
> 决策依据：[`RESOURCE_SAVING_PLAN.md`](RESOURCE_SAVING_PLAN.md) v1.1（已拍板方案①，余额 220 积分，增量采购作废）
> 评审强度：**full**；每阶段质量门给 PASS / CONCERNS / FAIL 判定
> 归属：美术总监（art-director）专业域；主理人负责编排与门控，不替代美术判断
> 外部管线：[`G:\MyProjects\gitee\游戏人间\外部工具\local-3d\README.md`](G:/MyProjects/gitee/游戏人间/外部工具/local-3d/README.md)

---

## 0. 三条不可逾越的红线

| # | 红线 | 落地检查 |
|---|---|---|
| R1 | **《暗黑回响》存量资产禁止用作玩家主角模型**（骑士/法师/游侠/守望者） | `LegacyModels.HeroMap` 必须置空；主角模型只从 `Art.Models` 读取 |
| R2 | **Tap 积分消耗 = 0**（余额 220，不足以支撑任何成批生成） | 任何 `generate_image` / `create_3d_asset` 生图类调用都需主理人书面豁免 |
| R3 | **主角模型必须经"概念图 → 本机重建"管线**，不得纯提示词直出 | 主角交付物必须含概念图源文件 + 本机管线 `review.json` |

---

## 1. 资产分配总表

| 角色类别 | 来源 | 3D 模型 | 2D 头像 | 允许存量 |
|---|---|---|---|---|
| **玩家主角 ×4**（骑士/法师/游侠/守望者） | 本机新建 | WorkBuddy 概念图 → `local-3d` → `.mdl` | 已有立绘 `Art.Heroes` | ❌ 禁止 |
| **敌人 / Boss**（26+） | 存量复用 | `import/dark_echo/models` 14 骨骼模型换色复用 | `Art.Enemies` 已有 | ✅ 允许 |
| **NPC / 随从** | 存量复用 | 无 3D，2D 立绘即可 | `image/legacy/` + `Art.Followers` | ✅ 允许 |
| **场景件 / 机关 / 建筑** | 程序化几何 | 现有管线拼装 | — | ✅ |

---

## 2. 轨道 A：存量接线（零 Tap 积分）

### A1 · BGM 接入（STATUS「BGM 缺」纠正）

**现状**：4 首 BGM OGG 已落盘带 `.meta`，`LegacyArt.Audio` 已登记 menu / dungeon，但 `Sound.lua` 无播放逻辑。

**步骤**：
1. `Sound.lua` 增 `Sound.PlayBgm(path, opts)`，读 `audio/legacy/bgm_*.ogg`，经 `SoundPlayer` 播放并 loop。
2. `AppState` 场景切换处调 BGM 切换：Title/Meta → `bgm_menu_loop`；Battle → `bgm_instrumental_main`；崩塌阶段 → `bgm_dungeon_ambient`。
3. 复用现有 `onApplyAudio(bgm, sfx)` 音量通道，BGM 增益默认 0.6（低于 SFX，避免盖过程序化音效）。
4. 无音频设备时静默降级（沿用 `Sound.Init` 的 `pcall` 模式）。

**质量门 A1**：`PASS` = 本地预览三场景均能听到对应 BGM 且循环正常；`FAIL` = 资源路径找不到或报错。

### A2 · 存量敌人模型启用（受 R1 约束）

**现状**：`LegacyModels.enabled = false` 且每条 `enabled = false`；`HeroMap` 当前指向 4 个英雄——**必须清空**（R1）。

**步骤**：
1. `LegacyModels.lua`：`HeroMap = {}`（禁止主角复用）；`ById` 仅保留敌人/NPC 条目。
2. 按 `LEGACY_DARK_ECHO_MANIFEST.json` 的 `suggested_game_id` 把 14 个骨骼模型映射到敌人：
   - `enemy_treant` ← unit-treant-elder；`enemy_frost_wolf` ← 灰狼；`enemy_void_crawler` ← unit-giant-spider
   - `enemy_ash_brute` ← unit-gargoyle-brute；`enemy_flame_spirit` ← unit-goat-demon
   - `enemy_ash_hound` ← unit-hellhound；`enemy_hunter` ← unit-hooded-archer；`enemy_skeleton` ← monster-skeleton-c1
3. **先只导入 1 个敌人**验证管线：GLB → Maker `create_3d_asset`（参考图/本地资产路径）→ `assets/model/<uuid>/Meshes/*.mdl` → 写 `LegacyModels.ById[enemy].mdl`。
4. 材质统一换 `Materials/M0/ToonSimple.xml`；scale/yaw 按 `ASSET_GAPS.md` §六校正。
5. 有蒙皮的 `.mdl` 优先播动画剪辑（idle/walk/attack），不靠 Bip001 程序化姿态。
6. 验证通过后批量导入其余敌人。

**质量门 A2**：`PASS` = 单个敌人在本地预览站立正常、材质非白模、动画可播；`CONCERNS` = 风格偏差但可接受（换 Toon 后复评）；`FAIL` = 主角被误接存量（违反 R1，立即阻断）。

### A3 · NPC 2D 与程序化替代

**步骤**：按 `ASSET_GAPS.md` §1.4 的说话人表，用 `image/legacy/hero|followers|item|ui` 现成图挂 `Art.Speakers` / `Art.InteractById`；无对应者保持首字占位（不再花钱补图）。

**质量门 A3**：`PASS` = 对话条不再是纯首字占位 ≥ 80%；`FAIL` = 出现错位/风格严重冲突图。

---

## 3. 轨道 B：主角新管线（零 Tap 积分，须先修环境）

### B0 · 环境前置（实测未就绪，必须最先做）

`python3 外部工具/local-3d/local3d.py check` 当前返回失败：
- 缺 3D 运行时 `env3d.json` → `setup_local3d.py deps/source/models/check`
- ComfyUI 未响应 → `local-art/setup_local.py start`
- 15 个 subject 缺提示词定义（属游戏人间项目，需为主角新建 subject）

Blender 4.5.16 已装：`C:\Users\60175\AppData\Local\Programs\Blender\blender-4.5.16-windows-x64\blender.exe`（不在 PATH，需绝对路径）。

**质量门 B0**：`PASS` = `local3d.py check` 全绿 + ComfyUI 在线；`FAIL` = 任一缺失，不得进入 B1。

### B1 · 概念图（WorkBuddy 内生成，R3）

**步骤**：
1. 用 WorkBuddy 图像生成能力，按 `docs/ui/UI_DESIGN.md` §3 视觉 token + 已有 `Art.Heroes` 立绘风格，为 4 名主角各出 1 张**单物体 / 纯白背景 / 无地面无投影 / 正面站姿**概念图（对齐 `local-3d` 参考图口径）。
2. 概念图落 `assets/image/ref/hero_<id>_concept.png`，登记 `.meta`（用 `generate_resource_meta`）。
3. 人工检查：风格与立绘一致、单物体、无多视图污染——不合格重出。

**质量门 B1**：`PASS` = 4 张概念图风格锚点比对通过；`FAIL` = 出现多视图/地面投影/风格偏离。

### B2 · 本机重建 GLB（R3 核心）

**步骤**：
1. 在 `targets3d.json` 追加 4 个主角 target，在 `prompts.local3d.json` 补对应 subject（消除 check 的缺项告警）。
2. 指定外部参考图，跳过 ComfyUI 重出图：
   ```
   python3 外部工具/local-3d/local3d.py generate --batch tapzhizao_heroes \
     --target unit:hero_knight --count 1 \
     --ref-image <绝对路径>/assets/image/ref/hero_knight_concept.png
   ```
3. `local3d.py review --batch tapzhizao_heroes` 看面数/四视图/sha256，人工挑候选。
4. 主角需骨骼动画：`local3d.py anim --input <static.glb> --class normal --target-faces 4500 --actions idle,walk,attack`。
5. `local3d.py apply --batch tapzhizao_heroes` 暂存到 `out/<batch>/apply/`。

**质量门 B2**：`PASS` = 4 个 GLB 过 `glbmeta.py` 契约（面数/高度/顶点属性）+ 四视图可辨认；`CONCERNS` = 背面歧义（单视图限制，人工修）；`FAIL` = 契约失败或风格跑偏。

### B3 · GLB → UrhoX `.mdl` 导入

**现状确认**：Maker 控制台「构建与测试」**不导入 FBX**；官方路径是蓝图画布 / `create_3d_asset`，支持参考图生 3D 并落 `assets/model/`。本机 Blender 4.5.16 可做 GLB→FBX 检视导出（`run_dark_echo_glb_pipeline.py` 已有先例）。

**步骤**（按可行性排序，先试 1 个主角）：
1. **首选**：Maker MCP `create_3d_asset`，传本地 GLB/参考图路径做 post_process（按当次 schema 传 `action`/`target_dir`），落 `.mdl` 到 `assets/model/<uuid>/Meshes/`。
2. **回退**：Blender 4.5.16 打开 GLB → 调整缩放/材质为 Toon → 经 Maker 蓝图模型卡导入。
3. 把 `.mdl` 路径写入 `Art.Models`（**不写 `LegacyModels`**——R1）；`CharacterView.lua` 主角分支读 `Art.Models`。
4. `taptap-maker preview --target-dir` 本地预览，确认主角显示正常。

**质量门 B3**：`PASS` = 4 主角 `.mdl` 在局内显示且动画可播；`FAIL` = 导入链不通（需主理人决策是否临时豁免 R2 用 Tap 积分兜底）。

---

## 4. 阶段汇总与门控顺序

```
B0 环境自检  →(PASS)→  A1 BGM 接线  →(PASS)→  A2 敌人存量（先 1 后批）
                                   ↓
                        A3 NPC 2D 复用  →(PASS)→  B1 概念图 → B2 GLB → B3 .mdl
```

**全量 PASS 条件**：B0/A1/A2/A3/B1/B2/B3 全部 PASS 且 R1/R2/R3 无违例 → 进入"视觉打磨"阶段。
**FAIL 处理**：任一门 FAIL 须修复或用户明确豁免后才能进下一门；CONCERNS 须登记并复评。

---

## 5. 已知风险与缓解

| 风险 | 缓解 |
|---|---|
| 本机 3D 管线环境缺失，安装耗时 | B0 前置；失败则主角延后，先交付轨道 A |
| TripoSR 单视图歧义，背面靠猜 | 概念图走正面站姿 + 人工修四视图；CONCERNS 登记 |
| GLB→.mdl 转换链未在本项目验证 | B3 先试 1 个主角，不通立即上报主理人 |
| 存量敌人 3D 风格与新主角不一致 | 主角 Toon 风格为准，存量敌人换 Toon 材质；必要时换色统一 |
| 220 积分被动消耗 | R2 硬约束；任何生图调用需主理人书面豁免 |

---

## 6. 主理人编排记录

| 阶段 | 任务 | 成员域 | 状态 |
|---|---|---|---|
| Phase 0 | 现状诊断 + 账本盘点 | 主理人 | ✅ 完成 |
| 决策 | 方案① + 主角例外 + 220 积分 | 用户拍板 | ✅ 完成 |
| 规格 | 本执行规格 | art-director（待复核） | 📝 本文件 |
| 执行 | A 轨 / B 轨 | engineering-lead + art-director | ⏸ 待主理人建团派单（当前调度工具缺成员 spawn 能力） |
| 门控 | full 评审 | 主理人 | ⏸ 待执行 |

> 说明：当前会话调度工具仅支持建团队，无成员 spawn 能力。本规格由主理人按编排视角起草，**专业结论以美术总监复核为准**；执行前需确认工具能力或由用户直接授权主理人代理执行。

---

*文档版本 v1.0 · 2026-11-27 · 状态：待执行 · 所有门控未开始*
