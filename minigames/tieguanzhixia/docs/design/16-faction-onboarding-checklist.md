# 16 · 新增阵营接入清单（F5 配套）

> 框架 F1—F5 落地后，后续每加一个新阵营按本清单逐项接入，保证不破坏现有抽象层。
> 现有人族 `iron-crown` 是第一个登记阵营，可作为模板对照。
> **2026-12-22 更新**：装备/背包已改为阵营层持久化，图纸/铭刻/锻造移除；本清单中涉及“图纸/铭刻/锻造”的旧描述以 [17 · 装备跨局养成与合成系统](17-equipment-progression.md) 为准。新阵营的装备/配方/背包走 `campaignExpansion.js` 的通用数据；本族装备可后续按需拆分。

## 一、配置层（`src/config/factions/<factionId>/`）

1. 建目录与 `index.js`：导出阵营默认配置（`factionId / name / title / brief / order / playable / locked / unlock / palette / signature / heroes / units / talents / relics / campaign / tech / buildings / defaults / developPlans`）。
2. `heroes.js`：每名英雄补 `factionId` 字段；技能三槽 + 被动/光环 + 大招；`gacha: true` 标注卡池英雄；`unlockLevel` 写关卡解锁条件。
3. `units.js`：每兵种补 `factionId / role / attackType / armorType`；保留 `flying / swim / heal / pierce / antiAir` 等能力标记；`unlock` 写科技前置；成本与训练秒数走本族数值。
4. `talents.js`、`relics.js`、`campaign.js`（关卡序列）、`tech.js`（科技线/主城升级）、`buildings.js`（聚落建筑）按本族玩法填写；通用规则（克制表、中立建筑、经济口径）读 `shared/` 或现有 `config/campaign.js` 共享段，不要复制一份。
5. 在 `src/config/factions/registry.js` 的 `FACTION_REGISTRY` 追加阵营定义；`order` 控制大厅排序，`unlock` 写解锁方式。

## 二、存档层（无需改结构，只走白名单）

- 新阵营进度自动落到 `faction:<factionId>` 阵营层；全局层材料/保底/战史继续共享。
- `progressService.sanitizeFaction` 用 `heroIdsOf / unitIdsOf` 白名单裁剪熟练、招募、进修与持久装备背包（`inventory/equipment/nextItemId`）；新增阵营后确认脏 id 不会写进熟练字典与装备槽。
- 旧档迁移只针对默认阵营；新阵营首启为空档，不需要迁移逻辑。

## 三、运行时接入点

1. `world.faction = { id, config }`：战役/对战世界初始化时写入（参照 `systems/campaign.js createCampaignWorld`）。
2. 英雄/兵种表一律走解析器：`resolveHero(factionId, id)`、`unitsOf(factionId)`、`heroIdsOf(factionId)`；禁止再 import 人族 `HERO_ARCHETYPES / UNIT_TYPES` 直取。
3. 招牌机制：在阵营 `signature.id` 声明，运行时钩子位（经济结算 / 单位生成 / 受击 / 光环 / 技能施放）挂接；不改通用战斗循环。
4. 敌方/AI 模板：新族作为 AI 对手时，兵种表从阵营配置解析；AI 性格（莽推/龟守/运营/侦察）与阵营解耦，独立配置。

## 四、UI 与资产

1. 大厅阵营卡片：名称、简介、招牌机制、通关进度、配色，自动从注册表渲染（`FactionLobby`）。
2. 英雄立绘/兵种图标/建筑外观：缺资产时走程序化或共享兜底；新族配色与旗帜从 `palette` 注入 CSS 变量。
3. 面板文案（建筑名、兵种名、技能名、纲领名）全部读阵营配置，不写死人族名词。

## 五、自检清单（接入完成前逐项过）

- [ ] 注册表能 `getFaction` 取到新阵营，`resolveHero / resolveUnit` 不回退到默认族。
- [ ] 新阵营存档独立：清掉旧族熟练不影响新族；新族通关写进自己的 `faction:<id>` 键。
- [ ] 战役关卡引用的兵种/科技/英雄在阵营配置内都存在，启动配置校验无缺项。
- [ ] 卡池英雄/兵种清单按本族枚举，不出现人族 id。
- [ ] 大厅切换阵营后，英雄名册、兵种图鉴、熟练/天赋/圣物页刷新为本族内容。
- [ ] 随机对战可选新阵营出战；AI 盟友/对手按各自配置出兵。
- [ ] `project-index.json` 重新生成，新模块已登记；语法检查通过。
