# 叙事设计优化优先级（多故事剧本语境）

> 版本：**v0.6**（2026-11-27，叙事层收档）
> 状态：**🧊 冻结 / 收档** — 批次 A（P1+P4）、批次 B（P2+P3）已完成并归档；**P5 追问、批次 C 及以后不做**（除非用户明确要求重开叙事层）
> 归档：[2026-11-27-narrative-layer-closed.md](../archive/milestones/2026-11-27-narrative-layer-closed.md) · [2026-11-27-narrative-systems-ui-map.md](../archive/milestones/2026-11-27-narrative-systems-ui-map.md) · 实况入口：[STATUS.md](../STATUS.md)
> 批次 A 改动：`LevelRunner.lua`、`BattleHud.lua`、`BattleScreen.lua`、`M01.lua`、`M05.lua`、`SeasonCoda.lua`
> 批次 B 改动：新增 `CastRoster.lua`、`CastFate.lua`；改 `LevelRunner.lua`、`BattleView.lua`、`BattleHud.lua`、`BattleScreen.lua`、`QuestCard.lua`、`M01.lua`–`M07.lua`、`M09.lua`
> 关联：`docs/campaign/NARRATIVE_PLAYER_ONBOARDING.md`、`docs/campaign/CINEMATIC_TIMELINE_SYSTEM.md`、`scripts/Game/Data/M01.lua`–`M10.lua`、`scripts/Game/Data/SeasonCoda.lua`
> 依据：`gamedesignbase` 技能库中 10 份叙事相关技能（见 §2）；公开市场候选 5 个（见 §2.2）

---

## 0. 收档声明（2026-11-27）

- **范围**：本文档所述叙事**设计与优化**工作结束；**不改** M01–M10 既定台词/地图数据，除非用户单独点改。
- **已完成**：批次 A（P1+P4）、批次 B（P2+P3）。
- **不做**：P5「追问」、批次 C 及以后条目；`CINEMATIC_TIMELINE_SYSTEM` 等提案规格保持只读，不排期。
- **重开条件**：用户明确说「继续叙事层」或指定 reopen 某 P 项。

---

## 1. 前提：本作是多故事剧本

这是后面所有判断的地基，先写死：

| 事实 | 本次确认的口径 |
|---|---|
| 首发故事 | 「余烬回廊」，M01–M10 + 坐/砸/重燃三条终局 |
| 后续故事 | 独立剧本；**不一定**与首发故事同一世界观 |
| 时间关系 | 多次迭代后可能回写本故事的世界观；**可能前传，不是续集** |
| 对叙事的约束 | 每一季必须**自己站得住**；结局不预告、不依赖另一剧本；跨剧本关系放在数据层，不放进台词 |

### 1.1 由此推翻的旧判断

上一版优化清单把「SeasonCoda 写了『下一季』」归为"留续集悬念"问题，建议二选一（改成收束 / 确认是系列）。**这个二选一不成立**：既然后续剧本可能前传、可能异世界观，本季就不是"系列的第一部"，"下一季"这个词本身就是错误的时间指向。

新口径：**不管未来写什么，本季结局都只对本季负责**。

---

## 2. 技能依据

### 2.1 已加载（本地 `gamedesignbase` 技能库）

| 技能 | 用在哪一项 |
|---|---|
| `narrative-tension-design` | P2 戏剧紧张 vs 玩法紧张 |
| `consequence-transparency-design` | P1 延期后果透明度 |
| `non-interactive-narrative-interruption` | 已达标项：跳过机制 |
| `narrative-pacing-strategy` | P3 张弛节奏 |
| `narrative-design-pitfalls` | P4 结局自洽 |
| `narrative-granularity-analysis` | P3 叙事间隔尺度 |
| `game-mechanics-affecting-narrative` | P5 对话系统深度 |
| `story-engine-trigger-interaction` | 触发器协议（现状核对） |
| `game-narrative-integration-patterns` | 故事引擎架构（现状核对） |
| `crpg-design` | P5 CRPG 交互广度 |

### 2.2 市场候选（**未安装**）

| display_name | 相关性 |
|---|---|
| GameSkill 剧情与分支对话 | 最对口：可产出节点/选项 JSON、变量与结局表、分支验收记录，补当前"线性台词、缺分支验收"的短板 |
| 游戏开发 | 大而全，覆盖叙事设计 |
| 游戏设计 | GDD 向，适合系统规格 |
| 角色对白台本生成｜多角色分轨 | 适合后续配音/分轨 |
| 叙事转译 | 把叙事文本转影视读本；与当前需求弱相关 |

