/** 《城头守夜》初版数据。画面按 390×760 画，战斗和营地都读这里。 */

export const DESIGN_W = 390;
export const DESIGN_H = 760;
/** 下半屏操作窗的上沿。往上提一些让操作窗更高，上半场景也整体上移。 */
export const HALF_H = 350;

export const GATE = { x: 195, y: 620, reach: 52 };
export const SPAWN_Y = 130;
export const AGGRO = 128;
export const BITE_RANGE = 36;
export const MEDIC_SPEED = 108;
export const AURA = 140;
export const MELEE_DEPTH = 80;
/** 夜里两名英雄中心至少隔开这么远，避免走位叠在一起。 */
export const HERO_SPACE = 44;
export const BATTLE_HERO_SIZE = 76;
/** 前排阵地前方的共用防守线。索敌倍率会把这条线前后移动。 */
export const DEFENSE_Y = 320;

export const START_WOOD = 8;
export const START_FOOD = 6;
export const START_GOLD = 20;
export const FOOD_COST = 2;
export const FOOD_PER_KILLS = 3;
export const DAWN_WOOD = 4;
export const DAWN_FOOD = 2;
export const DAWN_GOLD = 4;
export const REPAIR_WOOD = 4;
export const REPAIR_HP = 30;
export const START_DEPLOYED = ['knight', 'archer', 'priest'];
export const MAX_LEVEL = 5;
export const GATE_BASE = 100;
/** 城门耐久最高 100 级。开局上限 10，每通过一关上限 +3，通过 6-5 后到 100。 */
export const WALL_MAX = 100;
export const WALL_START_CAP = 10;
export const WALL_CAP_PER_STAGE = 3;
export const STAMINA_MAX = 20;
export const STAMINA_MS = 20 * 60 * 1000;
export const BAG_MAX = 30;
/** 市政·初始木材升级：每级 +1 开局木材，最高 +10。 */
export const WALL_WOOD_MAX = 10;
/** 市政·收木升级：每级 +1 天亮带回木材，最高 +6。 */
export const WALL_DAWN_MAX = 6;
/** 市政·收粮升级：每级 +1 天亮带回粮食，最高 +6。 */
export const WALL_FOOD_MAX = 6;

export const TOWN = {
  heroY: 198,
  heroX: [42, 100, 158, 216, 274, 332],
  workY: 222,
  gateY: 298,
  lampY: 330,
};

export const FRONT = [
  { x: 78, y: 470 },
  { x: 195, y: 470 },
  { x: 312, y: 470 },
];
export const BACK = [
  { x: 116, y: 530 },
  { x: 195, y: 530 },
  { x: 274, y: 530 },
];

/** 中间扇区更宽。敌人走到哪一侧，就吃哪一侧的工事。 */
export const WORK_SLOTS = [
  { x: 78, y: 544, x0: 0, x1: 120, name: '左' },
  // 中路正对城门，再往前挪一截，避免和城门塔楼叠在一起。
  { x: 195, y: 482, x0: 120, x1: 270, name: '中' },
  { x: 312, y: 544, x0: 270, x1: 400, name: '右' },
];

export const HERO_IDS = ['knight', 'archer', 'spear', 'assassin', 'crossbow', 'priest', 'warlock', 'banner', 'lion', 'bird', 'hound', 'chemist'];

