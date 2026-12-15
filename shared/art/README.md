# 公共美术库

登记在 `catalog.json`。子游戏通过：

```text
node tools/pipeline.mjs copy-art --game <id> --asset <资源id>
```

## 《噬渊回廊》已入库（可复用）

| 类别 | 数量级 | catalog 前缀 | 说明 |
|------|--------|--------------|------|
| 程序化 SVG 图标 | ~65 | `icons.sy.*` | 主界面入口、技能、状态、敌人意图（`scripts/build-ui-icons.mjs` 生成） |
| 战斗/UI 音效 | ~100 | `audio.sy.sfx.*` / `audio.sy.skill.*` | 点击、受击、治疗、技能音效等 |
| 地牢地砖 | 6 | `ui.sy.scene.*` | 余烬/霜墓/腐化墙地 WebP |

**未入库**：角色语音、立绘、敌怪立绘、装备/遗物图、BGM、行走动画、战斗特效序列。

重新同步源游戏素材：

```text
node tools/import-shiyuanhuilang-art.mjs
node tools/import-shiyuanhuilang-art.mjs --source G:\MyProjects\233\shiyuanhuilang
```

导入摘要：`sources/shiyuanhuilang-import.json`。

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
