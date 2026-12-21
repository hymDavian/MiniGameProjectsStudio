// 区域配置。每个区域带小站、波次与材料掉落倾向；BOSS 区域通过营地章节门进入。
export const AREAS = [
  {
    id: '1-1',
    chapter: 1,
    name: '塔基',
    subtitle: '熟悉实时施法',
    hint: '先在配比台配好法术，点出发。战斗中用摇杆移动，按施放读条。',
    loot: ['iron'],
    station: { x: 0.5, y: 0.9 },
    waves: [
      [{ type: 'melee', count: 2 }],
      [{ type: 'melee', count: 2 }, { type: 'ranged', count: 1 }],
      [{ type: 'melee', count: 2 }, { type: 'ranged', count: 2 }],
    ],
  },
  {
    id: '1-2',
    chapter: 1,
    name: '回廊',
    subtitle: '远程与走位',
    hint: '弹幕会追着你来，用凝滞把打过来的弹丸拖开，或者直接换位躲掉。',
    loot: ['steel', 'iron'],
    station: { x: 0.5, y: 0.9 },
    waves: [
      [{ type: 'ranged', count: 2 }, { type: 'melee', count: 1 }],
      [{ type: 'ranged', count: 3 }],
      [{ type: 'melee', count: 3 }, { type: 'ranged', count: 2 }],
    ],
  },
  {
    id: 'boss-1',
    chapter: 1,
    boss: 'warden',
    name: '塔心 · 凝卫',
    subtitle: '第一章 BOSS',
    hint: '凝卫护甲很厚，单发伤害会被吃掉一截。它每走近一次就拍一次地面。',
    loot: ['steel'],
    station: { x: 0.5, y: 0.92 },
    waves: [[{ type: 'boss', boss: 'warden', count: 1 }]],
  },
  {
    id: '2-1',
    chapter: 2,
    name: '熔廊',
    subtitle: '置换防御',
    hint: '这里的敌人出手快，凝滞拖开弹幕比硬躲稳。',
    loot: ['frost', 'steel'],
    station: { x: 0.5, y: 0.9 },
    waves: [
      [{ type: 'melee', count: 3 }],
      [{ type: 'ranged', count: 3 }, { type: 'melee', count: 1 }],
      [{ type: 'melee', count: 3 }, { type: 'ranged', count: 2 }],
    ],
  },
  {
    id: '2-2',
    chapter: 2,
    name: '断层',
    subtitle: '置换连招',
    hint: '把敌人打到的地方换成自己的造物，能省下不少血。',
    loot: ['frost', 'steel'],
    station: { x: 0.5, y: 0.9 },
    waves: [
      [{ type: 'ranged', count: 3 }],
      [{ type: 'melee', count: 4 }],
      [{ type: 'melee', count: 3 }, { type: 'ranged', count: 3 }],
    ],
  },
  {
    id: 'boss-2',
    chapter: 2,
    boss: 'core',
    name: '燃厅 · 爆核',
    subtitle: '第二章 BOSS',
    hint: '爆核靠近后会蓄力自爆。蓄力时用凝滞把它拖远，或者自己换位走开。',
    loot: ['mithril'],
    station: { x: 0.5, y: 0.92 },
    waves: [[{ type: 'boss', boss: 'core', count: 1 }]],
  },
  {
    id: '3-1',
    chapter: 3,
    name: '档案馆',
    subtitle: '耐久与超压',
    hint: '装备在这里磨损得很快，超容量的附魔会先崩。',
    loot: ['mithril'],
    station: { x: 0.5, y: 0.9 },
    waves: [
      [{ type: 'melee', count: 4 }],
      [{ type: 'ranged', count: 4 }],
      [{ type: 'melee', count: 3 }, { type: 'ranged', count: 3 }],
    ],
  },
  {
    id: '3-2',
    chapter: 3,
    name: '顶厅',
    subtitle: '全系统混合',
    hint: '最后一层普通区域。压力、置换、装备都会一起考。',
    loot: ['starfall', 'mithril'],
    station: { x: 0.5, y: 0.9 },
    waves: [
      [{ type: 'melee', count: 4 }, { type: 'ranged', count: 2 }],
      [{ type: 'ranged', count: 5 }],
      [{ type: 'melee', count: 4 }, { type: 'ranged', count: 4 }],
    ],
  },
  {
    id: 'boss-3',
    chapter: 3,
    boss: 'construct',
    name: '核心 · 终末构造',
    subtitle: '第三章 BOSS',
    hint: '终末构造会一边射弹一边召唤守卫，先清守卫还是先压本体，自己选。',
    loot: ['starfall'],
    station: { x: 0.5, y: 0.92 },
    waves: [[{ type: 'boss', boss: 'construct', count: 1 }]],
  },
];

export function getArea(index) {
  return AREAS[Math.max(0, Math.min(AREAS.length - 1, index))];
}

export function bossAreaIndex(chapter) {
  for (let i = 0; i < AREAS.length; i += 1) {
    if (AREAS[i].boss && AREAS[i].chapter === chapter) return i;
  }
  return -1;
}

// 普通区域序号：把带 BOSS 的区域跳过去，用来对上地图列表
export function normalAreaOrder(index) {
  if (typeof index !== 'number' || index < 0) return 0;
  let n = 0;
  for (let i = 0; i < AREAS.length && i < index; i += 1) {
    if (!AREAS[i].boss) n += 1;
  }
  return n;
}

// 下一个普通区域（跳过 BOSS），没有则返回 -1
export function nextNormalArea(index) {
  for (let i = index + 1; i < AREAS.length; i += 1) {
    if (!AREAS[i].boss) return i;
  }
  return -1;
}