export const HEROES = {
  knight: {
    name: '骑士', tag: 'melee', rarity: 'common',
    hp: 80, damage: 12, interval: 0.6, range: 36, speed: 78, kite: 0,
    color: '#f0d7a4', glyph: '骑', role: '站在最前砍最近的人',
  },
  archer: {
    name: '弓手', tag: 'ranged', rarity: 'common',
    hp: 40, damage: 8, interval: 0.45, range: 200, speed: 66, kite: 72,
    color: '#9fd0ff', glyph: '弓', role: '靠后射。敌人近于 72 就往城门退',
  },
  spear: {
    name: '枪兵', tag: 'melee', rarity: 'common',
    hp: 70, damage: 10, interval: 0.55, range: 48, speed: 72, kite: 0,
    color: '#d5e7b8', glyph: '枪', role: '比骑士打得稍远，血少一点',
  },
  assassin: {
    name: '刺客', tag: 'melee', rarity: 'common',
    hp: 36, damage: 16, interval: 0.4, range: 32, speed: 96, kite: 0,
    color: '#d7b6ea', glyph: '刺', role: '打得快，血薄，仍然不追出桩',
  },
  crossbow: {
    name: '弩手', tag: 'ranged', rarity: 'common',
    hp: 46, damage: 14, interval: 0.9, range: 210, speed: 58, kite: 72,
    color: '#f0c48a', glyph: '弩', role: '一发更疼，出手慢',
  },
  priest: {
    name: '祭司', tag: 'support', rarity: 'common',
    hp: 50, damage: 4, interval: 0.9, range: 130, speed: 60, kite: 0,
    color: '#b7f0d4', glyph: '祭', role: '给防线内最伤的同伴回血',
  },
  warlock: {
    name: '术士', tag: 'ranged', rarity: 'common',
    hp: 45, damage: 10, interval: 1.3, range: 165, speed: 50, kite: 72,
    color: '#f0a8c4', glyph: '术', role: '打中后再溅到周围的敌人',
  },
  banner: {
    name: '旗手', tag: 'support', rarity: 'common',
    hp: 55, damage: 3, interval: 1.0, range: 40, speed: 64, kite: 0,
    color: '#f3e7a0', glyph: '旗', role: '让防线内的同伴出手更快',
  },
  lion: {
    name: '狮卫', tag: 'melee', rarity: 'common',
    hp: 92, damage: 11, interval: 0.7, range: 38, speed: 70, kite: 0,
    color: '#f0d7a4', glyph: '狮', role: '血厚，站在前排砸最近的敌人',
  },
  bird: {
    name: '隼射', tag: 'ranged', rarity: 'common',
    hp: 38, damage: 9, interval: 0.5, range: 200, speed: 70, kite: 80,
    color: '#9fd0ff', glyph: '隼', role: '射得远。敌人靠近就退回自己的桩',
  },
  hound: {
    name: '犬卫', tag: 'melee', rarity: 'common',
    hp: 76, damage: 9, interval: 0.65, range: 34, speed: 74, kite: 0,
    color: '#e0b080', glyph: '犬', role: '带盾顶在前面，自己少掉一些伤害',
  },
  chemist: {
    name: '药师', tag: 'support', rarity: 'common',
    hp: 48, damage: 7, interval: 1.0, range: 140, speed: 58, kite: 60,
    color: '#b7f0d4', glyph: '药', role: '给伤员敷药，也能把药瓶砸到一群敌人身上',
  },
};

/** 英雄伤害元素：slash 劈砍 / arrow 穿刺 / arcane 秘法 / none 辅助。 */
export const HERO_ELEMENT = {
  knight: 'slash', spear: 'slash', assassin: 'slash', lion: 'slash', hound: 'slash',
  archer: 'arrow', crossbow: 'arrow', bird: 'arrow',
  warlock: 'arcane', chemist: 'arcane',
  priest: 'none', banner: 'none',
};

/** 怪物元素偏好：resist 为减伤乘区（<1），weak 为增伤乘区（>1）。 */
export const ELEMENT_LABEL = { slash: '劈砍', arrow: '穿刺', arcane: '秘法', none: '辅助' };
export const MONSTER_DEFENSE = {
  beast:   { weak: { arrow: 1.15 } },
  fast:    { weak: { arrow: 1.15 } },
  spore:   { weak: { arrow: 1.15 } },
  grub:    { weak: { arrow: 1.1 } },
  giant:   { resist: { arrow: 0.7 }, weak: { slash: 1.25 } },
  tauren:  { resist: { arrow: 0.7 }, weak: { slash: 1.25 } },
  abom:    { resist: { arrow: 0.7 }, weak: { slash: 1.25 } },
  treant:  { resist: { arrow: 0.7 }, weak: { slash: 1.25 } },
  king:    { resist: { arrow: 0.75 }, weak: { slash: 1.2 } },
  hound:   { resist: { slash: 0.85 }, weak: { arrow: 1.2 } },
  spider:  { resist: { slash: 0.85 }, weak: { arrow: 1.2 } },
  shaman:  { resist: { slash: 0.7, arrow: 0.85 }, weak: { arcane: 1.3 } },
  ghoul:   { resist: { slash: 0.7 }, weak: { arcane: 1.3 } },
  banshee: { resist: { slash: 0.7, arrow: 0.85 }, weak: { arcane: 1.3 } },
  imp:     { resist: { slash: 0.7, arrow: 0.85 }, weak: { arcane: 1.3 } },
  grunt:   { resist: {}, weak: {} },
  spitter: { resist: { arrow: 0.8 }, weak: { slash: 1.1 } },
};

