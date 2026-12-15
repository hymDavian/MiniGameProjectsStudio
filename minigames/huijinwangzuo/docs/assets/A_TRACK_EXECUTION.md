# A 轨执行报告（存量接线 · 零 Tap 积分）

> 版本：v1 · 2026-11-27 · 对应 [`ART_EXECUTION_SPEC.md`](ART_EXECUTION_SPEC.md) §2
> 执行方式：主理人代理执行（当前会话无成员派单能力）；**未安装环境、未调用任何生图/生成接口、未提交代码**
> 评审强度：full；门控判定 PASS / CONCERNS / FAIL

---

## 0. 总判定：**CONCERNS**（静态全部通过，实机待验）

| 门 | 判定 | 阻塞 / 待复评项 |
|---|---|---|
| A1 · BGM 接入 | **CONCERNS** | 代码与资源路径静态验证通过；"本地预览三场景听到且循环正常"需用户实机确认 |
| A2 · 敌人存量启用 | **CONCERNS** | R1 红线已焊死；但当前会话无 Maker `create_3d_asset` 工具，9 个敌人的 `.mdl` 仍为空，未实际启用 |
| A3 · NPC 2D 复用 | **PASS**（静态） | 说话人覆盖 28/28；图片观感需随实机预览一并复评 |

按 full 评审规则，CONCERNS 不阻断，但必须登记并复评；**不得据此宣称进入"视觉打磨"阶段**。

---

## 1. 改动清单（6 个文件，均可用 git 回退）

| 文件 | 改动 |
|---|---|
| `scripts/Game/App/Sound.lua` | 新增 `Sound.PlayBgm(path, opts)` / `Sound.StopBgm()`：独立常驻 `SoundSource` + `SOUND_MUSIC`，`sound.looped=true`，gain 默认 0.6；pending 机制解决首次战斗 Scene 未创建的时序；Scene 更换自动续播；全程 `pcall` 静默降级 |
| `scripts/Game/App/AppState.lua` | Title / Meta → `LegacyArt.Audio.menu`；EnterBattle → `.battle` |
| `scripts/Game/App/LevelRunner.lua` | 崩塌倒计时归零切 `.dungeon` BGM |
| `scripts/Game/Data/LegacyArt.lua` | `LegacyArt.Audio` 补 `battle` 键，注释更新为"已接入" |
| `scripts/Game/Data/LegacyModels.lua` | **R1 焊死**：`HeroMap = {}`、`ForHero()` 恒返回 nil；删除 4 个 `hero_*` 条目；新增 9 个敌人条目（FBX 路径已验证存在）；已导入的骑士 `.mdl` 改键为 `npc_knight` |
| `scripts/Game/Data/Art.lua` | `Art.Models` 清空（移除指向存量骑士 `.mdl` 的主角登记）；`Art.Speakers` 补 `俘虏` / `年轻的缄默` / `铁匠` 三条 |

---

## 2. A1 · BGM 接入：CONCERNS

### 实现要点

- 依据 `engine-docs/api/audio.md` §循环/BGM：BGM 必须是长期持有的独立 `SoundSource`、类型 `SOUND_MUSIC`、循环属性设在 `Sound` 资源上；不能复用 `SoundPlayer` 的 voice 池。
- 三首存量 OGG 资源已验证存在：`bgm_menu_loop` / `bgm_instrumental_main` / `bgm_dungeon_ambient`。
- **时序坑**：Scene 只在 `LevelRunner` 首次启动时创建，而 `EnterTitle`/`EnterBattle` 在此之前调用。用 `pendingBgm_` 记住最后一次请求，`Sound.Init` 拿到 Scene 后补播。
- **重开坑**：重开关卡会换 Scene，旧 `SoundSource` 失效；Init 检测到更换时把当前曲目转入 pending 续播。
- 音量：source gain 0.6，master `SOUND_MUSIC` 仍由设置面板 `onApplyAudio` 控制，两者相乘。

