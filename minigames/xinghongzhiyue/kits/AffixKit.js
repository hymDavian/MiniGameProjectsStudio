/**
 * 装备词条生成：底材基线 + 有限切片随机（少而强）。
 */
import { AFFIXES } from '../data/affixes.js';

/** 这几种属性是百分比/小数，掷点不能四舍五入成整数，否则 5% 会变成 0 */
const PERCENT_STATS = new Set(['spd', 'eliteMul', 'crit', 'critMul', 'lifesteal']);

export { AFFIXES };

const BASE_POOL = [
  { baseId: 'rusty_sword', slot: 'weapon', weight: 3 },
  { baseId: 'steel_sword', slot: 'weapon', weight: 2 },
  { baseId: 'wood_shield', slot: 'shield', weight: 2 },
  { baseId: 'leather', slot: 'armor', weight: 2 },
  { baseId: 'cloth_boots', slot: 'boots', weight: 2 },
  { baseId: 'wind_boots', slot: 'boots', weight: 1 },
  { baseId: 'courage_ring', slot: 'ring', weight: 1 },
];

const RARITY_RULES = {
  magic: { count: 1, tierMax: 2, label: '魔法' },
  rare: { count: 2, tierMax: 3, label: '稀有' },
  legendary: { count: 3, tierMax: 4, label: '传奇' },
};

function pickWeighted(list, rnd) {
  const total = list.reduce((s, x) => s + (x.weight || 1), 0);
  let r = rnd() * total;
  for (const row of list) {
    r -= row.weight || 1;
    if (r <= 0) return row;
  }
  return list[list.length - 1];
}

function rollTierValue(affix, tier, rnd) {
  const row = (affix.tiers || []).find((t) => t.t === tier)
    || (affix.tiers || [])[(affix.tiers?.length || 1) - 1];
  if (!row) return 0;
  return row.min + rnd() * (row.max - row.min);
}

function formatAffix(affix, value) {
  if (affix.display?.includes('{pct}')) {
    return affix.display.replace('{pct}', `${Math.round(value * 100)}%`);
  }
  const v = Number.isInteger(value) ? value : (Math.abs(value) < 1 ? value.toFixed(2) : Math.round(value));
  return (affix.display || '+{v}').replace('{v}', String(v));
}

export function pickRarity(rnd, { elite = false, boss = false, mf = 0 } = {}) {
  // mf：幸运偏置，把掷点往高稀有推
  const r = Math.max(0, rnd() - (mf || 0));
  if (boss) return r < 0.55 ? 'rare' : (r < 0.85 ? 'legendary' : 'magic');
  if (elite) return r < 0.62 ? 'magic' : (r < 0.92 ? 'rare' : 'legendary');
  return r < 0.78 ? 'magic' : 'rare';
}

function resolveRarityRule(rarity, affixRules) {
  const fallback = RARITY_RULES[rarity] || RARITY_RULES.magic;
  const row = affixRules?.[rarity];
  if (!row) return fallback;
  const tierRange = row.tierRange || [1, fallback.tierMax];
  return {
    count: row.count ?? fallback.count,
    tierMax: tierRange[1] ?? fallback.tierMax,
    tierMin: tierRange[0] ?? 1,
    label: fallback.label,
  };
}

export function rollAffixesForSlot(slot, rarity, ilvl, rnd, affixRules = null) {
  const rule = resolveRarityRule(rarity, affixRules);
  const groups = affixRules?.allowedGroups;
  const pool = Object.values(AFFIXES).filter((a) => {
    if (a.slots?.length && !a.slots.includes(slot)) return false;
    if (groups?.length && !groups.includes(a.group)) return false;
    return true;
  });
  const picked = [];
  const used = new Set();
  for (let i = 0; i < rule.count && pool.length; i++) {
    const candidates = pool.filter((a) => !used.has(a.id));
    if (!candidates.length) break;
    const affix = candidates[Math.floor(rnd() * candidates.length)];
    used.add(affix.id);
    const tierMin = rule.tierMin || 1;
    const tier = Math.max(tierMin, Math.min(rule.tierMax, tierMin + Math.floor(ilvl / 8) + Math.floor(rnd() * 2)));
    const raw = rollTierValue(affix, tier, rnd);
    const value = PERCENT_STATS.has(affix.stat)
      ? Math.round(raw * 1000) / 1000
      : Math.round(raw);
    picked.push({
      affixId: affix.id,
      tier,
      roll: value,
      text: formatAffix(affix, value),
      stat: affix.stat,
    });
  }
  return picked;
}

/** 生成一件带词条的动态装备定义（写入 items 表前的纯数据） */
export function generateAffixedItem(rnd, opts = {}) {
  const baseRow = opts.baseId
    ? BASE_POOL.find((b) => b.baseId === opts.baseId) || BASE_POOL[0]
    : pickWeighted(BASE_POOL, rnd);
  const rarity = opts.rarity || pickRarity(rnd, { elite: !!opts.elite, boss: !!opts.boss, mf: opts.mf || 0 });
  const ilvl = opts.ilvl || 8;
  const affixRules = opts.affixRules || null;
  const affixes = rollAffixesForSlot(baseRow.slot, rarity, ilvl, rnd, affixRules);
  const rule = resolveRarityRule(rarity, affixRules);
  return {
    baseId: baseRow.baseId,
    slot: baseRow.slot,
    rarity,
    ilvl,
    affixes,
    labelPrefix: rule.label,
  };
}

export function applyAffixesToBaseline(baselineMods, affixes) {
  const mods = { ...(baselineMods || {}) };
  for (const a of affixes || []) {
    if (!a.stat) continue;
    mods[a.stat] = (mods[a.stat] || 0) + a.roll;
  }
  return mods;
}