export const ENEMIES = {
  beast: { name: '野兽', hp: 27, speed: 34, bite: 6, interval: 0.8, chew: 6, color: '#e4c98a', radius: 13, glyph: '兽', blurb: '夜里最常见的冲门兽' },
  fast: { name: '快兽', hp: 17, speed: 52, bite: 4, interval: 0.7, chew: 4, color: '#f0d7a0', radius: 11, glyph: '快', blurb: '跑得快，血薄' },
  giant: { name: '巨兽', hp: 70, speed: 22, bite: 10, interval: 1.0, chew: 10, color: '#a67c52', radius: 18, glyph: '巨', blurb: '走得慢，咬得重' },
  king: { name: '兽王', hp: 200, speed: 18, bite: 14, interval: 1.1, chew: 14, color: '#8a4450', radius: 24, glyph: '王', boss: true, blurb: '首领。血厚，啃门也疼' },
  hound: { name: '炎犬', hp: 18, speed: 58, bite: 5, interval: 0.65, chew: 5, color: '#c45a3a', radius: 12, glyph: '犬', blurb: '比快兽更快，专咬落单的人' },
  spider: { name: '巨蛛', hp: 32, speed: 28, bite: 5, interval: 0.9, chew: 5, color: '#6a4a72', radius: 16, glyph: '蛛', web: 0.45, blurb: '咬中后英雄停步一小会儿' },
  spore: { name: '裂孢', hp: 28, speed: 26, bite: 4, interval: 1.0, chew: 4, color: '#7aaa62', radius: 15, glyph: '孢', split: 'beast', splitCount: 2, blurb: '倒下后裂成两只野兽' },
  grub: { name: '爆蛆', hp: 22, speed: 30, bite: 4, interval: 0.85, chew: 8, color: '#d4783a', radius: 14, glyph: '蛆', boom: 10, boomRadius: 52, blurb: '倒下时炸到附近的英雄' },
  grunt: { name: '兽兵', hp: 36, speed: 32, bite: 7, interval: 0.8, chew: 8, color: '#6a8a4a', radius: 14, glyph: '兵', blurb: '压境的步兵，拆工事更快' },
  spitter: { name: '酸喷兽', hp: 20, speed: 26, bite: 5, interval: 1.5, chew: 5, color: '#8ab06a', radius: 14, glyph: '喷', ranged: true, rangedRange: 92, blurb: '停在远处吐酸射英雄，不贴身，优先点掉它' },
  tauren: { name: '牛头', hp: 88, speed: 20, bite: 12, interval: 1.05, chew: 16, color: '#8a5a32', radius: 20, glyph: '牛', smash: 1.45, blurb: '专砸拒马和城门' },
  shaman: { name: '萨满', hp: 40, speed: 24, bite: 5, interval: 1.0, chew: 5, color: '#7a5aaa', radius: 15, glyph: '萨', heal: 8, healEvery: 2.2, blurb: '给附近同伴回血' },
  ghoul: { name: '食尸', hp: 26, speed: 40, bite: 6, interval: 0.75, chew: 6, color: '#7a8a62', radius: 13, glyph: '尸', revive: true, blurb: '第一次倒下会再爬起来' },
  banshee: { name: '女妖', hp: 30, speed: 36, bite: 7, interval: 0.9, chew: 6, color: '#7ab0d4', radius: 14, glyph: '妖', fly: true, blurb: '飞过拒马，直接找英雄或城门' },
  imp: { name: '翼魔', hp: 16, speed: 48, bite: 5, interval: 0.7, chew: 4, color: '#c46a8a', radius: 12, glyph: '翼', fly: true, blurb: '飞得快，也不吃拒马' },
  abom: { name: '憎恶', hp: 120, speed: 18, bite: 13, interval: 1.1, chew: 15, color: '#6a8a4a', radius: 22, glyph: '憎', boss: true, blurb: '亡夜里的厚皮首领' },
  treant: { name: '古树', hp: 150, speed: 16, bite: 12, interval: 1.15, chew: 14, color: '#5a6a42', radius: 22, glyph: '树', boss: true, blurb: '后期压境的树人首领' },
};

