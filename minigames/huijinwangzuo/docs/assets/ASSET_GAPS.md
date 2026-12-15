# 资源缺口与生图预算（Asset Gaps & Budget）

> 更新日期：2026-11-26
> 状态：2D 静态美术已全部备齐；3D 模型完成双打样并实测单价；本文件为后续生成与接入的唯一计划依据
> 关联：[`STATUS.md`](../STATUS.md)（开发总览）· [`ACHIEVEMENTS.md`](../content/ACHIEVEMENTS.md)（成就图标映射）· `scripts/Game/Data/Art.lua`（美术注册表）· [`ASSET_NAMING.md`](ASSET_NAMING.md)（路径约定）

---

## 一、现状盘点

### 1.1 已完成（2D，全部登记在 `Art.lua`）

| 类别 | 数量 | 实测单价 | 登记表 |
|---|---|---|---|
| 主美术（敌人 26 / 英雄 4 / 地图 10 / keyart / promo / icon） | 43 | 混档 ~116 | `Art.Enemies` `Art.Heroes` `Art.Maps` `Art.Title` 等 |
| 成就图标（22 普通 + 白金 1） | 23 | 14 | `ACHIEVEMENTS.md` §七 · `Art.Achievements` |
| 遗物 / 物品图标 | 31 | 14 | `Art.Relics` `Art.Items` |
| 技能图标（英雄 17 + 敌人 6） | 23 | 14 | `Art.Skills` |
| Buff/状态徽记 | 20 | 14 | `Art.Buffs` |
| 货币（星尘/余烬/碎片 T1–T4） | 6 | 14 | `Art.Currency` |
| 品质边框（common/rare/epic/legendary） | 4 | 14 | `Art.Frames` |
| 章节徽章 m01–m10（无文字版） | 10 | 14 | `Art.ChapterBadges` |
| 天赋徽记（4 根 + 12 分支） | 16 | 14 | `Art.Talents` |
| 随从头像 | 5 | 14 | `Art.Followers` |
| UI 功能图标 | 14 | 14 | `Art.UI` |
| 属性小图标 | 6 | 14 | `Art.Stats` |

累计 165 张生成、约 2,310 积分。**i18n 无需图片变体**（全部纯美术无烙字，文字走 en.json）。

### 1.2 已完成（3D 打样，实测单价）

| 项 | 档位 | 结果 | 路径 |
|---|---|---|---|
| 木箱 | fast，110 积分 | 1,422 tris、静态、4 级 LOD、LightmapUV | `assets/model/dd3b7c15…/Meshes/….mdl` |
| 灰烬民兵 | balanced，110 积分 + rig 25 积分 | 5,238 tris、**41 根 biped 骨骼**、4 级 LOD、BoneWeights | `assets/model/5295eb6d…/Meshes/rig-1-….mdl` |

### 1.3 实测单价（预算计算依据）

| 操作 | 单价 | 说明 |
|---|---|---|
| 2D 生图（0.5K + low） | **14** | fast/balanced 3D 同为 110，档位不影响价格 |
| 3D 模型生成（fast = balanced） | **110** | high_quality 未测价 |
| 3D 骨骼绑定 rig | **25** | 仅角色类需要 |
| CascadeParticle / SurfaceShader / 程序化贴图 / 程序化音效 | **0** | 代码实现，零积分 |

### 1.4 2D NPC / 对话 / 交互图标缺口（下一批优先）

**结论**：2D 战斗/UI 主批次已齐，但**没有**专用 NPC 立绘/头像（`assets/image` 中无 `art_npc_*`）。剧情对话与交互键目前走 `Art.Speakers`、`Art.InteractById`（见 `scripts/Game/Data/Art.lua`），未登记条目则 **对话首字占位** 或 **随从/物品/UI 泛用图**。

**规格建议**（对齐 `DialogueBar` / `InteractKey`）：

