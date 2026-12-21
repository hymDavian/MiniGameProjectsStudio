// @ts-check
/**
 * Rogue public boundary. Commands mutate only this run and never change phase.
 *
 * Catalog tables are ordinary arrays: affixes, relics, incidents. Run owns seed,
 * depth, profileSnapshot, affixes/relics/offers (ID arrays), collectors, cargo,
 * temporary construction materials, rogueCounters, rogueEvents and modifiers.
 *
 * Outcomes: {ok:true,next,...} or {ok:false,reason,...}. A pool configuration
 * error additionally returns canSkip:true,next:'defense'; the scheduler owns
 * recovery and phase transitions. Bad commands never debit or advance counters.
 *
 * Scheduler lifecycle:
 * - Continue: drawAffix → offerRelics → acceptRelic → maybeIncident → defense.
 * - resolveIncident may request another relic offer, returning next:'relic'.
 * - startPlannedWave consumes/clears nextWaveMultiplier and
 *   nextWaveHarvestBlocked. No nextWave event is also multiplied into modifiers.
 * - At the rewarded wave end, rogueEvents.pendingRareRelic becomes
 *   rogueEvents.queuedRelicOffer={rarity:'rare',returnTo:'resumeDefense'};
 *   call offerRelics, then clear pending only after successful offer creation.
 * - Recompute deriveModifiers when depth changes or reviveUsed changes.
 *   It emits temporary adjustments only, never copies profile/base run.stats.
 *
 * Durations: batch/nextBatch bind to acquisition depth; nextWave binds to the
 * next wave index. Rates are multipliers, probabilities fractions, intervals
 * ticks at 60Hz. capacity is extra temporary slots; protection is an additive
 * physical-material protection fraction capped at .35 by the final consumer.
 */
export { drawAffix } from './affixes.js';
export { offerRelics, acceptRelic, rerollRelics } from './relics.js';
export { maybeIncident, resolveIncident } from './incidents.js';
export { deriveModifiers, MODIFIER_DEFAULTS } from './modifiers.js';
