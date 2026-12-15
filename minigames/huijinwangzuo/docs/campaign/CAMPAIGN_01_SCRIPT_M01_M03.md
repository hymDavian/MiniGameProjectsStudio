# 剧本细纲 · m01～m03

> 关联：`docs/design/GDD.md` v0.4 · `docs/campaign/CAMPAIGN_01.md` v0.3
> 范围：首版三章（m01 燃尽的村庄 / m02 无声的林地 / m03 深处矿脉）
> 用途：可直接转成 `Data/Maps/*.lua` 与 `Data/Dialogs/*.lua`

---

## 0. 本文档的约定

### 0.1 节点格式

每一段剧情是一个 **Node**，格式如下：

```
[NODE_ID]
  触发：何时播放
  表现：镜头 / 音效 / 动画
  台词：逐句列出
  选项：（若有）
  动作：对世界产生的影响（触发器动作）
```

### 0.2 台词标注规则

| 标记 | 含义 |
|---|---|
| `▶` | 旁白（玩家内心独白，无头像） |
| `【骑士】` | 灰烬骑士说话（固定主角） |
| `【缄默】` | 缄默说话 |
| `【萤】` | 荒原游侠说话（m02 起） |
| `【法师】` | 余烬法师说话（m03 起） |
| `……` | 沉默 / 停顿，打字机停 0.8 秒 |
| `（动作）` | 非语音的表演描述 |

### 0.3 剧本编写约束（来自 GDD 11.4）

- 单句 ≤ 40 汉字
- 单节点 ≤ 4 句台词（超过就拆节点）
- 战斗中永不打断操作，只用字幕

---

## 1. m01 · 燃尽的村庄

### 1.1 地图参数

```lua
MAP_M01 = {
  id = "m01_burning_village",
  name = "燃尽的村庄",
  size = { w = 48, h = 48 },          -- 首章小地图，96m × 96m
  fogEnabled = true,
  ambient = "dusk",                    -- 黄昏 LightGroup
  levelCap = 3,
  maxRelicTier = 1,
  levelRange = { 1, 2 },
  collapseTimer = 600,                 -- 崩塌计时 10 分钟
  spawn = { x = 6, z = 24 },
  objectives = {
    main = "obj_get_emberstone",       -- 拿到存火石
  },
  rewards = {
    stardust = 60,
    fragments = { t1 = 3 },
    relicUnlock = { "brittle_focus" }, -- 首通固定给
  },
}
```

### 1.2 地图布局

```
        z=0   ┌──────────────────────────────┐
              │   ▲ 山脊（不可通行）          │
              │                              │
              │   [磨坊]                     │
              │      · 小欧                   │
              │                              │
              │        [谷仓]                │
              │         · 莉亚               │
              │                              │
              │  [村长家]      [民居]        │
              │   · 村长待救    · 玛拉       │
              │                 · 科尔       │
              │                              │
              │  ★出生点     · 提姆          │
              │  (6,24)      · 烬魂×2        │
              │              ○ 撤离点        │
              │                (40,40)       │
        z=48  └──────────────────────────────┘
             x=0                          x=48
```

**关键路径**：出生点 → 村长家（主线）→ 撤离点。
**救援路线**：提姆顺路；莉亚和玛拉要绕；科尔要花 15 秒；小欧在反方向最远处。

### 1.3 剧情节点

---

#### [M01_OPEN] 开场

**触发**：地图加载后 1.5 秒

**表现**：
- 镜头从高空缓缓下降到骑士背后
- 背景音：风声，远处的木头燃烧声
- 黑边滑入 1.2 秒后滑出

**台词**：

```
▶ 这是你第一次下潜。

▶ 守炉人说，村子还有四十分钟。

▶ 你看了看天。

▶ 天在往里塌。

（黑边滑出，镜头落到骑士身后，正式开始）
```

**动作**：
```lua
{ action = "startObjective", id = "obj_get_emberstone" }
{ action = "startCollapseTimer", duration = 600 }
```

---

#### [M01_TUTORIAL_MOVE] 移动教学

**触发**：玩家可以自由移动后 3 秒，且未移动过

**表现**：左下摇杆位置浮现一个半透明的手势指示，2 秒后消失

**台词**：

```
▶ 往前走。

（无对话框，只有字幕条在底部）
```

---

#### [M01_TUTORIAL_INTERACT] 交互教学

**触发**：玩家进入首个可交互物（存火石箱）3m 内

**表现**：右中交互键淡入，目标脚下光圈脉动

**台词**：

```
▶ 按这里。

（指向交互键）
```

**动作**：玩家交互后 → 拾取存火石，触发 [M01_EMBERSTONE_TAKEN]

---

#### [M01_FIRST_BLOOD] 首次战斗

**触发**：玩家接近村口，触发灰兽伏击

**表现**：3 只灰兽从废墟后扑出，屏幕边缘轻微泛红

**台词**：无（战斗中不打断）

**动作**：
```lua
{ action = "spawnUnit", type = "ash_beast", count = 3, aroundPlayer = true, radius = 6 }
```