/** 满编 8 夜。短关只用前几夜。兽王不跟小怪挤在同一串里。 */
export const NIGHTS = [
  { waves: [{ kind: 'beast', count: 6, every: 1.5 }] },
  { waves: [{ kind: 'beast', count: 6, every: 1.1 }, { kind: 'fast', count: 2, every: 1.1 }] },
  { waves: [{ kind: 'beast', count: 4, every: 0.9 }, { kind: 'fast', count: 4, every: 0.9 }] },
  { waves: [{ kind: 'beast', count: 4, every: 1.0 }], kingAt: 2.5 },
  { waves: [{ kind: 'beast', count: 6, every: 0.7 }, { kind: 'fast', count: 4, every: 0.7 }] },
  { waves: [{ kind: 'giant', count: 3, every: 1.2 }, { kind: 'fast', count: 4, every: 1.2 }] },
  { waves: [{ kind: 'beast', count: 6, every: 0.65 }, { kind: 'fast', count: 4, every: 0.65 }, { kind: 'giant', count: 2, every: 0.65 }] },
  { waves: [{ kind: 'fast', count: 4, every: 0.8 }, { kind: 'giant', count: 2, every: 0.8 }], kingAt: 5 },
];

/** 第 5、6 章在标准夜序上再叠一层新敌人。 */
export const CHAPTER_EXTRA = {
  ranged: [
    [{ kind: 'spitter', count: 1, every: 2.0 }],
    [{ kind: 'spitter', count: 2, every: 1.8 }],
    [{ kind: 'spitter', count: 2, every: 1.6 }],
    [{ kind: 'spitter', count: 2, every: 1.5 }, { kind: 'beast', count: 2, every: 1.0 }],
    [{ kind: 'spitter', count: 3, every: 1.5 }],
    [{ kind: 'spitter', count: 2, every: 1.4 }, { kind: 'hound', count: 2, every: 1.0 }],
    [{ kind: 'spitter', count: 3, every: 1.4 }],
    [{ kind: 'spitter', count: 3, every: 1.3 }],
  ],
  orc: [
    [{ kind: 'hound', count: 2, every: 1.2 }],
    [{ kind: 'grunt', count: 2, every: 1.1 }, { kind: 'hound', count: 2, every: 1.0 }],
    [{ kind: 'grunt', count: 3, every: 1.0 }, { kind: 'spider', count: 1, every: 1.4 }],
    [{ kind: 'grunt', count: 2, every: 1.0 }, { kind: 'shaman', count: 1, every: 1.6 }],
    [{ kind: 'tauren', count: 1, every: 1.6 }, { kind: 'grunt', count: 3, every: 0.9 }],
    [{ kind: 'spore', count: 2, every: 1.2 }, { kind: 'shaman', count: 1, every: 1.5 }],
    [{ kind: 'tauren', count: 2, every: 1.3 }, { kind: 'hound', count: 3, every: 0.8 }],
    [{ kind: 'shaman', count: 2, every: 1.4 }, { kind: 'tauren', count: 1, every: 1.5 }],
  ],
  undead: [
    [{ kind: 'ghoul', count: 3, every: 1.0 }],
    [{ kind: 'ghoul', count: 3, every: 0.9 }, { kind: 'imp', count: 2, every: 1.0 }],
    [{ kind: 'spider', count: 2, every: 1.2 }, { kind: 'grub', count: 2, every: 1.1 }],
    [{ kind: 'banshee', count: 2, every: 1.2 }, { kind: 'ghoul', count: 2, every: 1.0 }],
    [{ kind: 'imp', count: 3, every: 0.8 }, { kind: 'spore', count: 2, every: 1.1 }],
    [{ kind: 'banshee', count: 2, every: 1.1 }, { kind: 'grub', count: 2, every: 1.0 }],
    [{ kind: 'ghoul', count: 4, every: 0.75 }, { kind: 'spider', count: 2, every: 1.1 }],
    [{ kind: 'banshee', count: 2, every: 1.0 }, { kind: 'imp', count: 3, every: 0.8 }],
  ],
};

