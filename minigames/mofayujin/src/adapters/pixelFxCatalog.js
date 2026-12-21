// 由 tools/import-pixelfx.mjs 生成，请勿手改。
// 来源：pixelfx (MIT) https://github.com/patch-gg/pixelfx
export const PIXEL_FX_FPS = 12;
export const PIXEL_FX_SHEETS = Object.freeze({
  "hit_spark": {
    "id": "impacts/hit-spark",
    "path": "effect_assets/pixelfx/hit_spark/sheet.webp",
    "purpose": "普通命中火花",
    "w": 136,
    "h": 80,
    "columns": 3,
    "count": 7,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 581,
    "pivot": [
      44,
      64
    ],
    "loop": false
  },
  "crit_hit": {
    "id": "impacts/crit-hit",
    "path": "effect_assets/pixelfx/crit_hit/sheet.webp",
    "purpose": "暴击 / 高额伤害",
    "w": 216,
    "h": 136,
    "columns": 3,
    "count": 12,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 996,
    "pivot": [
      84,
      106
    ],
    "loop": false
  },
  "blunt_hit": {
    "id": "impacts/blunt-hit",
    "path": "effect_assets/pixelfx/blunt_hit/sheet.webp",
    "purpose": "重击 / 法核受击 / 立墙",
    "w": 128,
    "h": 88,
    "columns": 3,
    "count": 12,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 996,
    "pivot": [
      64,
      72
    ],
    "loop": false
  },
  "small_explosion": {
    "id": "explosions/small-explosion",
    "path": "effect_assets/pixelfx/small_explosion/sheet.webp",
    "purpose": "敌人阵亡爆裂",
    "w": 300,
    "h": 240,
    "columns": 8,
    "count": 66,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 5478,
    "pivot": [
      150,
      196
    ],
    "loop": false
  },
  "magic_circle": {
    "id": "arcane/magic-circle-cast",
    "path": "effect_assets/pixelfx/magic_circle/sheet.webp",
    "purpose": "建塔 / 进入节点法阵",
    "w": 200,
    "h": 220,
    "columns": 8,
    "count": 48,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 3984,
    "pivot": [
      100,
      192
    ],
    "loop": false
  },
  "mana_burst": {
    "id": "arcane/mana-burst",
    "path": "effect_assets/pixelfx/mana_burst/sheet.webp",
    "purpose": "收益入账 / 波次能量",
    "w": 208,
    "h": 150,
    "columns": 5,
    "count": 23,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 1909,
    "pivot": [
      104,
      124
    ],
    "loop": false
  },
  "heal": {
    "id": "holy/heal",
    "path": "effect_assets/pixelfx/heal/sheet.webp",
    "purpose": "回复 / 治疗",
    "w": 80,
    "h": 104,
    "columns": 6,
    "count": 24,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 1992,
    "pivot": [
      40,
      92
    ],
    "loop": false
  },
  "frost_nova": {
    "id": "ice/frost-nova",
    "path": "effect_assets/pixelfx/frost_nova/sheet.webp",
    "purpose": "减速 / 冰冻陷阱",
    "w": 288,
    "h": 192,
    "columns": 6,
    "count": 42,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 3486,
    "pivot": [
      144,
      150
    ],
    "loop": false
  },
  "lightning_strike": {
    "id": "lightning/lightning-strike",
    "path": "effect_assets/pixelfx/lightning_strike/sheet.webp",
    "purpose": "英雄技能 / 落雷",
    "w": 240,
    "h": 264,
    "columns": 7,
    "count": 37,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 3071,
    "pivot": [
      120,
      228
    ],
    "loop": false
  },
  "level_up": {
    "id": "ui/level-up",
    "path": "effect_assets/pixelfx/level_up/sheet.webp",
    "purpose": "防御塔升级里程碑",
    "w": 176,
    "h": 138,
    "columns": 6,
    "count": 39,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 3237,
    "pivot": [
      88,
      114
    ],
    "loop": false
  },
  "confetti": {
    "id": "ui/confetti",
    "path": "effect_assets/pixelfx/confetti/sheet.webp",
    "purpose": "结算胜利彩带",
    "w": 200,
    "h": 140,
    "columns": 6,
    "count": 42,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 3486,
    "pivot": [
      100,
      126
    ],
    "loop": false
  },
  "chest_open": {
    "id": "pickups/chest-open",
    "path": "effect_assets/pixelfx/chest_open/sheet.webp",
    "purpose": "远古宝箱掀盖",
    "w": 176,
    "h": 112,
    "columns": 6,
    "count": 56,
    "fps": 12,
    "frameMs": 83,
    "durationMs": 4648,
    "pivot": [
      88,
      96
    ],
    "loop": false
  }
});

/** 游戏事件 kind → pixelfx 序列帧；未列出的 kind 只走原有 Canvas 光环。 */
export const PIXEL_FX_KINDS = Object.freeze({
    hit: 'hit_spark',
    arrow: 'hit_spark',
    number: 'hit_spark',
    death: 'small_explosion',
    kill: 'small_explosion',
    blast: 'crit_hit',
    crit: 'crit_hit',
    trapDamage: 'crit_hit',
    trapSlow: 'frost_nova',
    trapRoot: 'magic_circle',
    frost: 'frost_nova',
    skill: 'lightning_strike',
    heal: 'heal',
    build: 'magic_circle',
    upgrade: 'level_up',
    level: 'magic_circle',
    coin: 'mana_burst',
    reward: 'mana_burst',
    wave: 'mana_burst',
    core_hit: 'blunt_hit',
    wall: 'blunt_hit',
    chest: 'chest_open',
    victory: 'confetti',
});
