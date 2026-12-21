// @ts-check
import { keyedRng, weighted } from '../shared/index.js';
import { liveCollectors, sorted, tutorial, unlocked } from './support.js';

/** @param {any} run @param {any} entry */
export function applicableRelic(run, entry) {
  if (!unlocked(run, entry) || (tutorial(run) && !entry.tutorial)) return false;
  if ((run.relics ?? []).filter(id => id === entry.id).length >= Math.min(2, entry.maxStacks ?? 2)) return false;
  const needsHarvest = entry.applicability === 'harvest' || (entry.requires ?? []).includes('harvest');
  return !needsHarvest || liveCollectors(run).length > 0;
}

/** @param {any} run @param {any} catalog @returns {string} */
function dominantSeries(run, catalog) {
  /** @type {Record<string, number>} */
  const counts = { offense: 0, harvest: 0, stakes: 0 };
  for (const id of run.relics ?? []) {
    const relic = (catalog.relics ?? []).find(item => item.id === id);
    if (relic && relic.series in counts) counts[relic.series] += 1;
  }
  if (!Object.values(counts).some(Boolean)) {
    if ((run.towers ?? []).length) return 'offense';
    return liveCollectors(run).length ? 'harvest' : 'stakes';
  }
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a] || (a < b ? -1 : 1))[0];
}

/** Normalize within rarity so catalog row counts do not distort 70/25/5.
 * @param {any} rng @param {any[]} pool @param {number} depth @param {string} series */
function select(rng, pool, depth, series) {
  const growth = 1.4 ** Math.max(0, depth - 1);
  const tiers = [{ id: 'common', weight: 70 }, { id: 'rare', weight: 25 * growth },
    { id: 'legendary', weight: 5 * growth }].filter(tier => pool.some(item => item.rarity === tier.id));
  const tier = weighted(rng, tiers, item => item.weight);
  return weighted(rng, pool.filter(item => item.rarity === tier?.id), item =>
    Math.max(0, Number(item.weight ?? 1)) * (item.series === series ? 2 : 1));
}

/** Draft without writes; safe to call before a resource transaction.
 * @param {any} run @param {any} catalog @param {number} occurrence @param {number} attempt
 * @param {string|null} forcedRarity @returns {any} */
export function draftRelics(run, catalog, occurrence, attempt = 0, forcedRarity = null) {
  const pool = sorted((catalog.relics ?? []).filter(entry => applicableRelic(run, entry)
    && (!forcedRarity || entry.rarity === forcedRarity)));
  if (pool.length < 3) return { ok: false, reason: 'RELIC_POOL_TOO_SMALL', canSkip: true, next: 'defense' };
  const series = dominantSeries(run, catalog);
  const rng = keyedRng(run.seed, 'relics', run.depth, occurrence, attempt);
  const relevant = pool.filter(entry => entry.series === series || entry.universal === true);
  if (!relevant.length) return { ok: false, reason: 'RELIC_RELEVANCE_MISSING', canSkip: true, next: 'defense' };
  const first = select(rng, relevant, run.depth, series);
  if (!first) return { ok: false, reason: 'RELIC_POOL_INVALID', canSkip: true, next: 'defense' };
  const chosen = [first];
  while (chosen.length < 3) {
    const available = pool.filter(item => !chosen.some(existing => existing.id === item.id));
    const force = forcedRarity && !chosen.some(item => item.rarity === forcedRarity);
    const preferred = force ? available.filter(item => item.rarity === forcedRarity) : available;
    if (!preferred.length) return { ok: false, reason: 'RELIC_RARITY_MISSING', canSkip: true, next: 'defense' };
    const item = select(rng, preferred, run.depth, series);
    if (!item) return { ok: false, reason: 'RELIC_POOL_INVALID', canSkip: true, next: 'defense' };
    chosen.push(item);
  }
  return { ok: true, ids: chosen.map(item => item.id), series };
}
