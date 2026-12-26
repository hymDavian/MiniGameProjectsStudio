# 31 · 阵营换皮与缺图生成提示词（2026-12-25）

> 对照源码：`src/world/unitArt.js`、`src/world/heroArt.js`、`art/characters/tgx/buildings/`、`public/images/`。
> 画风仍以 [04-art-style.md](04-art-style.md) 为准。本文只列**现行缺图**和可直接投喂的生成提示词，不发起生图。
> 新族单位目前走程序化造型，不静默套用人族贴图。
> **2026-12-25 已接入**：下载目录生成图已按本文路径入库。`art/incoming/` 保留原图；运行时士兵/英雄图对齐现有铁冠图面朝右。原本朝右的图不翻转；原本朝左的图做水平翻转（Pillow 解码 RGBA 后左右翻转，再以 WEBP quality=95 写回运行时路径）。当前运行时相对原图做了水平翻转的文件：`hero_iron-crown_gunner.webp`、`hero_magma-empire_musket-captain.webp`、`hero_wild-clan_wolf-mother.webp`、`hero_wildwood_wood-warden.webp`、`hero_wildwood_wind-runner.webp`、`unit_ally_bone-legion_bone-archer.webp`、`unit_ally_bone-legion_crypt-witch.webp`、`unit_ally_bone-legion_ghoul.webp`、`unit_ally_bone-legion_worker.webp`、`unit_ally_engineer.webp`、`unit_ally_magma-empire_fire-bomber.webp`、`unit_ally_magma-empire_mortar.webp`、`unit_ally_magma-empire_musketeer.webp`、`unit_ally_magma-empire_sapper.webp`、`unit_ally_magma-empire_siege-tank.webp`、`unit_ally_magma-empire_worker.webp`、`unit_ally_priest.webp`、`unit_ally_pyromancer.webp`、`unit_ally_scout.webp`、`unit_ally_warlock.webp`、`unit_ally_wildwood_druid.webp`、`unit_ally_wildwood_stalker.webp`、`unit_ally_wildwood_thorn-guard.webp`、`unit_ally_wildwood_worker.webp`。荒野氏族英雄里，`hero_wild-clan_wolf-mother.webp` 原图面朝左，运行时已水平翻转成面朝右；`hero_wild-clan_blood-chief.webp`、`hero_wild-clan_prophet-shaman.webp`、`hero_wild-clan_beastlord.webp` 原图已面朝右，运行时保持原图。林间兵营用 `wildwood-barracks.webp`，`wildwood-barracks-v1.webp` 只留在 `art/incoming/`。

## 0. 统一规格（每条提示词都要带上）

把下面这段当作所有提示词的前缀，再接下文各条的主体描述。

```text
Original Japanese anime cel-shaded game asset, clean 2-tone cel shading, 1.5-2px dark blue-gray outline (not pure black), main light from top-left, 45-degree three-quarter top-down view, no vanishing point, transparent background, no text, no watermark, no UI frame, readable silhouette at 40px, mobile RTS unit readability first.
```

| 类别 | 画布建议 | 朝向 | 入库路径（生成后） |
|---|---|---|---|
| 士兵静态图 | 256×256，角色高约 180px | 面朝右 | `public/images/units/unit_ally_<faction>_<kind>.webp` |
| 英雄静态图 | 320×320，角色高约 240px | 面朝右 | `public/images/heroes/hero_<faction>_<id>.webp` |
| 聚落/专属建筑 | 512×512，建筑居中 | 45° 斜俯视 | `art/characters/tgx/buildings/<faction>-<kind>.webp` |
| 技能/机制图标 | 128×128 | 正面剪影 | `public/images/icons/skill_<id>.webp` |

色板提醒：我方冷亮、敌方暗红。氏族红褐、亡骨紫黑、林间青绿、熔岩橙红，只作品种识别，不替代剪影。

负面提示（通用）：

```text
photorealistic, 3d render, western comic, extra limbs, extra weapons, cropped feet, busy background, grass field, drop shadow blob, text, logo, watermark, UI, health bar
```

