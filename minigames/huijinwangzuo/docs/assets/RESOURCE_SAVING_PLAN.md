# 资源产出节省方案（存量优先 · 已拍板方案①）

> 版本：v1.1 · 2026-11-27 · **已拍板：方案① 存量极限**
> 归属：美术总监（art-director）专业域；主理人仅做存量盘点与编排
> 决策记录：积分余额修正为 **220**（非 2,345）；增量采购途径**作废**；存量资产**可商用但禁用作玩家主角模型**，主角须按已有立绘风格重新生成；评审强度 **full**
> 执行规格：[ART_EXECUTION_SPEC.md](ART_EXECUTION_SPEC.md)
> 事实来源：[`ASSET_GAPS.md`](ASSET_GAPS.md) · [`LEGACY_DARK_ECHO_MANIFEST.json`](legacy/LEGACY_DARK_ECHO_MANIFEST.json) · [`LegacyArt.lua`](../../scripts/Game/Data/LegacyArt.lua) · [`LegacyModels.lua`](../../scripts/Game/Data/LegacyModels.lua) · [`Sound.lua`](../../scripts/Game/App/Sound.lua) · [`STATUS.md`](../STATUS.md)

---

## 0. 一句话结论

**别急着生成——盘上已有约 5,000+ 积分等值的存量资产处于"已落盘、未接线"状态。** 省钱的第一杠杆不是"少生成几张"，而是**先把存量接进游戏**。已拍板方案①：零积分接线 + 程序化替代；**玩家主角例外**，用 WorkBuddy 概念图 + 本机管线自制，不消耗 Tap 积分。

---

## 1. 账本基线（积分已按用户口径修正）

| 项 | 数值 |
|---|---|
| **当前余额（修正后）** | **220 积分** |
| ~~原估余额~~ | ~~2,345~~（作废：来源为旧记录，用户确认实际 220） |
| 已生成 2D | 165 张 / ≈ 2,310 积分（沉没成本，不用再花） |
| 2D 单张 | 14 积分 |
| 3D 模型 | 110（fast = balanced 同价） |
| 3D 骨骼 rig | 25 / 角色 |
| 程序化几何 / 特效 / 音效 | **0 积分** |
| 增量采购途径 | **❌ 作废**（220 积分不足以支撑任何成批生成；B/C 档均不可行） |
| 主角模型途径 | WorkBuddy 概念图 + 本机 `local-3d` 管线（**不消耗 Tap 积分**） |

> **账本含义**：220 积分连 2 个角色 rig（2×135=270）都不够。因此唯一可行路线就是方案①：存量接线 + 程序化替代 + 主角走本机管线。

---

## 2. 存量盘点：被漏算的"免费弹药"

### 2.1 3D 模型 —— 最大杠杆

`assets/import/dark_echo/` 下 **23 个 GLB + 23 个 FBX（已转好、带 `.meta`）**，其中 **14 个带骨骼**，多个自带 `attack / idle / walk` 动画；manifest 已写好 `suggested_game_id` 映射：

| 存量模型 | 建议 game id | 骨骼 | 动作 |
|---|---|---|---|
| 金甲持盾骑士 | `hero_knight` | 41 | 4 |
| 持杖白发女法师 | `hero_mage` | 41 | 4 |
| 持斧野蛮人战士 | `hero_ranger` | 41 | 4 |
| 持杖女法师 | `hero_warden` | 41 | 4 |
| unit-treant-elder | `enemy_treant` | 22 | 3 |
| 灰狼 | `enemy_frost_wolf` | 32 | 3 |
| unit-giant-spider | `enemy_void_crawler` | 23 | 3 |
| unit-gargoyle-brute | `enemy_ash_brute` | 22 | 3 |
| unit-goat-demon | `enemy_flame_spirit` | 22 | 3 |
| unit-hellhound | `enemy_ash_hound` | 23 | 3 |
| unit-hooded-archer | `enemy_hunter` | 22 | 3 |
| monster-skeleton-c1 | `enemy_skeleton` | 22 | 3 |
| 5 × base-* | 待定 | 41 | 0 |