export const CHAPTER_BOSS = {
  5: 'treant',
  6: 'abom',
};

export const CHAPTERS = [
  { id: 1, name: '初夜', nights: [3, 3, 4, 4, 5], rule: '先熟悉出城、扶回和守门', boss: [5], recommend: 'spear' },
  { id: 2, name: '兽潮', nights: [5, 5, 6, 6, 8], rule: '快兽跑得更快，所有敌人更耐打', fast: true, boss: [5], recommend: 'assassin', extra: 'ranged' },
  { id: 3, name: '夜雾', nights: [6, 6, 7, 7, 8], rule: '英雄看得更近，敌人也更耐打', sight: 0.85, boss: [5], recommend: 'crossbow', extra: 'ranged' },
  { id: 4, name: '厚皮', nights: [8, 8, 8, 8, 8], rule: '野兽和巨兽血量再加两成', thick: true, boss: [3, 5], recommend: 'warlock' },
  { id: 5, name: '压境', nights: [8, 8, 8, 8, 8], rule: '工事受伤加重。萨满会给同伴回血', smash: 1.3, boss: [3, 5], recommend: 'lion', extra: 'orc' },
  { id: 6, name: '亡夜', nights: [8, 8, 8, 8, 8], rule: '英雄扶回后多躺 3 秒。女妖和翼魔飞过拒马', recoverPlus: 3, boss: [3, 5], recommend: 'chemist', extra: 'undead' },
];

export const STAGES = CHAPTERS.flatMap((chapter) => chapter.nights.map((nightCount, index) => ({
  id: `${chapter.id}-${index + 1}`,
  chapter: chapter.id,
  index: index + 1,
  n: (chapter.id - 1) * 5 + index + 1,
  nightCount,
  boss: chapter.boss.includes(index + 1),
  rule: chapter.rule,
  recommend: chapter.recommend,
})));

export const STAR_REWARDS = {
  1: [{ coins: 20 }, { coins: 30 }, { coins: 40, teeth: 1 }],
  2: [{ coins: 30 }, { coins: 40 }, { coins: 50, teeth: 1 }],
  3: [{ coins: 40 }, { coins: 50 }, { coins: 60, shard: 'recommend' }],
  4: [{ coins: 50 }, { coins: 60 }, { coins: 80, teeth: 1 }],
  5: [{ coins: 60 }, { coins: 70 }, { coins: 90, shard: 'recommend' }],
  6: [{ coins: 70 }, { coins: 80 }, { coins: 100, teeth: 1 }],
};

export const STAR_COST = [2, 3, 4, 6, 10];
export const DUP_SHARDS = 2;
export const DAILY_SHARDS = 2;
export const SIGN_SHARDS = 2;
export const CHEST_SHARDS = 3;
export const RECRUIT_COST = 100;
export const RECRUIT_TEN = 10;
export const RECRUIT_TEN_COST = 1000;
export const RECRUIT_AD_MAX = 10;
/** 连续 N 抽未获得新英雄，下一抽必出一名未拥有英雄；全收集后保底不再触发。 */
export const RECRUIT_PITY = 10;
/** 待解锁英雄攒够多少碎片可直接在名册解锁。 */
export const UNLOCK_SHARDS = 15;
export const STALL_REFRESH_MAX = 3;
export const STALL_SHARD_PRICE = { 2: 240, 3: 360, 4: 520 };

export const WORKS = {
  barricade: {
    name: '拒马', glyph: '拒',
    place: { wood: 4 },
    hp: [40, 60, 80],
    role: '挡住冲到这一侧的敌人',
  },
  arrow: {
    name: '箭垛', glyph: '箭',
    place: { wood: 6, gold: 4 },
    damage: [6, 8, 10],
    interval: 0.7,
    range: 200,
    role: '射这一侧最近的敌人',
  },
  oil: {
    name: '火油', glyph: '油',
    place: { wood: 4, gold: 8 },
    damage: [8, 11, 14],
    interval: 1.4,
    radius: 70,
    role: '向前方泼一滩，烫到一群敌人',
  },
  frost: {
    name: '霜塔', glyph: '霜',
    place: { wood: 6, gold: 8 },
    damage: [5, 7, 9],
    interval: 1.1,
    range: 190,
    slow: 0.55,
    role: '射这一侧，并让敌人慢下来',
  },
  spear: {
    name: '矛塔', glyph: '矛',
    place: { wood: 8, gold: 6 },
    damage: [12, 16, 20],
    interval: 1.3,
    range: 170,
    role: '一矛更疼，出手偏慢',
  },
  drum: {
    name: '战鼓', glyph: '鼓',
    place: { wood: 6, gold: 6 },
    damage: [0, 0, 0],
    interval: 2.4,
    range: 160,
    haste: [0.12, 0.16, 0.2],
    role: '放在这一侧时，这边的英雄出手更快',
  },
};