---

## 1. 已有、不必重做

| 资源 | 现状 |
|---|---|
| 铁冠士兵 | `unit_ally_worker/shield/archer/rider/wader/medic/flyer/crossbow.webp` |
| 铁冠英雄 | `hero_guard/ranger/mage.webp`（薇拉 / 赛琳 / 布兰 / 罗兰仍缺） |
| 中立野怪 | 牙 / 骨 / 岩 / 沼 / 风 五族静态图 |
| 铁冠建筑 | `keep/barracks/tower/mine/lumber-camp/pass/point-*` 等 |
| 聚落部分建筑 | `building_barracks/forge/banner/house/granary/dock/farm` 等 |

---

## 2. 铁冠人类：V1.1 扩编缺图

### 2.1 士兵

| 文件 | 提示词主体 |
|---|---|
| `unit_ally_spearman.webp` | Iron-crown human spearman, square-jawed 1.5-head chibi soldier, long pike held diagonally, heater shield on back, steel-blue tabard `#3B82C4`, heavy boots, silhouette reads as a vertical spear line. |
| `unit_ally_priest.webp` | Iron-crown field priest, cream-and-blue robe, small censer and holy book, short staff, gentle silhouette, support caster not a mage hero. |
| `unit_ally_catapult.webp` | Iron-crown wooden catapult with two crew, chunky siege silhouette, steel-blue banners, boulder in the sling, wide base. |
| `unit_ally_knight.webp` | Iron-crown heavy knight on barded horse, lance and kite shield, steel-blue caparison, mounted silhouette wider than infantry. |
| `unit_ally_militia.webp` | Iron-crown militia peasant with pitchfork and pot helm, patched clothes, cheaper silhouette than shield infantry. |
| `unit_ally_scout.webp` | Iron-crown scout, light cloak, short bow, hood, slim fast silhouette, muted steel-blue. |
| `unit_ally_ram.webp` | Iron-crown battering ram cart with roof, two pushers, heavy timber silhouette, iron ram head. |
| `unit_ally_engineer.webp` | Iron-crown engineer with toolbox, mallet and coil of rope, leather apron, support silhouette. |
| `unit_ally_pyromancer.webp` | Iron-crown fire mage soldier, short staff with ember tip, charcoal robe with blue trim, small flame readable at 40px. |
| `unit_ally_warlock.webp` | Iron-crown warlock soldier, dark teal robe, bone charm, sickly green mote in hand, distinct from hero mage. |

### 2.2 英雄

| 文件 | 提示词主体 |
|---|---|
| `hero_iron-crown_cleric.webp` | Hero Vera the cleric, 3-head chibi, white-gold vestments, halo-like circlet, staff with sun seal, steel-blue cape, brighter than field priest. |
| `hero_iron-crown_lancer.webp` | Hero Celine the lancer, light cavalry, long spear, steel-blue pennant, 3-head chibi rider, gold hero rim light. |
| `hero_iron-crown_gunner.webp` | Hero Bran the gunner captain, compact cannon on shoulder, goggles, steel-blue coat, siege hero silhouette. |
| `hero_iron-crown_commander.webp` | Hero Roland the knight commander, heavy plate, banner spear, steel-blue and gold, larger than common knight. |

---

## 3. 荒野氏族

配色：红褐 `#9a4a3a`、骨饰、兽皮。剪影靠斧、矛、狼、图腾杖。

### 3.1 士兵 / 工人