| 用途 | 尺寸 | 格式 | 登记 |
|---|---|---|---|
| 电影条说话人头像 | 96×96，透明底，半身或胸像 | PNG | `Art.Speakers["说话人名"]` |
| 交互键中心图标 | 52×52，可读剪影 | PNG | `Art.InteractById[interact id]` 或 `itemId` / `kind` 回退 |
| 队友/Boss 台词 | 同上 | 复用 `Art.Heroes` / `Art.Enemies` 亦可，不必单独 npc 图 |

**量级（去重 archetype 后约 20–24 张 × 14 积分 ≈ 280–336）**：

| 批次 | 张数 | 说明 |
|---|---|---|
| P0 剧情命名说话人（下表 §A） | 18–20 | 含 4 英雄复用（骑士/法师不另做） |
| P1 交互物细分（下表 §B 未覆盖项） | 6–8 | 难民/祭司/幸存者等可 1 图多 ID |
| P2 泛用（难民群、商人、幽灵） | 4–6 | 减少「甲/乙/丙」重复生图 |

#### §A 剧情说话人（`Art.Speakers`）

`scripts/Game/Data/M*.lua` 内 **非旁白** `speaker` 去重共 **27** 名；接入以 **中文名** 为键（与对话脚本一致）。

| 说话人 | 章节 | 当前占位 | 建议资产键 / 来源 | 优先级 | 备注 |
|---|---|---|---|---|---|
| 提姆 | m01 | `Followers.ash_militia` | `art_npc_tim` | P0 | 孩童，与莉亚可同套不同色 |
| 莉亚 | m01 | `Followers.ash_militia` | `art_npc_lyia` | P0 | |
| 玛拉 | m01 | `Followers.militia_captain` | `art_npc_mara` | P0 | 长者 |
| 骑士 | m02 | —（首字） | `Art.Heroes.hero_knight` | P0 | 队友台词，复用英雄图 |
| 俘虏甲 | m02 | — | `art_npc_captive` | P1 | 可与俘虏乙共用 |
| 俘虏乙 | m02 | — | 同上 | P1 | 无台词头像需求弱 |
| 林母 | m02 | — | `art_npc_forest_mother` | P0 | Boss 台词；战斗条暂借 `Enemies.silent_echo` |
| 商人 | m03 | — | `art_npc_merchant` | P0 | 矿口/村庄商人可共用 |
| 幽灵 | m03 | — | `art_npc_miner_ghost` 或 `Enemies.miner_ghost` | P0 | |
| 矿工 | m03 | — | `art_npc_miner` | P1 | 救援对话 |
| 法师 | m03 | — | `Art.Heroes.hero_mage` | P0 | 队友 |
| 塔卫 | m04 | — | `Followers.tower_guard` | P1 | |
| 难民 | m04/m07 | — | `art_npc_refugee` | P1 | 多人共用 1–2 张 |
| 老人 | m04 | — | `art_npc_elder` 或复用玛拉变体 | P2 | |
| 民兵队长 | m04 | — | `Followers.militia_captain` | P1 | |
| 余烬试炼碑 | m04 | — | 物品/机关图 `art_prop_training_stele` | P2 | 非人形，可走 §B |
| 祭司 | m06 | — | `art_npc_priest` | P1 | 祭司甲/乙/丙共用 |
| 缄默的余影 | m06 | — | `art_npc_silent_echo` | P1 | 与 m10「缄默」可同图 |
| 商队幸存者 | m05 | — | `art_npc_caravan_survivor` | P1 | |
| 商队护卫 | m05 | — | `Followers.caravan_guard` | P1 | |
| 商队首领 | m05 | — | `art_npc_caravan_leader` | P0 | 剧情权重高 |
| 沙虫女王 | m05 | — | `Enemies.sandworm_queen` | P0 | Boss 台词 |
| 女孩 | m07 | — | `art_npc_caravan_daughter` | P0 | 对应交互 `npc_caravan_daughter` |
| 守炉残卫 | m09 | — | `Enemies.warden_sentinel` | P1 | |
| 守炉主脑 | m09 | — | `Enemies.warden_prime` | P0 | |
| 灰烬王座 | m10 | — | `Enemies.throne_avatar` | P0 | 结局 |
| 缄默 | m10 | — | 同「缄默的余影」 | P1 | |

