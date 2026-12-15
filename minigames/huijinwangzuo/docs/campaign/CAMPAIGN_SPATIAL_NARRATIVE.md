# 战役正式内容设计包 · 空间叙事总纲

> 版本：**v1.0**（2026-11-26）  
> 状态：策划评审稿（**不替代** `CAMPAIGN_01.md` 世界观，**不自动修改** `Data/M*.lua`）  
> 关联：`docs/campaign/CAMPAIGN_01.md` · `docs/campaign/CAMPAIGN_M01_M03_BEATS.md` · `docs/campaign/CAMPAIGN_M04_M10_OUTLINE.md` · `docs/campaign/NARRATIVE_PLAYER_ONBOARDING.md` · `docs/campaign/LEVEL_LAYOUT_PREVIEW.md` · `docs/design/DESIGN_CONTRACTS.md`

---

## §0 战役弧线与情感副线

### 0.1 一句话（玩家动机）

你是**灰烬骑士**，被守炉人推进「下潜」——在崩塌的记忆碎片里取**余烬**，让回廊不至于冻死；每取一走，那片记忆死得更快。你要不要救还在里面的人？

### 0.2 三幕结构

```mermaid
flowchart LR
  subgraph act1 [第一幕_学会取舍_m01_m03]
    m01[m01村庄]
    m02[m02林地]
    m03[m03矿脉]
  end
  subgraph act2 [第二幕_遇见缄默_m04_m07]
    m04[m04白塔]
    m05[m05沙海]
    m06[m06炉心]
    m07[m07裂隙]
  end
  subgraph act3 [第三幕_真相与终局_m08_m10]
    m08[m08记忆海]
    m09[m09前厅]
    m10[m10王座]
  end
  m01 --> m02 --> m03 --> m04 --> m05 --> m06 --> m07 --> m08 --> m09 --> m10
```

| 幕 | 章节 | 情感功能 | 玩家能力成长（局内） |
|---|---|---|---|
| 第一幕 | m01–m03 | 建立「下潜—取烬—崩塌」与第一次道德停顿 | 移动/交互/普攻 → 技能与随从 → 商店、视野、Boss |
| 第二幕 | m04–m07 | 缄默作为「更好的你」登场；取舍有跨章代价 | 遗物/编队/减甲流 → 多阵营 → 防守与天赋 |
| 第三幕 | m08–m10 | 缄默真相、守炉人、王座三选 | 低战斗探索 → 精英连战 → 终局分支 |

### 0.3 情感副线（缄默与「你会不会变成他」）

| 章节 | 回扣方式 | 设计意图 |
|---|---|---|
| m01 | 回廊结算台词（缄默比速度、贬低救人） | 种下反感与自我怀疑 |
| m04 | 缄默清霜狼 + 否定玩家取舍 | 「顶配玩家」不是敌人，是镜像 |
| m05 | 首领遗言 + 女儿线伏笔 | 选择会被人记住 |
| m06 | 与缄默争余烬 | 路线分歧具象为空间争夺 |
| m07 | 女孩按 `m05_choice` 质问 | 跨章 flag 的情感回收 |
| m08 | 年轻缄默与女孩记忆 | 主题答案：不是变坏，是被「正确答案」击碎 |
| m10 | 坐/砸/放手；`perfect_route` 门闩「重燃」 | 玩家定义这一季的句点 |

### 0.4 文档分工

| 文档 | 内容 |
|---|---|
| **本文** | 模板、十章索引、跨章系统、漂移表、验收 SOP |
| [`CAMPAIGN_M01_M03_BEATS.md`](CAMPAIGN_M01_M03_BEATS.md) | m01–m03 空间段 × 节点（竖切可落地规格） |
| [`CAMPAIGN_M04_M10_OUTLINE.md`](CAMPAIGN_M04_M10_OUTLINE.md) | m04–m10 纲要 + 与现行 MapDef 锚点 |

---

## §1 Spatial Beat（空间段）模板

### 1.1 定义

**Spatial Beat** = 玩家在某一**可命名地标**内完成的 **1 个核心交互** + **1 条叙事节拍**，并受明确**空间约束**（走廊、瓶颈、视野、波次区）。

