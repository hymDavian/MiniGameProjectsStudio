// @ts-check
import { keyedRng, weighted } from '../shared/index.js';
import { addEventEffects, advanceCounter, collectorDraft, counter, encounter, events,
  grantCollector, sorted, spendLoot, spendTemporary, temporaryValue, tradableLoot, tutorial } from './support.js';
import { draftRelics } from './relic-pool.js';
import { publishRelicOffer } from './relics.js';
import { deriveModifiers } from './modifiers.js';

/** Roll at most once per batch, including a successful roll that produced no event.
 * @param {any} run @param {any} catalog @returns {any} */
export function maybeIncident(run, catalog) {
  if (run.terminalLocked) return { ok: false, reason: 'RUN_FINISHED' };
  if (run.incident) return { ok: true, next: 'incident', incident: run.incident };
  const incidentRules = catalog?.balance?.incidentRules || {};
  const maxPerRun = incidentRules.maxPerRun ?? 3;
  if (tutorial(run) || Number(run.incidentCount ?? 0) >= maxPerRun) {
    return { ok: true, next: 'defense', triggered: false };
  }
  if (run.rogueEvents?.incidentDepth === run.depth) {
    return { ok: true, next: 'defense', triggered: false };
  }
  const pool = sorted((catalog.incidents ?? []).filter(item => Number(item.weight ?? 1) > 0));
  if (!pool.length) return { ok: false, reason: 'INCIDENT_POOL_EMPTY', canSkip: true, next: 'defense' };
  const baseChance = incidentRules.baseChance ?? 0.30;
  const depthStep = incidentRules.depthStep ?? 0.05;
  const maxChance = incidentRules.maxChance ?? 0.55;
  const probability = Math.min(maxChance, baseChance + depthStep * Math.max(0, run.depth - 1));
  const rng = keyedRng(run.seed, 'incidents', run.depth, counter(run, 'incidents'), 0);
  const triggered = rng.next() < probability;
  const selected = triggered ? weighted(rng, pool, item => Number(item.weight ?? 1)) : null;
  if (triggered && (!selected?.options?.length || !selected.options.some(option => option.skip))) {
    return { ok: false, reason: 'INCIDENT_OPTIONS_INVALID', canSkip: true, next: 'defense' };
  }
  advanceCounter(run, 'incidents');
  events(run).incidentDepth = run.depth;
  if (!selected) return { ok: true, next: 'defense', triggered: false, probability };
  run.incident = { id: selected.id, depth: run.depth, options: selected.options };
  run.incidentCount = Number(run.incidentCount ?? 0) + 1;
  encounter(run, [selected.id]);
  return { ok: true, next: 'incident', triggered: true, probability, incident: run.incident };
}

/** Validate every downstream grant before any payment is taken.
 * @param {any} run @param {any} option @param {any} catalog @returns {any} */
function prepareResolution(run, option, catalog) {
  const amount = Number(option.cost?.temporaryValue ?? 0);
  if (!Number.isInteger(amount) || amount < 0 || temporaryValue(run) < amount) {
    return { ok: false, reason: 'INSUFFICIENT_MATERIALS' };
  }
  const lootCount = Number(option.cost?.lootStacks ?? 0);
  if (![0, 1].includes(lootCount)) return { ok: false, reason: 'INCIDENT_COST_INVALID' };
  const trade = lootCount ? tradableLoot(run) : null;
  if (lootCount && !trade) return { ok: false, reason: 'NO_TRADABLE_LOOT' };
  /** @type {any} */
  const plan = { ok: true, amount, trade, collectors: [], offer: null, delayedOffer: null };
  for (const action of option.actions ?? []) {
    if (action.type === 'hiddenCollector') {
      const site = collectorDraft(run, { ...action, hidden: true });
      if (!site) return { ok: false, reason: 'NO_COLLECTOR_SOURCE' };
      plan.collectors.push(site);
    } else if (action.type === 'relicOffer') {
      const draft = draftRelics(run, catalog, counter(run, 'relics'), 0, action.rarity ?? null);
      if (!draft.ok) return draft;
      if (action.when === 'waveEnd') plan.delayedOffer = { rarity: action.rarity ?? 'rare' };
      else plan.offer = { draft, rarity: action.rarity ?? null };
    } else if (!['pauseHarvest', 'echoDifficulty', 'skip'].includes(action.type)) {
      return { ok: false, reason: 'INCIDENT_ACTION_INVALID' };
    }
  }
  return plan;
}

/** @param {any} run @param {any} option @param {any} plan */
function commitActions(run, option, plan) {
  const state = events(run);
  for (const site of plan.collectors) grantCollector(run, site);
  if (plan.delayedOffer) state.pendingRareRelic = { ...plan.delayedOffer,
    depth: run.depth, waveIndex: Number(run.waveIndex ?? 0) + 1 };
  for (const action of option.actions ?? []) {
    if (action.type === 'pauseHarvest') {
      run.nextWaveHarvestBlocked = true;
    }
    if (action.type === 'echoDifficulty') {
      state.echoDepth = run.depth;
      state.echoMultiplier = Number(action.multiplier ?? 1.3);
    }
  }
  if ((option.effects ?? []).some(effect => effect.stat === 'revive' && effect.value > 0)) {
    state.reviveAvailable = !state.reviveUsed;
  }
}

/** Resolve a visible option once. The caller owns the returned phase transition.
 * @param {any} run @param {number} index @param {any} catalog @returns {any} */
export function resolveIncident(run, index, catalog) {
  if (run.terminalLocked) return { ok: false, reason: 'RUN_FINISHED' };
  const incident = run.incident;
  if (!incident || incident.depth !== run.depth) return { ok: false, reason: 'NO_INCIDENT' };
  const definition = (catalog.incidents ?? []).find(item => item.id === incident.id);
  const option = Number.isInteger(index) ? definition?.options?.[index] : null;
  if (!option) return { ok: false, reason: 'INVALID_INCIDENT_OPTION' };
  const plan = prepareResolution(run, option, catalog);
  if (!plan.ok) return plan;
  if (!spendTemporary(run, plan.amount)) return { ok: false, reason: 'INSUFFICIENT_MATERIALS' };
  spendLoot(run, plan.trade);
  const sourceId = `incident:${incident.id}:${counter(run, 'incidentResolutions')}`;
  const persistent = (option.effects ?? []).filter(effect => {
    if (effect.stat !== 'waveBudget' || effect.duration !== 'nextWave') return true;
    const multiplier = Number(run.nextWaveMultiplier ?? 1);
    run.nextWaveMultiplier = effect.op === 'mul' ? multiplier * effect.value
      : effect.op === 'add' ? multiplier + effect.value : Math.max(multiplier, effect.value);
    return false;
  });
  addEventEffects(run, persistent, sourceId);
  commitActions(run, option, plan);
  run.incident = null;
  advanceCounter(run, 'incidentResolutions');
  deriveModifiers(run, catalog);
  if (plan.offer) return { ...publishRelicOffer(run, plan.offer.draft,
    { returnTo: 'defense', rarity: plan.offer.rarity }), incidentId: incident.id, optionId: option.id };
  return { ok: true, next: 'defense', incidentId: incident.id, optionId: option.id };
}
