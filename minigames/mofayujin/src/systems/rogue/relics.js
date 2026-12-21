// @ts-check
import { advanceCounter, collectorDraft, counter, encounter, events, grantCollector,
  spendTemporary, temporaryValue } from './support.js';
import { applicableRelic, draftRelics } from './relic-pool.js';
import { deriveModifiers } from './modifiers.js';

/** Commit an already validated offer, including its provenance and one reroll allowance.
 * @param {any} run @param {any} draft @param {any} context */
export function publishRelicOffer(run, draft, context = {}) {
  const occurrence = counter(run, 'relics');
  run.offers = [...draft.ids];
  run.relicOffer = { id: `${run.depth}:${occurrence}`, depth: run.depth, occurrence,
    rerolls: 0, returnTo: context.returnTo ?? 'incident', rarity: context.rarity ?? null };
  advanceCounter(run, 'relics');
  encounter(run, draft.ids);
  return { ok: true, next: 'relic', offers: [...run.offers], offerId: run.relicOffer.id };
}

/** Reopening an existing offer never rerolls it. @param {any} run @param {any} catalog @returns {any} */
export function offerRelics(run, catalog) {
  if (run.terminalLocked) return { ok: false, reason: 'RUN_FINISHED' };
  if (run.offers?.length && run.relicOffer?.depth === run.depth) {
    return { ok: true, next: 'relic', offers: [...run.offers], offerId: run.relicOffer.id };
  }
  const context = run.rogueEvents?.queuedRelicOffer ?? {};
  const draft = draftRelics(run, catalog, counter(run, 'relics'), 0, context.rarity ?? null);
  if (!draft.ok) return draft;
  const result = publishRelicOffer(run, draft, context);
  if (run.rogueEvents) delete run.rogueEvents.queuedRelicOffer;
  return result;
}

/** @param {any} run @param {any} catalog @returns {any} */
export function rerollRelics(run, catalog) {
  const offer = run.relicOffer;
  if (run.terminalLocked) return { ok: false, reason: 'RUN_FINISHED' };
  if (!offer || offer.depth !== run.depth || run.offers?.length !== 3) {
    return { ok: false, reason: 'NO_RELIC_OFFER' };
  }
  if (offer.rerolls >= 1) return { ok: false, reason: 'REROLL_USED' };
  const total = temporaryValue(run);
  if (total <= 0) return { ok: false, reason: 'INSUFFICIENT_MATERIALS' };
  const draft = draftRelics(run, catalog, offer.occurrence, offer.rerolls + 1, offer.rarity);
  if (!draft.ok) return draft;
  const cost = Math.ceil(total * 0.15);
  if (!spendTemporary(run, cost)) return { ok: false, reason: 'INSUFFICIENT_MATERIALS' };
  run.offers = [...draft.ids];
  offer.rerolls += 1;
  advanceCounter(run, 'relicRerolls');
  encounter(run, draft.ids);
  return { ok: true, next: 'relic', offers: [...run.offers], cost, offerId: offer.id };
}

/** Accept only a current candidate, or smelt that candidate at six held relics.
 * No failed validation changes materials, random counters, or active effects.
 * @param {any} run @param {string} id @param {boolean} smelt @param {any} catalog @returns {any} */
export function acceptRelic(run, id, smelt, catalog) {
  const offer = run.relicOffer;
  if (run.terminalLocked) return { ok: false, reason: 'RUN_FINISHED' };
  if (!offer || offer.depth !== run.depth || !(run.offers ?? []).includes(id)) {
    return { ok: false, reason: 'INVALID_RELIC_OFFER' };
  }
  const relic = (catalog.relics ?? []).find(item => item.id === id);
  if (!relic || !applicableRelic(run, relic)) return { ok: false, reason: 'RELIC_NOT_APPLICABLE' };
  const full = (run.relics ?? []).length >= 6;
  if (full && !smelt) return { ok: false, reason: 'RELIC_CAPACITY', canSmelt: true };
  if (!full && smelt) return { ok: false, reason: 'SMELT_REQUIRES_FULL' };
  const count = collectorGrants(relic);
  const sites = full ? [] : Array.from({ length: count }, () => collectorDraft(run));
  if (sites.some(site => !site)) return { ok: false, reason: 'NO_COLLECTOR_SOURCE' };
  if (full) events(run).smeltCapacity = Number(events(run).smeltCapacity ?? 0) + 1;
  else {
    run.relics ??= [];
    run.relics.push(id);
    for (const site of sites) grantCollector(run, site);
  }
  encounter(run, [id]);
  run.offers = [];
  run.relicOffer = null;
  deriveModifiers(run, catalog);
  return { ok: true, id, smelted: full, next: offer.returnTo, capacity: run.modifiers.capacity };
}

/** @param {any} relic @returns {number} */
function collectorGrants(relic) {
  return Math.max(0, Math.floor((relic.effects ?? []).reduce((sum, effect) =>
    sum + (effect.stat === 'collectorCount' && effect.op === 'add' ? effect.value : 0), 0)));
}