安装需用户明确同意，本轮未安装。

---

## 3. 已达标项（不再动）

| 项 | 证据 |
|---|---|
| **非交互叙事可跳过** | `DialogueBar.lua:78-87` 跳过按钮走 `onLongPressEnd`，长按 0.5s 防误触；`:22,148-165` 自动模式打字期间不推进、打完停 2.5s；`LevelCommands.lua:169-176` 跳过时 `Stop()` 后补 `RunFinish()`（注释：否则取烬后的胜利会被跳过吃掉）；`ResultScreen.lua:4-7` 结算演出全部可跳过且不影响奖励入账 |
| 口吻一致性 | 已完成：清元叙述、旁白"你"、同说话人合并打字机、NPC 初见问候 |
| 触发器协议 | `TriggerSystem.lua` 六种 `on` 条件 + `Fire()` + `t_collapse_` 优先判定，符合 `story-engine-trigger-interaction` 的级别二 |

> 记录原因：上一版清单曾把"缺跳过键"列为第 1 优先级，是未核对 UI 层的误判，已永久划掉。

---

## 4. 修正后的优先级

| # | 缺口 | 关键证据 | 改法 | 改动面 |
|---|---|---|---|---|
| **P1** | 延期后果不透明 | M01 救 3 人、M05 全取/半取、M07 难民、M09 毁残骸都汇入 `perfect_route` 门闩，但**当场选择 UI 不提示** | 在选择 UI 加一句轻量后果提示；**不写进旁白**（上轮刚清掉"策划解释规则"的口吻） | 小 |
| **P2** | 戏剧紧张缺载体 | 十章都是"倒计时 + 取火"＝玩法紧张；"三十七个人"是戏剧紧张，但只活在前厅/终局的台词里，前九章没有持续可见的牵挂对象 | 命运追踪：书页/HUD 一行显示"还没撤离的人：提姆／萤／……"，按 `campaign.carry` 的 flag 拼名字。救人从 `+1 flag` 变成具体名字的去留 | 中 |
| **P3** | 十章零喘息 | M01–M10 每章高压崩塌；M08 是唯一低战斗章但仍是纯独白 | M02→M03、M06→M07 插 30–60s「炉边静场」：无战斗，已获救 NPC 按 `carry` 说一句现状。同时兑现 P1/P2 的选择回报 | 中 |
| **P4** | 结局时间指向错误 | `SeasonCoda.lua:23` sit 末句「下一季若还有人被推进记忆，至少这口炉是亮的。」——把本季结局挂到了一个可能不存在、也可能是前传的"下一季"上 | 改成自洽收束；全局扫"下一季／后来／续集／之后会"等时间方向词。跨剧本接口放数据层 | 小 |
| **P5** | 对话只有线性独白 | `Dialogs` 是 `lines` 数组；商人／法师／首领只能听不能问，缺 `game-mechanics-affecting-narrative` 所说的"说话方式标记"与"追问" | 给 2–3 个关键 NPC 加"追问"选项，复用现有 `Interact` choice 机制；不上完整对话树 | 中高 |

### 4.1 P1 后果透明度（技能：`consequence-transparency-design`）

- 技能要求：决定影响是**延期**的，必须提供相当多的信息；禁止把重大结果绑在看似微小的决定上。
- 现状缺口：玩家在 M01 选"救不救"时，并不知道这会影响 M10 的终局门闩。
- 改法：在 `rescueChoice` / M05 全取·半取·不取 / M09 毁残骸的选项 UI 上，各加一句短提示，例如「这个选择会跟着你走到王座厅」。只提示"有后果"，不剧透"什么后果"。
- 红线：**提示待在 UI 层**。我们上一轮刚清掉"契约里没写""守炉人没说"这类跳出画面的解说，写回旁白等于前功尽弃。
- 技能另一条硬约束：一个故事里的目标替换/欺骗不要超过 3–4 次。

**已实施（批次 A）**：

