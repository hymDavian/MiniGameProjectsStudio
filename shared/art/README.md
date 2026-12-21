# 公共美术库

登记在 `catalog.json`。子游戏通过：

```text
node tools/pipeline.mjs copy-art --game <id> --asset <资源id>
```

## 《噬渊回廊》已入库（可复用）

来源 `sourceGame: shiyuanhuilang`，保留既有 `sy-` 前缀与 `icons.sy.*` / `audio.sy.*` / `ui.sy.*` id。

| 类别 | 数量 | 目录 / 前缀 | 说明 |
|------|------|-------------|------|
| 程序化 SVG 图标 | 87 | `icons/sy-*.svg`（`icons.sy.*`） | 主界面入口、技能、状态、敌人意图 |
| 装备 / 遗物 / 事件图标 | 24 / 20 / 23 | `icons/sy/equipment|relic|event/` | 装备、遗物、事件 WebP 图标 |
| 角色形象 / 九宫格 | 43 / 2 | `characters/sy/portraits/`、`ui/sy/9slice/` | 英雄形象、按钮九宫格 |
| 敌人 / 攻击图 | 18 / 42 | `characters/sy/enemy/`、`characters/sy/attack/` | 敌怪与角色攻击姿态 WebP |
| 动画序列帧 | 14 组 | `characters/sy/animations/<单位>/<动作>/` | `sheet.webp` + `animation.json` |
| 战斗特效 | 89 | `vfx/sy/` | 战斗特效 WebP |
| UI 素材 | 40 | `ui/sy/`、`ui/sy-*.webp` | 场景地砖 6、背景 2、印记 10、生成素材 19、杂项 1、九宫格 2 |
| 音频 | 945 | `audio/`、`audio/voice/` | BGM 10（m4a+wav）、音效 120、角色语音 815 |
| 宣传参考 | 3 | `promo/sy-promo-*` | 封面、应用图标、图标骨架 |

**未入库**：`images/opt`、`images/runtime` 压缩副本，`images/processed` 重复圆角图标，`screenshots` 运行截图，`vendor` / `platform-sdk` / `data` 运行时配置，`generated/<uuid>` 一次性生成缓存。

重新同步源游戏素材：

```text
node tools/import-shiyuanhuilang-art.mjs --dry-run   # 干跑预览
node tools/import-shiyuanhuilang-art.mjs             # 复制并登记 catalog
node tools/import-shiyuanhuilang-art.mjs --source G:\MyProjects\233\shiyuanhuilang
```

导入摘要：`sources/shiyuanhuilang-import.json`。

## 《玄荒》pack 已入库（可复用）

来源 `sourceGame: xuanhuang`，取自 Livingworld `packs/xuanhuang/assets/textures/icons`，文件 `xh-` 前缀，catalog 前缀 `icons.xh.*`。

| 类别 | 数量 | 目录 | 说明 |
|------|------|------|------|
| 物品图标 | 26 | `icons/xh/items/` | 物品/材料 PNG |
| 技能图标 | 22 | `icons/xh/skills/` | 技能 PNG |
| 状态图标 | 7 | `icons/xh/status/` | Buff/状态 PNG |
| 技艺图标 | 4 | `icons/xh/techniques/` | 技艺 PNG |

```text
node tools/import-xuanhuang-art.mjs --dry-run
node tools/import-xuanhuang-art.mjs
```

导入摘要：`sources/xuanhuang-import.json`。

## 《九幽武道录》Assets 已入库（可复用）

来源 `sourceGame: jiuyou`，取自 `九幽武道录/story/JiuyouWudao/Assets`，文件 `jy-` 前缀并按类别分目录，catalog 前缀 `icons.jy.*` / `ui.jy.*` / `vfx.jy.*` / `terrain.jy.*` / `maps.jy.*` / `characters.jy.*` / `audio.jy.*` / `promo.jy.*`。

| 类别 | 数量 | 目录 | 说明 |
|------|------|------|------|
| 图标 | 223 | `icons/jy/` | 技能 85、装备 item1/item2/weapon1/weapon2、其他 10 |
| UI | 29 | `ui/jy/ui/` | 根目录 + common-1 / common-2 / icons-1 |
| 特效序列帧 | 88 | `vfx/jy/vfx-pack-*/` | 5 个 VFX 包 + manifest |
| 场景插画 | 19 | `maps/jy/illustration/` | 章节场景插画 PNG |
| 地形/装饰 | 163 | `terrain/jy/` | 纹理 13、装饰 d1–d9、测试房与地图散图 |
| 单位序列帧 | 369 | `characters/jy/units/<单位>/` | 61 个单位目录的 idle/walk/hurt/dead/skill 帧 + `info.json` |
| 音频 | 45 | `audio/jy/` | 场景 BGM 12（原始 WAV，约 290MB）+ 音效 33 |
| 宣传视频 | 4 | `promo/jy-promo-*` | 宣传/营地 GIF + OGG |

