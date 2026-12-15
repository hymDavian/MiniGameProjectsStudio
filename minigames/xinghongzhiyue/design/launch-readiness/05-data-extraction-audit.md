# 05 · 物编抽取能力审计

> 审计时间：2026-12-12 · 结论：**链路是通的，但有 5 个盲区会让「在物编里改」变成无效操作。**

## 1. 现有链路

```
object-editor/index.html
  ├─ 读 ../data/<key>.json （http 下 fetch；file:// 用 db.js 快照）
  ├─ 编辑 5 个页签：单位 / 物品 / 技能 / 魔法效果 / 触发器
  └─ 保存 → 写 data/*.json 8 段 + 重新生成 data/gameData.js + 回写 object-editor/db.js

data/gameData.js  ← logic.js 的 import 源（唯一运行时入口）
  export const units / items / abilities / buffs / triggers / recipes / shop / meta
```

已验证：`logic.js:2` 从 `gameData.js` 取 8 段；`EffectRuntime.js`、`TriggerEngine.js` 也从 `getDb()` 取。**链路本身可用。**

## 2. 五个盲区

| # | 盲区 | 证据 | 后果 |
|---|------|------|------|
| B1 | 物编里的敌人是死数据 | `units.json` 有 wolf/gnoll/ogre；但 `makeEnemy()`（`logic.js:203`）用公式 `28 + tier*18` 生成，`CAMP_NAMES`（218 行）硬编码名字。`DATA_UNITS` 只在 `baseHeroes()`（191 行）被读 | 在物编里改狼的血量**完全不生效**，且没有任何报错 |
| B2 | `affixes.json` 是孤儿 | 文件存在（1.7 KB），但 `AffixKit.js:4` 读的是 `data/affixes.js` | 改 JSON 无效，且两份内容会漂移 |
| B3 | 配方/商店能存不能编 | `DATA_FILES` 含 recipes/shop，但 `TABS` 只有 5 个 | 只能手改 JSON |
| B4 | 9 类内容物编完全够不到 | 成就、词缀、数值、难度、契约、支线、种族枢纽、挑战 BOSS、过场脚本、任务链全部写死在 `.js`/kit 内 | 任何微调都要改代码 |
| B5 | 资源零引用机制 | 无音效/BGM/语音/立绘/图标的 id → 路径表 | 后面批量产出的素材无处挂载 |

## 3. 抽取分级

| 级别 | 内容 | 能否抽 | 做法 | 本期 |
|------|------|--------|------|------|
| A · 纯数值 | 敌人模板、平衡、难度乘区、相机、泉水 | 可以，零风险 | JSON + 读表，数值保持完全一致 | ✅ 做 |
| B · 结构表 | 词缀、成就/徽章、支线、契约模板、挑战 BOSS、种族枢纽商品 | 可以 | JSON + 表编辑 UI | 词缀/成就 ✅；其余下期 |
| C · 叙事脚本 | 22 段过场、对话、镜头 | 可以，但需专用编辑器 | 时间轴 + 台词表 | 下期（先抽数据不改结构） |
| D · 关卡拓扑 | `data/maps/formal_ch*.js` 已是数据 | 需要地图编辑器 | 瓦片/区域/屏障可视化 | 不做（成本高、收益低） |
| E · 算法 | 伤害公式、寻路、AI 状态机、仇恨 | **不抽** | 保持代码 | — |

判断标准：**「策划会想改」且「改了不会破坏不变量」→ 抽；「程序才会改」→ 留代码。**

## 4. 目标架构（本期落地）

```
data/*.json                 ← 物编唯一真源
  meta / units / enemies / items / abilities / buffs
  affixes / achievements / badges / balance / difficulty / assets
  recipes / shop / triggers

data/gameData.js            ← 由物编保存时生成，导出全部段
data/affixes.js             ← 改为 re-export（薄壳，消除双源）
data/achievements.js        ← 同上
data/balance.js             ← 只保留函数（xpToNextLevel 等），数值取自 gameData

kits/AssetRegistry.js       ← 资源槽：id → url，缺失返回 null 并走程序化兜底
logic.js / kits/*.js        ← 只读表，不写死内容
```

## 5. 资源槽规范（B5 的解法）

命名：`<类型>.<域>.<标识>`

| 前缀 | 用途 | 缺失时兜底 |
|------|------|------------|
| `sfx.*` | 打击/技能/拾取/UI | 现有方波合成 |
| `bgm.*` | 大厅/各章/头目 | 静音 + 低频底噪 |
| `voice.*` | 角色台词配音 | 只显示字幕 |
| `icon.*` | 物品/技能/徽章图标 | 程序化色块 + 首字 |
| `portrait.*` | 对话立绘 | 体素头像 |
| `model.*` | 外部模型（预留） | 程序化体素 |
| `ui.*` | 面板底图/边框 | 纯 CSS |

`data/assets.json` 只需写 `{ "id": "sfx.hit", "type": "sfx", "url": "assets/audio/sfx/hit.mp3", "state": "todo" }`。
`state` 取 `todo / wip / done` —— **这是给你批量生产素材用的工单表**，物编里能一眼看到还缺什么。

## 6. 需要你决议的 8 件事

| # | 决议 | 选项 | 我的默认（已按此开工） |
|---|------|------|------------------------|
| D1 | 数据真源形态 | A: JSON 为真源 + 生成 gameData（推荐）<br>B: 继续手写 .js | **A** |
| D2 | 存档结构可否不兼容升级 | A: 允许，带 v4→v5 迁移<br>B: 必须兼容旧档 | **A**（新增字段全部可选，旧档可读） |
| D3 | 是否允许把 `affixes.js`/`achievements.js` 降为薄壳 | A: 允许（消除双源）<br>B: 保留两份 | **A** |
| D4 | 本期物编页签范围 | A: 敌人/词缀/成就/数值/难度/资源（推荐）<br>B: 再加契约/支线/挑战/过场 | **A**，其余下期 |
| D5 | 资源槽命名规范 | 见 §5 | **按 §5 执行** |
| D6 | 商业化尺度 | A: 先只做 RV + 订阅，内购等版号<br>B: 立刻上内购 | **A** |
| D7 | 突围模式是否占大厅首屏 | A: 是，战役改名「远征」<br>B: 战役保持首屏 | **B 先保持**，等突围做完再切 |
| D8 | 音频素材来源 | A: 先程序化兜底 + 留槽位，素材后补（推荐）<br>B: 等素材齐再接线 | **A** |

> 以上默认值只影响「先做什么」，都可以在不改架构的前提下改回来。