> **设计注意**：这是玩家第一次战斗。灰兽血量设低（HP 120），确保 3 秒内能杀一只，建立成就感。

---

#### [M01_CHIEF_PINNED] 村长被压

**触发**：玩家接近村长家

**表现**：镜头轻推近，村长躺在倒塌的屋梁下

**台词**：

```
【村长】（虚弱）……你来了。

【村长】存火石在屋里。

【村长】别管我。

【村长】……快去。
```

**动作**：
```lua
{ action = "setFlag", flag = "chief_found", value = true }
```

> **注意**：村长**不可救**。玩家尝试交互只会得到一句「别管我」。这是刻意的第一次无力感。

---

#### [M01_EMBERSTONE_TAKEN] 拿到存火石

**触发**：玩家交互存火石

**表现**：
- 画面短暂变白，然后恢复
- 屏幕上方出现「存火石 +1」
- 远处传来一声低沉的轰鸣

**台词**：

```
▶ 你拿到了。

▶ 就在这一瞬间，天塌得更快了。
```

**动作**：
```lua
{ action = "giveItem", itemId = "emberstone" }
{ action = "setFlag", flag = "emberstone_taken", value = true }
{ action = "fastForwardCollapseTimer", toPercent = 40 }   -- 计时骤降到 40%
{ action = "spawnUnit", type = "villager_refugee", tag = "rescue_target", count = 5 }
{ action = "startObjective", id = "obj_escape" }
```

> **关键设计**：拿到核心物品后崩塌加速。这是全游戏第一次让玩家理解「取余烬 = 加速死亡」。

---

#### [M01_COLLAPSE_VISUAL] 崩塌可视化

**触发**：`emberstone_taken` 后 2 秒

**表现**：
- 地平线开始向内收缩（用一个巨大的半透明吞噬面，从地图边缘推进）
- 天空变成暗红色
- 背景音加入低频嗡鸣

**台词**：

```
▶ 村子剩下的时间，不多了。
```

---

#### [M01_VILLAGERS] 遇见村民

**触发**：玩家靠近任意 `rescue_target`

**表现**：村民跪地或抱头，头顶浮现「救」图标

**台词示例（每个村民不同）**：

```
【提姆】（孩子）……姐姐？

【提姆】我找不到我妈妈了。
```

```
【莉亚】（孩子）别过来！

【莉亚】……你能不能，别丢下我。
```

```
【玛拉】（老妇）我跑不动了。

【玛拉】……你走吧。
```

```
【科尔】（猎人，腿受伤）帮我一把。

【科尔】我还能打。
```

```
【小欧】（孩子，在磨坊）这里！这里！

【小欧】我以为没人会来。
```

**动作**：
```lua
{ action = "escortUnit", unitTag = "rescue_target", toRegion = "escape_point" }
```

---

#### [M01_EMBER_WRAITHS] 撤离走廊 · 烬魂

**触发**：玩家离开村庄主体、沿撤离走廊前进时

**表现**：暗处浮起两团灰白残影，不扑上来，只在远处抬手

**台词**：

```
▶ 那些也是灰兽吗？

▶ ……不。它们不扑上来。
```

**动作**：
```lua
{ action = "spawnUnit", type = "ember_wraith", count = 2, faction = "hostile_b", region = "escape_corridor" }
```

> **设计注意**：烬魂是第二阵营（`hostile_b`）的首批单位，让玩家第一次面对远程魔法攻击；腐化残留物与灰兽互不协助，也不会一起行动。

---

#### [M01_ESCAPE_PROMPT] 撤离提示

**触发**：玩家进入撤离点

**表现**：撤离点出现明显的绿色光柱，交互键变为「撤离」

**台词**：

```
▶ 这里能回去。

▶ 但你回头看了一眼。
```

**动作**：若玩家交互撤离 → [M01_ESCAPE]
若玩家离开撤离点 → 无提示（允许回头救人）

---

#### [M01_ESCAPE] 撤离结算

**触发**：玩家在撤离点交互

**表现**：白光，转场

**台词**：

```
▶ 你走了。

（若救了人）▶ 身后有脚步声。

（若没救人）▶ 身后只有风声。
```

**动作**：
```lua
{ action = "recordRescued", count = "auto" }
{ action = "completeObjective", id = "obj_escape" }
{ action = "endMap", result = "victory" }
```

---

#### [M01_ESCAPE_TIMEOUT] 崩塌吞没

**触发**：崩塌计时归零

**表现**：屏幕被暗红色吞没，所有未撤离单位消失

**台词**：

```
▶ 天合上了。
```

**动作**：
```lua
{ action = "killAllUnrescued" }
{ action = "endMap", result = "victory_with_loss" }
```

> **注意**：即使超时也算通关（玩家已拿到存火石），但未撤离的 NPC 判定为未救。

---

#### [M01_BACK_CORRIDOR] 回廊 · 缄默登场

**触发**：结算界面关闭后，切回回廊场景

**表现**：
- 场景：回廊，昏暗，只有几处火盆
- 缄默站在阴影里，背对玩家
- 镜头缓慢推近

**台词**：