单张剧情图目标：**3–5 个 Beat**，总时长 **8–15 分钟**（m08/m10 可到 18–22 分）。

### 1.2 命名规范

```
beat_<mission>_<地标简写>
```

示例：`beat_m01_village_gate`、`beat_m03_collapse_fork`。

### 1.3 空间段表（每章必填）

| 列 | 含义 |
|---|---|
| **段ID** | 上式 beat id |
| **地名** | 玩家可复述的地标（任务卡/字幕出现） |
| **玩家目标** | 本段必须完成或可选完成的行为 |
| **空间约束** | flatten 走廊 / 陡坡软墙 / fog / zone / 单通道 |
| **叙事节拍** | 本段要传递的一句情感或信息（≤40 字可参考 GDD 11.4） |
| **机制教学/检验** | 本章支柱机制在本段的引入或考试 |
| **时长** | 预计分钟（含战斗） |
| **NODE 列表** | 见 [`CAMPAIGN_M01_M03_BEATS.md`](CAMPAIGN_M01_M03_BEATS.md) |

### 1.4 与 MapDef 的映射（实现时）

| 设计元素 | MapDef 字段 |
|---|---|
| 地标交互 | `Interactables[]` |
| 进入地标字幕/对白 | `Triggers[]` · `onEnterRegion` / `onTimer` |
| 主线推进 | `onPickup` / `Victory` / `questProgress` |
| 道德/完美 | `Hidden[]` · `rescue` · `setFlag` |
| 走廊与软墙 | `Meta.terrainParams`（`seed` / `flatten[]` / 侧翼高差） |
| 跨章台词 | `dialogByFlag` · `setFlag`（见附录 B） |

### 1.5 叙事投放三层（与 onboarding 一致）

开场 **30 秒内** 各出现一次：

1. **世界情境** — `openingDialog` 或首段 `onEnterRegion` 旁白  
2. **委托动机** — `Quest.brief` + 第一个主线标点可见方向  
3. **可选动机** — 一句旁白 + 隐藏 `hint` + 首个可选 NPC 对白挂钩崩塌/余烬  

### 1.6 m01 情绪曲线（评审用示例）

```mermaid
xychart-beta
    title "m01 张力示意（非数值）"
    x-axis ["开场", "村口战", "取石", "崩塌加速", "撤离"]
    y-axis "张力" 0 --> 10
    line [6, 7, 8, 9, 7]
```

---

## §2 十章索引（Spatial Beat 一览）

细表见分册；此处只列 Beat 数量与情感锚点。

| 章 | 名称 | Beat 数 | 空间主轴 | 完美隐藏（MapDef） |
|---|---|---|---|---|
| m01 | 燃尽的村庄 | 6 | 村口走廊 → 村心 → 撤离回头路 | `h_m01_all_children` → `perfect_m01` |
| m02 | 无声的林地 | 6 | 树精林 → 猎人营 → 林心祭坛 | `h_m02_spare_treants` → `perfect_m02` |
| m03 | 深处矿脉 | 7 | 洞口商 → 幽灵带 → 塌方岔路 →  Boss 腔 | `h_m03_ghost_rest` + `h_m03_the_cut` |
| m04 | 白塔最后一夜 | 5 | 塔门 → 层间纵轴 → 霜狼波 → 塔顶 | `h_m04_no_follower_death` |
| m05 | 沙海商队 | 5 | 沙暴走廊 → 幸存者散点 → 女王坑 → 抉择 | `h_m05_all_survivors` + `h_m05_share_all` |
| m06 | 熔炉之心 | 5 | 火山廊 → 三角营地 → 祭司 → 炉心 | `h_m06_save_all_priests` |
| m07 | 回廊裂隙 | 5 | 补给点 → 三区域防守 → 女孩区 → 核 | `h_m07_all_refugees` + `h_m07_hold_all` |
| m08 | 记忆之海 | 4 | 三幕记忆点 → 雪地余烬 → 收束 | `h_m08_the_ember` |
| m09 | 王座前厅 | 4 | 守门 → 精英段 → 停手验证 | `h_m09_spare_wardens` |
| m10 | 灰烬王座 | 4 | 前厅 → 王座 → 三选终局 | 无隐藏（`perfect_route` 解锁第三选） |