旁白（`speaker = ""`）不需要头像；游侠/守望者若后续加台词，直接挂 `Art.Heroes`。

#### §B 交互物（`Art.InteractById` / `Art.InteractIcon`）

按 `Interactables` 的 **id** 登记；已接入项标注 ✅。

| interact id | 图 | label | kind | 当前图标 | 建议 | 优先级 |
|---|---|---|---|---|---|---|
| `npc_villager_tim` | m01 | 提姆 | npc | ✅ `ash_militia` | `art_npc_tim` | P0 |
| `npc_villager_lyia` | m01 | 莉亚 | npc | ✅ `ash_militia` | `art_npc_lyia` | P0 |
| `npc_elder` | m01 | 玛拉 | npc | ✅ `militia_captain` | `art_npc_mara` | P0 |
| `merchant` | m01 | 行商 | shop | ✅ `caravan_guard` | `art_npc_merchant` 或保留 UI.shop | P1 |
| `emberstone_chest` | m01 | 存火石 | pickup | ✅ `Items.emberstone` | — | — |
| `flame_orb_chest` | m01 | 烈焰宝珠 | pickup | ✅ `Items.flame_orb` | — | — |
| `lever_gate` | m01 | 闸门机关 | lever | UI.settings | `art_prop_gate_lever` | P2 |
| `escape_point` | m01 | 撤离 | escape | UI.campaign | — | — |
| `npc_ying` | m02 | 萤 | lever | UI.settings（kind 非 npc） | `Followers.ying` / `art_npc_ying` | P0 |
| `npc_captives` | m02 | 被吊的俘虏 | lever | UI.settings | `art_npc_captive` | P1 |
| `forest_heart` | m02 | 林心 | lever | UI.settings | `Items.forest_heart` 或机关图 | P1 |
| `miner_merchant` | m03 | 矿工商人 | shop | UI.shop | `art_npc_miner_merchant` | P1 |
| `pendant_1`…`pendant_4` | m03 | 矿工吊坠 | pickup | `Items.miner_pendant` | — | — |
| `gold_cache_1`…`3` | m03 | 矿工钱袋 | pickup | UI.bag | `art_prop_gold_pouch` 可选 | P2 |
| `ghost_altar` / `collapse` / `deep_ember` / `the_cut` | m03 | 祭坛/塌方/地心余烬/切口 | lever | kind 回退 | `art_prop_*` | P2 |
| `tower_shop` | m04 | 塔内补给 | shop | UI.shop | 可共用商人 | P2 |
| `refugee_1`…`refugee_5` | m04 | 难民* | npc | UI.heroes | `art_npc_refugee` | P1 |
| `npc_captain` | m04 | 民兵队长 | npc | UI.heroes | `militia_captain` | P1 |
| `npc_tower_guard` | m04 | 塔卫 | npc | UI.heroes | `tower_guard` | P1 |
| `caravan_shop` | m05 | 沙海行商 | shop | UI.shop | 商人变体 | P2 |
| `survivor_1`…`survivor_4` | m05 | 商队幸存者 | npc | UI.heroes | `art_npc_caravan_survivor` | P1 |
| `forge_shop` | m06 | 熔炉铁匠 | shop | UI.shop | 铁匠 `art_npc_smith` | P2 |
| `priest_1`…`priest_3` | m06 | 祭司* | npc | UI.heroes | `art_npc_priest` | P1 |
| `corridor_shop` | m07 | 回廊补给 | shop | UI.shop | — | P2 |
| `refugee_1`…`refugee_6` | m07 | 难民 | npc | UI.heroes | 同 m04 难民图 | P1 |
| `npc_caravan_daughter` | m07 | 商队首领的女儿 | npc | UI.heroes | `art_npc_caravan_daughter` | P0 |
| `warden_shop` | m09 | 守炉补给 | shop | UI.shop | — | P2 |
| `spare_wardens` | m09 | 停手 | lever | kind 回退 | `Enemies.warden_sentinel` | P1 |
| `throne_sit` / `throne_break` / `throne_rebirth` | m10 | 坐上/打碎/重燃 | lever | kind 回退 | `Enemies.throne_avatar` / 结局专用图 | P0 |