```
【缄默】你去了四十三分钟。

【缄默】比我慢。

（他转过身）

【缄默】不过你带回了三块余烬。

【缄默】……还有两个孩子。
```

**分支**：

若救了 0～1 人：
```
【缄默】孩子不算余烬。

【缄默】下次别带了。
```

若救了 2～3 人：
```
【缄默】孩子不算余烬。

【缄默】……但算了，你活着回来了。
```

若救了 5 人（全救）：
```
【缄默】（沉默两秒）

【缄默】你把所有人都带回来了。

【缄默】……你知道这意味着什么吗。

【缄默】这意味着你少拿了两块余烬。

【缄默】回廊会有人因此冻死。
```

> **这是全剧的第一次道德重击**：救了所有人的玩家，被告知"你害死了别人"。而且他说得对。

**动作**：
```lua
{ action = "unlockRelic", relicId = "brittle_focus" }
{ action = "giveRewards", stardust = 60, fragments = { t1 = 3 } }
{ action = "unlockMission", id = "m02_silent_wood" }
```

---

#### [M01_RESULT] 结算面板

**表现**：结算界面（非对话）

```
┌────────────────────────────────────┐
│  m01 · 燃尽的村庄                   │
│  ─────────────────────────────     │
│  用时            08:42              │
│  救出            3 / 5              │
│  余烬            3                  │
│  ─────────────────────────────     │
│  隐藏目标                          │
│  ✗ 一个都不能少                    │
│    "村里有孩子的笑声。"             │
│  ─────────────────────────────     │
│          [返回回廊]                 │
└────────────────────────────────────┘
```

> **`revealOnResult = true` 在这里生效**：玩家看到「一个都不能少」但没达成，会想知道怎么做。这是重玩动力的来源。

---

### 1.4 m01 触发器清单

```lua
TRIGGERS_M01 = {
  -- 剧情推进
  { id = "t_open",          when = { type = "onMapStart", delay = 1.5 },   actions = { ... } },
  { id = "t_ambush",        when = { type = "onRegionEnter", region = "village_gate" },
                            actions = { { action = "spawnUnit", ... } } },
  { id = "t_chief",         when = { type = "onRegionEnter", region = "chief_house" },
                            actions = { { action = "startDialog", id = "M01_CHIEF_PINNED" } } },
  { id = "t_emberstone",    when = { type = "onActivate", source = "emberstone_chest" },
                            actions = { ... } },

  -- 救援
  { id = "t_rescue_tim",    when = { type = "onActivate", source = "npc_tim" },
                            actions = { { action = "escortUnit", ... } } },
  -- ... 其余村民同理

  -- 逃生
  { id = "t_escape",        when = { type = "onActivate", source = "escape_point" },
                            actions = { { action = "endMap", result = "victory" } } },
  { id = "t_timeout",       when = { type = "onTimer", id = "collapse" },
                            actions = { { action = "endMap", result = "victory_with_loss" } } },
}
```

### 1.5 m01 隐藏目标

```lua
HIDDEN_M01 = {
  {
    id = "h_m01_all_children",
    name = "一个都不能少",
    revealOn = { type = "never" },
    condition = { type = "rescuedCount", filter = { tag = "child" }, min = 3 },
    revealOnResult = true,
    hint = "村里有孩子的笑声。",
    reward = { stardust = 50, fragments = { t1 = 5 } },
    setFlag = "perfect_m01",
  },
}
```

**达成路线**：

| 步骤 | 说明 |
|---|---|
| 1 | 出生后**不要**直接走主路，先向右绕到磨坊救小欧 |
| 2 | 回头救谷仓的莉亚（谷仓在崩塌，需要在 90 秒内到） |
| 3 | 提姆在村口顺路 |
| 4 | 科尔和玛拉**可以放弃**（不是孩子） |

> **注意**：隐藏目标只要求 3 个孩子，不要求全救。但完美结局要求全救 5 人。**这两个条件难度差异巨大**——先给玩家一个"轻量版"的成就感，再引导他们追求全救。

---

## 2. m02 · 无声的林地

### 2.1 地图参数

```lua
MAP_M02 = {
  id = "m02_silent_wood",
  name = "无声的林地",
  size = { w = 56, h = 56 },
  fogEnabled = true,
  ambient = "dusk",
  levelCap = 5,
  maxRelicTier = 1,
  levelRange = { 2, 4 },
  collapseTimer = 720,                 -- 12 分钟
  spawn = { x = 8, z = 28 },
  objectives = {
    main = "obj_reach_heart",          -- 抵达林心
  },
  rewards = {
    stardust = 80,
    fragments = { t1 = 5 },
    relicUnlock = { "forest_whisper" },
    followerUnlock = { "follower_ying" },
  },
}
```

### 2.2 地图布局

```
        z=0   ┌──────────────────────────────┐
              │   [树精林地]（中立区）         │
              │      ♣ ♣ ♣                   │
              │   ♣   ♣   ♣                  │
              │                              │
              │   [猎人营地]                  │
              │     ⚔ 巡逻                    │
              │     ⚔                        │
              │        ● 萤（吊在树上）        │
              │                              │
              │  ★出生点      [林心]          │
              │  (8,28)        ♥ (44,40)     │
              │                              │
        z=56  └──────────────────────────────┘
             x=0                          x=56
```

