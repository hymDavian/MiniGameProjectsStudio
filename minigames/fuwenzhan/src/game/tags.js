// 行为标签 + 干涉规则：法术效果由规则推导，不为组合查表。
import { ELEMENTS, ELEMENT_LIST, TAG_NAMES } from './elements.js';

// 两标签 14 条、三标签 5 条，共 19 条推导规则。
export const RULES = [
  { id: 'steam', name: '相变', word: '蒸汽', requires: ['heat', 'cold'], mods: { range: 1.3, damage: 0.8 }, status: { kind: 'slow', duration: 1.5 } },
  { id: 'melt', name: '熔地', word: '熔地', requires: ['heat', 'retention'], mods: {}, ground: { damage: 0.3, duration: 3 } },
  { id: 'skim', name: '掠过', word: '掠过', requires: ['heat', 'swift'], mods: { speed: 1.45, damage: 0.85 }, noBlast: true },
  { id: 'wideBlast', name: '扩爆', word: '扩爆', requires: ['heat', 'spread'], mods: { range: 1.5 }, noBlast: false },
  { id: 'frostBurst', name: '霜爆', word: '霜爆', requires: ['cold', 'spread'], mods: { range: 1.2, damage: 0.5 }, status: { kind: 'slow', duration: 2 } },
  { id: 'iceShell', name: '冰壳', word: '冰壳', requires: ['cold', 'cohesion'], mods: { damage: 1.15 }, delay: 0.8 },
  { id: 'iceField', name: '冰面', word: '冰面', requires: ['cold', 'retention'], mods: { range: 1.2 }, status: { kind: 'root', duration: 0.8 } },
  { id: 'discharge', name: '贯穿放电', word: '贯穿', requires: ['charge', 'pierce'], mods: { damage: 1.1 }, pierceCount: 2 },
  { id: 'chargeUp', name: '蓄电', word: '蓄电', requires: ['charge', 'cohesion'], mods: { damage: 1.4 }, delay: 0.5 },
  { id: 'chainFlash', name: '链闪', word: '链闪', requires: ['charge', 'spread'], mods: {}, chain: 1 },
  { id: 'pierceShot', name: '穿刺', word: '穿刺', requires: ['swift', 'cohesion'], mods: { speed: 1.3, damage: 1.2 }, noBlast: true },
  { id: 'nail', name: '钉刺', word: '钉刺', requires: ['pierce', 'retention'], mods: {}, status: { kind: 'root', duration: 1 } },
  { id: 'shatter', name: '碎裂', word: '碎裂', requires: ['brittle', 'heat'], mods: { damage: 1.05 }, extraBurst: 0.3 },
  { id: 'crystal', name: '晶爆', word: '晶爆', requires: ['brittle', 'charge'], mods: { damage: 1.05 }, extraBurst: 0.5 },
  { id: 'thunderRain', name: '雷雨', word: '雷雨', requires: ['heat', 'cold', 'charge'], mods: { range: 1.2, damage: 1.1 }, ground: { damage: 0.35, duration: 2 } },
  { id: 'icePrison', name: '冰狱', word: '冰狱', requires: ['cold', 'cohesion', 'retention'], mods: { damage: 0.4, range: 1.1 }, status: { kind: 'root', duration: 2 } },
  { id: 'fireWhirl', name: '火旋风', word: '火旋风', requires: ['heat', 'spread', 'swift'], mods: { range: 1.3, damage: 1.0 }, moving: true },
  { id: 'stormLance', name: '贯穿风暴', word: '风暴', requires: ['charge', 'swift', 'pierce'], mods: { speed: 1.5, damage: 1.2 }, pierceCount: 3 },
  { id: 'mistSea', name: '蒸雾海', word: '雾海', requires: ['heat', 'cold', 'retention'], mods: { range: 1.4, damage: 0.5 }, status: { kind: 'slow', duration: 2.5 } },
];

const BASE_NAMES = {
  burst: { ice: '霜锥', fire: '炎爆', bolt: '电弧' },
  enchant: { ice: '霜缚', fire: '灼刃', bolt: '雷纹' },
  summon: { ice: '霜卫', fire: '熔炉精灵', bolt: '雷灵' },
  self: { ice: '凝甲', fire: '燃血', bolt: '疾行' },
};

const BASE_RADIUS = 0.105;
const BASE_SPEED = 0.52;
const FORM_FACTOR = { burst: 1, enchant: 0.5, summon: 0.3, self: 0.6 };
const FORM_NAMES = { burst: '发散型', enchant: '附魔型', summon: '塑能型', self: '自施状态' };

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function tierOf(ratio) {
  if (ratio >= 0.4) return 'major';
  if (ratio >= 0.2) return 'main';
  if (ratio > 0) return 'trace';
  return 'none';
}

