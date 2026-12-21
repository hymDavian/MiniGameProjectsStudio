// 层数词缀：每 3 层挂一个，每 6 层起两个。每个都是机制改写，不是纯倍数。
export const AFFIXES = [
  { id: 'iron', name: '铁壁', desc: '每段伤害额外减 4', color: '#C3CEE8' },
  { id: 'swift', name: '疾行', desc: '移动与弹速 +35%', color: '#8ED8FF' },
  { id: 'anchor', name: '滞固', desc: '弹幕拖不动', color: '#B06BE0' },
  { id: 'regen', name: '再生', desc: '每秒回复 2% 生命', color: '#66E7C2' },
  { id: 'burst', name: '爆裂', desc: '死亡时原地爆开', color: '#FF9A45' },
];

export function affixOf(id) {
  for (const a of AFFIXES) {
    if (a.id === id) return a;
  }
  return null;
}

// 第 3 层开始出现，第 6 层起同层两个；种类按层数轮换
export function affixesForFloor(floor) {
  if (!floor || floor < 3) return [];
  const count = floor >= 6 ? 2 : 1;
  const start = floor % AFFIXES.length;
  const list = [AFFIXES[start].id];
  if (count >= 2) list.push(AFFIXES[(start + 2) % AFFIXES.length].id);
  return list;
}

export function affixLabel(ids) {
  return (ids || []).map(function (id) {
    const a = affixOf(id);
    return a ? a.name : id;
  }).join('·');
}

export function affixDetail(ids) {
  return (ids || []).map(function (id) {
    const a = affixOf(id);
    return a ? (a.name + '（' + a.desc + '）') : id;
  }).join('；');
}