**关键状态**：`LegacyModels.enabled = false` 且每个条目 `enabled = false` —— **全关着**。唯一已导入为 `.mdl` 的 `hero_knight`（`model/d45ebc9…/Meshes/rig-1-….mdl`，1.2MB，41 骨骼）也已"局内已关，保路径备查"。

> 含义：原 A 档预算里的 4 英雄 + 6 敌人 = **1,350 积分**，存量模型已能覆盖大部分。真正成本是**导入 + 接线工时**，不是生成积分。

### 2.2 音频 —— STATUS 结论已过时

`assets/audio/legacy/` 有 **4 首 BGM**（menu_loop / instrumental_main / instrumental_alt / dungeon_ambient）+ **17 个 SFX / 语音**，全部带 `.meta` 落盘。

`LegacyArt.Audio` 已登记 `menu` / `dungeon` 两条路径，但注释写明"**接入 Sound 层前仅登记路径**"；`Sound.lua` 目前只有程序化合成音效，**没有任何 BGM 播放逻辑**。

> 含义：STATUS §五"BGM 资源仍缺"应更正为"**BGM 存量已备齐，缺的是播放接线**"。补齐成本 ≈ 0 积分，纯代码。

### 2.3 2D 图片 —— 存量充足，缺口可复用压缩

- 主批次 165 张已全部登记 `Art.lua`。
- 《暗黑回响》迁入 **121 语义化图 + 32 附加图**：含 4 职业 portrait / avatar / figure、16 技能、33 符文、6 宝石、13 底材、8 词缀、11 暗金、14 UI 九宫。
- `ASSET_GAPS.md` §1.4 列出的 NPC 说话人 27 名 / 交互物缺口，其中**相当比例可直接复用**存量英雄头像、随从图、Boss 图、物品图，无需新生成。

---

## 3. 三层省钱策略（按 ROI 排序）

### 第一层：先接线，零积分

| 动作 | 成本 | 收益 |
|---|---|---|
| BGM 接入 Sound 层（menu / battle / dungeon 分场景） | 0 | 直接消掉"BGM 缺"阻塞项 |
| `LegacyModels.enabled = true` + 逐条开 `enabled` | 0 | 解锁 4 英雄 + 8 敌人的正式模型 |
| 存量 GLB/FBX 经 Maker MCP 导入为 `.mdl`（未导入项） | 0 积分 / 有工时 | 补齐模型资源 |
| 存量英雄/随从/Boss 2D 图挂到 `Art.Speakers` / `Art.InteractById` | 0 | 消掉大部分 NPC 对话首字占位 |

### 第二层：程序化替代，零积分

| 动作 | 成本 | 省下 |
|---|---|---|
| 装饰 / 建筑 / 可破坏 / 机关 31 件程序化几何拼装 | 0 | **3,740 积分**（ASSET_GAPS 已确认） |
| 26 种敌人换色复用 6–10 个代表模型 | 0 | 约 16 个角色模型 ≈ 2,000+ 积分 |
| 粒子特效 / 镜头特效 / 可破坏表现 | 0 | 已在 ASSET_GAPS §三列为 0 积分 |
| 程序化音效（现有 Sound 路线） | 0 | 20–30 条 AI 音效 |

### 第三层（已作废）：增量采购

> **用户已确认实际余额 220 积分，此途径作废**。220 不足以支撑任何成批生成（2 个角色 rig 即需 270）。
> 原计划的 NPC 头像 6–10 张（84–140）、交互图标 4–6 张（56–84）一律改为：
> **优先复用存量 2D 图**（121 语义图 + 32 附加图 + 4 职业 portrait）+ **程序化绘制**。
> 唯一例外是玩家主角模型——走本机管线自制，零 Tap 积分。