### 2.3 剧情节点

---

#### [M02_OPEN] 开场

**触发**：地图加载后 1.5 秒

**表现**：镜头下降，玩家站在林地边缘。**背景音完全没有声音**——没有鸟叫、没有虫鸣。

**台词**：

```
▶ 这片林子太安静了。

▶ 安静得像屏住了呼吸。
```

---

#### [M02_SILENCE_TIP] 声音提示

**触发**：玩家移动 10 秒后

**表现**：屏幕中央淡淡一行字

**台词**：

```
▶ 连自己的脚步声都听不见。
```

> **这是氛围铺垫，不是教学**。为后面「树精其实一直在看着」埋线。

---

#### [M02_TREANT_FIRST] 首次遭遇树精

**触发**：玩家进入树精林地边缘

**表现**：三棵树缓缓转过头（不是走路，是转头）。它们不攻击，只是看着。

**台词**：

```
▶ 那些树……在看我。

▶ 它们没有动。
```

**动作**：
```lua
{ action = "setFlag", flag = "treants_aware", value = true }
```

---

#### [M02_TREANT_ATTACK] 树精被激怒

**触发**：玩家砍伐任何树木（为了开路）

**表现**：树木变成敌对，出现红色光晕

**台词**：

```
▶ 我砍了它的兄弟。
```

**动作**：
```lua
{ action = "setUnitFaction", tag = "treant", faction = "hostile_c" }
```

> **隐藏目标失败条件**：一旦树精变敌对，`h_m02_spare_treants` 永久失败。**没有补救**。

---

#### [M02_HUNTER_CAMP] 猎人营地

**触发**：玩家接近营地

**表现**：看到被吊在树上的两个俘虏，和一群正在烤火的猎人

**台词**：

```
【骑士】（低声）……人。

▶ 他们在烤火。

▶ 火上烤的东西，不是动物。
```

> **这是全剧第一次暗示「残世里的人也会吃人」**。不需要明说，玩家会自己意识到。

---

#### [M02_RESCUE_YING] 救出萤

**触发**：玩家交互萤

**表现**：萤被放下来，跪在地上咳了几声。她不说话，只是看着玩家。

**台词**：

```
▶ 她看着我。

▶ 我伸手。

（她抓住我的手，站起来）

▶ 她没有说话。

▶ 我后来才知道，她已经不会说话了。
```

**动作**：
```lua
{ action = "unlockFollower", followerId = "follower_ying" }
{ action = "spawnUnit", type = "hunter", count = 4, aroundPlayer = true }
{ action = "startDialog", id = "M02_YING_JOIN" }
```

> **救萤会立刻引来 4 个猎人**。玩家必须边打边撤。这是"救援有代价"的第一次具体体现。

---

#### [M02_YING_JOIN] 萤加入

**触发**：打退猎人后

**表现**：萤走过来，站在玩家侧后方（跟随位）

**台词**：

```
▶ 她跟在我后面。

▶ 一句话都没说。

▶ 但我停下的时候，她也停下。

▶ 我走的时候，她也走。
```

**教学提示**（字幕，非对话）：

```
▶ 随从会自动跟随并战斗。
▶ 你不需要操作她。
```

---

#### [M02_HUNTER_PRISONERS] 两个俘虏

**触发**：玩家接近被吊的俘虏

**表现**：两个俘虏也吊在树上，比萤更虚弱

**台词**：

```
【俘虏甲】……救救我。

【俘虏乙】（已经说不出话）
```

**动作**：救他们 → 惊动第二波猎人（2 个）

> **顺序选择**：玩家可以先救萤（引 4 个），再救俘虏（引 2 个）；也可以一次性全放（引 6 个）。一次性更危险但更快。

---

#### [M02_HEART_FOUND] 找到林心

**触发**：玩家进入林心区域

**表现**：一棵巨大的、跳动的木质心脏。周围有金色光点漂浮。

**台词**：

```
▶ 那是……心脏？

▶ 它在跳。

▶ 整片林子的根，都连在它身上。
```

**动作**：
```lua
{ action = "startObjective", id = "obj_extract_heart" }
{ action = "spawnBoss", type = "forest_mother" }
```

---

#### [M02_BOSS_INTRO] 林母登场

**触发**：林心开始被抽取

**表现**：地面震动，巨大的树形生物从根须中升起

**台词**：

```
【林母】……你也要拿。

【林母】每一个都拿。

【林母】拿完了，就走了。

【林母】然后，就什么都没有了。
```

> **注意**：林母不是"邪恶的守卫"，她是"一个母亲在保护孩子"。她的台词必须让玩家感到愧疚。

---

#### [M02_BOSS_PHASE] 林母的阶段（触发器驱动）

**Boss 没有内置阶段机**，全部由触发器编排：