| 文件 | 改动 |
|---|---|
| `BattleScreen.lua:324-340` | `ShowActionSheet` 读取 `sheetOpts.hint`，在选项上方渲染一行弱色提示（无文案时不占位） |
| `BattleHud.lua:314` | `sheetOpts` 注解加 `hint` 字段，透传不变 |
| `LevelRunner.lua:95-96,362,382,551-557` | 定义两条 UI 专用提示文案；救援面板本局**只显示一次**（`rescueHintShown_`，`ResetState` 清零），多分支面板读交互物 `consequenceHint`；无 `choices` 的普通多行为面板不显示 |
| `M01.lua:102` | `InteractableDef` 补 `consequenceHint` 字段注解 |
| `M05.lua:172` | 首领三分支挂具体提示「这一握怎么分，回廊那头会问起。」 |

提示文案只点明"有后果、会延期结算"，不剧透具体是什么。**M09 停手是单个 lever（`dialogBeforeTrigger` 后直接触发），没有选择面板可挂提示，转入 P2 命运追踪呈现。**

### 4.2 P2 戏剧紧张的载体（技能：`narrative-tension-design`）

- 技能的角色必要性检验：紧张感是否必须依附某个角色的命运？是 → 戏剧紧张；否 → 玩法紧张。
- 现状：M01–M10 的"崩塌倒计时"是玩法紧张（不要求任何角色存在）；它再强也替代不了戏剧紧张，而技能明确指出**戏剧面对随机与重复会消褪**——十章同构的"下潜—取火—撤离"恰恰在消耗它。
- 改法：让已经救下的人以名字形式持续出现。数据已有 `campaign.carry` / `perfectFlags`，缺的是呈现面。
- 注意：呈现文案用第三人称现状描述（"提姆还没到灯塔"），不要写"你救的人"——与上一轮清"你"的口径一致。

**已实施（批次 B）**：

| 文件 | 改动 |
|---|---|
| 新增 `Data/CastRoster.lua` | 10 人名册（`flag` / `name` / `pending` / `saved`）+ 章节顺序 + 两处静场脚本；纯数据 |
| 新增 `Meta/CastFate.lua` | 纯函数：`Line(flags, chapter)` 产出追踪行；`HearthLines()` 按已救 flag 拼静场台词；无存档/UI 依赖 |
| `M01.lua`–`M07.lua` | 23 处救援交互物补 `carryFlag`；M02/M03 复用既有 `ying_rescued`/`captives_saved`/`miners_saved` |
| `M09.lua` | 停手写 `fate_wardens_spared`、击杀写 `fate_wardens_felled`——P1 没有选择面板的缺口在此呈现 |
| `LevelRunner.lua` | `CommitRescue` 与 `FxCtx.setFlag` 写具名 flag 并刷新；`SetupLevel` 恢复时刷新 |
| `BattleView.lua` / `BattleHud.lua` / `BattleScreen.lua` / `QuestCard.lua` | 新增 `castFate` 视图字段；任务卡下方常驻一行弱色追踪，空文案不占位 |

追踪行格式：`到了炉边：提姆、莉亚  还在路上：玛拉`。只显示当前章及之前登场的人，不写第二人称。

### 4.3 P3 十章零喘息（技能：`narrative-pacing-strategy`、`narrative-granularity-analysis`）

- 技能要求：经历威胁后需要休息、治疗、补充食物，才能建立可信度与情感变化；《魔戒》的瑞文戴尔/罗斯洛立安即此功能。
- 现状：整季没有无挑战区，商人摊子是唯一近似安全区，但只做交易。
- 改法：两处 30–60s 炉边静场，无战斗、无倒计时；已获救 NPC 按 `carry` 说一句现状。它同时是 P2 的"回报镜头"。
- 成本主要在场景/演出层；若只想先验证叙事效果，可先用字幕 + 静态背景做最小版本。

**已实施（批次 B，最小版本）**：

- `M02.Meta` / `M06.Meta` 加 `hearthInterlude = true`。
- `TriggerVictory` 在提交战役快照之后、进结算屏之前播静场：首通限定，`paused_ = true` 冻结玩法，`Dialogue.Update` 仍在 `BattleHud.Update` 内推进，跳过走 `onFinish` 补结算；`victoryPending_` 门闩防重复触发，`ResetState` 清理。
- 静场内容由 `CastFate.HearthLines()` 拼：固定开场 → 最多 3 句已救人物现状 → 未到者点名 → 固定收束。全段统一由叙事者讲述（角色不在画面里），因此同说话人合并生效：实测 8 句压成 3 段演出。复用现有对话条，未新增场景或镜头系统。