export const TECH = [
  { id: 'repair', name: '修缮', start: true, text: '天亮可以修城门' },
  { id: 'reinforce', name: '加固', need: 'repair', cost: { wood: 8 }, text: '这一局城门上限 +40' },
  { id: 'chapel', name: '圣堂', need: 'reinforce', cost: { wood: 8, gold: 6 }, text: '夜里城门慢慢回血' },
  { id: 'farm', name: '农圃', need: 'repair', cost: { wood: 6 }, text: '每守住一夜，天亮多带回 1 粮' },
  { id: 'barricade', name: '拒马', start: true, text: '工事位可以放拒马' },
  { id: 'arrow', name: '箭垛', need: 'barricade', cost: { wood: 10 }, text: '工事位可以放箭垛' },
  { id: 'oil', name: '火油', need: 'arrow', cost: { wood: 8, gold: 6 }, text: '工事位可以放火油' },
  { id: 'frost', name: '霜塔', need: 'oil', cost: { wood: 8, gold: 8 }, text: '工事位可以放霜塔，减速这一侧' },
  { id: 'spear', name: '矛塔', need: 'arrow', cost: { wood: 10, gold: 4 }, text: '工事位可以放矛塔，单发更疼' },
  { id: 'drum', name: '战鼓', need: 'farm', cost: { wood: 8, gold: 6 }, text: '工事位可以放战鼓，加快这一侧出手' },
];

export const BATTLE_TABS = [
  { id: 'hero', title: '英雄', on: true },
  { id: 'defense', title: '城防', on: true },
  { id: 'civil', title: '内政', on: false },
];

export const CAMP_TABS = [
  { id: 'march', title: '出征' },
  { id: 'hero', title: '英雄' },
  { id: 'wall', title: '市政' },
  { id: 'recruit', title: '招募' },
];

export const TALENT_LINES = [
  {
    id: 'edge', name: '锋线',
    nodes: ['伤害 +2%', '伤害 +2%', '暴击率 3%', '伤害 +3%', '暴击伤害 +10%', '索敌距离 +10%'],
  },
  {
    id: 'gate', name: '城门',
    nodes: ['城门上限 +8', '城门上限 +8', '修门多回 10', '城门上限 +12', '恢复 -0.5 秒', '进局木 +4'],
  },
  {
    id: 'food', name: '粮草',
    nodes: ['进局粮 +2', '击退额外 +1 金', '进局金 +4', '巡逻 +10%', '扫荡夜巡币 +10%', '每日军饷 +20'],
  },
];

export const SIGN_REWARDS = [
  { coins: 40 },
  { stamina: 1 },
  { coins: 60 },
  { teeth: 1 },
  { coins: 80 },
  { shard: 2 },
  { stamina: 2, coins: 100 },
];

export const QUEST_POOL = ['sortie', 'kills', 'grow', 'clear', 'patrol', 'enhance'];
export const QUEST_NEED = { sortie: 1, kills: 30, grow: 1, clear: 1, patrol: 1, enhance: 1 };
export const QUEST_TEXT = {
  sortie: '出征 1 次',
  kills: '击退 30 名敌人',
  grow: '升 1 次修为或星级',
  clear: '守住任意一关',
  patrol: '领取一次巡逻',
  enhance: '强化 1 件装备',
};

export const DAILY_MODS = [
  { id: 'fast', name: '速攻', rule: '敌人来得更密' },
  { id: 'thick', name: '厚血', rule: '敌人更耐打' },
  { id: 'short', name: '短夜', rule: '这一关少一夜，最少仍有 3 夜' },
];