**代码接入检查清单**（生图 + `maker git sync` 后）：

1. 路径写入 `Art.lua`（`Art.Speakers` / `Art.InteractById`；可选统一 `Art.NpcPortraits`）
2. `generate_resource_meta` 补 `.meta`
3. 本地 `preview` 验证对话条 + 交互键
4. 更新本表「当前占位」列

---

## 二、3D 模型缺口（生成类，按优先级）

| # | 类别 | 数量 | 优先级 | 计价 | 说明 |
|---|---|---|---|---|---|
| 1 | 英雄（带 rig） | 4 | **P0** | 4×135 = 540 | 骑士 / 法师 / 游侠 / 守望者；武器单独立模型 |
| 2 | 敌人代表种（带 rig） | 6 | **P0** | 6×135 = 810 | 劫匪 / 树精 / 矿工幽灵 / 冰狼 / 虚空爬行者 / 王座守卫；其余 20 种换色缩放复用 |
| 3 | Boss（带 rig） | 3 | P1 | 3×135 = 405 | 林母 / 熔核兽 / 王座化身 |
| 4 | 交互物 / 机关（静态） | 8 | P1 | 8×110 = 880 | 训练石碑 / 萃取塔 / 宝箱 / 矿壁切口 / 拉杆门 / 压力板 / 祭坛 / 存火石基座 |
| 5 | 建筑结构（静态） | 6 | P1 | 6×110 = 660 | 村庄小屋 / 矿洞口 / 雪堡塔楼 / 锻炉 / 王座 / 商队帐篷 |
| 6 | 场景装饰件（静态） | 12–15 | P2 | ~1,430 | 树 / 枯木 / 岩石 / 旗帜 / 篝火 / 雕像 / 断柱 / 冰晶 / 仙人掌 / 浮石 |
| 7 | 可破坏物（静态） | 5 | P2 | 5×110 = 550 | 木箱（已打样）/ 木桶 / 陶罐 / 栅栏 / 石堆 |
| 8 | 随从（带 rig） | 5 | P2 | 5×135 = 675 | 民兵（已打样）/ 萤 / 队长 / 塔卫 / 商队护卫 |
| | **合计** | **49–52** | | **≈ 5,950** | 全量生成所需 |

**零积分替代路线（优先采用，见 §四）**：装饰 / 建筑 / 可破坏 / 机关共 31 件可全部程序化几何体拼装（现管线即此路线，支持多零件拼装 + 顶点色 + 程序化贴图烘焙），省 3,740 积分。

---

## 三、特效缺口（≈零积分，纯开发量）

| 类别 | 数量 | 实现方式 | 积分 |
|---|---|---|---|
| 技能特效 | 23 | CascadeParticle（.effect 代码资源）逐技能制作 | 0 |
| 战场特效 | ~8 | 迷雾（已有 ToonFogGround）、击杀碎裂、掉落光柱、占区光环 | 0 |
| 粒子贴图 | 8–12 张 | 程序化生成（离线 Lua）0 积分；或 2D 生成 14/张 ≈ 170 | 0–170 |
| 镜头特效 | 4 | 震屏 / 命中停顿 / 闪白 / 低血晕影，纯代码 | 0 |
| 可破坏表现 | 5 | 粒子爆散 + 缩放消失，复用技能粒子 | 0 |

---

## 四、音效缺口（可选）

| 路线 | 数量 | 积分 |
|---|---|---|
| 程序化合成（现有 `Sound.lua` + SoundSynth 路线） | 全部 | **0** |
| AI 生成音效 | 20–30 条 | 单价未测，非必需 |

---

## 五、预算三档（余额 ≈ 2,345）