已跳过 Godot `.import` 元数据与 `.gitkeep`。JSON 清单与单位帧配置登记为 `data.jy.*`。

```text
node tools/import-jiuyou-art.mjs --dry-run
node tools/import-jiuyou-art.mjs
```

导入摘要：`sources/jiuyou-import.json`。

## `G:\MyProjects\资源` 素材包已入库（可复用）

一个脚本同步四套素材包，许可文件归档到 `sources/licenses/`：

| 来源 | sourceGame | 数量 | 目录 / catalog 前缀 | 说明 |
|------|-----------|------|---------------------|------|
| 像素素材包-小苏早睡 | `xiaosu` | 112 | `characters/xs/<角色>/<base|with-shadows|shadow>/`、`terrain/xs/tilemaps/`、`art-source/xs/` | 6 角色序列帧 104、瓦片地图 1、Aseprite 源文件 7；`characters.xs.*` / `terrain.xs.*` / `data.xs.*` |
| Kenney Foliage Pack | `kenney` | 220 | `terrain/kn/foliage/` | 植被 PNG Default 106 + Retina 106、图集 PNG+XML 4、瓦片条 2、SVG 1、预览 1 |
| Kenney Medieval RTS | `kenney` | 260 | `terrain/kn/medieval-rts/`、`characters/kn/medieval-rts/` | 地形/建筑/瓦片/单位 PNG Default+Retina、图集 PNG+XML、瓦片条、SVG、预览 |
| Kenney Particle Pack | `kenney` | 97 | `vfx/kn/particle/` | 透明底粒子 PNG 80 + 旋转版 16（+预览） |

已跳过 `Thumbs.db`、SWF 旧格式（矢量已收 SVG）、黑底粒子副本（与透明底同图）、`particlePack_samples.unitypackage` Unity 示例工程与品牌预览图。

```text
node tools/import-resource-packs-art.mjs --dry-run
node tools/import-resource-packs-art.mjs
```

导入摘要：`sources/xiaosu-import.json`、`sources/kenney-import.json`。

## 子游戏素材已入库（可复用）

| 子游戏 | sourceGame | 数量 | 用途分类 | 目录 / catalog 前缀 |
|--------|-----------|------|----------|---------------------|
| 《城堡争锋》`chengbaozhengfeng` | `chengbaozhengfeng` | 161 | 单位 9、建筑 19、城堡 3、技能图标 18、角色/动作素材 101、道具图标 3、背景 2、BGM 3、封面与应用图标 2 | `characters/cbzf/`、`icons/cbzf/`、`ui/cbzf/`、`audio/cbzf/`、`promo/cbzf-*` |
| 《符文战》`fuwenzhan` | `fuwenzhan` | 122 | 角色部件/序列帧 42、道具图标 25、地形与机关 16、特效 9、UI 素材 9、场景/概念图 6、动画配置 7、音效 6、封面与应用图标 2 | `characters/fwz/`、`icons/fwz/`、`terrain/fwz/`、`vfx/fwz/`、`ui/fwz/`、`maps/fwz/`、`audio/fwz/`、`promo/fwz-*` |
| 《铁冠之下》`tieguanzhixia` | `tieguanzhixia` | 49 | 单位 12、建筑 19、技能图标 5、地形纹理 3、音效 8、BGM 1、战场背景 1 | `characters/tgx/`、`icons/tgx/`、`terrain/tgx/`、`audio/tgx/`、`ui/tgx/` |

- 《城堡争锋》跳过：`dist`/`channels` 构建副本、`screenshots`、`exports` 宣传产物、`images/processed` 重复图、未引用的 `generated` 缓存。文件名尾部的 10 位内容哈希入库时已去掉。
- 《符文战》跳过：`dist`/`node_modules`/`vendor`、`images/processed` 重复图、`generated/` 下 10 个未被清单或文档引用的缓存；被引用的 8 张生成图与 `sprite/` 序列帧包已连同配置 JSON 一起入库。

```text
node tools/import-chengbaozhengfeng-art.mjs --dry-run
node tools/import-chengbaozhengfeng-art.mjs
node tools/import-fuwenzhan-art.mjs --dry-run
node tools/import-fuwenzhan-art.mjs
```

导入摘要：`sources/chengbaozhengfeng-import.json`、`sources/fuwenzhan-import.json`。

## 《暗黑回响》已入库（可复用）