| 文件 | 提示词主体 |
|---|---|
| `unit_ally_wild-clan_worker.webp` | Wild-clan laborer, hunched orc-like worker, rope and hide sack, no weapon, red-brown cloth. |
| `unit_ally_wild-clan_axeman.webp` | Wild-clan axeman, heavy two-hand axe, fur mantle, thick silhouette, red-brown war paint. |
| `unit_ally_wild-clan_thrower.webp` | Wild-clan spear thrower, bundle of javelins, light hide armor, throwing pose silhouette. |
| `unit_ally_wild-clan_wolf-rider.webp` | Wild-clan wolf rider, rider with short spear on dire wolf, wide mounted silhouette. |
| `unit_ally_wild-clan_headhunter.webp` | Wild-clan headhunter, long throwing axe / heavy javelin, trophy necklace, ranged silhouette. |
| `unit_ally_wild-clan_shaman.webp` | Wild-clan shaman, bone staff with feathers, small totem charm, support caster silhouette. |
| `unit_ally_wild-clan_beast.webp` | Wild-clan war beast, armored boar-like brute, tusks, heavy frontline silhouette. |

### 3.2 英雄

| 文件 | 提示词主体 |
|---|---|
| `hero_wild-clan_blood-chief.webp` | Hero Grond the blood chief, massive orc warlord, two-hand axe, red-brown cape, gold hero rim. |
| `hero_wild-clan_wolf-mother.webp` | Hero Syl the wolf mother, huntress with longbow, wolf pelt hood, agile 3-head chibi. |
| `hero_wild-clan_prophet-shaman.webp` | Hero Ur the prophet shaman, tall staff, lightning charm, feather mantle, caster hero. |
| `hero_wild-clan_beastlord.webp` | Hero Karn the beastlord, rides a small war beast, heavy silhouette, gacha hero presence. |

### 3.3 专属建筑换皮

现行仍用人族 `SETTLEMENT_BUILDINGS` 外观。按同功能换皮，碰撞 kind 不变。

| 功能 kind | 氏族外观名 | 提示词主体 |
|---|---|---|
| keep | 战争营地 | Wild-clan war camp keep, hide tents around a bone totem pole, palisade of sharpened logs, red-brown banners. |
| barracks | 战争营地兵棚 | Wild-clan war lodge, hide roof, weapon racks, smoke hole. |
| stable | 兽栏 | Wild-clan beast pen, wooden fences, wolf skull gate. |
| abbey | 图腾祭坛 | Wild-clan totem altar, stacked carved poles, offerings, shaman circle. |
| siegeWorkshop | 斗兽坑 | Wild-clan beast pit, sunken arena, bone arches. |
| granary | 氏族粮囤 | Wild-clan grain cache, hide sacks and drying racks. |
| tower | 投矛台 | Wild-clan javelin platform, timber tower with hide roof. |
| wall | 木栅 | Wild-clan spiked log wall segment. |

---

## 4. 亡骨军团

配色：紫黑 `#5a3d72`、骨白、尸绿。剪影靠骷髅、镰、骨杖。

### 4.1 士兵 / 工人

| 文件 | 提示词主体 |
|---|---|
| `unit_ally_bone-legion_worker.webp` | Bone-legion grave digger, ragged undead worker, shovel, no armor, purple-black rags. |
| `unit_ally_bone-legion_skeleton.webp` | Bone-legion skeleton soldier, cheap bone armor, short sword, thin silhouette. |
| `unit_ally_bone-legion_bone-archer.webp` | Bone-legion skeleton archer, ribcage visible, short bow, quiver of bone arrows. |
| `unit_ally_bone-legion_ghoul.webp` | Bone-legion ghoul, hunched fast corpse-eater, claws, lean silhouette. |
| `unit_ally_bone-legion_death-knight.webp` | Bone-legion death knight on skeletal horse, heavy armor, purple plume. |
| `unit_ally_bone-legion_crypt-witch.webp` | Bone-legion crypt witch, tattered robe, skull staff, plague green mote. |
| `unit_ally_bone-legion_bone-golem.webp` | Bone-legion bone golem, stacked bones and iron bands, massive tank silhouette. |

### 4.2 英雄