function ruleMatches(rule, ratios) {
  const need = rule.requires;
  if (need.length === 2) {
    return need.every(function (tag) { return (ratios[tag] || 0) > 0; });
  }
  return need.every(function (tag) { return (ratios[tag] || 0) >= 0.2; });
}

/**
 * 解析一个配方（元素数量表）→ 完整的法术行为。
 * 不查组合表，只跑标签浓度与干涉规则。
 */
export function resolveSpell(parts) {
  const counts = {
    ice: parts.ice || 0,
    fire: parts.fire || 0,
    bolt: parts.bolt || 0,
  };
  const body = (parts.body || 0) > 0;
  const total = counts.ice + counts.fire + counts.bolt;

  let stable = 0;
  let cohesion = 0;
  let spread = 0;
  let magicPower = 0;
  let pressure = 0;
  let weight = 0;
  let iceCount = 0;
  for (const id of ELEMENT_LIST) {
    const n = counts[id];
    if (!n) continue;
    const el = ELEMENTS[id];
    stable += el.stable * n;
    cohesion += el.cohesion * n;
    spread += el.spread * n;
    magicPower += el.magicPower * n;
    pressure += el.pressure * n;
    weight += el.weight * n;
    if (id === 'ice') iceCount = n;
  }

  const tagCounts = {};
  const ratios = {};
  if (total > 0) {
    for (const id of ELEMENT_LIST) {
      const n = counts[id];
      if (!n) continue;
      for (const tag of ELEMENTS[id].tags) {
        tagCounts[tag] = (tagCounts[tag] || 0) + n;
      }
    }
    for (const tag of Object.keys(tagCounts)) ratios[tag] = tagCounts[tag] / total;
  }

  const tags = Object.keys(ratios).map(function (tag) {
    return { id: tag, name: TAG_NAMES[tag] || tag, count: tagCounts[tag], ratio: ratios[tag], tier: tierOf(ratios[tag]) };
  }).sort(function (a, b) { return b.ratio - a.ratio; });

  // 三标签优先，其次两标签；最多取 3 条。带独特行为的规则（地面 / 延迟 / 连锁 / 额外爆炸 / 穿透）
  // 额外加权，否则它们总被「热+冷」「热+扩散」这类纯修饰规则挤掉，玩家永远拼不出熔地与蓄电。
  const behaviorWeight = function (rule) {
    let w = 0;
    if (rule.ground || rule.delay || rule.chain || rule.extraBurst) w += 2;
    if (rule.pierceCount) w += 1;
    return w;
  };
  const ruleScore = function (rule) { return rule.requires.length + behaviorWeight(rule); };
  const sorted = RULES.slice().sort(function (a, b) { return ruleScore(b) - ruleScore(a); });
  const hits = [];
  for (const rule of sorted) {
    if (hits.length >= 3) break;
    if (ruleMatches(rule, ratios)) hits.push(rule);
  }

  // 行为补位：被挤掉但有独特行为的规则（地面 / 延迟 / 连锁 / 追加爆炸 / 穿透），
  // 替换掉已选里最后一条纯修饰规则。火焰必带「热+扩散」，只按分数排会让熔地
  // 一直占着名额，碎裂这类同样值得看见的行为永远拼不出来。
  const hasBehavior = function (rule) {
    return !!(rule.ground || rule.delay || rule.chain || rule.extraBurst || rule.pierceCount);
  };
  const behaviorKey = function (rule) {
    if (rule.ground) return 'g';
    if (rule.delay) return 'd';
    if (rule.chain) return 'c';
    if (rule.extraBurst) return 'b';
    return 'p';
  };
  const covered = {};
  for (const h of hits) {
    if (hasBehavior(h)) covered[behaviorKey(h)] = true;
  }
  for (const rule of sorted) {
    if (hits.indexOf(rule) >= 0) continue;
    if (!hasBehavior(rule)) continue;
    if (!ruleMatches(rule, ratios)) continue;
    const key = behaviorKey(rule);
    if (covered[key]) continue;
    let idx = -1;
    for (let i = hits.length - 1; i >= 0; i -= 1) {
      if (!hasBehavior(hits[i])) { idx = i; break; }
    }
    if (idx < 0) continue;
    hits[idx] = rule;
    covered[key] = true;
  }

  // 三相共振：三种标签同时达到主体，额外获得一条未命中规则与范围加成。
  const mainTags = tags.filter(function (t) { return t.tier === 'major' || t.tier === 'main'; });
  let resonance = false;
  if (mainTags.length >= 3 && total >= 3) {
    const used = {};
    for (const h of hits) used[h.id] = true;
    for (const rule of sorted) {
      if (used[rule.id]) continue;
      if (rule.requires.length === 2 && ruleMatches(rule, ratios)) {
        hits.push(rule);
        resonance = true;
        break;
      }
    }
    if (!resonance) resonance = true;
  }

  const mods = { range: 1, damage: 1, speed: 1 };
  const statuses = [];
  let ground = null;
  let pierceCount = 0;
  let chain = 0;
  let delay = 0;
  let noBlast = false;
  let extraBurst = 0;
  for (const rule of hits) {
    if (rule.mods) {
      for (const key of Object.keys(rule.mods)) {
        mods[key] = (mods[key] || 1) * rule.mods[key];
      }
    }
    if (rule.status) statuses.push({ kind: rule.status.kind, duration: rule.status.duration, rule: rule.name });
    if (rule.ground) ground = { damage: rule.ground.damage, duration: rule.ground.duration };
    if (rule.pierceCount) pierceCount = Math.max(pierceCount, rule.pierceCount);
    if (rule.chain) chain = Math.max(chain, rule.chain);
    if (rule.delay) delay = Math.max(delay, rule.delay);
    if (rule.noBlast) noBlast = true;
    if (rule.extraBurst) extraBurst = Math.max(extraBurst, rule.extraBurst);
  }
  // 穿透是贯穿直射，不能走爆炸；同时带地面或追加爆炸时以落点效果为先
  if (pierceCount > 0 && !ground && !extraBurst) noBlast = true;
  if (resonance) mods.range *= 1.2;
  mods.damage = clamp(mods.damage, 0.4, 1.4);
  mods.range = clamp(mods.range, 0.6, 2.2);
  mods.speed = clamp(mods.speed, 0.6, 2.0);

  const gap = cohesion - spread;
  let form = gap < 0 ? 'burst' : gap > 0 ? 'summon' : 'enchant';
  if (body) form = 'self';

  const stableMod = stable < 0 ? Math.max(0.82, 1 + stable * 0.03) : 1 + Math.min(0.15, stable * 0.02);
  const base = magicPower * stableMod * (FORM_FACTOR[form] || 1);
  const damage = Math.max(1, Math.round(base * mods.damage));

  const dom = (function () {
    let best = 'ice';
    let bestN = -1;
    for (const id of ELEMENT_LIST) {
      if (counts[id] > bestN) {
        bestN = counts[id];
        best = id;
      }
    }
    return best;
  })();

  const firstWord = hits.length ? hits[0].word : null;
  const name = firstWord
    ? (ELEMENTS[dom] ? ELEMENTS[dom].name : '') + '·' + firstWord
    : (BASE_NAMES[form][dom] || '未定式');

  const pressureFinal = Math.round(pressure * (stable < 0 ? 1.2 : stable > 0 ? 0.9 : 1));
  const selfKind = gap < 0 ? 'frenzy' : gap > 0 ? 'shell' : 'ward';

  return {
    form: form,
    formName: FORM_NAMES[form] || '未成型',
    name: name,
    dom: dom,
    total: total,
    counts: counts,
    tags: tags,
    rules: hits.map(function (r) { return { id: r.id, name: r.name }; }),
    resonance: resonance,
    mods: mods,
    damage: damage,
    radius: BASE_RADIUS * mods.range,
    speed: (BASE_SPEED * mods.speed) / (1 + 0.12 * weight),
    lifetime: 4 + 1.5 * iceCount,
    statuses: statuses,
    ground: ground,
    pierceCount: pierceCount,
    chain: chain,
    delay: delay,
    noBlast: noBlast,
    extraBurst: extraBurst,
    stable: Math.round(stable * 10) / 10,
    cohesion: Math.round(cohesion * 10) / 10,
    spread: Math.round(spread * 10) / 10,
    pressure: pressureFinal,
    weight: weight,
    cost: (counts.ice * 8 + counts.fire * 12 + counts.bolt * 10),
    selfKind: selfKind,
    baseName: BASE_NAMES[form][dom] || '未定式',
  };
}

export function describeSpell(spell) {
  if (!spell || spell.total <= 0) return '还没有元素';
  const parts = [];
  if (spell.form === 'self') {
    parts.push('自施状态');
  } else if (spell.form === 'enchant') {
    parts.push('附魔附着');
  } else if (spell.form === 'summon') {
    parts.push('塑能召唤');
  } else {
    parts.push(spell.noBlast ? '穿透直射' : '爆发');
  }
  parts.push('伤害 ' + spell.damage);
  if (spell.pierceCount) parts.push('穿透 ' + spell.pierceCount);
  if (spell.chain) parts.push('连锁');
  if (spell.statuses.length) {
    const st = spell.statuses[0];
    parts.push((st.kind === 'root' ? '定身' : '减速') + ' ' + st.duration + 's');
  }
  return parts.join(' · ');
}
