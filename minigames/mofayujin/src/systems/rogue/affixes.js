// @ts-check
import { keyedRng, weighted } from '../shared/index.js';
import { advanceCounter, counter, encounter, events, sorted, tutorial, unlocked } from './support.js';
import { deriveModifiers } from './modifiers.js';

const MILD = new Set(['iron_wall', 'gale', 'long_night']);
const PENALTY = new Set(['corrosion', 'void_bite', 'void_harvest', 'tide', 'plated_skin', 'swift_pack']);
const GROUPS = [['corrosion', 'void_bite', 'reflux'], ['greed', 'scavenger', 'hefty_hide'], ['long_night', 'gale', 'swift_pack']];

/** @param {any} run @param {any} entry @param {any[]} table */
function eligible(run, entry, table) {
  const held = run.affixes ?? [];
  if (held.includes(entry.id) || !unlocked(run, entry)) return false;
  if (tutorial(run) && !MILD.has(entry.id)) return false;
  if (run.depth < Number(entry.minDepth ?? 1)) return false;
  if (run.depth <= 1 && (entry.penalty || PENALTY.has(entry.id))) return false;
  if (GROUPS.some(group => group.includes(entry.id) && held.some(id => group.includes(id)))) return false;
  return !entry.exclusiveGroup || !held.some(id => table.find(item => item.id === id)
    ?.exclusiveGroup === entry.exclusiveGroup);
}

/** @param {any} run @param {any} entry */
function affixWeight(run, entry) {
  const history = run.profileSnapshot?.progress?.affixHistory ?? [];
  const previous = history.slice(-2);
  const repeated = previous.length === 2 && previous.every(record => {
    const ids = Array.isArray(record) ? record : record.affixes ?? record.ids ?? [];
    return ids.includes(entry.id);
  });
  let weight = Number(entry.weight ?? 1);
  if (run.depth >= 3 && (entry.penalty || PENALTY.has(entry.id))) weight *= 1.5;
  if (repeated) weight *= 0.5;
  return Math.max(0, weight);
}

/** Add at most one affix without mutating phase or consuming a rejected stream.
 * @param {any} run @param {any} catalog @returns {any} */
export function drawAffix(run, catalog) {
  if (run.terminalLocked) return { ok: false, reason: 'RUN_FINISHED' };
  if ((run.affixes ?? []).length >= 3) return { ok: true, skipped: true, next: 'relic' };
  if (run.rogueEvents?.affixDrawDepth === run.depth) {
    return { ok: false, reason: 'AFFIX_ALREADY_DRAWN' };
  }
  const table = catalog.affixes ?? [];
  const pool = sorted(table.filter(entry => eligible(run, entry, table) && affixWeight(run, entry) > 0));
  if (!pool.length) return { ok: true, skipped: true, next: 'relic' };
  const occurrence = counter(run, 'affixes');
  const rng = keyedRng(run.seed, 'affixes', run.depth, occurrence, 0);
  const selected = weighted(rng, pool, entry => affixWeight(run, entry));
  if (!selected) return { ok: false, reason: 'AFFIX_POOL_INVALID' };
  run.affixes ??= [];
  run.affixes.push(selected.id);
  events(run).affixDepth[selected.id] = run.depth;
  events(run).affixDrawDepth = run.depth;
  advanceCounter(run, 'affixes');
  encounter(run, [selected.id]);
  deriveModifiers(run, catalog);
  return { ok: true, id: selected.id, next: 'relic' };
}
