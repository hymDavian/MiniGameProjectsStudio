// 元素定义：每个元素只携带行为标签与基础属性，不直接提供"效果表"。
export const ELEMENT_LIST = ['ice', 'fire', 'bolt'];

export const ELEMENTS = {
  ice: {
    id: 'ice',
    name: '冰',
    color: '#7cc6ff',
    tags: ['cold', 'cohesion', 'retention', 'brittle'],
    stable: 3,
    cohesion: 3,
    spread: 0,
    cost: 8,
    weight: 2,
    pressure: 2,
    magicPower: 9,
    tip: '稳定与凝聚',
  },
  fire: {
    id: 'fire',
    name: '火',
    color: '#ff7a45',
    tags: ['heat', 'spread', 'lasting', 'lowadhesion'],
    stable: -1,
    cohesion: -1,
    spread: 3,
    cost: 12,
    weight: 3,
    pressure: 4,
    magicPower: 14,
    tip: '发散与高伤',
  },
  bolt: {
    id: 'bolt',
    name: '雷',
    color: '#ffd35c',
    tags: ['charge', 'swift', 'pierce', 'unstable'],
    stable: 1,
    cohesion: 0,
    spread: 1,
    cost: 10,
    weight: 1,
    pressure: 3,
    magicPower: 11,
    tip: '供电与速度',
  },
};

// 人体：不参与标签与伤害，只把法术目标改成自己。
export const BODY_ELEMENT = {
  id: 'body',
  name: '人体',
  color: '#ffd9a8',
  tags: [],
  stable: 0,
  cohesion: 0,
  spread: 0,
  cost: 0,
  weight: 0,
  pressure: 0,
  magicPower: 0,
  isBody: true,
  tip: '自施状态',
};

export const TAG_NAMES = {
  heat: '热',
  spread: '扩散',
  lasting: '持续',
  lowadhesion: '附着低',
  cold: '冷',
  cohesion: '凝聚',
  retention: '滞留',
  brittle: '脆',
  charge: '电荷',
  swift: '迅捷',
  pierce: '穿透',
  unstable: '不稳',
};

// 单个配方单元的属性汇总（保留融合压缩：属性 ×0.98，压力取平均）。
const STAT_KEYS = ['stable', 'cohesion', 'spread', 'magicPower'];

export function createUnit(id) {
  const el = id === 'body' ? BODY_ELEMENT : ELEMENTS[id];
  const stat = {};
  for (const key of STAT_KEYS) stat[key] = el[key] || 0;
  const parts = { ice: 0, fire: 0, bolt: 0, body: 0 };
  parts[id] = 1;
  return {
    parts: parts,
    tags: (el.tags || []).slice(),
    stat: stat,
    pressure: el.pressure,
    weight: el.weight,
    cost: el.cost,
    depth: 0,
    label: el.name,
  };
}

export function fuseUnits(a, b) {
  const parts = { ice: 0, fire: 0, bolt: 0, body: 0 };
  for (const key of Object.keys(parts)) parts[key] = (a.parts[key] || 0) + (b.parts[key] || 0);
  const stat = {};
  for (const key of STAT_KEYS) stat[key] = (a.stat[key] + b.stat[key]) * 0.98;
  const tags = a.tags.concat(b.tags);
  return {
    parts: parts,
    tags: tags,
    stat: stat,
    pressure: Math.max(1, Math.round((a.pressure + b.pressure) / 2)),
    weight: Math.round((a.weight + b.weight) / 2),
    cost: a.cost + b.cost,
    depth: Math.max(a.depth, b.depth) + 1,
    label: unitLabel(parts),
  };
}

export function unitLabel(parts) {
  const names = [];
  for (const id of ['ice', 'fire', 'bolt', 'body']) {
    const n = parts[id] || 0;
    if (n > 0) names.push((id === 'body' ? '体' : ELEMENTS[id].name) + (n > 1 ? n : ''));
  }
  return names.join('');
}