export const ACHIEVEMENTS = [
  { id: 'clear-1-1', name: '守住第一关', test: (a) => (a.stages['1-1']?.normal || 0) >= 1 },
  { id: 'chapter1-full', name: '第一章普通满星', test: (a) => chapterStarsOf(a, 1, false) >= 15 },
  { id: 'own-6', name: '名册满 6 人', test: (a) => a.owned.length >= 6 },
  { id: 'own-10', name: '名册满 10 人', test: (a) => a.owned.length >= 10 },
  { id: 'mastery-20', name: '修为达到 20', test: (a) => a.mastery >= 20 },
  { id: 'clear-6-5', name: '守住亡夜终关', test: (a) => (a.stages['6-5']?.normal || 0) >= 1 },
  { id: 'endless-12', name: '无尽守住 12 夜', test: (a) => a.endlessBest >= 12 },
];

export const NOTICES = [
  '天亮布置英雄和工事，天黑后他们自己出城迎敌。',
  '城门血量归零，这一局立刻结束。不能看视频把城门修好再打。',
  '英雄血量打光会倒下，城卫扶回城里后过一会儿再出击。',
  '招募得到的是拥有。上场仍要自己在英雄页点选，最多 6 人。',
  '招募花 100 夜巡币，十连花 1000。夜巡币不够单抽时可以看广告，每天最多 10 次。',
  '连续 10 抽没出新英雄，下一抽必出一名未拥有英雄；名册页能看到保底进度。',
  '未拥有英雄的碎片攒够 15 片，可以直接在名册解锁，不用只靠招募随机。',
  '货摊可以花大量夜巡币买随机英雄碎片。看广告能刷新装备和碎片货架，每天 3 次。',
  '城门耐久最高 100 级。开局只能升到 10，之后每通过一关上限加 3。',
  '通过 2-5 后打开困难。某一关普通三星后，出征页会出现「困难」。',
  '通过 6-5 后，出征页上方会出现「无尽」。',
  '第 5 章起会出现拆工事的兽兵和回血的萨满。第 6 章的飞行敌人不吃拒马。',
  '英雄分劈砍、穿刺、秘法三种元素：厚皮怪抗箭怕劈砍，灵体怪抗刀箭怕秘法，配队要混搭。',
  '酸喷兽停在远处吐酸，不贴身，优先用近战点掉。',
];

export const RARITY_BONUS = { white: 0.05, green: 0.08, blue: 0.12, legend: 0.18 };
export const SLOT_NAME = { blade: '武器', armor: '护甲', trinket: '饰品' };
export const RARITY_NAME = { white: '普通', green: '精良', blue: '稀有', legend: '传说' };
export const RARITY_SELL = { white: 12, green: 20, blue: 36, legend: 60 };
export const TRAIN_MAX = 20;
export const SKILL_MAX = 5;
export const SKILL_COST = {
  2: { shards: 1, coins: 40 },
  3: { shards: 2, coins: 70 },
  4: { shards: 3, coins: 110 },
  5: { shards: 5, coins: 160 },
};

export const GEAR_TEMPLATES = {
  blade: [
    { id: 'iron_sword', name: '铁剑' },
    { id: 'ash_blade', name: '灰刃' },
    { id: 'whisper_blade', name: '低语刃' },
    { id: 'hunter_bow', name: '猎弓' },
    { id: 'moon_bow', name: '月弓' },
    { id: 'soul_bow', name: '魂弓' },
    { id: 'polearm', name: '长枪' },
    { id: 'oak_staff', name: '橡杖' },
    { id: 'prayer_rod', name: '祷杖' },
    { id: 'ember_staff', name: '余烬杖' },
    { id: 'soul_scepter', name: '魂杖' },
    { id: 'ward_staff', name: '守杖' },
  ],
  armor: [
    { id: 'leather_vest', name: '皮背心' },
    { id: 'iron_plate', name: '铁甲' },
    { id: 'gilded_armor', name: '金甲' },
    { id: 'shadow_cloak', name: '影披' },
    { id: 'arcane_robe', name: '术袍' },
    { id: 'iron_helm', name: '铁盔' },
    { id: 'hunter_hood', name: '猎帽' },
    { id: 'bone_helm', name: '骨盔' },
  ],
  trinket: [
    { id: 'swift_ring', name: '迅戒' },
    { id: 'void_ring', name: '虚戒' },
    { id: 'blood_charm', name: '血符' },
    { id: 'guardian_seal', name: '守印' },
    { id: 'ember_circlet', name: '烬冠' },
    { id: 'amulet', name: '护符' },
    { id: 'copper_ring', name: '铜戒' },
  ],
};