```lua
{ id = "fm_p2",
  when = { type = "onHpBelow", unitTag = "boss", pct = 0.75, once = true },
  actions = {
    { action = "showSubtitle", textKey = "fm_summon" },
    { action = "spawnUnit", type = "treant_small", count = 3, aroundTag = "boss" },
  } },

{ id = "fm_p3",
  when = { type = "onHpBelow", unitTag = "boss", pct = 0.50, once = true },
  actions = {
    { action = "showSubtitle", textKey = "fm_anger" },
    { action = "addBuff", unitTag = "boss", buffId = "root_aura" },
    { action = "spawnUnit", type = "treant_small", count = 3, aroundTag = "boss" },
  } },

{ id = "fm_p4",
  when = { type = "onHpBelow", unitTag = "boss", pct = 0.25, once = true },
  actions = {
    { action = "showSubtitle", textKey = "fm_last" },
    { action = "addBuff", unitTag = "boss", buffId = "enrage" },
  } },
```

**林母台词（字幕，不打断）**：

| 血量 | 台词 |
|---|---|
| 75% | 「孩子们，起来。」 |
| 50% | 「你们拿走的，是我们的根。」 |
| 25% | 「……你们迟早也会被拿走。」 |

---

#### [M02_BOSS_DEATH] 林母死亡

**触发**：林母血量归零

**分支 A：没杀过树精（隐藏目标达成中）**

```
【林母】（声音变得很轻）

【林母】你身上……

【林母】没有我的孩子的血。

（她没有召唤最后一批树精）

【林母】那就……拿走吧。

【林母】反正，也活不长了。
```

**分支 B：杀过树精**

```
【林母】（惨叫）

【林母】你也一样！

【林母】你也会被拿走！

（召唤 5 只树精）
```

> **这是隐藏目标的第一次"剧情奖励"**：玩家因为没杀树精，Boss 战最后一阶段直接跳过。**玩家会立刻理解"不杀树精"的价值**，不需要任何 UI 提示。

---

#### [M02_EXTRACT] 抽取林心

**触发**：林母死亡后，玩家交互林心

**表现**：金色光点被吸入玩家体内，画面短暂变亮

**台词**：

```
▶ 很暖。

▶ 暖得让人想哭。
```

**动作**：
```lua
{ action = "giveRewards", stardust = 80, fragments = { t1 = 5 } }
{ action = "completeObjective", id = "obj_extract_heart" }
{ action = "endMap", result = "victory" }
```

---

#### [M02_BACK_CORRIDOR] 回廊 · 萤

**触发**：结算后回到回廊

**表现**：萤蹲在角落，抱着膝盖。旁边放着一碗没动的食物。

**台词**：

```
【缄默】（远远地）她会死的。

【缄默】林子里的人，离开林子活不过三天。

（他走了）

▶ 我看着那碗饭。

▶ 我的余烬还剩一点。
```

**选项**：

```
┌────────────────────────────┐
│  把余烬分一些给她          │
│  （消耗 1 单位余烬）        │
├────────────────────────────┤
│  什么都不做                │
└────────────────────────────┘
```

**选「给她」**：

```
（萤抬起头）

（她接过余烬，手在抖）

▶ 她说了第一句话。

【萤】……谢。

【萤】谢谢。
```

**选「什么都不做」**：

```
▶ 我转过身。

▶ 身后没有声音。

（第二天，那碗饭还是满的）
```

> **这个选择不影响完美结局**，但会影响萤在后续地图的对话量。**给余烬的玩家，萤在 m03 会说更多话。**

**动作**：
```lua
{ action = "unlockRelic", relicId = "forest_whisper" }
{ action = "setFlag", flag = "ying_fed", value = <choice> }
```

---

### 2.4 m02 隐藏目标

```lua
HIDDEN_M02 = {
  {
    id = "h_m02_spare_treants",
    name = "林子的沉默",
    revealOn = { type = "onRegionEnter", region = "treant_grove" },
    condition = { type = "killedCount", filter = { tag = "treant" }, max = 0 },
    revealOnResult = true,
    hint = "树精看着你，但没有动。",
    reward = { stardust = 70, fragments = { t1 = 6 } },
    setFlag = "perfect_m02",
  },
}
```

> **注意 `max = 0`**：这是一个"负面条件"——不是"做到了什么"，而是"没做什么"。这类隐藏目标最难，因为没有明确的目标感，只有克制。

---

## 3. m03 · 深处矿脉

### 3.1 地图参数

```lua
MAP_M03 = {
  id = "m03_deep_mine",
  name = "深处矿脉",
  size = { w = 56, h = 56 },
  fogEnabled = true,          -- 洞内视野极短
  fogOverride = { viewRadius = 6 },   -- 覆盖默认 12m 视野
  ambient = "midnight",
  levelCap = 7,
  maxRelicTier = 2,
  levelRange = { 3, 6 },
  collapseTimer = 900,        -- 15 分钟
  spawn = { x = 8, z = 28 },
  objectives = {
    main = "obj_deep_ember",  -- 取得地心余烬
  },
  rewards = {
    stardust = 100,
    fragments = { t1 = 8 },
    relicUnlock = { "mine_ward" },
  },
}
```

### 3.2 地图布局（垂直分层）

