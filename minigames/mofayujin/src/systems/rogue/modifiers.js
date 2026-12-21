// @ts-check
import { clamp } from '../shared/index.js';

/** Multipliers are dimensionless; probabilities are fractions; intervals are 60Hz ticks. */
export const MODIFIER_DEFAULTS = Object.freeze({
  enemyHp: 1, enemySpeed: 1, enemyArmor: 1, towerDamage: 1, attackSpeed: 1,
  harvestSpeed: 1, yield: 1, rare: 0, rareMultiplier: 1, capacity: 0, coreHp: 1,
  repair: 1, skillCooldown: 1, aoeRadius: 1, pierce: 0, killHeal: 0, arrowShots: 1,
  overcap: 0, protection: 0, salvage: 0, waveBudget: 1, waveCount: 0,
  splitCount: 0, splitHp: 0, corrosion: 0, corrosionInterval: 480,
  corrosionStep: 0, corrosionCap: 0, killYield: 1, thiefCount: 0,
  thiefEscape: 1200, mirrorCount: 0, refluxInterval: 0, voidBite: 0,
  tide: 0, collectorCount: 0, revive: 0, harvestPause: 0,
  hiddenCollector: 0, collectorDuration: 1, guaranteedRare: 0,
});

/** @param {any} run @param {any} effect @param {number} acquiredDepth */
function active(run, effect, acquiredDepth) {
  if (effect.duration === 'batch' || effect.duration === 'nextBatch') {
    return run.depth === (effect.depth ?? acquiredDepth);
  }
  if (effect.duration === 'nextWave') {
    const wave = Number(run.waveIndex ?? 0);
    return run.depth === (effect.depth ?? acquiredDepth)
      && wave <= Number(effect.applyWaveIndex ?? wave);
  }
  return true;
}

/** @param {any} run @param {any} catalog @returns {any[]} */
function collectEffects(run, catalog) {
  const list = [];
  const affixDepth = run.rogueEvents?.affixDepth ?? {};
  for (const [key, ids] of [['affixes', run.affixes], ['relics', run.relics]]) {
    for (const id of ids ?? []) {
      const entry = (catalog[key] ?? []).find(item => item.id === id);
      for (const effect of entry?.effects ?? []) {
        const acquired = affixDepth[id] ?? run.depth;
        if (active(run, effect, acquired)) list.push({ ...effect, sourceId: id });
      }
    }
  }
  for (const effect of run.rogueEvents?.effects ?? []) {
    if (active(run, effect, effect.depth)) list.push(effect);
  }
  return list.sort((a, b) => a.sourceId < b.sourceId ? -1 : a.sourceId > b.sourceId ? 1
    : a.stat < b.stat ? -1 : a.stat > b.stat ? 1 : 0);
}

/** Recompute from immutable bases, never reverse an old multiplier.
 * Effects always apply add → mul → max; hooks describe their consumer.
 * @param {any} run @param {any} catalog @returns {Record<string, number>} */
export function deriveModifiers(run, catalog) {
  /** @type {Record<string, number>} */
  const output = { ...MODIFIER_DEFAULTS };
  const effects = collectEffects(run, catalog);
  for (const op of ['add', 'mul', 'max']) {
    for (const effect of effects) {
      if (effect.op !== op || !(effect.stat in output) || !Number.isFinite(effect.value)) continue;
      if (op === 'add') output[effect.stat] += effect.value;
      if (op === 'mul') output[effect.stat] *= effect.value;
      if (op === 'max') output[effect.stat] = Math.max(output[effect.stat], effect.value);
    }
  }
  output.capacity += Number(run.rogueEvents?.smeltCapacity ?? 0);
  const echoDepth = run.rogueEvents?.echoDepth;
  if (Number.isFinite(echoDepth)) {
    output.waveBudget *= Number(run.rogueEvents?.echoMultiplier ?? 1.3) ** Math.max(0, run.depth - echoDepth);
  }
  output.revive = run.rogueEvents?.reviveUsed ? 0 : output.revive;
  output.protection = clamp(output.protection, 0, 0.35);
  output.rare = clamp(output.rare, 0, 1);
  output.salvage = clamp(output.salvage, 0, 1);
  output.pierce = clamp(output.pierce, 0, 1);
  output.capacity = Math.max(0, Math.floor(output.capacity));
  output.corrosionCap = clamp(output.corrosionCap, 0, 0.4);
  run.modifiers = output;
  return output;
}