---

## 附录 A · 策划 ↔ MapDef 全局漂移表（Drift Register）

> **用途**：评审后逐项关闭；落地优先级建议 **m01→m03 地形与标点** 最先。

### A.1 空间与关卡

| 章 | 策划 / 剧本 | 现行 MapDef | 严重度 | 建议关闭方式 |
|---|---|---|---|---|
| m01 | ASCII 主路：spawn (6,24)→村长→escape (40,40)；边缘小路可全救 | spawn (-20,-20)；escape (-30,-30)；**无** `terrainParams` | **高** | 按 BEATS 文档挪标点 + 多段 flatten |
| m02 | 林缘→营→林心纵轴 | spawn (0,22)；**无** `terrainParams` | **高** | seed + 营—林心走廊 |
| m03 | 洞口口商店—左救生/右主线岔路 | spawn (0,32)；**无** `terrainParams` | **高** | 塌方点 (-22,8) 与 deep_ember 分岔 flatten |
| m04–m10 | 章节化地标 | 已有 `terrainParams` + 部分 region | 中 | 微调标点贴合 Beat，非从零 |

### A.2 叙事与救援

| 章 | 策划 (`CAMPAIGN_01`) | 现行 MapDef | 严重度 | 说明 |
|---|---|---|---|---|
| m01 | 可救 **5** 人；隐藏：**3 孩子** 取舍；全救需绕路 | `rescueTotal=3`；玛拉为老妇；缺 **科尔、小欧**；隐藏 `rescuedMin 3` 未区分 child | **高** | 见 M01_M03 BEATS §m01 差异表 |
| m02 | 可救俘虏 2（计入名单） | 俘虏交互无 `rescue`；`rescueTotal=0` | 中 | 可选：`rescue` + 完美路线扩展（需设计决策） |
| m03 | 可救矿工 3 | 塌方救援有 flag，无 `rescueTotal` | 低 | 叙事已有；统计 UI 可对齐 |
| m04 | 7 难民分三层空间 | 7 个 rescue NPC 坐标已有；层间**竖向**弱 | 中 | region 字幕标「一层/二层/三层」 |
| m05 | 三分支已实现 | `m05_choice` + 奖励缩放已接入 | 低 | 注释「后续剧情」已过时，以 MapDef 为准 |
| m07 | 女孩追问沙海 | `dialogByFlag` 已接 `m05_choice` | 低 | — |
| m08 | 完美全开才见雪地余烬（策划案） | `snow_ember` 始终存在，无 `requiresFlag` | 中 | 可选：`requiresFlag: perfect_route`（TBD-机制） |

### A.3 教学与演出

| 项 | 策划细纲 | 现行 | 说明 |
|---|---|---|---|
| m01 移动/交互教学 | 独立 NODE + 摇杆指示 | 仅 `t_intro_tip` 定时字幕 | 见 BEATS「TBD-演出」 |
| 崩塌可视化 | 地平线收缩演出 | 仅 `collapseTime` 计时 | [`CINEMATIC_TIMELINE_SYSTEM.md`](CINEMATIC_TIMELINE_SYSTEM.md) `game` 轨 / Fog clip |
| 缄默实体登场 | m04 援护战 | 需核对 M04 触发器是否生成缄默单位 | 时间线 `m04_silent_arrival`（同文档 §9） |

### A.4 完美路线口径

- 单图完美：`Quest.IsPerfectEligible()` = 本图 **全部** `Hidden[]` 达成（见 `Game/Battle/Quest.lua`）。  
- m03、m05、m07 各有 **2** 条隐藏，须**同时**完成才写 `perfectFlags`。  
- 全局完美：`PerfectRoute` 要求 m01–m09 各 `SaveManager.IsMissionPerfect`。  
- m10 第三终局选项目前绑定局内 `perfect_route` flag（`LevelRunner` 注入）。

---

## 附录 B · 跨章 Flag 传递链