```
   入口层（z=44~56）
   ┌──────────────────────┐
   │  ★出生点  [矿工商店]  │
   │           ♂ 商人      │
   └──────────┬───────────┘
              │ 下行
   岔路层（z=24~44）
   ┌──────────┴───────────┐
   │   左：塌方区           │
   │   ▓▓▓ · 矿工 ×3       │
   │                       │
   │   右：主矿脉           │
   │   ░░░ 幽灵 ×4         │
   └──────────┬───────────┘
              │ 下行
   核心层（z=0~24）
   ┌──────────┴───────────┐
   │     [地心余烬]         │
   │        ♦              │
   │     [熔核兽]（Boss）   │
   │                       │
   │     矿壁切口 ◄────────┤ 打完 Boss 后可交互
   └──────────────────────┘
```

### 3.3 剧情节点

---

#### [M03_OPEN] 开场

**触发**：地图加载后

**表现**：矿洞口，里面一片漆黑。背景音是滴水声。

**台词**：

```
▶ 矿洞口有一块牌子。

▶「深处有光。别去。」

▶ 字是新刻的。
```

---

#### [M03_SHOP] 矿工商店

**触发**：玩家接近商人

**表现**：一个裹着毯子的商人，摊位上摆着火把、药水

**台词**：

```
【商人】……你要下去？

【商人】买火把吧。

【商人】下面没光。

（顿了顿）

【商人】光会招东西。

【商人】但没光，你会先摔死。
```

**商店库存**：

```lua
SHOP_M03 = {
  id = "shop_miner",
  stock = {
    { itemId = "torch",          price = 20, stock = 5, restock = true },
    { itemId = "healing_potion", price = 60, stock = 3 },
    { itemId = "antidote",       price = 40, stock = 2 },
  },
}
```

> **教学意图**：火把是消耗品，会占用背包格（10 格里）。**玩家第一次要在"带更多火把"和"带更多战利品"之间取舍。**

---

#### [M03_DARKNESS] 黑暗中

**触发**：玩家进入无火把的黑暗区域超过 5 秒

**表现**：屏幕几乎全黑，只有玩家周围 3m 微光

**台词**：

```
▶ 什么都看不见。

▶ 我听见呼吸声。

▶ 不是我的。
```

**动作**：触发一次幽灵袭击（1 只，弱）

---

#### [M03_GHOST_FIRST] 首次遇见矿工幽灵

**触发**：玩家进入主矿脉

**表现**：半透明的矿工在挖矿。他们不看玩家，只是重复挖矿动作。

**台词**：

```
▶ 他们在挖。

▶ 一直在挖。

▶ 可这里已经没有矿了。
```

**动作**：
```lua
{ action = "startObjective", id = "obj_ghost_optional" }
{ action = "spawnUnit", type = "miner_ghost", count = 4, tag = "ghost", behavior = "passive" }
```

> **幽灵是 `passive` 行为**：不主动攻击，只有被攻击才反击。**这是隐藏目标 h_m03_ghost_rest 的前提。**

---

#### [M03_GHOST_PENDANT] 矿工吊坠

**触发**：玩家在矿洞中探索时发现第一枚吊坠

**表现**：一具矿工尸体旁，有一枚发光的吊坠

**台词**：

```
▶ 一枚吊坠。

▶ 上面刻着一个名字。

▶「……给我的女儿。」
```

**动作**：
```lua
{ action = "spawnItem", itemId = "miner_pendant", pos = "..." }
{ action = "setFlag", flag = "pendant_hint", value = true }
```

> **吊坠共 4 枚**，散落在地图的矿车、尸体、暗格里。其中 3 枚交还幽灵，**第 4 枚会在 [M03_GHOST_REST] 里被幽灵回赠给玩家**——它是 m06 说服祭司的信物。收集齐后交给幽灵，触发 [M03_GHOST_REST]。

---

#### [M03_GHOST_REST] 幽灵安息（隐藏目标）

**触发**：玩家集齐 4 枚吊坠并交还

**表现**：幽灵停下挖矿动作，转身看着玩家。然后一个一个消散。

**台词**：

```
【幽灵甲】……我的。

【幽灵甲】（接过吊坠）

（看着它，很久）

【幽灵甲】她应该……长大了。

（消散）

▶ 剩下的幽灵，也停了。

▶ 他们看着洞口的方向。

▶ 然后一起走了。
```

**最后一只幽灵 · 第 4 枚吊坠**：

```
【幽灵丁】（他一直没有转身）

【幽灵丁】我的那份……不用了。

▶ 我看着他。

【幽灵丁】我没有女儿。

【幽灵丁】这枚，是我自己的。

（他把吊坠塞进我手里）

【幽灵丁】你拿着。

【幽灵丁】……如果你见到不肯走的人，给他们看这个。

【幽灵丁】告诉他们，矿里的人，先走了。

（消散）
```

**动作**：
```lua
{ action = "removeUnit", tag = "ghost" }
{ action = "completeHiddenObjective", id = "h_m03_ghost_rest" }
{ action = "giveRewards", stardust = 90, fragments = { t1 = 8 } }
{ action = "giveItem", itemId = "miner_pendant_keepsake" }   -- m06 信物
{ action = "setFlag", flag = "has_pendant_keepsake", value = true }
```