| 原缺口 | 原成本 | 作废后替代 |
|---|---|---|
| NPC 说话人头像 6–10 张 | 84–140 | 复用 `image/legacy/` 英雄/随从/Boss 图；确无对应者用首字占位 |
| 交互物图标 4–6 张 | 56–84 | 复用存量 UI 九宫 / 物品图 / 程序化几何 |
| high_quality 英雄测价 | — | 作废；主角改走本机 `local-3d` 管线 |

---

## 4. 已拍板：方案① 存量极限 + 主角例外

| 域 | 内容 | Tap 积分 | 状态 |
|---|---|---|---|
| **① 存量极限（主线）** | BGM 接线 + 存量模型启用 + 程序化替代 + 2D 复用 | **0** | ✅ 已拍板 |
| **主角例外** | 4 名玩家英雄按已有立绘风格重生成：WorkBuddy 出概念图 → 本机 `local-3d` 转 GLB → Maker/UrhoX 转 `.mdl` | **0** | ✅ 已拍板 |
| ~~② 存量 + 精修~~ | 增量采购 140–300 | — | ❌ 作废（余额不足） |
| ~~③ 原 A 档~~ | 全量重生成 1,350 | — | ❌ 作废 |

**关键边界（用户明确）**：《暗黑回响》存量资产**可商用，但禁止用作本游戏主角模型**——只能用于 NPC、敌人、随从等非玩家自身控制的角色。4 名玩家英雄（骑士 / 法师 / 游侠 / 守望者）**必须**按已有立绘风格重新制作。

详细落地步骤见 [ART_EXECUTION_SPEC.md](ART_EXECUTION_SPEC.md)。

---

## 5. 已知风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| 存量模型是 Tripo PBR 材质，与项目 Toon 风格不统一 | 视觉割裂 | 按 ASSET_GAPS §六换 `Materials/M0/ToonSimple.xml`；先单敌人试点 |
| 存量模型命名是 game id 而非引擎路径，需走 MCP 导入生成 `.mdl` | 工时不确定 | 先只导入 1 个敌人做管线验证，再批量 |
| 动画复用：存量自带 action，项目用程序化骨骼动画 | 可能冲突 | `CharacterView.lua` 先按现有程序化动画跑，存量 action 仅作参考；有蒙皮优先播动画剪辑 |
| **存量资产误用作主角** | 违反用户决策 | `LegacyModels.HeroMap` **必须置空/禁用**；主角走独立 `Art.Models` 表；代码加注释锁定 |
| **本机 3D 管线未就绪** | 主角无法生成 | 实测 `local3d.py check` 失败（缺 env3d.json / ComfyUI）；需先 `setup_local3d.py deps/source/models/check` + 启动 ComfyUI |
| **GLB → .mdl 转换链** | 主角无法进引擎 | 本机 Blender 4.5.16 已装（用户目录，不在 PATH）；GLB→FBX→Maker `create_3d_asset` 或经蓝图画布 |
| BGM 接线后与程序化音效混音 | 音量失衡 | 用现有 `AppState.onApplyAudio` 的 BGM/SFX 双通道调平 |

---

## 6. 决策记录（2026-11-27 已拍板）

1. ✅ 选档：**① 存量极限**（增量途径作废）
2. ✅ 版权：存量资产**确认可商用**，但**禁用作玩家主角模型**
3. ✅ 评审强度：**full**
4. ✅ 授权：编写美术总监复核版执行规格（本文 + `ART_EXECUTION_SPEC.md`）
5. ✅ 积分余额修正为 **220**
6. ✅ 主角生产：WorkBuddy 内生成概念图 → 本机 `local-3d` 管线生成模型（非纯提示词）

---

*文档版本 v1.1 · 2026-11-27 · 状态：已拍板方案①，执行规格见 ART_EXECUTION_SPEC.md*