| 档 | 内容 | 计算 | 总消耗 | 对比余额 |
|---|---|---|---|---|
| **A 轻量（推荐）** | 英雄 4 + 敌人代表 6（带 rig）；其余全程序化 | 10×135 | **1,350** | ✅ 剩 ~995 |
| B 标准 | A + Boss 3 + 交互 8 + 建筑 6 | 13×135 + 14×110 | **3,295** | ❌ 差 ~950 |
| C 全量 | 30 角色全建模 + 25 场景件 | 30×135 + 25×110 | **6,950** | ❌ 差 ~4.6k |

### 推荐执行顺序（A 档）

1. 4 英雄（骑士→法师→游侠→守望者，每人生成 + rig = 135）
2. 6 敌人代表种（同上）
3. 余额 ~995 预留：1 个 high_quality 英雄测价升级 + 发布期缓冲
4. Boss / 场景件 / 机关：程序化拼装占位，积分充裕后逐个升级（**升级是增量的，不阻塞开发**）

### 省积分杠杆

- 场景件程序化拼装省 3,740（最大杠杆）
- 敌人换色复用：26 种共用 6–10 个代表模型，阵营色系在 Enemy 数据已有，材质换色零积分
- balanced 档与 fast 同价，角色直接用 balanced；high_quality 仅在效果不满时单测

---

## 六、接入技术要点（接入时纯代码工作）

1. **画风统一**：生成模型为 Tripo PBR 材质（D/N 贴图），接入时把材质 XML 换为项目 `assets/Materials/M0/ToonSimple.xml`
2. **尺寸**：生成人物约 1 m 高，运行时 `node.scale ≈ 1.8` 校正到角色身高
3. **动画**：骨骼 + BoneWeights 齐全，直接由 `Game/Battle/CharacterView.lua` 程序化骨骼动画驱动，无需购买动画
4. **武器**：生成时 prompt 不带持物（避免绑定粘连），武器单独立模型挂骨骼挂点
5. **注册**：模型路径接入后统一登记 `Art.lua`（新增 `Art.Models` 表），沿用本文件口径
6. **验证**：`/workspace/.cli/UrhoXCLI model-info -i <mdl绝对路径>` 检查骨骼数 / 面数 / LOD

---

## 七、变更记录

| 日期 | 变更 |
|---|---|
| 2026-11-26 | 初版：2D 全量完成盘点、3D 双打样实测单价（110/25）、缺口清单与三档预算 |
| 2026-11-26 | §1.4：NPC 对话头像 / 交互键图标缺口表（§A 说话人 27 名、§B 交互物 id）；对齐 `Art.Speakers` / `Art.InteractById` |
| 2026-11-26 | 自《暗黑回响》迁入预留库：`assets/image/legacy_dark_echo`（121 语义化 + 32 附加图）、`assets/audio/legacy_dark_echo`（21 OGG）、`assets/import/dark_echo`（23 GLB + 序列帧）；索引见 `docs/assets/legacy/LEGACY_DARK_ECHO_MANIFEST.json`，脚本 `scripts/tools/migrate_dark_echo_assets.py` |
| 2026-11-26 | Blender 4.5 批量 GLB 检视 + FBX：`run_dark_echo_glb_pipeline.py` → `import/dark_echo/fbx`（23 件）；manifest `glb_pipeline` |
| 2026-11-26 | `hero_knight` MCP 图生3D+balanced+rig → `Art.Models` / `LegacyModels`（asset `d45ebc9fceeb4e419d44e08fd940796b`）；**局内已关**（白模/材质），保路径备查 |
| 2026-11-26 | 修复 `DialogueBar` `SetBackgroundImageOpacity` 运行时错误；`LegacyArt.lua` + `Art.Speakers` 扩全剧情说话人头像 |
| 2026-11-26 | 全项目资源可读重命名：`image/art/<场景>/…`、`image/legacy/<类别>/…`；映射 `docs/assets/ASSET_RENAME_MAP.json` |