| 文件 | 提示词主体 |
|---|---|
| `hero_bone-legion_bone-lord.webp` | Hero Kor the bone lord, crowned undead knight, soul lantern, purple-black cape. |
| `hero_bone-legion_lich.webp` | Hero Yandon the lich, frost crown, floating grimoire, ice-blue accents on purple robe. |
| `hero_bone-legion_banshee-queen.webp` | Hero Lilin the banshee queen, flowing spectral hair, scream pose, pale violet. |
| `hero_bone-legion_death-prince.webp` | Hero Mar the death prince, black rider, fear aura wisps, gacha presence. |

### 4.3 专属建筑（含墓场 / 屠宰场）

| 功能 kind | 亡骨外观名 | 提示词主体 |
|---|---|---|
| keep | 墓场主穴 | Bone-legion grave keep, mausoleum with green soul well, bone fence, purple banners. |
| barracks | 墓场 | Bone-legion graveyard barracks, open graves, bone piles, summoning circle. |
| taxOffice | 屠宰场 | Bone-legion slaughterhouse, hooks and corpse carts, grim but readable, not gore-splatter closeup. |
| abbey | 骨祭坛 | Bone-legion bone altar, skull pyramid, soul candles. |
| tower | 暗塔 | Bone-legion dark tower, rib-like buttresses, witch fire on top. |
| granary | 尸窖 | Bone-legion corpse vault, sealed stone crypt, not a farm granary. |
| wall | 骨墙 | Bone-legion wall of fused bones and iron stakes. |

---

## 5. 林间异境

配色：青绿 `#3d7a52`、树皮、月白。剪影靠荆棘、长弓、树冠、角鹰。

### 5.1 士兵 / 工人

| 文件 | 提示词主体 |
|---|---|
| `unit_ally_wildwood_worker.webp` | Wildwood forest worker, leaf cloak, basket of seeds, no weapon. |
| `unit_ally_wildwood_thorn-guard.webp` | Wildwood thorn guard, bark armor, thorny shield, sturdy tree-knight silhouette. |
| `unit_ally_wildwood_stalker.webp` | Wildwood windrunner scout, longbow, leaf cloak, slim ranged silhouette. |
| `unit_ally_wildwood_treant.webp` | Wildwood treant, walking tree with root feet, heavy nature silhouette. |
| `unit_ally_wildwood_hawk-rider.webp` | Wildwood hawk rider, elf on giant hawk, flying silhouette with wings spread. |
| `unit_ally_wildwood_druid.webp` | Wildwood druid, antler circlet, staff with leaves, support caster. |
| `unit_ally_wildwood_ancient-guardian.webp` | Wildwood ancient guardian, mobile ancient tree tower, huge rooted silhouette. |

### 5.2 英雄

| 文件 | 提示词主体 |
|---|---|
| `hero_wildwood_wood-warden.webp` | Hero Seran the wood warden, bark armor, thorn halo, heavy nature hero. |
| `hero_wildwood_wind-runner.webp` | Hero Lia the wind runner, longbow, leaf cape, agile elf hero. |
| `hero_wildwood_arch-druid.webp` | Hero Yilin the archdruid, dual nature motifs, staff and owl charm. |
| `hero_wildwood_ancient-one.webp` | Hero Woni the ancient heart, walking ancient tree hero, gacha presence. |

### 5.3 专属建筑（含月亮井）

| 功能 kind | 林间外观名 | 提示词主体 |
|---|---|---|
| keep | 生命之树 | Wildwood tree of life keep, giant living tree hall, roots as walls, teal banners. |
| barracks | 战争古树 | Wildwood war tree, hollow trunk barracks, hanging lanterns. |
| stable | 猎手大厅 | Wildwood hunter hall, antler gate, hawk perches. |
| abbey | 风之祭坛 | Wildwood wind altar, spiral leaves, open shrine. |
| spring / 新月亮井 | 月亮井 | Wildwood moon well, circular stone well with silver water and moon petals, healing spring landmark, readable at small size. |
| tower | 古树哨 | Wildwood living watch tree, archer nest in canopy. |
| wall | 荆棘篱 | Wildwood thorn hedge wall segment. |

---

## 6. 熔岩帝国