| Flag | 写入章节 | 读取章节 | 叙事用途 |
|---|---|---|---|
| `saved_all_children` | m01 隐藏完成 | （预留）回廊/成就 | 完美村庄 |
| `spared_treants` | m02 隐藏 | 林母台词分支 | 无树精血迹 |
| `ying_rescued` | m02 救萤 | 局外随从 | 荒原游侠线 |
| `knows_the_cut` | m03 切口 | m06+ 守炉人真相铺垫 | 「崩塌是被切开」 |
| `has_pendant_keepsake` | m03 幽灵祭坛 | m06 说服祭司 | 道具信物 |
| `m05_choice` = all/half/share | m05 首领抉择 | m07 女孩台词；结算倍率 | 道德功过账本 |
| `m05_leader_alive` | m05 share | m10 首领登场（内容预留） | 活人证明 |
| `saw_the_if` | m08 雪地余烬 | m09/m10 台词变体（可扩展） | 「本可以活」 |
| `perfect_m01` … `perfect_m09` | 各章结算 | `SaveManager.perfectFlags` | 章节地图「完美」标记 |
| `perfect_route`（局内） | `PerfectRoute.IsEligible()` | m10 王座第三选 | 成就「有炉火的世界」 |

---

## 附录 C · 完美路线与可救名单（设计口径）

与 `CAMPAIGN_01.md` §5 对齐的**目标体验**（实现以 Hidden + rescue 为准）：

| 章 | 策划可救/完美焦点 | MapDef 隐藏 id |
|---|---|---|
| m01 | 5 人全救 + 孩子线 | `h_m01_all_children`（当前口径与策划不一致，见 A.2） |
| m02 | 不杀树精 | `h_m02_spare_treants` |
| m03 | 幽灵安息 + 切口 | `h_m03_ghost_rest` · `h_m03_the_cut` |
| m04 | 随从无人倒地 | `h_m04_no_follower_death` |
| m05 | 4 幸存者 + 可选「分走所有」 | `h_m05_all_survivors` · `h_m05_share_all` |
| m06 | 祭司团全救 | `h_m06_save_all_priests` |
| m07 | 6 难民 + 三区域全守住 | `h_m07_all_refugees` · `h_m07_hold_all` |
| m08 | 雪地余烬 | `h_m08_the_ember` |
| m09 | 不摧毁守炉残骸（停手） | `h_m09_spare_wardens` |
| m10 | — | 无隐藏 |

---

## 附录 D · 策划验收 SOP（空间 × 叙事）

1. **画主路径**：在章节 ASCII 鸟瞰上连 **spawn → 主线 interact → victory/escape**，折线不得大面积穿越「无 Beat」空地。  
2. **工具对照**（落地后）：  
   ```powershell
   python scripts/tools/level_layout_viewer.py --mission m01_awakening
   ```  
   绿点（spawn）—黄点（主线）—青点（撤离）应落在 flatten 走廊上；紫区为陡坡软墙。  
3. **叙事五 checklist**（摘自 `NARRATIVE_PLAYER_ONBOARDING.md`）：每章勾选 opening / brief / objectives 方位 / 首 rescue 对白 / 隐藏 hint 可行动。  
4. **完美双隐藏章**（m03/m05/m07）：试玩确认结算文案标明「隐藏 x/x」，且 `IsPerfectEligible` 与玩家理解一致。  
5. **跨章**：通关 m05 三种分支各一次，在 m07 核对女孩三版台词。

---

## 附录 E · 后续落地顺序（不含本轮代码）

1. m01 → m02 → m03：`terrainParams` + 标点 + `onEnterRegion` 字幕链。  
2. 每章：**改 MapDef → 导出 PNG → 通读 1 遍 → 对照本文 Drift 关项**。  
3. m01 救援名单与隐藏条件**策划定稿后**再改 Lua（避免半套 5 人半套 3 人）。  
4. 缄默/崩塌演出规格见 [`CINEMATIC_TIMELINE_SYSTEM.md`](CINEMATIC_TIMELINE_SYSTEM.md)；走廊与 Beat 落地可先行，演出用 Phase 1–2 插队。