---

#### [M03_COLLAPSE_CHOICE] 塌方岔路

**触发**：玩家到达岔路口

**表现**：左边传来敲击声和呼救，右边是主矿脉的余烬光芒

**台词**：

```
【矿工】（远处）有人吗！

【矿工】我们被埋了！

▶ 左边有人。

▶ 右边有光。

▶ 天在塌。

▶ 我只能选一个。
```

**动作**：玩家选择后：
- 左边 → 触发 [M03_RESCUE_MINERS]，耗时 30 秒
- 右边 → 跳过救援，直接进入 Boss 区

> **这两个可以都做**，只是会消耗额外时间。如果时间够，玩家可以两边都走——这是对"完美玩家"的奖励。

---

#### [M03_RESCUE_MINERS] 救援矿工

**触发**：玩家交互塌方

**表现**：清理碎石，30 秒进度条。期间会有落石伤害。

**台词**：

```
【矿工】（声音渐近）谢谢你……谢谢你……

【矿工】我们以为没人会来。
```

**动作**：
```lua
{ action = "progressBar", duration = 30, onComplete = "M03_MINERS_SAVED" }
{ action = "spawnHazard", type = "falling_rock", count = 5 }
```

---

#### [M03_BOSS_INTRO] 熔核兽

**触发**：玩家接近地心余烬

**表现**：地面裂开，一只由熔岩构成的巨兽爬出。**它身上插着几根矿镐。**

**台词**：

```
▶ 它曾经是矿工。

▶ 现在它只是……热。

▶ 它看着我的眼神，像在求救。
```

**动作**：
```lua
{ action = "spawnBoss", type = "molten_core" }
{ action = "startObjective", id = "obj_kill_boss" }
```

> **设计意图**：熔核兽不是敌人，是受害者。这个设定让玩家在打它的时候感到不适。**这是全剧"取余烬 = 伤害无辜"的第三次强化。**

---

#### [M03_BOSS_PHASE] 熔核兽阶段

```lua
-- 阶段一：高护甲，考验玩家是否会换魔法
{ id = "mc_p1", when = { type = "onCombatStart", unitTag = "boss" },
  actions = { { action = "showSubtitle", textKey = "mc_intro" } } },

-- 阶段二：血量 50%，开始吸收地面火焰回血
{ id = "mc_p2", when = { type = "onHpBelow", unitTag = "boss", pct = 0.50, once = true },
  actions = {
    { action = "showSubtitle", textKey = "mc_absorb" },
    { action = "addBuff", unitTag = "boss", buffId = "flame_absorb" },
    { action = "createArea", type = "fire_pool", count = 4, aroundTag = "boss" },
  } },

-- 阶段三：血量 25%，狂暴，护甲降低但攻击提高
{ id = "mc_p3", when = { type = "onHpBelow", unitTag = "boss", pct = 0.25, once = true },
  actions = {
    { action = "showSubtitle", textKey = "mc_rage" },
    { action = "removeBuff", unitTag = "boss", buffId = "flame_absorb" },
    { action = "addBuff", unitTag = "boss", buffId = "molten_rage" },
  } },
```

**熔核兽台词**：

| 时机 | 台词 |
|---|---|
| 开场 | （没有台词，只有一声低吼） |
| 50% | 「……热。」 |
| 25% | 「……让……我……走……」 |
| 死亡 | （没有死亡音效，只有一声叹息） |

> **它到死都没有说一句完整的话。** 这比任何悲鸣都重。

---

#### [M03_THE_CUT] 矿壁切口

**触发**：Boss 死后，玩家接近矿壁

**表现**：矿壁上有一道**完美光滑的切面**，切面深处透出微光。这是整个矿洞唯一规整的东西。

**台词**：

```
▶ 这道口子不对。

▶ 崩塌是撕开的、融掉的、烂掉的。

▶ 这道口子是切开的。

（伸手触碰）

▶ 冰凉。

▶ 凉得不像是石头。
```

**交互后，队友法师登场**：

```
【法师】（从身后走来）别碰。

【法师】……让我看。

（他蹲下，盯着切面，很久）

【法师】这不是崩塌。

【法师】崩塌是溶解，是边缘模糊。

【法师】这是切口。是有人从这里，取走了一块。

▶ 我没说话。

▶ 我想起村子塌下来的样子。

▶ 也是这么整齐吗。
```

**动作**：
```lua
{ action = "completeHiddenObjective", id = "h_m03_the_cut" }
{ action = "setFlag", flag = "knows_the_cut", value = true }
{ action = "unlockHero", heroId = "hero_mage" }   -- 法师成为可玩英雄
{ action = "startDialog", id = "M03_AFTERMATH" }
```

> **这是 m03 的核心回报**：玩家获得第一个"真相碎片"。这个 flag 会在 m06、m08、m10 反复被引用。

---

#### [M03_AFTERMATH] 撤离前

**触发**：切口交互后

**台词**：