### 4.4 P4 结局：本季自洽，不替别的剧本写预告（技能：`narrative-design-pitfalls`）

- 技能要求：长游戏结束时解决主要问题；不要故意留悬念；"系列"例外成立的前提是**保证所有部分最后都会讲**。多故事剧本、可能前传、可能异世界观 → 该例外不成立。
- 现状证据：
  - `SeasonCoda.lua:23`：「下一季若还有人被推进记忆，至少这口炉是亮的。」
  - `CampaignBrief.lua` 的 `COVER_REENTRY` 三条已写"这一季的书就此合上"——口径正确，可保留。
- 改法：sit 末句改成不指向未来的收束（例：「我站在这里。炉子是亮的。这就够了。」）；三条余波都过一遍时间方向词。
- 跨剧本接口（**可选，非本轮**）：若以后要让别的剧本引用本季事实，放独立事实表或 `metaFlags`，不要靠结局台词暗示。前传可以引用"某年炉火没灭"这类既成事实，不需要本季预告它。

**已实施（批次 A）**：`SeasonCoda.lua:23` 改为「炉火照常亮。厅里的人各自走开，披风上的烫慢慢退下去。」

扫描判定：全项目 11 处"后来/下一次/下潜"命中中，**只此一处**指向另一季。其余都是本季内叙述——M10:46「那一夜他后来不肯再提」、M10:121「后来，回廊的人说……」是季内时间推进；M08:72「下一次有人喊，我不再停」是记忆回放里缄默的抉择；`CampaignBrief` 的"下一次下潜"在书页 UI，且是"不再有人把你点进"的收束句。**机械清零这些词会破坏本季叙事，故保留。**

### 4.5 P5 对话深度（技能：`game-mechanics-affecting-narrative`、`crpg-design`）

- 技能要求：带脚本的对话系统应有说话方式标记、话题转换、"再告诉我一次"；CRPG 的核心是"以更广的方式与世界交互"。
- 现状：`Dialogs` 纯 `lines` 数组，玩家只能一路点下去。
- 改法：复用 `Interact` 的 choice 机制，给商人/法师/首领各加一个"追问"入口；分支最终汇回主线，避免影响胜利条件。
- 风险：分支一旦引入，需按技能要求遍历验证每个分支的可信度与循环一致性；建议先做单 NPC 样板再铺开。

---

## 5. 实施顺序建议

| 批次 | 内容 | 理由 |
|---|---|---|
| **A（已完成）** | P1 + P4 | 2026-11-27 实施；三重校验全过 + 跨季词/UI 层提示专项检查通过 |
| **B（已完成）** | P2 + P3 | 2026-11-27 实施；命运追踪常驻任务卡，炉边静场在 M02/M06 首通胜利后播；M09 停手在此批呈现 |
| **C（❌ 不做）** | P5 | **收档**：用户停止叙事层开发；追问分支不上线，除非重开 |

---

## 6. 验收方式

沿用现有三份校验脚本（位于 `.tmp/`）：

1. `parse_check.py` — 全项目 Lua 语法解析
2. `check_narrative.py` — 对话/触发器引用闭环、括号配平、重复台词
3. `test_dialogue_merge.py` — 同说话人合并演出行为
4. `test_cast_fate.py` — 命运追踪分栏、章节过滤、静场台词、无"你"/无跨季词（批次 B 新增，14 项）

新增检查项（批次 A 后加）：

- 结局文本中"下一季／后来／续集／之后会"命中数 = 0
- 后果提示只出现在选择 UI，不出现在 `Dialogs` / `subtitle` / `Quest.brief`

**实机必看**：长独白在自动模式下的停留时间（打字 40 字/秒 + 停 2.5s）；炉边静场的节奏是否真的让人放松，而不是又一段要点的字幕。

---

## 7. 批次 B 代码审核（2026-11-27）

> **已迁入归档**：[milestones/2026-11-27-narrative-systems-ui-map.md §5](../archive/milestones/2026-11-27-narrative-systems-ui-map.md)。本页仅保留结论：**语法/引用/命运/静场集成测试通过**；实机长测（静场节奏、窄屏追踪行）仍待做。

---

## 8. 一句话总结

首发故事是一季完整的话：把**选择变成看得见的人**、把**结局收回本季**、把**喘息还给玩家**；至于以后的剧本是前传还是另一个世界，等它写成那天再说，别让这一季的结尾替它欠债。
