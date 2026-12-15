# 《暗黑回响》资源盘点与清理记录

> 盘点时间：2026-11-22。依据：`src/game/artAssets.js`、`heroModels.js`、`monsterModels.js`、`wolfModels.js`、`audioCatalog.js`、`dungeonLandscape.js` 的真实引用，以及项目资源标注与既有资源文档。

## 1. 运行时实际占用

| 类型 | 数量 | 引用入口 |
| --- | ---: | --- |
| 静态图片 | 119 | `artAssets.js` 的 `ART` 全量 |
| 环境纹理 | 7 | `dungeonLandscape.js` 的森林湖岸包 |
| 英雄 GLB | 4 | `heroModels.js` |
| 怪物 GLB | 8 | `monsterModels.js` |
| 幽狼 GLB | 1 | `wolfModels.js` |
| 音频 | 19 | `audioCatalog.js`（2 BGM、16 技能音效、1 商店语音） |
| 序列帧包 | 10 | `SPRITE_ANIMATIONS` 与 `docs/resource_plan.md` |

这些运行时资源全部保留，不参与清理；只对未被引用或非运行时的素材做下架/整理。

## 2. 已确认清理范围

### A. 纯垃圾 / 处理中间件（7 个）

| 文件 | 状态 |
| --- | --- |
| `public/foo.ts` | 已删除（0 字节空文件） |
| `public/images/processed/processed-bbdd8f747a.jpg` | 已删除（绿幕处理中间件） |
| `public/images/processed/project-icon-2740f7ea6a.png` | 已删除（正式图标副本） |
| `public/images/generated-assets/` 下 4 张缩略派生图 | 已删除（`ART` 不引用） |

### B. 题材不符的误生成图片（10 张）

`public/images/character/generated_20261121_164*.webp`，内容为中式牌楼、殿宇、民居、水井、松树、垂柳，与本作写实暗黑奇幻风格不符，且无代码引用。用户已确认，10 张全部删除。

### C. 明确保留、转入上架包

- 2026-11-14 早期角色/图标草稿 7 张；
- 2026-11-16 石墙/熔岩/地表纹理 9 张；
- 2026-11-16 怪物造型参考图 8 张；
- 幽狼概念图 1 张；
- BGM 原始曲 2 条；
- 3D 基础/早期模型 10 个（5 个 `base-*`、4 个暗黑奇幻角色、1 个幽狼静态源）。

这些资源不再被运行时引用，但仍具备复用、留档或出售价值，因此不按垃圾删除。

## 3. 上架授权结论

用户确认：项目内 3D 模型均为本地 AI 生成，可自由使用。因此 4 个英雄、8 个怪物、1 个幽狼共 13 个运行时 GLB 均可进入付费素材包。

## 4. 不进入公共资源库

- `public/terrain/wc3grass/`：第三方《魔兽争霸3》地形贴图，仅游戏内使用。
- `public/vendor/`、`public/platform-sdk/`、`public/*-runtime.json`、`asset_manifest.json`：引擎、平台与项目配置。
- `public/project-icons/`、`public/project-covers/`、`docs/`：项目资料和开发留档。

## 5. 清理后的影响

A、B 两组共 17 个文件已全部删除，均不被运行时引用，不影响菜单、选人、战斗、营地、音频或资源预加载。运行时代码与资源路径未改动。
