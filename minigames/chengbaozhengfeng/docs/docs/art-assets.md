# 正式美术资源接入

## 资源位置

- 单位精灵：`public/images/game/units/unit_*.webp`（384×384，透明底）
- 建筑精灵：`public/images/game/buildings/bld_*.webp`（384×384，透明底）
- 种族主城：`public/images/game/castles/castle_*.webp`（512×512，透明底；人类 / 兽人 / 亡灵）
- 技能图标：`public/images/game/skills/skill_*.webp`（192×192，透明底）
- 稳定资源 id 统一登记在 `public/data/asset_manifest.json`，代码只通过 id 取资源。

## 代码入口

- `src/render/artAssets.js`：单位 / 建筑 / 种族主城 / 技能 id 映射、图片预加载。
- `src/render/drawBattlefield.js`：Canvas 战斗渲染优先使用精灵，资源缺失时回退到原有程序化绘制；双方主基地按 `race.id` 取对应种族城堡图，并自动裁掉透明留白、底边对齐地面。
- `src/ui/game/gameScreen.js`：手牌、英雄头像、技能按钮、成长与补给页的 DOM 图标；图片加载完成前保持淡入占位。
- `src/utils/registerManifestAssets.js`：把 manifest 中的图片与动画槽位注册到 `assetRegistry`。

## 动画

- 三组 AI 序列帧生成任务已取消（2026-11-30），不再产出、也不再预留 `anim_militia_*` / `anim_grunt_*` / `anim_ghoul_*`；manifest 不登记 `anim_*` 槽位。
- 单位统一使用静态精灵 + 实时分层动画：待机呼吸、行走时上身摇摆/下肢摆动/脚步扬尘、攻击前冲与挥击，空中单位独立悬浮倾摆。
- `src/render/artAssets.js` 的 `ANIMATION_IDS` 保持为空；如以后恢复序列帧，再按 v1 manifest 契约重新登记。
- 建筑精灵按像素 alpha 边界裁掉透明留白，底边对齐地面后再绘制窄阴影，避免放置预览和成品建筑出现悬浮感。

## 攻击图案

- 每个兵种与英雄在攻击发动瞬间显示专属攻击图案；图案以“从左向右”为标准方向，敌方一侧由 `unit.dir` 整体镜像。
- 资源 id：兵种 `attack_<兵种 art>`（militia / knight / gryphon / grunt / tauren / shaman / ghoul / abomination / banshee），英雄 `attack_hero_<英雄 id>`；统一登记在 manifest，`category` 为 `attack_effect`，透明底。
- 代码入口：`src/render/artAssets.js` 的 `ATTACK_ART_IDS` 与 `HERO_ATTACK_ART_IDS` 负责 id 映射和预加载；`src/render/drawBattlefield.js` 的 `drawAttackPattern` 在 `unit.swing > 0` 时把图案画在角色前方。
- 资源未加载完成时保留原有弧形挥砍提示作为回退，不影响战斗逻辑与伤害结算。
- 英雄待机形象（`hero_<英雄>`）、攻击动作图（`hero_attack_<英雄>`）与施法动作图（`hero_cast_<英雄>`）均已接入，资源 id 见下节；未接入序列帧动画。

## 攻击动作形象

- 兵种攻击发动（`unit.swing > 0`）时，把待机形象替换为整身攻击动作图，例如骑士长剑下劈、盾牌侧摆；动作图统一朝右，与攻击图案同向。
- 动作图在出手后继续保持约 0.5 秒再切回待机形象，避免一闪而过看不清。
- 资源 id：`action_<兵种 art>`（militia / knight / gryphon / grunt / tauren / shaman / ghoul / abomination / banshee），manifest `category` 为 `attack_action`，透明底。
- 代码入口：`src/render/artAssets.js` 的 `ATTACK_ACTION_ART_IDS`；`src/render/drawBattlefield.js` 的 `drawUnitShape` 在攻击时优先取 action 图。
- 英雄使用专属形象与动作图：`hero_<英雄>` 为待机全身像，`hero_attack_<英雄>` / `hero_cast_<英雄>` 分别为攻击与施法动作图，manifest `category` 为 `character` / `hero_action`。
- 代码入口：`HERO_ACTION_ART_IDS` 按英雄 art 取攻击/施法图；`castHeroSkill` 设置 `hero.castPose`，`drawUnitShape` 在施法约 0.6 秒内优先显示施法动作，攻击时显示攻击动作。
- 资源未加载完成时回退到英雄形象或原兵种形象，不影响战斗逻辑与伤害结算。
