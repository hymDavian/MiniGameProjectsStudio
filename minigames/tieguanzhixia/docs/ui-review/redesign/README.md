# 《铁冠之下》UI 优化设计 · 战场指挥台 + 清爽化界面

本目录是基于 [`../narrow-844x390/`](../narrow-844x390/index.md) 现有 35 张 844×390 @2x 截屏完成的 **UI 优化视觉设计稿与规范**，属于设计交付，不修改任何游戏运行时代码。

## 快速打开

- [00-cover.html](00-cover.html) — 总览画廊（推荐入口）
- **战场与结算（01–04）**
  - [01-battle-hud.html](01-battle-hud.html) — 战斗 HUD · 英雄操作优先
  - [02-castellan-command.html](02-castellan-command.html) — AI 城主指挥与执行反馈
  - [03-city-affairs.html](03-city-affairs.html) — 城务 · 军务 / 情报 / 分点工事
  - [04-victory-ceremony.html](04-victory-ceremony.html) — 胜负仪式（页头可切换胜利/失败态，或加 `?state=defeat`）
- **主界面与功能界面 · 清爽化（08–11）**
  - [08-main-menu.html](08-main-menu.html) — 主界面 · 大背景 + 简入口
  - [09-hall-and-setup.html](09-hall-and-setup.html) — 战役大厅 / 英雄整备 / 随机配置（页头三态切换，或 `?state=hall|hero|random`）
  - [10-function-drawers.html](10-function-drawers.html) — 局内功能抽屉 · 补给计策 / 金库 / 科技树 / 系统设置（页头四态切换，或 `?state=supply|vault|tech|system`）
  - [11-clean-layout-rules.html](11-clean-layout-rules.html) — 清爽化规则 · 空白治理对照与 C-01~C-08 验收线
- **规范与工程交付（05–07）**
  - [05-design-system.html](05-design-system.html) — 组件库、尺寸、间距、颜色与字体规范
  - [06-motion-storyboard.html](06-motion-storyboard.html) — 按钮/弹窗/抽屉/转场与战场反馈动画分镜
  - [07-interaction-spec.html](07-interaction-spec.html) — 交互状态、组件行为与验收标准
- [spec/UI设计规范.md](spec/UI设计规范.md) — 完整文字版设计与验收规范

设计稿页头可点「切换尺寸标注」，或用 `?annot=1` 直接打开标注版。

## 高清 PNG

`png/` 下共 20 张，主画面为 3× 设备像素比导出的 **2532×1170**（游戏画面），整页规范板为 2× 导出：

| 文件 | 内容 |
|---|---|
| `01-battle-hud.png` / `01-battle-hud-annotated.png` | 战斗 HUD 纯净版 / 尺寸标注版 |
| `02-castellan-command.png` | 军令回执 + 指挥军令台 |
| `03-city-affairs.png` | 城务总览 |
| `04-victory.png` / `04-defeat.png` | 胜利 / 失败仪式 |
| `08-main-menu.png` / `08-main-menu-annotated.png` | 主界面大背景版 / 尺寸标注版 |
| `09-hall-levels.png` / `09-hall-hero.png` / `09-random-setup.png` | 战役大厅选关 / 英雄整备 / 随机对战配置 |
| `10-supply-stratagem.png` / `10-vault.png` / `10-tech.png` / `10-system.png` | 补给计策 / 金库储备 / 科技树 / 系统设置 |
| `00-cover-sheet.png` / `05`~`07`-sheet / `11-clean-rules-sheet.png` | 总览与规范整页板 |

## 设计主线

1. **战场指挥台风格**：深蓝黑钢 `#0C1420`、旧金 `#E0BE78`、军团绿 `#7CC49A`、赤铜红 `#E8836C`，双层钢边 + 铆钉 + 金压线。
2. **英雄操作优先**：顶栏 56→28px、左列 166→112px、HUD 遮挡 41%→21%，移动/施法时次要信息自动半透明退让。
3. **AI 城主反馈**：军令回执 → 执行预案 → 三段执行链 → 世界调度可视化 → 日报 / 受阻三联卡。
4. **战场动态反馈**：占领、建造、资源回运、战术指令各 4 帧分镜，1.0–1.4s，只走合成层动画。
5. **胜负仪式感**：铁冠锻打徽章、S/A/B 评级、奖励错峰揭示、战报与「城主复盘」三页；失败给 3 条转折与采纳建议。
6. **主界面与功能界面清爽化**：主界面保留整幅主题主视觉（背景可见 ≥ 72%）+ 右侧 6 枚简入口，不铺满屏表格；大厅与功能抽屉走 8px 栅格 + 轻钢面板（细边无铆钉），抽屉高度 `自适应内容 ≤ 80% 视口高`，7 屏空白率从 31–62% 降到 6–11%；主 CTA 唯一、点击深度 ≤ 2、默认 0 滚动；连续无信息空白 ≤ 48×32px。详见 `11-clean-layout-rules.html`。

## 与原截屏的对应关系

| 原截屏 | 优化后设计页 |
|---|---|
| `01-main-menu.png` | `08-main-menu.html` |
| `04-hall-levels.png` / `05-hall-hero.png` | `09-hall-and-setup.html`（选关 / 英雄态） |
| `06-random-hall.png` | `09-hall-and-setup.html`（随机配置态） |
| `02-meta-codex.png` / `05-hall-shop.png` / `05-hall-system.png` | `08`（图鉴入口）/ `10-function-drawers.html`（设置态） |
| `19-supply-rail.png` / `20-stratagem.png` / `21-supply-market.png` | `10-function-drawers.html`（补给与计策态） |
| `22-vault-gold.png` / `23-vault-reserve.png` | `10-function-drawers.html`（金库与储备态） |
| `24-tech-tree.png` | `10-function-drawers.html`（科技树态） |
| `09-battle-hud-default.png` / `06b-random-battle-hud.png` | `01-battle-hud.html` |
| `10-drawer-order.png` / `28-target-card.png` / `18-drawer-ledger.png` | `02-castellan-command.html` |
| `11-drawer-army.png` ~ `18-drawer-ledger.png` / `27-point-menu.png` / `16-drawer-work.png` | `03-city-affairs.html` |
| `29-campaign-result-defeat.png` / `30-campaign-result-victory.png` / `31-random-result.png` | `04-victory-ceremony.html` |
| 全套 | `05` / `06` / `07` / `11` 规范页 |