### 已知限制

- **冷启动 Title/Meta 无 BGM**：无 Scene 就没有挂载 `SoundSource` 的节点，属引擎架构限制。首次进入战斗后 Scene 常驻，回廊/Title 才有 BGM。若需要冷启动标题音乐，须另建独立 BGM Scene（未验证，不建议现在做）。
- 崩塌 BGM 触发点是"倒计时归零"瞬间，随后立即进入结算；停留时间可能很短。触发时机是否改成"最后 30 秒告急"需设计确认。

### 复评条件

在 Maker 本地预览走一遍：Title → 回廊 → 战斗 → 崩塌归零，确认对应曲目响起且循环。**PASS 后 A1 方可转正式 PASS。**

---

## 3. A2 · 敌人存量启用：CONCERNS

### 已完成的 R1 合规（关键）

| 检查 | 结果 |
|---|---|
| `LegacyModels.HeroMap` 为空 | ✅ |
| `LegacyModels.ForHero()` 恒返回 nil（即使 HeroMap 被误填也无效） | ✅ |
| `LegacyModels.ById` 无 `hero_*` 键 | ✅ |
| `Art.Models` 不含存量 `.mdl` 路径 | ✅ |
| 主角实际回退到 `CharacterView.MODEL`（`uuid://EcfK-…`） | ✅ |
| 10 个 FBX 存量路径全部存在 | ✅ |

**发现并拆掉一颗定时炸弹**：原 `Art.Models.hero_knight` 指向已导入的存量骑士 `.mdl`，且 `HeroMap` 指向 4 名主角——虽然当时 `LegacyModels.enabled=false` 未生效，但只要总开关被打开，玩家主角就会误用存量模型，直接违反你的红线。现在两条路径都已封死；骑士 `.mdl` 改键为 `npc_knight`，只作 NPC 候选。

### 未完成部分

- 当前会话没有 Maker `create_3d_asset` 工具，`.cli/urhox-project-tools.pyz` 只有包管理命令，**无法把 GLB/FBX 转成 `.mdl`**。
- 9 个敌人条目的 `mdl` 全部留空，`Get()` 会跳过它们；`CharacterView` 的 `legacyKey` 入口目前也没有调用方传入。
- 因此敌人 3D 模型**未实际启用**，A2 质量门的"站立正常/材质非白模/动画可播"无法验证。

### 解锁条件

需要在有 Maker MCP 的环境里先导入 `enemy_skeleton` 单件，验证通过后再批量导入与接线。

---

## 4. A3 · NPC 2D 复用：PASS（静态）

- 实测剧情说话人去重 **28 名**；`Art.Speakers` 27 条 + `Art.HeroSpeakerNames` 6 条，原覆盖 25/28（89.3%），已过 80% 门槛。
- 补齐 3 条零积分漏网：`俘虏` → 民兵图、`年轻的缄默` → 缄默图、`铁匠` → 民兵队长图。现覆盖 **28/28 = 100%**，无首字占位。
- `Art.lua` 引用的 201 张图片路径全部存在，无断链。
- 未使用《暗黑回响》风格图覆盖主批次图——现有复用图风格更统一，换图反而可能造成割裂。

---

## 5. 质量门汇总与下一步

```
B0 FAIL（环境未装，已单独报告）
  └─ A1 CONCERNS ─→ A2 CONCERNS ─→ A3 PASS
                                      ↓
                         B1/B2/B3 仍受 B0 阻断
```

**待你做的两件事**：

1. **本地预览听测 A1**（Title/Meta/Battle/崩塌四段），听完告诉我 PASS 还是有问题。
2. **A2 需要 Maker 环境**：请确认在哪个会话里能调用 Maker 的 `create_3d_asset`，我再继续单件导入验证。

**Tap 积分消耗**：0。本轮未生成任何图片、模型或音频。

---

*报告版本 v1.0 · 2026-11-27 · 所有改动未提交，可用 git 逐文件回退*