配色：橙红 `#b85c2a`、铁灰、炉火。剪影靠锤、火枪、炮管、巨兽。

### 6.1 士兵 / 工人

| 文件 | 提示词主体 |
|---|---|
| `unit_ally_magma-empire_worker.webp` | Magma-empire forge worker, soot apron, hammer and tongs, no combat weapon. |
| `unit_ally_magma-empire_hammer-infantry.webp` | Magma-empire hammer infantry, heavy plate, tower shield and warhammer, orange tabard. |
| `unit_ally_magma-empire_musketeer.webp` | Magma-empire musketeer, long musket, iron helm, ranged silhouette. |
| `unit_ally_magma-empire_mortar.webp` | Magma-empire mortar team, squat cannon and two crew, siege silhouette. |
| `unit_ally_magma-empire_siege-tank.webp` | Magma-empire siege tank, riveted iron hull, short cannon, heavy vehicle silhouette. |
| `unit_ally_magma-empire_sapper.webp` | Magma-empire sapper, tool belt, mine crate, support silhouette. |
| `unit_ally_magma-empire_fire-bomber.webp` | Magma-empire fire bomber, bandolier of flasks, short-range thrower silhouette. |
| `unit_ally_magma-empire_magma-beast.webp` | Magma-empire magma beast, molten hide, ember cracks, heavy fire-breath brute, larger than hammer infantry. |

### 6.2 英雄

| 文件 | 提示词主体 |
|---|---|
| `hero_magma-empire_forge-prince.webp` | Hero Helk the forge prince, ornate iron crown, tower shield, orange cape. |
| `hero_magma-empire_musket-captain.webp` | Hero Varn the musket captain, long rifle, powder horn, officer coat. |
| `hero_magma-empire_flame-priest.webp` | Hero Oren the flame priest, censer of fire, forge vestments. |
| `hero_magma-empire_siege-lord.webp` | Hero Dera the siege lord, heavy rider with ram-lance, gacha presence. |

### 6.3 专属建筑

| 功能 kind | 熔岩外观名 | 提示词主体 |
|---|---|---|
| keep | 熔炉主堡 | Magma-empire furnace keep, iron citadel with chimney glow, orange banners. |
| barracks | 锻造厅 | Magma-empire forge hall, anvils and open furnace. |
| siegeWorkshop | 军械库 | Magma-empire arsenal, cannon racks and iron doors. |
| pyromancerAcademy | 火药坊 | Magma-empire powder mill, sealed kegs, warning stripes, no explosion. |
| abbey | 熔炉祭坛 | Magma-empire furnace altar, molten basin, priest braziers. |
| tower | 瞭望炮楼 | Magma-empire cannon tower, iron turret, short barrel. |
| wall | 铁壁 | Magma-empire riveted iron wall segment. |

---

## 7. 机制图标（可选，面板用）

| 文件 | 提示词主体 |
|---|---|
| `skill_totem.webp` | Icon, wild-clan wooden totem pole, red-brown, simple silhouette. |
| `skill_corpse.webp` | Icon, bone-legion skull and grave soil, purple-black. |
| `skill_stealth.webp` | Icon, wildwood leaf fading into mist, teal. |
| `skill_root.webp` | Icon, wildwood roots gripping the ground, teal. |
| `skill_magma-breath.webp` | Icon, magma beast fire breath, orange-red. |
| `skill_moon-well.webp` | Icon, moon well with silver water, teal-white. |

---

## 8. 生产顺序建议

1. 四族工人 + 开局两兵种（玩家第一眼）。
2. 四族 3+1 英雄立绘（大厅与战场名牌）。
3. 专属主城 / 墓场 / 月亮井 / 图腾祭坛 / 熔炉（换皮辨识）。
4. 其余兵种与聚落建筑。
5. 机制图标。

生成后放到 `art/incoming/`，只服务本游戏的立绘不要 `promote-art` 进公共库。接入时改 `unitArt.js` / `heroArt.js` 登记路径，缺图继续回退程序化造型。
