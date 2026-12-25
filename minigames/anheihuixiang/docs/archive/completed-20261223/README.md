# 2026-12-23 批次归档

> 归档时间：2026-12-24。本批文档从 `docs/` 第一级移入此处。  
> 内容覆盖手感/特效/环境/音频预案、素材盘点、粒子匹配、环境美化落地记录、地牢机关设计与交接提示词。

## 文件

| 文件 | 说明 |
| --- | --- |
| `update-design-20261223-combat-fx-env-audio.md` | 手感、特效、环境、音频升级预案 |
| `update-design-20261223-asset-prompts.md` | AI 素材提示词 |
| `asset-inventory-20261223.md` | 生成素材归类与接入记录 |
| `particle-fx-matching-20261223.md` | 公共粒子素材与程序化特效对照 |
| `remaining-procedural-fx-20261223.md` | 剩余程序化特效盘点 |
| `environment-polish-20261223.md` | 环境美化细化与 E1～E4 落地记录 |
| `dungeon-traps-design-20261223.md` | 地牢机关设计预案 |
| `dungeon-traps-implementation-prompt-20261223.md` | 机关系统交接提示词 |

## 归档时的实现口径

- 机关、密室、机关护符祝福已进入 `src/game/traps.js`、`dungeon.js`、`blessings.js`。设计稿开头仍写「尚未实现」，以源码为准。
- 命中停顿、部分正式特效、环境光点/风摆/雾团已进渲染与世界循环。
- 树木 billboard 已回退几何树；投射物本体等素材缺口仍在，留给后续表现批次，不纳入 V2 阶段 A。

V2.0 现行入口见 [`../../README.md`](../../README.md)。