来源游戏 `sourceGame: anheihuixiang`，catalog 前缀 `de.`；文件统一 `de-` 前缀、连字符命名，原游戏目录资源不改动。

| 类别 | 数量 | 目录 | 说明 |
|------|------|------|------|
| 技能图标 | 16 | `icons/skill/` | 四职业技能徽章 |
| 符文图标 | 33 | `icons/rune/` | 01–33 符文 |
| 宝石图标 | 6 | `icons/gem/` | 红宝石/蓝宝石/黄玉/绿宝石/钻石/骷髅 |
| 装备图标 | 23 | `icons/item/` | 武器/护甲/头盔/手套/盾/靴/腰带/护符/戒指 + 传说装备图标 |
| 词缀徽章 | 8 | `icons/affix/` | 生命/法力/抗性/速度/寻宝/伤害/防御/暴击 |
| 品质底框 | 6 | `icons/frame/` | 普通/优秀/魔法/稀有/套装/传说 |
| UI 元素 | 13 | `icons/ui/` | 面板/按钮/页签/技能槽/血球/蓝球/经验条等 |
| 图标图集 | 3 | `icons/atlas/` | 宝石骷髅图集、狂战技能图集、法师圣骑技能图集 |
| 怪物立绘 | 8 | `characters/monsters/` | 巨蛛/僵尸蛮怪/骷髅战士/翼魔/羊魔/地狱犬/兜弓游侠/古树长者 |
| 地牢地形 | 8 | `terrain/dungeon/` | 地牢地面 6 + 墙 2 |
| 自然地形 | 8 | `terrain/natural/` | 地面 4 + 水面 2 + 景物 2 |
| 草地地砖 | 35 | `terrain/grass/` | 草地地砖 32 + 无缝/装饰样例/过渡条 |
| 音频 | 19 | `audio/` | BGM 2 + 技能/受击音效 16 + 角色语音 1 |
| 宣传参考 | 5 | `promo/` | 封面/应用图标/主视觉/符文图标/狼概念稿（含品牌字样，复用前注意） |

**未入库**：四职业立绘/头像/形象、2D 行走/攻击序列帧、3D GLB 模型（按需求排除英雄相关形象）；特效为代码 Canvas 绘制，无静态序列帧。

重新同步本游戏素材：

```text
node tools/import-anheihuixiang-art.mjs            # 干跑预览
node tools/import-anheihuixiang-art.mjs --apply   # 复制改名并登记 catalog
```

## 《铁冠之下》已入库（可复用）

来源游戏 `sourceGame: tieguanzhixia`，catalog 前缀 `tgx.`；路径 `characters/tgx`、`icons/tgx`、`terrain/tgx`、`audio/tgx`、`ui/tgx`，原游戏目录资源不改动。

| 类别 | 数量 | 目录 | 说明 |
|------|------|------|------|
| 兵种单位 | 12 | `characters/tgx/units/` | 友方 7（盾卫/弓手/工兵/骑兵/涉水/医疗/飞行）+ 敌方 5（步兵/弓手/蛮兵/医疗/飞行），透明底 Q 版静态单图 |
| 建筑 | 19 | `characters/tgx/buildings/` | 王城/箭塔/兵营/民居/码头/农场/矿场/营地/关卡/据点/废墟等，含 locked 变体 |
| 技能图标 | 5 | `icons/tgx/skills/` | 护盾/冲刺/召回/穿透/诅咒，去尾内容哈希 |
| 地形纹理 | 3 | `terrain/tgx/` | 草地/泥土/水面平铺纹理 |
| 音效 | 8 | `audio/tgx/sfx/` | 命中/受击/下令/交付/波次/升级/胜利/失败 |
| 音乐 | 1 | `audio/tgx/bgm/` | 场景循环 BGM `campaign-loop` |
| 战场背景 | 1 | `ui/tgx/bg/` | 夜间城堡阵地战场全景（无标题文字） |

**未入库**：3 张职业英雄形象（盾卫/游侠/法师）、`images/character` 27 张未引用混杂图、`generated/<uuid>` 角色样例调试图、`generated-assets` 带哈希重复副本、提审封面/图标/截图、两张带“铁冠之下”标题文字的主视觉背景、未引用的 `ai_sfx_*`/`ai_music_*`、专属角色部件图集；`channels/taptap/public` 为渠道构建副本。

重新同步本游戏素材：

```text
node tools/import-tieguanzhixia-art.mjs --dry-run   # 干跑预览
node tools/import-tieguanzhixia-art.mjs              # 复制改名并登记 catalog
```

导入摘要：`sources/tieguanzhixia-import.json`。