export const SKILLS = {
  knight: {
    a: { name: '守势', text: (v) => `砍中后 ${v.guard.toFixed(1)} 秒内少掉 ${Math.round(v.reduce * 100)}% 伤害` },
    b: { name: '横斩', text: (v) => `再打到身旁 ${Math.round(v.radius)} 内另一只，伤害 ${Math.round(v.ratio * 100)}%` },
  },
  archer: {
    a: { name: '穿杨', text: (v) => `每第 3 箭伤害提高 ${Math.round(v.bonus * 100)}%` },
    b: { name: '连珠', text: (v) => `打穿第一只，后面再吃 ${Math.round(v.ratio * 100)}% 伤害` },
  },
  spear: {
    a: { name: '长杆', text: (v) => `攻击距离 +${Math.round(v.range)}` },
    b: { name: '钉步', text: (v) => `刺中后敌人停步 ${v.stun.toFixed(2)} 秒` },
  },
  assassin: {
    a: { name: '先手', text: (v) => `从桩上出发的第一击伤害 +${Math.round(v.bonus * 100)}%` },
    b: { name: '追击', text: (v) => `击退后下一次出手间隔变为 ${Math.round(v.cd * 100)}%` },
  },
  crossbow: {
    a: { name: '重矢', text: (v) => `伤害额外 +${Math.round(v.flat)}` },
    b: { name: '裂矢', text: (v) => `溅到身旁 ${Math.round(v.radius)}，伤害 ${Math.round(v.ratio * 100)}%` },
  },
  priest: {
    a: { name: '慈航', text: (v) => `治疗量 ${Math.round(v.heal)}` },
    b: { name: '回春', text: (v) => `治疗时自己也回复 ${Math.round(v.self)}` },
  },
  warlock: {
    a: { name: '燃爆', text: (v) => `溅射伤害 ${Math.round(v.splash)}` },
    b: { name: '阔野', text: (v) => `溅射半径 ${Math.round(v.radius)}` },
  },
  banner: {
    a: { name: '急鼓', text: (v) => `附近同伴出手再快 ${Math.round(v.haste * 100)}%` },
    b: { name: '固守', text: (v) => `光环里的同伴少掉 ${Math.round(v.cover * 100)}% 伤害` },
  },
  lion: {
    a: { name: '镇岳', text: (v) => `对厚皮敌人伤害再提高 ${Math.round(v.bonus * 100)}%` },
    b: { name: '横扫', text: (v) => `再打到身旁 ${Math.round(v.radius)} 内另一只，伤害 ${Math.round(v.ratio * 100)}%` },
  },
  bird: {
    a: { name: '穿甲', text: (v) => `每一箭额外造成 ${Math.round(v.flat)} 点伤害` },
    b: { name: '连矢', text: (v) => `打穿第一只，后面再吃 ${Math.round(v.ratio * 100)}% 伤害` },
  },
  hound: {
    a: { name: '盾挡', text: (v) => `自己少掉 ${Math.round(v.resist * 100)}% 伤害` },
    b: { name: '盾击', text: (v) => `砸中后敌人停步 ${v.stun.toFixed(2)} 秒` },
  },
  chemist: {
    a: { name: '敷药', text: (v) => `治疗量 ${Math.round(v.heal)}` },
    b: { name: '药瓶', text: (v) => `打中后再溅到周围 ${Math.round(v.radius)}，伤害 ${Math.round(v.splash)}` },
  },
};

function chapterStarsOf(account, chapter, hard) {
  let total = 0;
  for (let i = 1; i <= 5; i += 1) {
    const rec = account.stages[`${chapter}-${i}`];
    total += rec ? (hard ? rec.hard : rec.normal) : 0;
  }
  return total;
}

export function stageById(id) {
  return STAGES.find((stage) => stage.id === id) || STAGES[0];
}

export function stageByN(n) {
  return STAGES.find((stage) => stage.n === n) || null;
}

export function chapterOf(id) {
  return CHAPTERS.find((chapter) => chapter.id === id) || CHAPTERS[0];
}
