# 猩红之约 · 程序化体素角色流水线

本工作室 **没有可用的程序化 / AI 3D 模型生成能力**（`3d-asset` 所需模型当前不可用）。本流水线按 Douglath「voxel-chibi-character」开源技能包的思路，在项目内实现 **character-spec → 程序化体素网格** 的美术资产生产路径。

## 与上游技能包的关系

| 项 | 说明 |
| --- | --- |
| 灵感 | Q 版体素、character-spec、配件/配色分离、预览验收 |
| 软件许可 | 上游通用技能/脚手架为 Apache-2.0 |
| 不复用 | **不复制** 上游范例角色几何、GLB、配色参数 |
| 本项目产出 | 《猩红之约》原创规格与 `VoxelChibiKit` 几何，权利归本项目 |

可选：需要精细骨骼/表情 GLB 时，可在仓库外单独使用上游 scaffold，再人工改造型；RTS 战场默认用运行时程序化网格（多单位更轻）。

## 目录

```
data/character-specs.json     # 权威规格（配色 / 部件 / 原型）
data/characterSpecs.js        # 运行时 ESM（由 generate 同步）
kits/VoxelChibiKit.js         # 程序化建网格
tools/voxel-pipeline/         # 本流水线
  generate.mjs                # 同步 JS、写 manifest、出预览页
  preview.html                # 全角色陈列预览
assets/models/manifest.json   # 素材清单
```

## 工作流

1. 编辑 `data/character-specs.json`（新角色或改配色/发型/盔甲）。
2. 运行：

```powershell
node tools/voxel-pipeline/generate.mjs
```

3. 打开 `tools/voxel-pipeline/preview.html` 验收造型。
4. 游戏内 `client.js` 通过 `VoxelChibiKit.buildVoxelChibi` 按 `specId` 实例化单位。

## 规格字段（摘要）

- `archetype`: `swordsman` | `bruiser` | `mage` | `npc` | `beast` | `humanoid` | `brute` | `boss` | `softbody`
- `animClass`: `biped_melee` | `biped_caster` | `quadruped` | `softbody` | `mounted_melee` | `mounted_caster`  
  （骑乘：坐骑四足走路，骑手负责攻击/施法）
- `palette`: skin / hair / cloth / accent / boot / iris / trim
- `parts`: hair / armor / cape / hat / ears / tail / weaponHint
- `scale`: 相对体型

动画运行时：`kits/VoxelAnimKit.js`。第一章村庄北角有 `测·战士/法师/多足/软体` 高血低伤假人，专供观感试打。

## 署名（自愿）

生成工具思路：使用技能思路来源 @Douglath / voxel-chibi-character。
