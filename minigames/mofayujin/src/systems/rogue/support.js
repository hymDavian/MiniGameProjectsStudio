// @ts-check
import { clone } from '../shared/index.js';
import { codexCatalogForEntry, codexCount } from '../codex/index.js';

/** @param {any} run @returns {boolean} */
export function tutorial(run) {
  return run.tutorial === true || Number(run.profileSnapshot?.progress?.runs ?? 0) < 3;
}

/** Stable ordering is part of the random-stream contract. @param {any[]} entries */
export function sorted(entries) {
  return [...entries].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** @param {any} run @param {string} key @returns {number} */
export function counter(run, key) {
  return Number(run.rogueCounters?.[key] ?? 0);
}

/** Counters advance only after a valid operation commits. @param {any} run @param {string} key */
export function advanceCounter(run, key) {
  run.rogueCounters ??= {};
  run.rogueCounters[key] = counter(run, key) + 1;
}

/** @param {any} run @param {string[]} ids */
export function encounter(run, ids) {
  run.seen ??= [];
  for (const id of ids) if (!run.seen.includes(id)) run.seen.push(id);
}

/** @param {any} run @returns {any} */
export function events(run) {
  run.rogueEvents ??= {};
  run.rogueEvents.effects ??= [];
  run.rogueEvents.affixDepth ??= {};
  return run.rogueEvents;
}

/** All pool gates read the departure snapshot, never discoveries in run.seen.
 * Loader/registry binds the source rows for legacy two-argument callers; an
 * explicit catalog is available for independently constructed test fixtures.
 * @param {any} run @param {any} entry @param {any} [catalog] @returns {boolean} */
export function unlocked(run, entry, catalog) {
  const unlock = entry.unlock;
  if (!unlock || unlock.kind === 'initial') return true;
  const progress = run.profileSnapshot?.progress ?? {};
  if (unlock.kind === 'codex') {
    const count = unlock.count;
    const source = catalog ?? run.codexCatalog ?? run.catalog ?? codexCatalogForEntry(entry);
    return Number.isInteger(count) && count > 0
      && codexCount(progress.seen, source) >= count;
  }
  // A discovered/displayed donation relic is not a donated relic. Affix
  // unlocks, codex milestones and unknown kinds cannot bypass this boundary.
  return unlock.kind === 'donation' && unlock.id === entry.id
    && Array.isArray(progress.relicUnlocks) && progress.relicUnlocks.includes(entry.id);
}

/** @param {any} run @returns {any[]} */
export function liveCollectors(run) {
  return (run.collectors ?? []).filter(c => !c.destroyed && !(c.hp <= 0));
}

/** Sum only spendable temporary construction materials. @param {any} run @returns {number} */
export function temporaryValue(run) {
  if (typeof run.temporary === 'number') return Math.max(0, run.temporary);
  return materialKeys(run).reduce((sum, key) => sum + run.temporary[key], 0);
}

/** @param {any} run @returns {string[]} */
function materialKeys(run) {
  return Object.keys(run.temporary ?? {}).filter(key =>
    ['metal', 'iron', 'wood', 'herb', 'crystal'].includes(key)
    && Number.isFinite(run.temporary[key]) && run.temporary[key] > 0).sort();
}

/** Validate the whole amount before changing any material. @param {any} run @param {number} amount */
export function spendTemporary(run, amount) {
  if (!Number.isInteger(amount) || amount < 0 || temporaryValue(run) < amount) return false;
  if (typeof run.temporary === 'number') { run.temporary -= amount; return true; }
  let remaining = amount;
  for (const key of materialKeys(run)) {
    const paid = Math.min(remaining, run.temporary[key]);
    run.temporary[key] -= paid;
    remaining -= paid;
  }
  return true;
}

/** Derive an extra site from an existing site; never invent map coordinates.
 * @param {any} run @param {any} options @returns {any|null} */
export function collectorDraft(run, options = {}) {
  const sources = sorted(liveCollectors(run));
  if (!sources.length) return null;
  const source = sources[0];
  const serial = counter(run, 'collectorGrants') + 1;
  let id = `rogue-collector-${serial}`;
  while ((run.collectors ?? []).some(c => c.id === id)) id += '-extra';
  const site = clone(source);
  Object.assign(site, { id, sourceId: source.id, progress: 0, closed: false,
    destroyed: false, temporary: true, rogueGranted: true, tier: 0, collected: false });
  if (Number.isFinite(site.maxHp)) site.hp = site.maxHp;
  for (const key of ['elapsed', 'elapsedTicks', 'overTicks', 'overSeconds']) {
    if (key in site) site[key] = 0;
  }
  delete site.harvestResult;
  site.durationMultiplier = options.durationMultiplier ?? 1;
  site.guaranteedRare = Boolean(options.guaranteedRare);
  site.hidden = Boolean(options.hidden);
  site.rogueDepth = run.depth;
  if (run.zonesEnabled) site.active = true;
  return site;
}

/** @param {any} run @param {any} site */
export function grantCollector(run, site) {
  run.collectors ??= [];
  run.collectors.push(site);
  advanceCounter(run, 'collectorGrants');
}

/** @param {any} run @param {any[]} effects @param {string} sourceId */
export function addEventEffects(run, effects, sourceId) {
  const state = events(run);
  for (const effect of effects) state.effects.push({ ...effect, sourceId,
    depth: run.depth, waveIndex: Number(run.waveIndex ?? 0),
    applyWaveIndex: Number(run.waveIndex ?? 0) + 1 });
}

/** Draft exactly one physical cargo stack; never trade a blueprint or module.
 * @param {any} run @returns {any|null} */
export function tradableLoot(run) {
  const materials = run.cargo?.materials ?? {};
  const key = Object.keys(materials).sort().find(id => Number(materials[id]) > 0);
  if (key) return { kind: 'material', key,
    amount: Math.min(materials[key], Math.max(1, Number(run.stats?.stack ?? 20))) };
  const index = (run.cargo?.treasures ?? []).findIndex(item => item != null);
  return index >= 0 ? { kind: 'treasure', index } : null;
}

/** @param {any} run @param {any} trade */
export function spendLoot(run, trade) {
  if (!trade) return;
  if (trade.kind === 'material') run.cargo.materials[trade.key] -= trade.amount;
  else run.cargo.treasures.splice(trade.index, 1);
}
