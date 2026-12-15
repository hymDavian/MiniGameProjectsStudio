# 资源可读命名约定

> 2026-11-26 起适用。旧路径对照表：`docs/assets/ASSET_RENAME_MAP.json`。批量重跑：`python scripts/tools/rename_readable_assets.py`（已执行后勿重复跑）。

## 主批次（本作 AI 生图）

引擎路径均相对 `assets/`，写作 `image/art/<场景>/<语义 id>.png`：

| 目录 | 场景 | 文件名示例 |
|---|---|---|
| `art/promo/` | 发布 / 主 KV | `keyart_title.png` |
| `art/heroes/` | 英雄立绘 | `hero_knight.png` |
| `art/enemies/` | 敌人图鉴 | `ash_beast.png` |
| `art/maps/` | 战役地图卡 | `m01_awakening.png` |
| `art/chapters/` | 章节徽章 | `m01.png` |
| `art/skills/` | 技能图标 | `fireball.png` |
| `art/buffs/` | 状态 Buff | `burn.png` |
| `art/items/` | 物品 | `emberstone.png` |
| `art/relics/` | 遗物 | `brittle_focus.png` |
| `art/achievements/` | 成就 | `platinum.png` |
| `art/currency/` | 货币 | `stardust.png` |
| `art/frames/` | 品质框 | `legendary.png` |
| `art/talents/` | 天赋节点 | `knight_a.png` |
| `art/followers/` | 随从 | `ash_militia.png` |
| `art/ui/` | 功能图标 | `shop.png` |
| `art/stats/` | 属性小图标 | `atk.png` |

登记表：`scripts/Game/Data/Art.lua`（键名与文件名一致，无时间戳后缀）。

## 暗黑回响迁入（Legacy）

| 目录 | 内容 |
|---|---|
| `image/legacy/hero/` | 四职业 portrait / avatar / figure |
| `image/legacy/skill/` | 职业技能图标 |
| `image/legacy/affix/` | 词缀图标 |
| `image/legacy/item/` | 底材装备剪影 |
| `image/legacy/ui/` | UI 九宫 / 血球等 |
| `image/legacy/gem/` `rune/` `quality/` `unique/` | 宝石 / 符文 / 品质框 / 暗金 |
| `image/legacy/key/` | 主 KV、符文键图标 |
| `image/legacy/texture_ref/` | 地表 / 氛围参考（原 `textures/generated_*`） |
| `image/legacy/draft/` | 未入库概念稿（原 `_unmapped`） |
| `image/legacy/misc/` | 单段键名（如 `manifest`） |

Lua 解析：`Game.Data.LegacyArt` → `LegacyArt.Image("affix_magic_find")` → `image/legacy/affix/magic_find.png`。

音频：`audio/legacy/bgm_*.ogg`、`sfx_*.ogg`、`voice_*.ogg`（见 manifest `audio` 段）。

## MCP / 参考图

| 路径 | 用途 |
|---|---|
| `image/ref/mcp_hero_knight_reference_1k.png` | 3D 生模参考 |
| `image/ref/mcp_hero_knight_{front,back,left,right}.png` | 四向预览 |