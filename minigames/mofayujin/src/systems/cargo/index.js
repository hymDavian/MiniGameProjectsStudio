// @ts-check
/**
 * Cargo domain public boundary. No persistence, clock, randomness or cross-system imports.
 *
 * packCargo(run): detached preview; does not mutate run.
 *   Capacity = stats.capacity (default 6) + modifiers.capacity (temporary relic slots).
 *   Stack = 20 / 26 / 32 according to stats.stack.
 *   Carried modules reserve first (instance slots > balance.modules[kind].slots > defaults).
 *   Treasure locks: item.locked, cargo.lockedIds or cargo.locked.treasures IDs.
 *   Quantity locks: cargo.locked.materials and cargo.locked.shards.
 *   Successful blueprints and donation tokens cost 0 slots; each shard costs 1 slot.
 *   Returns used/capacity/stack/materials/treasures/blueprints/shards/tokens/modules,
 *   leftovers/rejected/warnings/valid/value. Rejected entries explain omissions.
 *   Required modules over capacity remain visible and set valid=false.
 *
 * quoteSettlement(run, profile, reason='extract'): immutable settlement delta.
 *   Accepts extract/success, failure/fail/defeat, abort/quit/abandon/interrupt.
 *   Updates run.settlementQuote/result/reason/dirty/terminalLocked/phase/phaseEpoch;
 *   no profile writes. result aliases the cached immutable quote for app submission.
 *   Subsequent terminal calls return the identical cached object, ignoring new reasons.
 *   Uses run.runId (or run.id) for the deterministic transaction ID.
 *   materials already includes salvage: do NOT credit quote.salvage a second time.
 *   Rates accept fractions or percentages, are rounded to basis points, and material
 *   protection/recovery is floored per material kind (recovery additionally per ledger row).
 *   progress.firstLoss=true means the first-loss protection was already consumed.
 *   profileSnapshot wins over profile, including insurance eligibility.
 *   Non-extract exits use the same failure risk: unused modules and all nonmaterials lost.
 *   Salvage comes only from deployed=true costLedger rows; never from modules twice.
 *   CARGO_* errors indicate malformed input; quote errors do not partially lock run.
 */
export { packCargo } from './packing.js';
export { quoteSettlement } from './settlement.js';