```
【法师】我要跟你回去。

【法师】我需要看看回廊的炉子。

▶ 我点头。

▶ 我们没有再说话。

（撤离，转场）
```

**动作**：
```lua
{ action = "giveRewards", stardust = 100, fragments = { t1 = 8 } }
{ action = "unlockRelic", relicId = "mine_ward" }
{ action = "endMap", result = "victory" }
```

---

### 3.4 m03 隐藏目标

```lua
HIDDEN_M03 = {
  {
    id = "h_m03_ghost_rest",
    name = "不该挖的东西",
    revealOn = { type = "onKillCount", filter = { tag = "ghost" }, count = 1 },
    condition = { type = "findItem", itemId = "miner_pendant", count = 4 },
    revealOnResult = true,
    hint = "他们还在找自己的东西。",
    reward = { stardust = 90, fragments = { t1 = 8 } },
    setFlag = "perfect_m03_ghost",
    -- 额外产出：miner_pendant_keepsake（m06 说服祭司的信物）
  },
  {
    id = "h_m03_the_cut",
    name = "有人来过",
    revealOn = { type = "never" },
    condition = { type = "inspectObject", objectId = "the_cut", count = 1 },
    revealOnResult = true,
    hint = "矿壁上有光透出来。",
    reward = { stardust = 60 },
    setFlag = "perfect_m03_cut",
    -- 注意：这个目标是完美结局的硬前提
    requiredForPerfect = true,
  },
}
```

> **重要区分**：m03 有两个隐藏目标。`h_m03_ghost_rest` 是"可选奖励"，`h_m03_the_cut` 是"完美结局硬前提"。
>
> **`h_m03_the_cut` 的揭示机制是 `never`**，完全靠玩家自己发现矿壁上可以交互。**大部分玩家会直接走向出口。**
>
> 这是全场最容易被错过、也最重要的一个交互。

---

## 4. 三章的隐藏目标依赖关系

```
m01「一个都不能少」（3 个孩子）
    │  独立，无依赖

m02「林子的沉默」（不杀树精）
    │  独立，但改变 Boss 战最后一阶段

m03「不该挖的东西」（3 枚吊坠）
    │
    └──► 产出：矿工吊坠（已在 m03 消耗，但 flag 保留）
              │
              └──► m06「他们信的也是真的」（需要吊坠作信物）

m03「有人来过」（交互切口）
    │
    └──► 完美结局硬前提，影响 m06 / m08 / m10 的对话
```

> **首版三章已经建立了完整的三类隐藏目标**：
> 1. 独立型（m01、m02）
> 2. 交叉影响型（m02 改变 Boss 战）
> 3. 跨图依赖型（m03 → m06）

---

## 5. 三章的系统验收清单

做完这三章，以下系统必须能跑通：

| 系统 | 验收点 | 章节 |
|---|---|---|
| 移动 / 摇杆 | 浮动摇杆，角色朝摇杆方向移动 | m01 |
| 目标锁定 | 点击选中，2 秒不切换 | m01 |
| 自动普攻 | 进入射程自动攻击 | m01 |
| 交互系统 | 光圈 + 图标 + 交互键三层提示 | m01 |
| 拾取 | 物品进入背包，HUD 更新 | m01 |
| 崩塌计时 | 可视化推进，归零强制结束 | m01 |
| 救援 / 护送 | NPC 跟随，到达撤离点判定 | m01 |
| 技能 | 固有技能 + 冷却 + 法力 | m02 |
| 自动施法 | 条件 + 评分 + 三态开关 | m02 |
| 随从 | 解锁、跟随、自动战斗 | m02 |
| 中立 AI | 不主动攻击，被攻击才反击 | m02, m03 |
| 隐藏目标 | 三种 reveal 机制 | m01-m03 |
| Boss 触发器 | 血量阈值驱动阶段，无内置阶段机 | m02, m03 |
| 商店 | 商品列表、金币扣减、库存 | m03 |
| 视野限制 | 火把照明 / 黑暗惩罚 | m03 |
| 剧情 flag | 跨节点、跨地图持久化 | m03 |
| 结算面板 | 显示隐藏目标未达成 | m01-m03 |
| 回廊场景 | 结算后的非战斗场景 | m01-m02 |

**未覆盖（留给 m04～m07）**：随从指令、减甲流、多阵营混战、天赋树、防守战、遗物深度。

---

## 6. 下一步

三章剧本细纲完成。接下来可以做：

| 选项 | 说明 |
|---|---|
| **A. 转成实际数据文件** | 把上述节点写成 `Data/Maps/m01.lua`、`Data/Dialogs/m01.lua`，形成可加载的内容 |
| **B. 先做 M0 技术验证** | 验证 RenderTexture 迷雾、NavMesh、40 单位性能，扫清技术风险 |
| **C. 直接写 m01 的可玩版** | 用 `scaffold-3d-character.lua` 起步，实现 m01 的完整流程 |

> **建议顺序：B → C → A**。先确认技术可行，再做一张能玩的地图验证手感，最后批量产出数据文件。

---

*文档版本 v0.2 · 2026-11-25*